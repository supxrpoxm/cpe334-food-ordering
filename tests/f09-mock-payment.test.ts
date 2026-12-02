import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrderStatus, Role } from '@prisma/client';
import { api, errorCode, expectNoOrderData } from './support/http';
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
  getStock,
  installOrderStatusHistoryFailureTrigger,
  prisma,
  resetDatabase,
} from './support/db';

const ORDERS_URL = '/api/orders';
const ADMIN_ORDERS_URL = '/api/v1/admin/orders';

type DbPaymentRow = {
  id: string;
  order_id: string;
  user_id: string;
  method: string;
  status: string;
  amount: string;
  provider_ref: string;
  idempotency_key: string | null;
  failure_reason: string | null;
};

beforeEach(async () => {
  await resetDatabase();
});

afterEach(async () => {
  await dropTestTriggers();
});

async function seedActorsAndPendingOrder(options?: {
  price?: string;
  quantity?: number;
  stockQuantity?: number;
}) {
  const customerA = await createUser({
    email: 'customer-a@example.com',
    name: 'Customer A',
    role: Role.CUSTOMER,
  });
  const customerB = await createUser({
    email: 'customer-b@example.com',
    name: 'Customer B',
    role: Role.CUSTOMER,
  });
  const admin = await createUser({
    email: 'admin@example.com',
    name: 'Store Admin',
    role: Role.ADMIN,
  });

  const product = await createProduct({
    name: 'Grilled Chicken Rice Bowl',
    price: options?.price ?? '89.00',
    stockQuantity: options?.stockQuantity ?? 10,
    categoryName: 'Rice Bowls',
  });

  const cookieA = authCookieFor(customerA);
  const cookieB = authCookieFor(customerB);
  const adminCookie = authCookieFor(admin);

  const quantity = options?.quantity ?? 2;
  const createdOrderRes = await api()
    .post(ORDERS_URL)
    .set('Cookie', cookieA)
    .send({ items: [{ productId: product.id, quantity }] });

  expect(createdOrderRes.status).toBe(201);
  const orderId = createdOrderRes.body.data.id as string;

  return {
    customerA,
    customerB,
    admin,
    product,
    orderId,
    cookieA,
    cookieB,
    adminCookie,
  };
}

async function getDbPayments(orderId: string): Promise<DbPaymentRow[]> {
  return prisma.$queryRaw<DbPaymentRow[]>`
    SELECT id, order_id, user_id, method::text AS method, status::text AS status,
           amount::text AS amount, provider_ref, idempotency_key, failure_reason
    FROM payments
    WHERE order_id = ${orderId}
    ORDER BY created_at ASC
  `;
}

