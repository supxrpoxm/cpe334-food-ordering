import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '@prisma/client';
import { api, errorCode } from './support/http';
import {
  authCookieFor,
  cookieFor,
  expiredTokenFor,
  wrongSecretTokenFor,
} from './support/auth';
import {
  createProduct,
  createUser,
  dropTestTriggers,
  getStock,
  prisma,
  resetDatabase,
} from './support/db';

const SUPPLIERS_URL = '/api/v1/admin/suppliers';
const INVENTORY_URL = '/api/v1/admin/inventory';
const ORDERS_URL = '/api/orders';

type DbSupplierRow = {
  id: string;
  name: string;
  contact_email: string | null;
  contact_phone: string | null;
  is_active: boolean;
};

type DbMovementRow = {
  id: string;
  product_id: string;
  supplier_id: string | null;
  type: string;
  quantity_delta: number;
  previous_stock: number;
  new_stock: number;
  reason: string | null;
  performed_by_id: string;
};

async function dropInventoryFailureTrigger(): Promise<void> {
  await prisma
    .$executeRawUnsafe(
      'DROP TRIGGER IF EXISTS test_fail_inventory_movement_trigger ON inventory_movements',
    )
    .catch(() => undefined);
  await prisma
    .$executeRawUnsafe('DROP FUNCTION IF EXISTS test_fail_inventory_movement()')
    .catch(() => undefined);
}

