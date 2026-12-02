import { InventoryMovementType, Prisma } from '@prisma/client';
import { ApiError, validationError } from '../lib/errors';
import { isPlainObject, isUuid } from '../lib/http';
import { prisma } from '../lib/prisma';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SerializedSupplier = {
  id: string;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  isActive: boolean;
  restockCount: number;
  createdAt: string;
};

export type LowStockProductSummary = {
  id: string;
  name: string;
  price: string;
  stockQuantity: number;
  category: string | null;
};

export type SerializedInventoryMovement = {
  id: string;
  movementId: string;
  productId: string;
  productName: string;
  supplierId: string | null;
  supplierName: string | null;
  type: InventoryMovementType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reason: string | null;
  performedById: string;
  performedByName: string;
  createdAt: string;
};

function parseOptionalText(
  raw: unknown,
  fieldName: string,
  maxLength: number,
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string') {
    throw validationError(`${fieldName} must be a string`);
  }

  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }

  if (trimmed.length > maxLength) {
    throw validationError(
      `${fieldName} must be at most ${maxLength} characters`,
    );
  }

  return trimmed;
}

export async function listSuppliers(): Promise<SerializedSupplier[]> {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: { movements: true },
      },
    },
  });

  return suppliers.map((supplier) => ({
    id: supplier.id,
    name: supplier.name,
    contactEmail: supplier.contactEmail,
    contactPhone: supplier.contactPhone,
    isActive: supplier.isActive,
    restockCount: supplier._count.movements,
    createdAt: supplier.createdAt.toISOString(),
  }));
}

