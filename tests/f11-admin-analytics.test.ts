import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrderStatus, Prisma, RefundStatus, Role } from '@prisma/client';
import { api, errorCode } from './support/http';
import {
  authCookieFor,
  cookieFor,
  expiredTokenFor,
  wrongSecretTokenFor,
} from './support/auth';
import {
  createOrder,
  createProduct,
  createUser,
  dropTestTriggers,
  prisma,
  resetDatabase,
} from './support/db';

const ANALYTICS_SUMMARY_URL = '/api/v1/admin/analytics/summary';

beforeEach(async () => {
  await resetDatabase();
});

afterEach(async () => {
  await dropTestTriggers();
});

async function seedAnalyticsFixture() {
  const admin = await createUser({
    email: 'admin@example.com',
    name: 'Store Admin',
    role: Role.ADMIN,
  });
  const customer = await createUser({
    email: 'customer@example.com',
    name: 'Demo Customer',
    role: Role.CUSTOMER,
  });

  const chickenBowl = await createProduct({
    name: 'Grilled Chicken Rice Bowl',
    price: '89.00',
    stockQuantity: 20,
    categoryName: 'Rice Bowls',
  });
  const padThai = await createProduct({
    name: 'Chicken Pad Thai',
    price: '95.00',
    stockQuantity: 20,
    categoryName: 'Noodles',
  });
  const thaiTea = await createProduct({
    name: 'Thai Iced Tea',
    price: '45.00',
    stockQuantity: 20,
    categoryName: 'Drinks',
  });

  // Revenue-recognized orders: PAID, SHIPPED, COMPLETED
  const paidOrder = await createOrder({
    userId: customer.id,
    status: OrderStatus.PAID,
    items: [
      { productId: chickenBowl.id, quantity: 2 }, // 178.00
      { productId: thaiTea.id, quantity: 1 }, // 45.00 -> total 223.00
    ],
  });

  const shippedOrder = await createOrder({
    userId: customer.id,
    status: OrderStatus.SHIPPED,
    items: [
      { productId: padThai.id, quantity: 1 }, // 95.00
    ],
  });

  const completedOrder = await createOrder({
    userId: customer.id,
    status: OrderStatus.COMPLETED,
    items: [
      { productId: chickenBowl.id, quantity: 1 }, // 89.00
    ],
  });

  // Non-revenue orders: PENDING and CANCELLED (must be counted in ordersByStatus, excluded from revenue & topProducts)
  const pendingOrder = await createOrder({
    userId: customer.id,
    status: OrderStatus.PENDING,
    items: [
      { productId: padThai.id, quantity: 5 },
    ],
  });

  const cancelledOrder = await createOrder({
    userId: customer.id,
    status: OrderStatus.CANCELLED,
    items: [
      { productId: chickenBowl.id, quantity: 10 },
    ],
  });

  // Refunds: 1 APPROVED (89.00), 1 REQUESTED (95.00), 1 REJECTED (223.00)
  await prisma.refundRequest.create({
    data: {
      orderId: completedOrder.id,
      userId: customer.id,
      amount: new Prisma.Decimal('89.00'),
      reason: 'Approved customer return',
      status: RefundStatus.APPROVED,
      reviewedById: admin.id,
      reviewedAt: new Date(),
    },
  });

  await prisma.refundRequest.create({
    data: {
      orderId: shippedOrder.id,
      userId: customer.id,
      amount: new Prisma.Decimal('95.00'),
      reason: 'Pending review refund request',
      status: RefundStatus.REQUESTED,
    },
  });

  await prisma.refundRequest.create({
    data: {
      orderId: paidOrder.id,
      userId: customer.id,
      amount: new Prisma.Decimal('223.00'),
      reason: 'Rejected refund request',
      status: RefundStatus.REJECTED,
      reviewedById: admin.id,
      reviewedAt: new Date(),
    },
  });

  return {
    admin,
    customer,
    chickenBowl,
    padThai,
    thaiTea,
    paidOrder,
    shippedOrder,
    completedOrder,
    pendingOrder,
    cancelledOrder,
    adminCookie: authCookieFor(admin),
    customerCookie: authCookieFor(customer),
  };
}