async function installInventoryMovementFailureTrigger(
  productId: string,
): Promise<void> {
  await dropInventoryFailureTrigger();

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

async function getDbSuppliers(): Promise<DbSupplierRow[]> {
  return prisma.$queryRawUnsafe<DbSupplierRow[]>(
    'SELECT id, name, contact_email, contact_phone, is_active FROM suppliers ORDER BY name ASC',
  );
}

async function getDbMovements(productId?: string): Promise<DbMovementRow[]> {
  if (productId) {
    return prisma.$queryRawUnsafe<DbMovementRow[]>(
      'SELECT id, product_id, supplier_id, type::text, quantity_delta, previous_stock, new_stock, reason, performed_by_id FROM inventory_movements WHERE product_id = $1 ORDER BY created_at DESC',
      productId,
    );
  }
  return prisma.$queryRawUnsafe<DbMovementRow[]>(
    'SELECT id, product_id, supplier_id, type::text, quantity_delta, previous_stock, new_stock, reason, performed_by_id FROM inventory_movements ORDER BY created_at DESC',
  );
}

beforeEach(async () => {
  await dropInventoryFailureTrigger();
  await resetDatabase();
});

afterEach(async () => {
  await dropInventoryFailureTrigger();
  await dropTestTriggers();
});

async function seedActorsAndProducts() {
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

  const tofuBowl = await createProduct({
    name: 'Crispy Tofu Rice Bowl',
    price: '75.00',
    stockQuantity: 0,
    categoryName: 'Rice Bowls',
  });
  const chickenBowl = await createProduct({
    name: 'Grilled Chicken Rice Bowl',
    price: '89.00',
    stockQuantity: 5,
    categoryName: 'Rice Bowls',
  });
  const thaiTea = await createProduct({
    name: 'Thai Iced Tea',
    price: '45.00',
    stockQuantity: 12,
    categoryName: 'Drinks',
  });
  const archivedDish = await createProduct({
    name: 'Archived Seasonal Bowl',
    price: '99.00',
    stockQuantity: 1,
    isActive: false,
    categoryName: 'Rice Bowls',
  });

  return {
    admin,
    customer,
    tofuBowl,
    chickenBowl,
    thaiTea,
    archivedDish,
    adminCookie: authCookieFor(admin),
    customerCookie: authCookieFor(customer),
  };
}

describe('F-06 Advanced Inventory & Supplier Management (EX-02)', () => {
  it('STS-F06-01 creates and lists suppliers while rejecting duplicates and invalid inputs', async () => {
    const { adminCookie } = await seedActorsAndProducts();

    const created = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({
        name: 'Bangkok Fresh Produce',
        contactEmail: 'supply@bkkfresh.example.com',
        contactPhone: '02-555-0100',
      });

    expect(created.status).toBe(201);
    expect(created.body.success).toBe(true);
    expect(created.body.data).toMatchObject({
      name: 'Bangkok Fresh Produce',
      contactEmail: 'supply@bkkfresh.example.com',
      contactPhone: '02-555-0100',
      isActive: true,
      restockCount: 0,
    });
    expect(typeof created.body.data.id).toBe('string');

    // Case-insensitive duplicate name rejected by DB unique constraint
    const dup = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({ name: 'bangkok fresh produce' });
    expect(dup.status).toBe(409);
    expect(errorCode(dup)).toBe('DUPLICATE_SUPPLIER');

    // Concurrent case-insensitive race ("Acme" vs "acme"): single winner 201, loser 409
    const [raceA, raceB] = await Promise.all([
      api()
        .post(SUPPLIERS_URL)
        .set('Cookie', adminCookie)
        .send({ name: 'Acme Kitchen Supply' }),
      api()
        .post(SUPPLIERS_URL)
        .set('Cookie', adminCookie)
        .send({ name: 'acme kitchen supply' }),
    ]);
    expect([raceA.status, raceB.status].sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
    const raceLoser = raceA.status === 409 ? raceA : raceB;
    expect(errorCode(raceLoser)).toBe('DUPLICATE_SUPPLIER');

    // Invalid blank name & malformed email rejected
    const blankName = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({ name: '   ' });
    expect(blankName.status).toBe(400);
    expect(errorCode(blankName)).toBe('VALIDATION_ERROR');

    const badEmail = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({ name: 'Thai Spice Co', contactEmail: 'not-an-email' });
    expect(badEmail.status).toBe(400);
    expect(errorCode(badEmail)).toBe('VALIDATION_ERROR');

    // List suppliers (Bangkok Fresh Produce + 1 Acme winner)
    const list = await api().get(SUPPLIERS_URL).set('Cookie', adminCookie);
    expect(list.status).toBe(200);
    expect(list.body.success).toBe(true);
    expect(list.body.data).toHaveLength(2);
    expect(
      (list.body.data as { name: string }[]).map((s) => s.name.toLowerCase()),
    ).toEqual(['acme kitchen supply', 'bangkok fresh produce']);

    const dbRows = await getDbSuppliers();
    expect(dbRows).toHaveLength(2);
  });

  it('STS-F06-02 atomically restocks an out-of-stock product, records audit ledger, and enables customer ordering', async () => {
    const { admin, adminCookie, customerCookie, tofuBowl } =
      await seedActorsAndProducts();

    const supplierRes = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({
        name: 'Tofu Direct Supply',
        contactEmail: 'orders@tofudirect.example.com',
      });
    expect(supplierRes.status).toBe(201);
    const supplierId = supplierRes.body.data.id as string;

    const restockRes = await api()
      .post(`${INVENTORY_URL}/restock`)
      .set('Cookie', adminCookie)
      .send({
        productId: tofuBowl.id,
        supplierId,
        quantity: 10,
        reason: 'Morning kitchen replenishment batch #1',
      });

    expect(restockRes.status).toBe(201);
    expect(restockRes.body.success).toBe(true);
    expect(restockRes.body.data).toMatchObject({
      productId: tofuBowl.id,
      productName: 'Crispy Tofu Rice Bowl',
      supplierId,
      supplierName: 'Tofu Direct Supply',
      type: 'RESTOCK',
      quantityDelta: 10,
      previousStock: 0,
      newStock: 10,
      reason: 'Morning kitchen replenishment batch #1',
      performedById: admin.id,
    });

    expect(await getStock(tofuBowl.id)).toBe(10);

    const movementsRes = await api()
      .get(`${INVENTORY_URL}/movements?productId=${tofuBowl.id}`)
      .set('Cookie', adminCookie);
    expect(movementsRes.status).toBe(200);
    expect(movementsRes.body.data).toHaveLength(1);
    expect(movementsRes.body.data[0]).toMatchObject({
      productId: tofuBowl.id,
      supplierId,
      quantityDelta: 10,
      previousStock: 0,
      newStock: 10,
      performedByName: 'Store Admin',
    });

    // Cross-feature continuity: previously out-of-stock product can now be ordered by Customer
    const orderRes = await api()
      .post(ORDERS_URL)
      .set('Cookie', customerCookie)
      .send({ items: [{ productId: tofuBowl.id, quantity: 2 }] });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.totalAmount).toBe('150.00');
    expect(await getStock(tofuBowl.id)).toBe(8);
  });

  it('STS-F06-03 rejects invalid quantities and unknown product or supplier IDs without DB mutations', async () => {
    const { adminCookie, chickenBowl } = await seedActorsAndProducts();

    for (const badQty of [0, -3, 1.5, '5']) {
      const res = await api()
        .post(`${INVENTORY_URL}/restock`)
        .set('Cookie', adminCookie)
        .send({ productId: chickenBowl.id, quantity: badQty });
      expect(res.status).toBe(400);
      expect(errorCode(res)).toBe('VALIDATION_ERROR');
    }

    const unknownProduct = await api()
      .post(`${INVENTORY_URL}/restock`)
      .set('Cookie', adminCookie)
      .send({
        productId: '00000000-0000-4000-8000-000000000000',
        quantity: 5,
      });
    expect(unknownProduct.status).toBe(404);
    expect(errorCode(unknownProduct)).toBe('PRODUCT_NOT_FOUND');

    const unknownSupplier = await api()
      .post(`${INVENTORY_URL}/restock`)
      .set('Cookie', adminCookie)
      .send({
        productId: chickenBowl.id,
        supplierId: '00000000-0000-4000-8000-000000000000',
        quantity: 5,
      });
    expect(unknownSupplier.status).toBe(404);
    expect(errorCode(unknownSupplier)).toBe('SUPPLIER_NOT_FOUND');

    expect(await getStock(chickenBowl.id)).toBe(5);
    expect(await getDbMovements(chickenBowl.id)).toHaveLength(0);
  });

  it('STS-F06-04 returns active low-stock products sorted ascending and rejects invalid thresholds', async () => {
    const { adminCookie } = await seedActorsAndProducts();

    const lowStock = await api()
      .get(`${INVENTORY_URL}/low-stock?threshold=5`)
      .set('Cookie', adminCookie);

    expect(lowStock.status).toBe(200);
    expect(lowStock.body.success).toBe(true);
    expect(lowStock.body.meta).toEqual({ threshold: 5, count: 2 });
    expect(
      (lowStock.body.data as { name: string; stockQuantity: number }[]).map(
        (p) => ({ name: p.name, stockQuantity: p.stockQuantity }),
      ),
    ).toEqual([
      { name: 'Crispy Tofu Rice Bowl', stockQuantity: 0 },
      { name: 'Grilled Chicken Rice Bowl', stockQuantity: 5 },
    ]);

    const invalidThreshold = await api()
      .get(`${INVENTORY_URL}/low-stock?threshold=-1`)
      .set('Cookie', adminCookie);
    expect(invalidThreshold.status).toBe(400);
    expect(errorCode(invalidThreshold)).toBe('VALIDATION_ERROR');
  });

  it('STS-F06-05 rolls back stock on ledger failure and preserves exact totals under concurrent restocks', async () => {
    const { adminCookie, chickenBowl } = await seedActorsAndProducts();

    // (a) Concurrent restocks preserve exact cumulative total (5 + 4 + 6 = 15)
    const [r1, r2] = await Promise.all([
      api()
        .post(`${INVENTORY_URL}/restock`)
        .set('Cookie', adminCookie)
        .send({ productId: chickenBowl.id, quantity: 4, reason: 'Batch A' }),
      api()
        .post(`${INVENTORY_URL}/restock`)
        .set('Cookie', adminCookie)
        .send({ productId: chickenBowl.id, quantity: 6, reason: 'Batch B' }),
    ]);

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(await getStock(chickenBowl.id)).toBe(15);
    expect(await getDbMovements(chickenBowl.id)).toHaveLength(2);

    // (b) Rollback on movement insert trigger failure
    await installInventoryMovementFailureTrigger(chickenBowl.id);

    const failedRestock = await api()
      .post(`${INVENTORY_URL}/restock`)
      .set('Cookie', adminCookie)
      .send({ productId: chickenBowl.id, quantity: 10, reason: 'Should rollback' });

    expect(failedRestock.status).toBe(500);
    expect(errorCode(failedRestock)).toBe('INTERNAL_ERROR');
    expect(await getStock(chickenBowl.id)).toBe(15);
    expect(await getDbMovements(chickenBowl.id)).toHaveLength(2);
  });

  it('STS-F06-06 enforces 401 for unauthenticated/invalid tokens and 403 FORBIDDEN_ROLE for Customers across all admin inventory routes', async () => {
    const { admin, customerCookie, chickenBowl } = await seedActorsAndProducts();

    const endpoints: Array<() => ReturnType<ReturnType<typeof api>['get']>> = [
      () => api().get(SUPPLIERS_URL),
      () => api().post(SUPPLIERS_URL).send({ name: 'Unauthorized Supplier' }),
      () => api().get(`${INVENTORY_URL}/low-stock`),
      () => api().get(`${INVENTORY_URL}/movements`),
      () =>
        api()
          .post(`${INVENTORY_URL}/restock`)
          .send({ productId: chickenBowl.id, quantity: 5 }),
    ];

    for (const makeReq of endpoints) {
      const guestRes = await makeReq();
      expect(guestRes.status).toBe(401);
      expect(errorCode(guestRes)).toBe('UNAUTHORIZED');

      const expiredRes = await makeReq().set(
        'Cookie',
        cookieFor(expiredTokenFor(admin)),
      );
      expect(expiredRes.status).toBe(401);

      const wrongSecretRes = await makeReq().set(
        'Cookie',
        cookieFor(wrongSecretTokenFor(admin)),
      );
      expect(wrongSecretRes.status).toBe(401);

      const customerRes = await makeReq().set('Cookie', customerCookie);
      expect(customerRes.status).toBe(403);
      expect(errorCode(customerRes)).toBe('FORBIDDEN_ROLE');
    }

    expect(await getStock(chickenBowl.id)).toBe(5);
  });
});