describe('F-09 Mock Payment Gateway Integration (EX-01)', () => {
  it('STS-F09-01 settles an approved mock payment atomically, updates Order.status to PAID, and records Payment + OrderStatusHistory', async () => {
    const { customerA, orderId, cookieA } = await seedActorsAndPendingOrder();

    const payRes = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({
        method: 'MOCK_PROMPTPAY',
        scenario: 'APPROVE',
      });

    expect(payRes.status).toBe(200);
    expect(payRes.body.success).toBe(true);
    expect(payRes.body.data).toMatchObject({
      orderId,
      method: 'MOCK_PROMPTPAY',
      amount: '178.00',
      paymentStatus: 'SUCCEEDED',
      orderStatus: OrderStatus.PAID,
    });
    expect(typeof payRes.body.data.paymentId).toBe('string');
    expect(payRes.body.data.providerRef).toMatch(/^MOCK-PAY-/);

    const orderInDb = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(orderInDb.status).toBe(OrderStatus.PAID);

    const dbPayments = await getDbPayments(orderId);
    expect(dbPayments).toHaveLength(1);
    expect(dbPayments[0]).toMatchObject({
      order_id: orderId,
      user_id: customerA.id,
      method: 'MOCK_PROMPTPAY',
      status: 'SUCCEEDED',
      amount: '178.00',
      provider_ref: payRes.body.data.providerRef,
    });

    const history = await prisma.orderStatusHistory.findMany({
      where: { orderId },
    });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      orderId,
      previousStatus: OrderStatus.PENDING,
      newStatus: OrderStatus.PAID,
      changedById: customerA.id,
    });
  });

  it('STS-F09-02 records a FAILED payment on DECLINE with 402 PAYMENT_DECLINED, preserves PENDING order and stock, and allows retry to succeed', async () => {
    const { product, orderId, cookieA } = await seedActorsAndPendingOrder({
      stockQuantity: 10,
      quantity: 2,
    });
    const stockBefore = await getStock(product.id);
    expect(stockBefore).toBe(8);

    const declinedRes = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({
        method: 'MOCK_CARD',
        scenario: 'DECLINE',
      });

    expect(declinedRes.status).toBe(402);
    expect(declinedRes.body.success).toBe(false);
    expect(errorCode(declinedRes)).toBe('PAYMENT_DECLINED');
    expect(declinedRes.body.error.details).toMatchObject({
      paymentStatus: 'FAILED',
      orderStatus: OrderStatus.PENDING,
    });
    expect(declinedRes.body.error.details.providerRef).toMatch(/^MOCK-PAY-/);

    const pendingOrder = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(pendingOrder.status).toBe(OrderStatus.PENDING);
    expect(await getStock(product.id)).toBe(8);
    expect(await prisma.orderStatusHistory.count({ where: { orderId } })).toBe(0);

    const retryRes = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({
        method: 'MOCK_CARD',
        scenario: 'APPROVE',
      });

    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.orderStatus).toBe(OrderStatus.PAID);

    const dbPayments = await getDbPayments(orderId);
    expect(dbPayments).toHaveLength(2);
    expect(dbPayments.map((p) => p.status)).toEqual(['FAILED', 'SUCCEEDED']);
    expect(dbPayments[0].failure_reason).toBeTruthy();
  });

  it('STS-F09-03 rejects client-supplied amounts, invalid method/scenario, and unknown orders without mutating DB', async () => {
    const { orderId, cookieA } = await seedActorsAndPendingOrder();

    const forgedAmount = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_CARD', amount: '0.01' });
    expect(forgedAmount.status).toBe(400);
    expect(errorCode(forgedAmount)).toBe('CLIENT_AMOUNT_NOT_ALLOWED');

    const forgedTotal = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_CARD', totalAmount: '0.01' });
    expect(forgedTotal.status).toBe(400);
    expect(errorCode(forgedTotal)).toBe('CLIENT_AMOUNT_NOT_ALLOWED');

    const forgedStatus = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_CARD', status: 'PAID' });
    expect(forgedStatus.status).toBe(400);
    expect(errorCode(forgedStatus)).toBe('VALIDATION_ERROR');

    const invalidMethod = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'CRYPTO' });
    expect(invalidMethod.status).toBe(400);
    expect(errorCode(invalidMethod)).toBe('VALIDATION_ERROR');

    const invalidScenario = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_CARD', scenario: 'MAYBE' });
    expect(invalidScenario.status).toBe(400);
    expect(errorCode(invalidScenario)).toBe('VALIDATION_ERROR');

    const unknownOrder = await api()
      .post(`${ORDERS_URL}/00000000-0000-4000-8000-000000000000/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_CARD' });
    expect(unknownOrder.status).toBe(404);
    expect(errorCode(unknownOrder)).toBe('ORDER_NOT_FOUND');

    const invalidUuid = await api()
      .post(`${ORDERS_URL}/not-a-uuid/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_CARD' });
    expect(invalidUuid.status).toBe(404);
    expect(errorCode(invalidUuid)).toBe('ORDER_NOT_FOUND');

    const orderInDb = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(orderInDb.status).toBe(OrderStatus.PENDING);
    expect(await getDbPayments(orderId)).toHaveLength(0);
  });

  it('STS-F09-04 rejects already-PAID orders with 409 PAYMENT_ALREADY_PROCESSED and other non-PENDING orders with 400 INVALID_STATUS_TRANSITION', async () => {
    const { customerA, product, cookieA } = await seedActorsAndPendingOrder();

    const paidOrder = await createOrder({
      userId: customerA.id,
      status: OrderStatus.PAID,
      items: [{ productId: product.id, quantity: 1 }],
    });

    const paidRes = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_CARD' });
    expect(paidRes.status).toBe(409);
    expect(errorCode(paidRes)).toBe('PAYMENT_ALREADY_PROCESSED');
    expect(await getDbPayments(paidOrder.id)).toHaveLength(0);

    const nonPendingStatuses: OrderStatus[] = [
      OrderStatus.CANCELLED,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.SHIPPED,
      OrderStatus.COMPLETED,
    ];

    for (const status of nonPendingStatuses) {
      const order = await createOrder({
        userId: customerA.id,
        status,
        items: [{ productId: product.id, quantity: 1 }],
      });

      const res = await api()
        .post(`${ORDERS_URL}/${order.id}/pay`)
        .set('Cookie', cookieA)
        .send({ method: 'MOCK_PROMPTPAY' });

      expect(res.status).toBe(400);
      expect(errorCode(res)).toBe('INVALID_STATUS_TRANSITION');
      expect(await getDbPayments(order.id)).toHaveLength(0);
      expect(await prisma.orderStatusHistory.count({ where: { orderId: order.id } })).toBe(0);
    }
  });

  it('STS-F09-05 enforces idempotencyKey replay safety and single-winner concurrency for double-pay and pay-vs-cancel races', async () => {
    // (a) Idempotent replay with same idempotencyKey
    const scenarioA = await seedActorsAndPendingOrder();
    const idemKey = 'idem-order-pay-001';

    const firstPay = await api()
      .post(`${ORDERS_URL}/${scenarioA.orderId}/pay`)
      .set('Cookie', scenarioA.cookieA)
      .send({
        method: 'MOCK_PROMPTPAY',
        scenario: 'APPROVE',
        idempotencyKey: idemKey,
      });
    const replayPay = await api()
      .post(`${ORDERS_URL}/${scenarioA.orderId}/pay`)
      .set('Cookie', scenarioA.cookieA)
      .send({
        method: 'MOCK_PROMPTPAY',
        scenario: 'APPROVE',
        idempotencyKey: idemKey,
      });

    expect(firstPay.status).toBe(200);
    expect(replayPay.status).toBe(200);
    expect(replayPay.body.data.paymentId).toBe(firstPay.body.data.paymentId);
    expect(replayPay.body.data.providerRef).toBe(firstPay.body.data.providerRef);
    expect(await getDbPayments(scenarioA.orderId)).toHaveLength(1);
    expect(
      await prisma.orderStatusHistory.count({ where: { orderId: scenarioA.orderId } }),
    ).toBe(1);

    // (b) Concurrent double-pay without idempotencyKey
    await resetDatabase();
    const scenarioB = await seedActorsAndPendingOrder();

    const [pay1, pay2] = await Promise.all([
      api()
        .post(`${ORDERS_URL}/${scenarioB.orderId}/pay`)
        .set('Cookie', scenarioB.cookieA)
        .send({ method: 'MOCK_CARD', scenario: 'APPROVE' }),
      api()
        .post(`${ORDERS_URL}/${scenarioB.orderId}/pay`)
        .set('Cookie', scenarioB.cookieA)
        .send({ method: 'MOCK_CARD', scenario: 'APPROVE' }),
    ]);

    const doublePayStatuses = [pay1.status, pay2.status].sort((a, b) => a - b);
    expect(doublePayStatuses).toEqual([200, 409]);
    const payLoser = pay1.status === 409 ? pay1 : pay2;
    expect(errorCode(payLoser)).toBe('PAYMENT_ALREADY_PROCESSED');
    expect(await getDbPayments(scenarioB.orderId)).toHaveLength(1);
    expect(
      await prisma.orderStatusHistory.count({ where: { orderId: scenarioB.orderId } }),
    ).toBe(1);

    // (c) Concurrent pay vs cancel race
    await resetDatabase();
    const scenarioC = await seedActorsAndPendingOrder({
      stockQuantity: 10,
      quantity: 3,
    });
    expect(await getStock(scenarioC.product.id)).toBe(7);

    const [payAttempt, cancelAttempt] = await Promise.all([
      api()
        .post(`${ORDERS_URL}/${scenarioC.orderId}/pay`)
        .set('Cookie', scenarioC.cookieA)
        .send({ method: 'MOCK_CARD', scenario: 'APPROVE' }),
      api()
        .patch(`${ORDERS_URL}/${scenarioC.orderId}/cancel`)
        .set('Cookie', scenarioC.cookieA),
    ]);

    const raceStatuses = [payAttempt.status, cancelAttempt.status].sort(
      (a, b) => a - b,
    );
    expect(raceStatuses).toEqual([200, 400]);

    const finalOrder = await prisma.order.findUniqueOrThrow({
      where: { id: scenarioC.orderId },
    });
    const finalStock = await getStock(scenarioC.product.id);
    const finalPayments = await getDbPayments(scenarioC.orderId);
    const finalHistoryCount = await prisma.orderStatusHistory.count({
      where: { orderId: scenarioC.orderId },
    });

    expect(finalHistoryCount).toBe(1);
    if (finalOrder.status === OrderStatus.PAID) {
      expect(finalStock).toBe(7);
      expect(finalPayments).toHaveLength(1);
      expect(finalPayments[0].status).toBe('SUCCEEDED');
    } else {
      expect(finalOrder.status).toBe(OrderStatus.CANCELLED);
      expect(finalStock).toBe(10);
      expect(finalPayments).toHaveLength(0);
    }
  });

  it('STS-F09-06 exposes payment history to owner and Admin, blocks customer self-cancel after PAID, and allows Admin PAID -> SHIPPED -> COMPLETED', async () => {
    const { orderId, cookieA, adminCookie } = await seedActorsAndPendingOrder();

    const payRes = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_PROMPTPAY', scenario: 'APPROVE' });
    expect(payRes.status).toBe(200);

    const customerHistory = await api()
      .get(`${ORDERS_URL}/${orderId}/payments`)
      .set('Cookie', cookieA);
    expect(customerHistory.status).toBe(200);
    expect(customerHistory.body.success).toBe(true);
    expect(customerHistory.body.data).toHaveLength(1);
    expect(customerHistory.body.data[0]).toMatchObject({
      orderId,
      method: 'MOCK_PROMPTPAY',
      amount: '178.00',
      status: 'SUCCEEDED',
      providerRef: payRes.body.data.providerRef,
    });

    const adminHistory = await api()
      .get(`${ORDERS_URL}/${orderId}/payments`)
      .set('Cookie', adminCookie);
    expect(adminHistory.status).toBe(200);
    expect(adminHistory.body.data).toHaveLength(1);

    const cancelAfterPaid = await api()
      .patch(`${ORDERS_URL}/${orderId}/cancel`)
      .set('Cookie', cookieA);
    expect(cancelAfterPaid.status).toBe(400);
    expect(errorCode(cancelAfterPaid)).toBe('INVALID_STATUS_TRANSITION');

    const shippedRes = await api()
      .patch(`${ADMIN_ORDERS_URL}/${orderId}/status`)
      .set('Cookie', adminCookie)
      .send({ status: OrderStatus.SHIPPED });
    expect(shippedRes.status).toBe(200);
    expect(shippedRes.body.data.currentStatus).toBe(OrderStatus.SHIPPED);

    const completedRes = await api()
      .patch(`${ADMIN_ORDERS_URL}/${orderId}/status`)
      .set('Cookie', adminCookie)
      .send({ status: OrderStatus.COMPLETED });
    expect(completedRes.status).toBe(200);
    expect(completedRes.body.data.currentStatus).toBe(OrderStatus.COMPLETED);
  });

  it('STS-F09-07 enforces 401 for unauthenticated/invalid tokens, 403 FORBIDDEN_ROLE for Admin paying, and 403 FORBIDDEN_RESOURCE for Customer B', async () => {
    const { customerA, orderId, cookieB, adminCookie } =
      await seedActorsAndPendingOrder();

    // Unauthenticated & invalid tokens
    const guestPay = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .send({ method: 'MOCK_CARD' });
    expect(guestPay.status).toBe(401);
    expect(errorCode(guestPay)).toBe('UNAUTHORIZED');

    const guestHistory = await api().get(`${ORDERS_URL}/${orderId}/payments`);
    expect(guestHistory.status).toBe(401);
    expect(errorCode(guestHistory)).toBe('UNAUTHORIZED');

    const expiredPay = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieFor(expiredTokenFor(customerA)))
      .send({ method: 'MOCK_CARD' });
    expect(expiredPay.status).toBe(401);

    const wrongSecretPay = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieFor(wrongSecretTokenFor(customerA)))
      .send({ method: 'MOCK_CARD' });
    expect(wrongSecretPay.status).toBe(401);

    // Admin forbidden from paying on behalf of customer
    const adminPay = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', adminCookie)
      .send({ method: 'MOCK_CARD' });
    expect(adminPay.status).toBe(403);
    expect(errorCode(adminPay)).toBe('FORBIDDEN_ROLE');

    // Customer B forbidden from paying or viewing Customer A's payments
    const customerBPay = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieB)
      .send({ method: 'MOCK_CARD' });
    expect(customerBPay.status).toBe(403);
    expect(errorCode(customerBPay)).toBe('FORBIDDEN_RESOURCE');
    expectNoOrderData(customerBPay);

    const customerBHistory = await api()
      .get(`${ORDERS_URL}/${orderId}/payments`)
      .set('Cookie', cookieB);
    expect(customerBHistory.status).toBe(403);
    expect(errorCode(customerBHistory)).toBe('FORBIDDEN_RESOURCE');
    expectNoOrderData(customerBHistory);

    const orderInDb = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(orderInDb.status).toBe(OrderStatus.PENDING);
    expect(await getDbPayments(orderId)).toHaveLength(0);
  });

  it('STS-F09-08 rolls back Order.status and Payment completely on DB failure during settlement', async () => {
    const { orderId, cookieA } = await seedActorsAndPendingOrder();
    await installOrderStatusHistoryFailureTrigger(orderId);

    const payRes = await api()
      .post(`${ORDERS_URL}/${orderId}/pay`)
      .set('Cookie', cookieA)
      .send({ method: 'MOCK_CARD', scenario: 'APPROVE' });

    expect(payRes.status).toBe(500);
    expect(errorCode(payRes)).toBe('INTERNAL_ERROR');

    const orderInDb = await prisma.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(orderInDb.status).toBe(OrderStatus.PENDING);
    expect(await getDbPayments(orderId)).toHaveLength(0);
    expect(await prisma.orderStatusHistory.count({ where: { orderId } })).toBe(0);
  });
});