describe('F-11 Admin Sales Analytics Dashboard', () => {
  it('STS-F11-01 computes accurate aggregated revenue, net revenue, status breakdown, refund summary, and top products excluding cancelled/unpaid orders', async () => {
    const { adminCookie, chickenBowl, padThai, thaiTea } =
      await seedAnalyticsFixture();

    const response = await api()
      .get(ANALYTICS_SUMMARY_URL)
      .set('Cookie', adminCookie);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    const data = response.body.data;
    // Gross revenue = 223.00 (PAID) + 95.00 (SHIPPED) + 89.00 (COMPLETED) = 407.00
    expect(data.totalRevenue).toBe('407.00');
    // Net revenue = 407.00 - 89.00 (APPROVED refund) = 318.00
    expect(data.netRevenue).toBe('318.00');
    expect(data.totalOrders).toBe(5);
    expect(data.ordersByStatus).toEqual({
      PENDING: 1,
      CONFIRMED: 0,
      PREPARING: 0,
      READY: 0,
      PAID: 1,
      SHIPPED: 1,
      COMPLETED: 1,
      CANCELLED: 1,
    });
    expect(data.refundSummary).toEqual({
      requested: 1,
      approved: 1,
      rejected: 1,
      refundedAmount: '89.00',
    });

    // Top products aggregated strictly from PAID, SHIPPED, COMPLETED orders
    expect(data.topProducts).toEqual([
      {
        productId: chickenBowl.id,
        name: 'Grilled Chicken Rice Bowl',
        unitsSold: 3,
        revenue: '267.00',
      },
      {
        productId: padThai.id,
        name: 'Chicken Pad Thai',
        unitsSold: 1,
        revenue: '95.00',
      },
      {
        productId: thaiTea.id,
        name: 'Thai Iced Tea',
        unitsSold: 1,
        revenue: '45.00',
      },
    ]);
  });

  it('STS-F11-02 filters metrics accurately by strict ISO-8601 date range, attributes resolved refunds by reviewedAt across multiple approved refunds, and rejects non-ISO/invalid/inverted ranges with 400 VALIDATION_ERROR', async () => {
    const {
      admin,
      customer,
      thaiTea,
      adminCookie,
      paidOrder,
      shippedOrder,
      completedOrder,
      pendingOrder,
      cancelledOrder,
    } = await seedAnalyticsFixture();

    // Place orders across two distinct dates: Nov 10 vs Dec 01
    const novDate = new Date('2026-11-10T10:00:00.000Z');
    const decDate = new Date('2026-12-01T10:00:00.000Z');

    // Add a second order placed in Nov whose refund was requested in Nov but APPROVED (reviewedAt) in Dec
    const novApprovedOrder = await createOrder({
      userId: customer.id,
      status: OrderStatus.COMPLETED,
      items: [{ productId: thaiTea.id, quantity: 1 }], // 45.00
    });
    await prisma.order.update({
      where: { id: novApprovedOrder.id },
      data: { createdAt: novDate },
    });
    await prisma.refundRequest.create({
      data: {
        orderId: novApprovedOrder.id,
        userId: customer.id,
        amount: new Prisma.Decimal('45.00'),
        reason: 'Requested in Nov, approved in Dec',
        status: RefundStatus.APPROVED,
        createdAt: novDate,
        reviewedById: admin.id,
        reviewedAt: decDate,
      },
    });

    await prisma.order.updateMany({
      where: { id: { in: [paidOrder.id, pendingOrder.id] } },
      data: { createdAt: novDate },
    });
    await prisma.order.updateMany({
      where: {
        id: { in: [shippedOrder.id, completedOrder.id, cancelledOrder.id] },
      },
      data: { createdAt: decDate },
    });
    // First approved refund (89.00): created & reviewed in Dec
    await prisma.refundRequest.updateMany({
      where: { orderId: completedOrder.id },
      data: { createdAt: decDate, reviewedAt: decDate },
    });
    // Rejected refund (223.00): created & reviewed in Nov
    await prisma.refundRequest.updateMany({
      where: { orderId: paidOrder.id },
      data: { createdAt: novDate, reviewedAt: novDate },
    });
    // Requested refund (95.00): created in Dec, reviewedAt remains null
    await prisma.refundRequest.updateMany({
      where: { orderId: shippedOrder.id },
      data: { createdAt: decDate },
    });

    // Query December range:
    // - Orders created in Dec: shipped (95) + completed (89) + cancelled -> totalOrders=3, totalRevenue=184.00
    // - Approved refunds reviewed in Dec: 89.00 + 45.00 = 134.00 (2 approved refunds!) -> netRevenue=50.00
    // - Rejected refunds reviewed in Dec: 0; Requested refunds created in Dec: 1
    const decRes = await api()
      .get(
        `${ANALYTICS_SUMMARY_URL}?from=2026-12-01T00:00:00.000Z&to=2026-12-02T00:00:00.000Z`,
      )
      .set('Cookie', adminCookie);

    expect(decRes.status).toBe(200);
    expect(decRes.body.data.totalOrders).toBe(3);
    expect(decRes.body.data.totalRevenue).toBe('184.00');
    expect(decRes.body.data.netRevenue).toBe('50.00');
    expect(decRes.body.data.refundSummary).toEqual({
      requested: 1,
      approved: 2,
      rejected: 0,
      refundedAmount: '134.00',
    });

    // Valid ISO-8601 timestamp with explicit timezone offset (+07:00) is accepted
    const tzOffsetRes = await api()
      .get(
        `${ANALYTICS_SUMMARY_URL}?from=2026-12-01T00:00:00%2B07:00&to=2026-12-02T00:00:00%2B07:00`,
      )
      .set('Cookie', adminCookie);
    expect(tzOffsetRes.status).toBe(200);
    expect(tzOffsetRes.body.data.refundSummary.approved).toBe(2);

    // Non-ISO strings accepted by JS Date() must be strictly rejected with 400 VALIDATION_ERROR
    for (const invalidValue of [
      'not-a-date',
      '2026/12/01',
      'Dec 1 2026',
      '2026-12-01T10:00:00',
      '2026-02-30',
      '2026-02-30T10:00:00.000Z',
      '2026-99-99',
    ]) {
      const badRes = await api()
        .get(
          `${ANALYTICS_SUMMARY_URL}?from=${encodeURIComponent(invalidValue)}`,
        )
        .set('Cookie', adminCookie);
      expect(badRes.status).toBe(400);
      expect(errorCode(badRes)).toBe('VALIDATION_ERROR');
    }

    // Inverted range (from > to) -> 400 VALIDATION_ERROR
    const inverted = await api()
      .get(
        `${ANALYTICS_SUMMARY_URL}?from=2026-12-10T00:00:00.000Z&to=2026-12-01T00:00:00.000Z`,
      )
      .set('Cookie', adminCookie);
    expect(inverted.status).toBe(400);
    expect(errorCode(inverted)).toBe('VALIDATION_ERROR');
  });

  it('STS-F11-03 enforces 401 UNAUTHORIZED for unauthenticated/invalid tokens and 403 FORBIDDEN_ROLE for Customers', async () => {
    const { admin, customerCookie } = await seedAnalyticsFixture();

    const guestRes = await api().get(ANALYTICS_SUMMARY_URL);
    expect(guestRes.status).toBe(401);
    expect(errorCode(guestRes)).toBe('UNAUTHORIZED');

    const expiredRes = await api()
      .get(ANALYTICS_SUMMARY_URL)
      .set('Cookie', cookieFor(expiredTokenFor(admin)));
    expect(expiredRes.status).toBe(401);

    const wrongSecretRes = await api()
      .get(ANALYTICS_SUMMARY_URL)
      .set('Cookie', cookieFor(wrongSecretTokenFor(admin)));
    expect(wrongSecretRes.status).toBe(401);

    const customerRes = await api()
      .get(ANALYTICS_SUMMARY_URL)
      .set('Cookie', customerCookie);
    expect(customerRes.status).toBe(403);
    expect(errorCode(customerRes)).toBe('FORBIDDEN_ROLE');
  });
});
