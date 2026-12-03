import { OrderStatus, Prisma, RefundStatus } from '@prisma/client';
import { validationError } from '../lib/errors';
import { prisma } from '../lib/prisma';

const REVENUE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.SHIPPED,
  OrderStatus.COMPLETED,
];

const ALL_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.PAID,
  OrderStatus.SHIPPED,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
];

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type TopProductMetric = {
  productId: string;
  name: string;
  unitsSold: number;
  revenue: string;
};

export type SalesAnalyticsSummary = {
  range: {
    from: string | null;
    to: string | null;
  };
  totalRevenue: string;
  netRevenue: string;
  totalOrders: number;
  ordersByStatus: Record<OrderStatus, number>;
  refundSummary: {
    requested: number;
    approved: number;
    rejected: number;
    refundedAmount: string;
  };
  topProducts: TopProductMetric[];
};

function parseOptionalIsoDate(
  raw: unknown,
  fieldName: 'from' | 'to',
): Date | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string') {
    throw validationError(`${fieldName} must be a valid ISO date string`);
  }

  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }

  if (DATE_ONLY_PATTERN.test(trimmed)) {
    const [yearStr, monthStr, dayStr] = trimmed.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);

    const candidate = new Date(
      Date.UTC(
        year,
        month - 1,
        day,
        fieldName === 'to' ? 23 : 0,
        fieldName === 'to' ? 59 : 0,
        fieldName === 'to' ? 59 : 0,
        fieldName === 'to' ? 999 : 0,
      ),
    );

    if (
      Number.isNaN(candidate.getTime()) ||
      candidate.getUTCFullYear() !== year ||
      candidate.getUTCMonth() !== month - 1 ||
      candidate.getUTCDate() !== day
    ) {
      throw validationError(`${fieldName} must be a valid calendar date`);
    }

    return candidate;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw validationError(`${fieldName} must be a valid ISO date string`);
  }

  return parsed;
}

function buildCreatedAtFilter(
  from: Date | null,
  to: Date | null,
): Prisma.DateTimeFilter | undefined {
  if (!from && !to) {
    return undefined;
  }

  return {
    ...(from ? { gte: from } : {}),
    ...(to ? { lte: to } : {}),
  };
}

export async function getAdminSalesAnalyticsSummary(input: {
  from?: unknown;
  to?: unknown;
}): Promise<SalesAnalyticsSummary> {
  const fromDate = parseOptionalIsoDate(input.from, 'from');
  const toDate = parseOptionalIsoDate(input.to, 'to');

  if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
    throw validationError('from date cannot be greater than to date');
  }

  const createdAtFilter = buildCreatedAtFilter(fromDate, toDate);
  const orderWhere: Prisma.OrderWhereInput = createdAtFilter
    ? { createdAt: createdAtFilter }
    : {};
  const revenueOrderWhere: Prisma.OrderWhereInput = {
    ...orderWhere,
    status: { in: [...REVENUE_ORDER_STATUSES] },
  };
  const refundWhere: Prisma.RefundRequestWhereInput = createdAtFilter
    ? { createdAt: createdAtFilter }
    : {};

  const [statusGroups, revenueAggregate, refundGroups, revenueItems] =
    await Promise.all([
      prisma.order.groupBy({
        by: ['status'],
        where: orderWhere,
        _count: { _all: true },
      }),
      prisma.order.aggregate({
        where: revenueOrderWhere,
        _sum: { totalAmount: true },
      }),
      prisma.refundRequest.groupBy({
        by: ['status'],
        where: refundWhere,
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.orderItem.findMany({
        where: {
          order: revenueOrderWhere,
        },
        select: {
          productId: true,
          quantity: true,
          unitPrice: true,
          product: {
            select: { name: true },
          },
        },
      }),
    ]);

  const ordersByStatus = ALL_ORDER_STATUSES.reduce(
    (acc, status) => {
      acc[status] = 0;
      return acc;
    },
    {} as Record<OrderStatus, number>,
  );

  let totalOrders = 0;
  for (const group of statusGroups) {
    ordersByStatus[group.status] = group._count._all;
    totalOrders += group._count._all;
  }

  const totalRevenueDecimal = new Prisma.Decimal(
    revenueAggregate._sum.totalAmount ?? 0,
  );

  let requested = 0;
  let approved = 0;
  let rejected = 0;
  let refundedDecimal = new Prisma.Decimal(0);

  for (const group of refundGroups) {
    if (group.status === RefundStatus.REQUESTED) {
      requested = group._count._all;
    } else if (group.status === RefundStatus.APPROVED) {
      approved = group._count._all;
      refundedDecimal = new Prisma.Decimal(group._sum.amount ?? 0);
    } else if (group.status === RefundStatus.REJECTED) {
      rejected = group._count._all;
    }
  }

  const netRevenueDecimal = totalRevenueDecimal.minus(refundedDecimal);

  const productTotals = new Map<
    string,
    { productId: string; name: string; unitsSold: number; revenue: Prisma.Decimal }
  >();

  for (const item of revenueItems) {
    const lineRevenue = new Prisma.Decimal(item.unitPrice).times(item.quantity);
    const existing = productTotals.get(item.productId);
    if (existing) {
      existing.unitsSold += item.quantity;
      existing.revenue = existing.revenue.plus(lineRevenue);
    } else {
      productTotals.set(item.productId, {
        productId: item.productId,
        name: item.product.name,
        unitsSold: item.quantity,
        revenue: lineRevenue,
      });
    }
  }

  const topProducts: TopProductMetric[] = [...productTotals.values()]
    .sort((a, b) => {
      if (b.unitsSold !== a.unitsSold) return b.unitsSold - a.unitsSold;
      const revCmp = b.revenue.comparedTo(a.revenue);
      if (revCmp !== 0) return revCmp;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 10)
    .map((entry) => ({
      productId: entry.productId,
      name: entry.name,
      unitsSold: entry.unitsSold,
      revenue: entry.revenue.toFixed(2),
    }));

  return {
    range: {
      from: fromDate ? fromDate.toISOString() : null,
      to: toDate ? toDate.toISOString() : null,
    },
    totalRevenue: totalRevenueDecimal.toFixed(2),
    netRevenue: netRevenueDecimal.toFixed(2),
    totalOrders,
    ordersByStatus,
    refundSummary: {
      requested,
      approved,
      rejected,
      refundedAmount: refundedDecimal.toFixed(2),
    },
    topProducts,
  };
}
