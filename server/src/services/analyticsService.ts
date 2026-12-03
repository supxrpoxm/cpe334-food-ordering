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

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-](\d{2}):(\d{2}))$/i;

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

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    !Number.isNaN(check.getTime()) &&
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function parseOptionalIsoDate(
  raw: unknown,
  fieldName: 'from' | 'to',
): Date | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string') {
    throw validationError(`${fieldName} must be a valid ISO-8601 date string`);
  }

  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }

  const dateOnlyMatch = DATE_ONLY_PATTERN.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);

    if (!isValidCalendarDate(year, month, day)) {
      throw validationError(`${fieldName} must be a valid calendar date`);
    }

    return new Date(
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
  }

  const isoDateTimeMatch = ISO_DATETIME_PATTERN.exec(trimmed);
  if (!isoDateTimeMatch) {
    throw validationError(
      `${fieldName} must be a valid YYYY-MM-DD or ISO-8601 timestamp with timezone`,
    );
  }

  const year = Number(isoDateTimeMatch[1]);
  const month = Number(isoDateTimeMatch[2]);
  const day = Number(isoDateTimeMatch[3]);
  const hour = Number(isoDateTimeMatch[4]);
  const minute = Number(isoDateTimeMatch[5]);
  const second = Number(isoDateTimeMatch[6]);
  const tzPart = isoDateTimeMatch[8];

  if (!isValidCalendarDate(year, month, day)) {
    throw validationError(`${fieldName} must be a valid calendar date`);
  }

  if (hour > 23 || minute > 59 || second > 59) {
    throw validationError(`${fieldName} contains an invalid time component`);
  }

  if (tzPart.toUpperCase() !== 'Z') {
    const tzHour = Number(isoDateTimeMatch[9]);
    const tzMinute = Number(isoDateTimeMatch[10]);
    if (tzHour > 23 || tzMinute > 59) {
      throw validationError(`${fieldName} contains an invalid timezone offset`);
    }
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw validationError(`${fieldName} must be a valid ISO-8601 date string`);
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
  const requestedRefundWhere: Prisma.RefundRequestWhereInput = {
    status: RefundStatus.REQUESTED,
    ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
  };
  const resolvedRefundWhere: Prisma.RefundRequestWhereInput = {
    status: { in: [RefundStatus.APPROVED, RefundStatus.REJECTED] },
    ...(createdAtFilter ? { reviewedAt: createdAtFilter } : {}),
  };

  const [
    statusGroups,
    revenueAggregate,
    requestedCount,
    resolvedRefundGroups,
    revenueItems,
  ] = await Promise.all([
    prisma.order.groupBy({
      by: ['status'],
      where: orderWhere,
      _count: { _all: true },
    }),
    prisma.order.aggregate({
      where: revenueOrderWhere,
      _sum: { totalAmount: true },
    }),
    prisma.refundRequest.count({
      where: requestedRefundWhere,
    }),
    prisma.refundRequest.groupBy({
      by: ['status'],
      where: resolvedRefundWhere,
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

  const requested = requestedCount;
  let approved = 0;
  let rejected = 0;
  let refundedDecimal = new Prisma.Decimal(0);

  for (const group of resolvedRefundGroups) {
    if (group.status === RefundStatus.APPROVED) {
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