export async function createSupplier(
  rawBody: unknown,
): Promise<SerializedSupplier> {
  const body = isPlainObject(rawBody) ? rawBody : {};

  if (typeof body.name !== 'string') {
    throw validationError('Supplier name is required');
  }

  const name = body.name.trim();
  if (name.length < 2 || name.length > 120) {
    throw validationError('Supplier name must be between 2 and 120 characters');
  }

  const contactEmail = parseOptionalText(body.contactEmail, 'contactEmail', 200);
  if (contactEmail !== null && !EMAIL_PATTERN.test(contactEmail)) {
    throw validationError('contactEmail must be a valid email address');
  }

  const contactPhone = parseOptionalText(body.contactPhone, 'contactPhone', 40);

  const existing = await prisma.supplier.findFirst({
    where: {
      name: {
        equals: name,
        mode: 'insensitive',
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new ApiError(
      409,
      'DUPLICATE_SUPPLIER',
      `A supplier named "${name}" already exists`,
    );
  }

  try {
    const created = await prisma.supplier.create({
      data: {
        name,
        contactEmail,
        contactPhone,
        isActive: true,
      },
    });

    return {
      id: created.id,
      name: created.name,
      contactEmail: created.contactEmail,
      contactPhone: created.contactPhone,
      isActive: created.isActive,
      restockCount: 0,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ApiError(
        409,
        'DUPLICATE_SUPPLIER',
        `A supplier named "${name}" already exists`,
      );
    }

    throw error;
  }
}

export async function listLowStockProducts(rawThreshold: unknown): Promise<{
  threshold: number;
  items: LowStockProductSummary[];
}> {
  let threshold = 5;

  if (rawThreshold !== undefined && rawThreshold !== null && rawThreshold !== '') {
    if (typeof rawThreshold !== 'string' || !/^-?\d+$/.test(rawThreshold.trim())) {
      throw validationError('threshold must be a non-negative integer');
    }

    const parsed = Number(rawThreshold.trim());
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 100_000) {
      throw validationError('threshold must be a non-negative integer');
    }

    threshold = parsed;
  }

  const products = await prisma.product.findMany({
    where: {
      isActive: true,
      stockQuantity: { lte: threshold },
    },
    include: { category: true },
    orderBy: [{ stockQuantity: 'asc' }, { name: 'asc' }],
  });

  return {
    threshold,
    items: products.map((product) => ({
      id: product.id,
      name: product.name,
      price: new Prisma.Decimal(product.price).toFixed(2),
      stockQuantity: product.stockQuantity,
      category: product.category?.name ?? null,
    })),
  };
}

export async function restockProductInventory(input: {
  adminUserId: string;
  body: unknown;
}): Promise<SerializedInventoryMovement> {
  const body = isPlainObject(input.body) ? input.body : {};

  if (typeof body.productId !== 'string' || body.productId.trim() === '') {
    throw validationError('productId is required');
  }

  const productId = body.productId.trim();
  const quantity = body.quantity;

  if (
    typeof quantity !== 'number' ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 100_000
  ) {
    throw validationError('quantity must be a positive integer between 1 and 100000');
  }

  let supplierId: string | null = null;
  if (body.supplierId !== undefined && body.supplierId !== null && body.supplierId !== '') {
    if (typeof body.supplierId !== 'string') {
      throw validationError('supplierId must be a string UUID');
    }
    supplierId = body.supplierId.trim();
  }

  const reason = parseOptionalText(body.reason, 'reason', 255);

  if (!isUuid(productId)) {
    throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
  }

  if (supplierId !== null && !isUuid(supplierId)) {
    throw new ApiError(404, 'SUPPLIER_NOT_FOUND', 'Supplier was not found');
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        const lockedRows = await tx.$queryRaw<
          Array<{ id: string; name: string; stock_quantity: number }>
        >(
          Prisma.sql`SELECT id, name, stock_quantity FROM products WHERE id = ${productId} FOR UPDATE`,
        );

        const lockedProduct = lockedRows[0];
        if (!lockedProduct) {
          throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
        }

        let supplierName: string | null = null;
        if (supplierId !== null) {
          const supplier = await tx.supplier.findFirst({
            where: { id: supplierId, isActive: true },
            select: { id: true, name: true },
          });

          if (!supplier) {
            throw new ApiError(
              404,
              'SUPPLIER_NOT_FOUND',
              'Supplier was not found',
            );
          }

          supplierName = supplier.name;
        }

        const previousStock = lockedProduct.stock_quantity;
        const newStock = previousStock + quantity;

        await tx.product.update({
          where: { id: productId },
          data: {
            stockQuantity: { increment: quantity },
          },
        });

        const movement = await tx.inventoryMovement.create({
          data: {
            productId,
            supplierId,
            type: InventoryMovementType.RESTOCK,
            quantityDelta: quantity,
            previousStock,
            newStock,
            reason,
            performedById: input.adminUserId,
          },
          include: {
            performedBy: {
              select: { name: true },
            },
          },
        });

        return {
          id: movement.id,
          movementId: movement.id,
          productId: lockedProduct.id,
          productName: lockedProduct.name,
          supplierId: movement.supplierId,
          supplierName,
          type: movement.type,
          quantityDelta: movement.quantityDelta,
          previousStock: movement.previousStock,
          newStock: movement.newStock,
          reason: movement.reason,
          performedById: movement.performedById,
          performedByName: movement.performedBy.name,
          createdAt: movement.createdAt.toISOString(),
        };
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
      'Failed to restock product inventory',
    );
  }
}

export async function listInventoryMovements(filters: {
  productId?: unknown;
  supplierId?: unknown;
}): Promise<SerializedInventoryMovement[]> {
  const where: Prisma.InventoryMovementWhereInput = {};

  if (typeof filters.productId === 'string' && filters.productId.trim() !== '') {
    const productId = filters.productId.trim();
    if (!isUuid(productId)) {
      throw validationError('productId filter must be a valid UUID');
    }
    where.productId = productId;
  }

  if (
    typeof filters.supplierId === 'string' &&
    filters.supplierId.trim() !== ''
  ) {
    const supplierId = filters.supplierId.trim();
    if (!isUuid(supplierId)) {
      throw validationError('supplierId filter must be a valid UUID');
    }
    where.supplierId = supplierId;
  }

  const movements = await prisma.inventoryMovement.findMany({
    where,
    include: {
      product: { select: { name: true } },
      supplier: { select: { name: true } },
      performedBy: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return movements.map((movement) => ({
    id: movement.id,
    movementId: movement.id,
    productId: movement.productId,
    productName: movement.product.name,
    supplierId: movement.supplierId,
    supplierName: movement.supplier?.name ?? null,
    type: movement.type,
    quantityDelta: movement.quantityDelta,
    previousStock: movement.previousStock,
    newStock: movement.newStock,
    reason: movement.reason,
    performedById: movement.performedById,
    performedByName: movement.performedBy.name,
    createdAt: movement.createdAt.toISOString(),
  }));
}
