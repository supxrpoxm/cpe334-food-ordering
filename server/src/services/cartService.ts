import { Prisma } from '@prisma/client';
import { ApiError, validationError } from '../lib/errors';
import { isUuid } from '../lib/http';
import { prisma } from '../lib/prisma';
import {
  createOrderInTransaction,
  type CreatedOrderResult,
} from './orderService';

export type SerializedCartItem = {
  id: string;
  productId: string;
  name: string;
  unitPrice: string;
  stockQuantity: number;
  quantity: number;
  lineTotal: string;
  inStock: boolean;
};

export type CartSummary = {
  items: SerializedCartItem[];
  itemCount: number;
  totalAmount: string;
};

function formatAmount(value: Prisma.Decimal): string {
  return new Prisma.Decimal(value).toFixed(2);
}

function validatePositiveQuantity(quantity: unknown): number {
  if (
    typeof quantity !== 'number' ||
    !Number.isInteger(quantity) ||
    quantity <= 0
  ) {
    throw validationError('quantity must be a positive integer');
  }

  return quantity;
}

async function buildCartSummary(
  db: Prisma.TransactionClient | typeof prisma,
  userId: string,
): Promise<CartSummary> {
  const rows = await db.cartItem.findMany({
    where: { userId },
    include: { product: true },
    orderBy: [{ createdAt: 'asc' }, { productId: 'asc' }],
  });

  let itemCount = 0;
  let totalAmount = new Prisma.Decimal(0);

  const items: SerializedCartItem[] = rows.map((row) => {
    const unitPrice = new Prisma.Decimal(row.product.price);
    const lineTotal = unitPrice.times(row.quantity);
    itemCount += row.quantity;
    totalAmount = totalAmount.plus(lineTotal);

    return {
      id: row.id,
      productId: row.productId,
      name: row.product.name,
      unitPrice: formatAmount(unitPrice),
      stockQuantity: row.product.stockQuantity,
      quantity: row.quantity,
      lineTotal: formatAmount(lineTotal),
      inStock: row.product.isActive && row.product.stockQuantity > 0,
    };
  });

  return {
    items,
    itemCount,
    totalAmount: formatAmount(totalAmount),
  };
}

export async function getCartForCustomer(userId: string): Promise<CartSummary> {
  return buildCartSummary(prisma, userId);
}

export async function addCartItemForCustomer(input: {
  userId: string;
  productId: unknown;
  quantity: unknown;
}): Promise<CartSummary> {
  const { userId } = input;
  const quantity = validatePositiveQuantity(input.quantity);

  if (typeof input.productId !== 'string' || !isUuid(input.productId)) {
    throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
  }

  const productId = input.productId;

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id: productId, isActive: true },
    });

    if (!product) {
      throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
    }

    const existing = await tx.cartItem.findUnique({
      where: {
        userId_productId: { userId, productId },
      },
    });

    const nextQuantity = (existing?.quantity ?? 0) + quantity;

    if (nextQuantity > product.stockQuantity) {
      throw new ApiError(
        409,
        'INSUFFICIENT_STOCK',
        `Insufficient stock for product ${productId}`,
        [
          {
            productId,
            requested: nextQuantity,
            available: product.stockQuantity,
          },
        ],
      );
    }

    await tx.cartItem.upsert({
      where: {
        userId_productId: { userId, productId },
      },
      update: {
        quantity: nextQuantity,
      },
      create: {
        userId,
        productId,
        quantity: nextQuantity,
      },
    });

    return buildCartSummary(tx, userId);
  });
}

export async function updateCartItemForCustomer(input: {
  userId: string;
  productId: string;
  quantity: unknown;
}): Promise<CartSummary> {
  const { userId, productId } = input;
  const quantity = validatePositiveQuantity(input.quantity);

  if (!isUuid(productId)) {
    throw new ApiError(
      404,
      'CART_ITEM_NOT_FOUND',
      'Cart item was not found',
    );
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.cartItem.findUnique({
      where: {
        userId_productId: { userId, productId },
      },
      include: { product: true },
    });

    if (!existing) {
      throw new ApiError(
        404,
        'CART_ITEM_NOT_FOUND',
        'Cart item was not found',
      );
    }

    if (!existing.product.isActive) {
      throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
    }

    if (quantity > existing.product.stockQuantity) {
      throw new ApiError(
        409,
        'INSUFFICIENT_STOCK',
        `Insufficient stock for product ${productId}`,
        [
          {
            productId,
            requested: quantity,
            available: existing.product.stockQuantity,
          },
        ],
      );
    }

    await tx.cartItem.update({
      where: {
        userId_productId: { userId, productId },
      },
      data: { quantity },
    });

    return buildCartSummary(tx, userId);
  });
}

export async function removeCartItemForCustomer(input: {
  userId: string;
  productId: string;
}): Promise<CartSummary> {
  const { userId, productId } = input;

  if (!isUuid(productId)) {
    throw new ApiError(
      404,
      'CART_ITEM_NOT_FOUND',
      'Cart item was not found',
    );
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.cartItem.deleteMany({
      where: { userId, productId },
    });

    if (deleted.count === 0) {
      throw new ApiError(
        404,
        'CART_ITEM_NOT_FOUND',
        'Cart item was not found',
      );
    }

    return buildCartSummary(tx, userId);
  });
}

export async function clearCartForCustomer(
  userId: string,
): Promise<CartSummary> {
  await prisma.cartItem.deleteMany({ where: { userId } });

  return {
    items: [],
    itemCount: 0,
    totalAmount: '0.00',
  };
}

export async function checkoutCartForCustomer(
  userId: string,
): Promise<CreatedOrderResult> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        // Serialize concurrent checkout calls for the same customer so only
        // one transaction can consume the cart and decrement stock.
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;

        const cartRows = await tx.cartItem.findMany({
          where: { userId },
          orderBy: { productId: 'asc' },
        });

        if (cartRows.length === 0) {
          throw new ApiError(
            400,
            'EMPTY_CART',
            'Cannot checkout an empty cart',
          );
        }

        const order = await createOrderInTransaction(tx, {
          userId,
          items: cartRows.map((row) => ({
            productId: row.productId,
            quantity: row.quantity,
          })),
          requireActiveProducts: true,
        });

        await tx.cartItem.deleteMany({ where: { userId } });

        return order;
      },
      {
        maxWait: 10_000,
        timeout: 20_000,
      },
    );
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      500,
      'INTERNAL_ERROR',
      'Failed to checkout cart',
    );
  }
}
