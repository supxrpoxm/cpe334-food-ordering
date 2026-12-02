import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrderStatus, Role } from '@prisma/client';
import { api, errorCode } from './support/http';
import { authCookieFor } from './support/auth';
import {
  createOrder,
  createProduct,
  createUser,
  dropTestTriggers,
  getStock,
  prisma,
  resetDatabase,
} from './support/db';

const ORDERS_URL = '/api/orders';
const ADMIN_REFUNDS_URL = '/api/v1/admin/refunds';

type DbRefundRow = {
  id: string;
  order_id: string;
  user_id: string;
  amount: string;
  reason: string;
  status: string;
  resolution_note: string | null;
  restock_items: boolean;
  reviewed_by_id: string | null;
};

async function installInventoryMovementFailureTrigger(
  productId: string,
): Promise<void> {
  await dropTestTriggers();

  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION test_fail_inventory_movement() RETURNS trigger AS $$
    BEGIN
      IF NEW.product_id = '${productId}' THEN
        RAISE EXCEPTION 'simulated inventory movement insert failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER test_fail_inventory_movement_trigger
    BEFORE INSERT ON inventory_movements
    FOR EACH ROW
    EXECUTE FUNCTION test_fail_inventory_movement();
  `);
}

async function getDbRefunds(orderId?: string): Promise<DbRefundRow[]> {
  if (orderId) {
    return prisma.$queryRawUnsafe<DbRefundRow[]>(
      'SELECT id, order_id, user_id, amount::text, reason, status::text, resolution_note, restock_items, reviewed_by_id FROM refund_requests WHERE order_id = $1 ORDER BY created_at DESC',
      orderId,
    );
  }
  return prisma.$queryRawUnsafe<DbRefundRow[]>(
    'SELECT id, order_id, user_id, amount::text, reason, status::text, resolution_note, restock_items, reviewed_by_id FROM refund_requests ORDER BY created_at DESC',
  );
}

beforeEach(async () => {
  await resetDatabase();
});

afterEach(async () => {
  await dropTestTriggers();
});

async function seedRefundFixture() {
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

  const chickenBowl = await createProduct({
    name: 'Grilled Chicken Rice Bowl',
    price: '89.00',
    stockQuantity: 10,
    categoryName: 'Rice Bowls',
  });
  const thaiTea = await createProduct({
    name: 'Thai Iced Tea',
    price: '45.00',
    stockQuantity: 5,
    categoryName: 'Drinks',
  });

  const paidOrder = await createOrder({
    userId: customerA.id,
    status: OrderStatus.PAID,
    items: [
      { productId: chickenBowl.id, quantity: 2 },
    ],
  });

  return {
    customerA,
    customerB,
    admin,
    chickenBowl,
    thaiTea,
    paidOrder,
    cookieA: authCookieFor(customerA),
    cookieB: authCookieFor(customerB),
    adminCookie: authCookieFor(admin),
  };
}

describe('F-10 Post-Payment Refund & Return Workflow (EX-03)', () => {
  it('STS-F10-01 lets owning Customer submit a refund request on a PAID order with server-authoritative amount and exposes it to Customer and Admin', async () => {
    const { customerA, paidOrder, cookieA, adminCookie } =
      await seedRefundFixture();

    const createRes = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Wrong item delivered in package' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data).toMatchObject({
      orderId: paidOrder.id,
      userId: customerA.id,
      amount: '178.00',
      reason: 'Wrong item delivered in package',
      status: 'REQUESTED',
      restockItems: false,
      resolutionNote: null,
    });

    const customerList = await api()
      .get(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA);
    expect(customerList.status).toBe(200);
    expect(customerList.body.data).toHaveLength(1);
    expect(customerList.body.data[0].status).toBe('REQUESTED');

    const adminList = await api()
      .get(`${ADMIN_REFUNDS_URL}?status=REQUESTED`)
      .set('Cookie', adminCookie);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data).toHaveLength(1);
    expect(adminList.body.data[0]).toMatchObject({
      orderId: paidOrder.id,
      customerEmail: 'customer-a@example.com',
      amount: '178.00',
      status: 'REQUESTED',
    });

    const dbRows = await getDbRefunds(paidOrder.id);
    expect(dbRows).toHaveLength(1);
  });

  it('STS-F10-02 rejects ineligible order statuses, client-supplied amounts, invalid reasons, and duplicate active refunds', async () => {
    const { customerA, chickenBowl, paidOrder, cookieA } =
      await seedRefundFixture();

    const pendingOrder = await createOrder({
      userId: customerA.id,
      status: OrderStatus.PENDING,
      items: [{ productId: chickenBowl.id, quantity: 1 }],
    });
    const cancelledOrder = await createOrder({
      userId: customerA.id,
      status: OrderStatus.CANCELLED,
      items: [{ productId: chickenBowl.id, quantity: 1 }],
    });

    const pendingRes = await api()
      .post(`${ORDERS_URL}/${pendingOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Trying to refund unpaid pending order' });
    expect(pendingRes.status).toBe(400);
    expect(errorCode(pendingRes)).toBe('REFUND_NOT_ELIGIBLE');

    const cancelledRes = await api()
      .post(`${ORDERS_URL}/${cancelledOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Trying to refund cancelled order' });
    expect(cancelledRes.status).toBe(400);
    expect(errorCode(cancelledRes)).toBe('REFUND_NOT_ELIGIBLE');

    const forgedAmount = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Forged refund amount attempt', amount: '9999.00' });
    expect(forgedAmount.status).toBe(400);
    expect(errorCode(forgedAmount)).toBe('CLIENT_AMOUNT_NOT_ALLOWED');

    const shortReason = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'no' });
    expect(shortReason.status).toBe(400);
    expect(errorCode(shortReason)).toBe('VALIDATION_ERROR');

    // First valid submission succeeds; duplicate active submission returns 409
    const first = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Order arrived cold and spilled' });
    expect(first.status).toBe(201);

    const dup = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Submitting duplicate refund request' });
    expect(dup.status).toBe(409);
    expect(errorCode(dup)).toBe('REFUND_ALREADY_EXISTS');
  });

  it('STS-F10-03 allows Admin to approve with atomic restock + audit movement or reject without stock mutation', async () => {
    const { customerA, admin, chickenBowl, thaiTea, cookieA, adminCookie } =
      await seedRefundFixture();

    const order1 = await createOrder({
      userId: customerA.id,
      status: OrderStatus.COMPLETED,
      items: [
        { productId: chickenBowl.id, quantity: 2 },
        { productId: thaiTea.id, quantity: 1 },
      ],
    });
    const order2 = await createOrder({
      userId: customerA.id,
      status: OrderStatus.SHIPPED,
      items: [{ productId: chickenBowl.id, quantity: 1 }],
    });

    const req1 = await api()
      .post(`${ORDERS_URL}/${order1.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Unopened items returned by customer' });
    expect(req1.status).toBe(201);
    const refund1Id = req1.body.data.id as string;

    const req2 = await api()
      .post(`${ORDERS_URL}/${order2.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Changed mind after consuming meal' });
    expect(req2.status).toBe(201);
    const refund2Id = req2.body.data.id as string;

    // Approve refund 1 with restockItems = true
    const approveRes = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refund1Id}`)
      .set('Cookie', adminCookie)
      .send({
        decision: 'APPROVE',
        resolutionNote: 'Verified sealed items returned; stock restored.',
        restockItems: true,
      });

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data).toMatchObject({
      id: refund1Id,
      orderId: order1.id,
      status: 'APPROVED',
      restockItems: true,
      stockRestored: true,
      reviewedById: admin.id,
    });
    expect(await getStock(chickenBowl.id)).toBe(12);
    expect(await getStock(thaiTea.id)).toBe(6);

    const movements = await prisma.inventoryMovement.findMany({
      where: { productId: { in: [chickenBowl.id, thaiTea.id] } },
    });
    expect(movements).toHaveLength(2);
    expect(movements.every((m) => m.type === 'ADJUSTMENT')).toBe(true);

    // Reject refund 2
    const rejectRes = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refund2Id}`)
      .set('Cookie', adminCookie)
      .send({
        decision: 'REJECT',
        resolutionNote: 'Items already consumed; outside return policy.',
      });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data).toMatchObject({
      id: refund2Id,
      status: 'REJECTED',
      restockItems: false,
      stockRestored: false,
      reviewedById: admin.id,
    });
    expect(await getStock(chickenBowl.id)).toBe(12);
  });

  it('STS-F10-04 prevents double-approval and duplicate stock restoration on concurrent Admin resolutions', async () => {
    const { chickenBowl, paidOrder, cookieA, adminCookie } =
      await seedRefundFixture();

    const created = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Returned sealed order before opening' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id as string;

    const [r1, r2] = await Promise.all([
      api()
        .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
        .set('Cookie', adminCookie)
        .send({ decision: 'APPROVE', restockItems: true }),
      api()
        .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
        .set('Cookie', adminCookie)
        .send({ decision: 'APPROVE', restockItems: true }),
    ]);

    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([200, 409]);
    const loser = r1.status === 409 ? r1 : r2;
    expect(errorCode(loser)).toBe('REFUND_ALREADY_RESOLVED');

    // Stock restored exactly once (10 + 2 = 12, never 14)
    expect(await getStock(chickenBowl.id)).toBe(12);

    // Subsequent resolution attempt also returns 409
    const lateReject = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
      .set('Cookie', adminCookie)
      .send({ decision: 'REJECT' });
    expect(lateReject.status).toBe(409);
    expect(errorCode(lateReject)).toBe('REFUND_ALREADY_RESOLVED');
  });

  it('STS-F10-05 rolls back RefundRequest approval and stock increment when inventory ledger write fails', async () => {
    const { chickenBowl, paidOrder, cookieA, adminCookie } =
      await seedRefundFixture();

    const created = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Trigger rollback check on restock approval' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id as string;

    await installInventoryMovementFailureTrigger(chickenBowl.id);

    const res = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
      .set('Cookie', adminCookie)
      .send({ decision: 'APPROVE', restockItems: true });

    expect(res.status).toBe(500);
    expect(errorCode(res)).toBe('INTERNAL_ERROR');

    // Both stock and refund status rolled back cleanly
    expect(await getStock(chickenBowl.id)).toBe(10);
    const rows = await getDbRefunds(paidOrder.id);
    expect(rows[0].status).toBe('REQUESTED');
  });

  it('STS-F10-06 enforces 401 UNAUTHORIZED, 403 FORBIDDEN_ROLE, and 403 FORBIDDEN_RESOURCE across refund endpoints', async () => {
    const { paidOrder, cookieA, cookieB, adminCookie } =
      await seedRefundFixture();

    // Guest denied everywhere
    expect(
      (
        await api()
          .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
          .send({ reason: 'Guest refund attempt' })
      ).status,
    ).toBe(401);
    expect(
      (await api().get(`${ORDERS_URL}/${paidOrder.id}/refunds`)).status,
    ).toBe(401);
    expect((await api().get(ADMIN_REFUNDS_URL)).status).toBe(401);

    // Admin forbidden from submitting customer refund
    const adminPost = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', adminCookie)
      .send({ reason: 'Admin impersonating customer' });
    expect(adminPost.status).toBe(403);
    expect(errorCode(adminPost)).toBe('FORBIDDEN_ROLE');

    // Customer B forbidden from submitting or reading Customer A's refunds
    const custBPost = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieB)
      .send({ reason: 'Customer B accessing Customer A order' });
    expect(custBPost.status).toBe(403);
    expect(errorCode(custBPost)).toBe('FORBIDDEN_RESOURCE');
    expect(JSON.stringify(custBPost.body)).not.toContain(paidOrder.id);

    const custBGet = await api()
      .get(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieB);
    expect(custBGet.status).toBe(403);
    expect(errorCode(custBGet)).toBe('FORBIDDEN_RESOURCE');

    // Seed real refund by owner A
    const created = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Owner legitimate refund request' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id as string;

    // Customers forbidden from Admin refund endpoints
    const custAdminList = await api()
      .get(ADMIN_REFUNDS_URL)
      .set('Cookie', cookieA);
    expect(custAdminList.status).toBe(403);
    expect(errorCode(custAdminList)).toBe('FORBIDDEN_ROLE');

    const custAdminApprove = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
      .set('Cookie', cookieA)
      .send({ decision: 'APPROVE' });
    expect(custAdminApprove.status).toBe(403);
    expect(errorCode(custAdminApprove)).toBe('FORBIDDEN_ROLE');
  });
});
