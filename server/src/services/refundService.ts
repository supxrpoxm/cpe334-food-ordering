import {
  InventoryMovementType,
  OrderStatus,
  Prisma,
  RefundStatus,
  Role,
} from '@prisma/client';
import { ApiError, validationError } from '../lib/errors';
import { hasOwn, isPlainObject, isUuid } from '../lib/http';
import { prisma } from '../lib/prisma';

const CLIENT_AMOUNT_FIELDS = [
  'amount',
  'totalAmount',
  'price',
  'unitPrice',
  'subtotal',
];

const ELIGIBLE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.SHIPPED,
  OrderStatus.COMPLETED,
];

const ALLOWED_REFUND_STATUSES = Object.values(RefundStatus) as string[];

export type SerializedRefundRequest = {
  id: string;
  orderId: string;
  userId: string;
  amount: string;
  reason: string;
  status: RefundStatus;
  resolutionNote: string | null;
  restockItems: boolean;
  reviewedById: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

export type SerializedAdminRefundRequest = SerializedRefundRequest & {
  orderStatus: OrderStatus;
  customerEmail: string;
  customerName: string;
  reviewedByName: string | null;
};

export type ResolveRefundResult = {
  id: string;
  orderId: string;
  status: RefundStatus;
  amount: string;
  resolutionNote: string | null;
  restockItems: boolean;
  stockRestored: boolean;
  restoredItems?: Array<{ productId: string; quantity: number }>;
  reviewedById: string;
  reviewedAt: string;
};

function formatAmount(value: Prisma.Decimal): string {
  return new Prisma.Decimal(value).toFixed(2);
}

export async function createRefundRequestForCustomer(input: {
  orderId: string;
  userId: string;
  body: unknown;
}): Promise<SerializedRefundRequest> {
  const { orderId, userId } = input;
  const body = isPlainObject(input.body) ? input.body : {};

  if (CLIENT_AMOUNT_FIELDS.some((field) => hasOwn(body, field))) {
    throw new ApiError(
      400,
      'CLIENT_AMOUNT_NOT_ALLOWED',
      'Refund amount is authoritative on the server and cannot be supplied by the client',
    );
  }

  if (hasOwn(body, 'status')) {
    throw validationError('status cannot be set by the client');
  }

  if (typeof body.reason !== 'string') {
    throw validationError('reason is required and must be a string');
  }

  const reason = body.reason.trim();
  if (reason.length < 5 || reason.length > 500) {
    throw validationError('reason must be between 5 and 500 characters');
  }

  if (!isUuid(orderId)) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`,
        );

        if (lockedOrders.length === 0) {
          throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
        }

        const order = await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          select: {
            id: true,
            userId: true,
            status: true,
            totalAmount: true,
          },
        });

        if (order.userId !== userId) {
          throw new ApiError(
            403,
            'FORBIDDEN_RESOURCE',
            'You do not have access to this order',
          );
        }

        if (!ELIGIBLE_ORDER_STATUSES.includes(order.status)) {
          throw new ApiError(
            400,
            'REFUND_NOT_ELIGIBLE',
            `Orders in status ${order.status} are not eligible for a refund request`,
          );
        }

        const existingActive = await tx.refundRequest.findFirst({
          where: {
            orderId: order.id,
            status: {
              in: [RefundStatus.REQUESTED, RefundStatus.APPROVED],
            },
          },
          select: { id: true, status: true },
        });

        if (existingActive) {
          throw new ApiError(
            409,
            'REFUND_ALREADY_EXISTS',
            `This order already has a refund request in status ${existingActive.status}`,
          );
        }

        const created = await tx.refundRequest.create({
          data: {
            orderId: order.id,
            userId,
            amount: order.totalAmount,
            reason,
            status: RefundStatus.REQUESTED,
            restockItems: false,
          },
        });

        return {
          id: created.id,
          orderId: created.orderId,
          userId: created.userId,
          amount: formatAmount(created.amount),
          reason: created.reason,
          status: created.status,
          resolutionNote: created.resolutionNote,
          restockItems: created.restockItems,
          reviewedById: created.reviewedById,
          reviewedAt: created.reviewedAt ? created.reviewedAt.toISOString() : null,
          createdAt: created.createdAt.toISOString(),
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
      'Failed to create refund request',
    );
  }
}

export async function getRefundRequestsForOrder(input: {
  orderId: string;
  actorUserId: string;
  actorRole: Role;
}): Promise<SerializedRefundRequest[]> {
  if (!isUuid(input.orderId)) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    select: { id: true, userId: true },
  });

  if (!order) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  if (input.actorRole !== Role.ADMIN && order.userId !== input.actorUserId) {
    throw new ApiError(
      403,
      'FORBIDDEN_RESOURCE',
      'You do not have access to this order',
    );
  }

  const refunds = await prisma.refundRequest.findMany({
    where: { orderId: order.id },
    orderBy: { createdAt: 'desc' },
  });

  return refunds.map((refund) => ({
    id: refund.id,
    orderId: refund.orderId,
    userId: refund.userId,
    amount: formatAmount(refund.amount),
    reason: refund.reason,
    status: refund.status,
    resolutionNote: refund.resolutionNote,
    restockItems: refund.restockItems,
    reviewedById: refund.reviewedById,
    reviewedAt: refund.reviewedAt ? refund.reviewedAt.toISOString() : null,
    createdAt: refund.createdAt.toISOString(),
  }));
}

export async function listAdminRefundRequests(
  rawStatus: unknown,
): Promise<SerializedAdminRefundRequest[]> {
  let statusFilter: RefundStatus | undefined;

  if (typeof rawStatus === 'string' && rawStatus.trim() !== '') {
    const candidate = rawStatus.trim();
    if (!ALLOWED_REFUND_STATUSES.includes(candidate)) {
      throw validationError(
        `Invalid refund status filter. Allowed values: ${ALLOWED_REFUND_STATUSES.join(', ')}`,
      );
    }
    statusFilter = candidate as RefundStatus;
  }

  const refunds = await prisma.refundRequest.findMany({
    where: statusFilter ? { status: statusFilter } : {},
    include: {
      order: { select: { status: true } },
      user: { select: { email: true, name: true } },
      reviewedBy: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return refunds.map((refund) => ({
    id: refund.id,
    orderId: refund.orderId,
    orderStatus: refund.order.status,
    userId: refund.userId,
    customerEmail: refund.user.email,
    customerName: refund.user.name,
    amount: formatAmount(refund.amount),
    reason: refund.reason,
    status: refund.status,
    resolutionNote: refund.resolutionNote,
    restockItems: refund.restockItems,
    reviewedById: refund.reviewedById,
    reviewedByName: refund.reviewedBy?.name ?? null,
    reviewedAt: refund.reviewedAt ? refund.reviewedAt.toISOString() : null,
    createdAt: refund.createdAt.toISOString(),
  }));
}

export async function resolveRefundRequestByAdmin(input: {
  refundId: string;
  adminUserId: string;
  body: unknown;
}): Promise<ResolveRefundResult> {
  const { refundId, adminUserId } = input;
  const body = isPlainObject(input.body) ? input.body : {};

  const decision = body.decision;
  if (decision !== 'APPROVE' && decision !== 'REJECT') {
    throw validationError('decision must be "APPROVE" or "REJECT"');
  }

  let resolutionNote: string | null = null;
  if (body.resolutionNote !== undefined && body.resolutionNote !== null) {
    if (typeof body.resolutionNote !== 'string') {
      throw validationError('resolutionNote must be a string');
    }
    const trimmed = body.resolutionNote.trim();
    if (trimmed.length > 500) {
      throw validationError('resolutionNote must be at most 500 characters');
    }
    resolutionNote = trimmed === '' ? null : trimmed;
  }

  let restockItems = false;
  if (body.restockItems !== undefined) {
    if (typeof body.restockItems !== 'boolean') {
      throw validationError('restockItems must be a boolean');
    }
    restockItems = decision === 'APPROVE' ? body.restockItems : false;
  }

  if (!isUuid(refundId)) {
    throw new ApiError(404, 'REFUND_NOT_FOUND', 'Refund request was not found');
  }

  const nextStatus =
    decision === 'APPROVE' ? RefundStatus.APPROVED : RefundStatus.REJECTED;

  try {
    return await prisma.$transaction(
      async (tx) => {
        const existing = await tx.refundRequest.findUnique({
          where: { id: refundId },
          include: {
            order: {
              include: {
                items: {
                  select: {
                    productId: true,
                    quantity: true,
                  },
                },
              },
            },
          },
        });

        if (!existing) {
          throw new ApiError(
            404,
            'REFUND_NOT_FOUND',
            'Refund request was not found',
          );
        }

        if (existing.status !== RefundStatus.REQUESTED) {
          throw new ApiError(
            409,
            'REFUND_ALREADY_RESOLVED',
            `Refund request is already in status ${existing.status}`,
          );
        }

        const reviewedAt = new Date();

        // Single-winner conditional update prevents concurrent double-resolution/double-restock
        const updated = await tx.refundRequest.updateMany({
          where: {
            id: existing.id,
            status: RefundStatus.REQUESTED,
          },
          data: {
            status: nextStatus,
            resolutionNote,
            restockItems,
            reviewedById: adminUserId,
            reviewedAt,
          },
        });

        if (updated.count !== 1) {
          throw new ApiError(
            409,
            'REFUND_ALREADY_RESOLVED',
            'Refund request was already resolved by another request',
          );
        }

        let restoredItems: Array<{ productId: string; quantity: number }> | undefined;

        if (nextStatus === RefundStatus.APPROVED && restockItems) {
          const sortedItems = [...existing.order.items].sort((left, right) =>
            left.productId.localeCompare(right.productId),
          );

          restoredItems = [];

          for (const item of sortedItems) {
            const lockedRows = await tx.$queryRaw<
              Array<{ id: string; stock_quantity: number }>
            >(
              Prisma.sql`SELECT id, stock_quantity FROM products WHERE id = ${item.productId} FOR UPDATE`,
            );

            const previousStock = lockedRows[0]?.stock_quantity ?? 0;
            const newStock = previousStock + item.quantity;

            await tx.product.update({
              where: { id: item.productId },
              data: {
                stockQuantity: { increment: item.quantity },
              },
            });

            await tx.inventoryMovement.create({
              data: {
                productId: item.productId,
                supplierId: null,
                type: InventoryMovementType.ADJUSTMENT,
                quantityDelta: item.quantity,
                previousStock,
                newStock,
                reason: `Refund approved for order ${existing.orderId}`,
                performedById: adminUserId,
              },
            });

            restoredItems.push({
              productId: item.productId,
              quantity: item.quantity,
            });
          }
        }

        return {
          id: existing.id,
          orderId: existing.orderId,
          status: nextStatus,
          amount: formatAmount(existing.amount),
          resolutionNote,
          restockItems,
          stockRestored: Boolean(nextStatus === RefundStatus.APPROVED && restockItems),
          ...(restoredItems ? { restoredItems } : {}),
          reviewedById: adminUserId,
          reviewedAt: reviewedAt.toISOString(),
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
      'Failed to resolve refund request',
    );
  }
}
