import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrderStatus, Role } from '@prisma/client';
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
  installOrderItemFailureTrigger,
  prisma,
  resetDatabase,
  setProductPrice,
} from './support/db';

const CART_URL = '/api/cart';
const CART_V1_URL = '/api/v1/cart';

type DbCartRow = {
  id: string;
  user_id: string;
  product_id: string;
  quantity: number;
};

beforeEach(async () => {
  await resetDatabase();
});

afterEach(async () => {
  await dropTestTriggers();
});

async function seedCustomerAndProducts() {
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

  return {
    customerA,
    customerB,
    admin,
    chickenBowl,
    thaiTea,
    cookieA: authCookieFor(customerA),
    cookieB: authCookieFor(customerB),
    adminCookie: authCookieFor(admin),
  };
}

async function getDbCartRows(userId: string): Promise<DbCartRow[]> {
  return prisma.$queryRaw<DbCartRow[]>`
    SELECT id, user_id, product_id, quantity
    FROM cart_items
    WHERE user_id = ${userId}
    ORDER BY product_id ASC
  `;
}

describe('F-07 Persistent Shopping Cart Management & Checkout', () => {
  it('STS-F07-01 adds/increments cart items, persists in DB, and serves server-computed totals via /api/cart and /api/v1/cart', async () => {
    const { customerA, chickenBowl, cookieA } = await seedCustomerAndProducts();

    const firstAdd = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: chickenBowl.id, quantity: 2 });

    expect([200, 201]).toContain(firstAdd.status);
    expect(firstAdd.body.success).toBe(true);
    expect(firstAdd.body.data).toMatchObject({
      itemCount: 2,
      totalAmount: '178.00',
    });

    const secondAdd = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: chickenBowl.id, quantity: 1 });

    expect([200, 201]).toContain(secondAdd.status);
    expect(secondAdd.body.data).toMatchObject({
      itemCount: 3,
      totalAmount: '267.00',
    });

    const persistedGet = await api().get(CART_URL).set('Cookie', cookieA);
    expect(persistedGet.status).toBe(200);
    expect(persistedGet.body.data).toMatchObject({
      itemCount: 3,
      totalAmount: '267.00',
    });
    expect(persistedGet.body.data.items).toHaveLength(1);
    expect(persistedGet.body.data.items[0]).toMatchObject({
      productId: chickenBowl.id,
      name: chickenBowl.name,
      unitPrice: '89.00',
      stockQuantity: 10,
      quantity: 3,
      lineTotal: '267.00',
      inStock: true,
    });

    const versionedGet = await api().get(CART_V1_URL).set('Cookie', cookieA);
    expect(versionedGet.status).toBe(200);
    expect(versionedGet.body.data.totalAmount).toBe('267.00');

    const dbRows = await getDbCartRows(customerA.id);
    expect(dbRows).toHaveLength(1);
    expect(dbRows[0]).toMatchObject({
      user_id: customerA.id,
      product_id: chickenBowl.id,
      quantity: 3,
    });
  });

  it('STS-F07-02 updates item quantity, removes a single item, handles missing cart items, and clears cart', async () => {
    const { customerA, chickenBowl, thaiTea, cookieA } =
      await seedCustomerAndProducts();

    const addOne = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: chickenBowl.id, quantity: 1 });
    expect([200, 201]).toContain(addOne.status);

    const addTwo = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: thaiTea.id, quantity: 2 });
    expect([200, 201]).toContain(addTwo.status);

    const patchRes = await api()
      .patch(`${CART_URL}/items/${chickenBowl.id}`)
      .set('Cookie', cookieA)
      .send({ quantity: 4 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data).toMatchObject({
      itemCount: 6,
      totalAmount: '446.00',
    });

    const deleteItemRes = await api()
      .delete(`${CART_URL}/items/${thaiTea.id}`)
      .set('Cookie', cookieA);
    expect(deleteItemRes.status).toBe(200);
    expect(deleteItemRes.body.data).toMatchObject({
      itemCount: 4,
      totalAmount: '356.00',
    });
    expect(deleteItemRes.body.data.items).toHaveLength(1);

    const missingPatch = await api()
      .patch(`${CART_URL}/items/${thaiTea.id}`)
      .set('Cookie', cookieA)
      .send({ quantity: 1 });
    expect(missingPatch.status).toBe(404);
    expect(errorCode(missingPatch)).toBe('CART_ITEM_NOT_FOUND');

    const missingDelete = await api()
      .delete(`${CART_URL}/items/${thaiTea.id}`)
      .set('Cookie', cookieA);
    expect(missingDelete.status).toBe(404);
    expect(errorCode(missingDelete)).toBe('CART_ITEM_NOT_FOUND');

    const clearRes = await api().delete(CART_URL).set('Cookie', cookieA);
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.data).toEqual({
      items: [],
      itemCount: 0,
      totalAmount: '0.00',
    });

    const dbRows = await getDbCartRows(customerA.id);
    expect(dbRows).toHaveLength(0);
  });

  it('STS-F07-03 rejects invalid quantities, over-stock, inactive/unknown products, and client-supplied prices without mutating cart', async () => {
    const { customerA, thaiTea, cookieA } = await seedCustomerAndProducts();
    const outOfStock = await createProduct({
      name: 'Crispy Tofu Rice Bowl',
      price: '75.00',
      stockQuantity: 0,
      categoryName: 'Rice Bowls',
    });
    const inactiveProduct = await createProduct({
      name: 'Archived Dish',
      price: '99.00',
      stockQuantity: 10,
      isActive: false,
      categoryName: 'Rice Bowls',
    });

    for (const badQuantity of [0, -1, 1.5, '2', null]) {
      const res = await api()
        .post(`${CART_URL}/items`)
        .set('Cookie', cookieA)
        .send({ productId: thaiTea.id, quantity: badQuantity });
      expect(res.status).toBe(400);
      expect(errorCode(res)).toBe('VALIDATION_ERROR');
    }

    const overStock = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: thaiTea.id, quantity: 6 });
    expect(overStock.status).toBe(409);
    expect(errorCode(overStock)).toBe('INSUFFICIENT_STOCK');

    const zeroStockAdd = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: outOfStock.id, quantity: 1 });
    expect(zeroStockAdd.status).toBe(409);
    expect(errorCode(zeroStockAdd)).toBe('INSUFFICIENT_STOCK');

    const inactiveAdd = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: inactiveProduct.id, quantity: 1 });
    expect(inactiveAdd.status).toBe(404);
    expect(errorCode(inactiveAdd)).toBe('PRODUCT_NOT_FOUND');

    const unknownUuid = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({
        productId: '00000000-0000-4000-8000-000000000000',
        quantity: 1,
      });
    expect(unknownUuid.status).toBe(404);
    expect(errorCode(unknownUuid)).toBe('PRODUCT_NOT_FOUND');

    const invalidUuid = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: 'not-a-uuid', quantity: 1 });
    expect(invalidUuid.status).toBe(404);
    expect(errorCode(invalidUuid)).toBe('PRODUCT_NOT_FOUND');

    const forgedPrice = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: thaiTea.id, quantity: 1, unitPrice: '0.01' });
    expect(forgedPrice.status).toBe(400);
    expect(errorCode(forgedPrice)).toBe('CLIENT_PRICE_NOT_ALLOWED');

    const forgedCheckoutPrice = await api()
      .post(`${CART_URL}/checkout`)
      .set('Cookie', cookieA)
      .send({ totalAmount: '0.01' });
    expect(forgedCheckoutPrice.status).toBe(400);
    expect(errorCode(forgedCheckoutPrice)).toBe('CLIENT_PRICE_NOT_ALLOWED');

    const forgedCheckoutStatus = await api()
      .post(`${CART_URL}/checkout`)
      .set('Cookie', cookieA)
      .send({ status: 'PAID' });
    expect(forgedCheckoutStatus.status).toBe(400);
    expect(errorCode(forgedCheckoutStatus)).toBe('VALIDATION_ERROR');

    // Add valid qty 3 then ensure cumulative qty 3 + 3 = 6 > 5 is rejected
    const validAdd = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: thaiTea.id, quantity: 3 });
    expect([200, 201]).toContain(validAdd.status);

    const cumulativeOverStock = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: thaiTea.id, quantity: 3 });
    expect(cumulativeOverStock.status).toBe(409);
    expect(errorCode(cumulativeOverStock)).toBe('INSUFFICIENT_STOCK');

    const dbRows = await getDbCartRows(customerA.id);
    expect(dbRows).toHaveLength(1);
    expect(dbRows[0].quantity).toBe(3);
  });

  it('STS-F07-04 atomically checks out cart using live DB prices, decrements stock, and clears cart', async () => {
    const { customerA, chickenBowl, thaiTea, cookieA } =
      await seedCustomerAndProducts();

    const addOne = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: chickenBowl.id, quantity: 2 });
    expect([200, 201]).toContain(addOne.status);

    const addTwo = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: thaiTea.id, quantity: 1 });
    expect([200, 201]).toContain(addTwo.status);

    // Update product price in DB before checkout to verify authoritative server pricing (BR-02)
    await setProductPrice(thaiTea.id, '50.00');

    const checkoutRes = await api()
      .post(`${CART_URL}/checkout`)
      .set('Cookie', cookieA)
      .send({});

    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.success).toBe(true);
    expect(checkoutRes.body.data).toMatchObject({
      userId: customerA.id,
      status: OrderStatus.PENDING,
      totalAmount: '228.00', // 89*2 + 50*1
    });
    expect(checkoutRes.body.data.items).toHaveLength(2);

    expect(await getStock(chickenBowl.id)).toBe(8);
    expect(await getStock(thaiTea.id)).toBe(4);

    const orderInDb = await prisma.order.findUnique({
      where: { id: checkoutRes.body.data.id },
      include: { items: true },
    });
    expect(orderInDb).not.toBeNull();
    expect(orderInDb?.status).toBe(OrderStatus.PENDING);
    expect(orderInDb?.totalAmount.toFixed(2)).toBe('228.00');

    const cartAfter = await api().get(CART_URL).set('Cookie', cookieA);
    expect(cartAfter.status).toBe(200);
    expect(cartAfter.body.data).toEqual({
      items: [],
      itemCount: 0,
      totalAmount: '0.00',
    });
    expect(await getDbCartRows(customerA.id)).toHaveLength(0);
  });

  it('STS-F07-05 rolls back checkout completely on insufficient stock or DB failure while keeping cart items intact', async () => {
    const { customerA, chickenBowl, thaiTea, cookieA } =
      await seedCustomerAndProducts();

    const addOne = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: chickenBowl.id, quantity: 2 });
    expect([200, 201]).toContain(addOne.status);

    const addTwo = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: thaiTea.id, quantity: 3 });
    expect([200, 201]).toContain(addTwo.status);

    // Simulate stock drop on item 2 before checkout
    await prisma.product.update({
      where: { id: thaiTea.id },
      data: { stockQuantity: 1 },
    });

    const insufficientCheckout = await api()
      .post(`${CART_URL}/checkout`)
      .set('Cookie', cookieA)
      .send({});

    expect(insufficientCheckout.status).toBe(409);
    expect(errorCode(insufficientCheckout)).toBe('INSUFFICIENT_STOCK');
    expect(await prisma.order.count()).toBe(0);
    expect(await getStock(chickenBowl.id)).toBe(10);
    expect(await getStock(thaiTea.id)).toBe(1);
    expect(await getDbCartRows(customerA.id)).toHaveLength(2);

    // Restore stock and verify DB write failure also rolls back order, stock, and cart clearing
    await prisma.product.update({
      where: { id: thaiTea.id },
      data: { stockQuantity: 5 },
    });
    await installOrderItemFailureTrigger(thaiTea.id);

    const dbFailCheckout = await api()
      .post(`${CART_URL}/checkout`)
      .set('Cookie', cookieA)
      .send({});

    expect(dbFailCheckout.status).toBe(500);
    expect(errorCode(dbFailCheckout)).toBe('INTERNAL_ERROR');
    expect(await prisma.order.count()).toBe(0);
    expect(await getStock(chickenBowl.id)).toBe(10);
    expect(await getStock(thaiTea.id)).toBe(5);
    expect(await getDbCartRows(customerA.id)).toHaveLength(2);
  });

  it('STS-F07-06 rejects checkout of an empty cart with 400 EMPTY_CART', async () => {
    const { cookieA } = await seedCustomerAndProducts();

    const checkoutRes = await api()
      .post(`${CART_URL}/checkout`)
      .set('Cookie', cookieA)
      .send({});

    expect(checkoutRes.status).toBe(400);
    expect(errorCode(checkoutRes)).toBe('EMPTY_CART');
    expect(await prisma.order.count()).toBe(0);
  });

  it('STS-F07-07 enforces 401 for unauthenticated/invalid tokens, 403 FORBIDDEN_ROLE for Admin, and strict per-customer isolation', async () => {
    const { customerA, chickenBowl, cookieA, cookieB, adminCookie } =
      await seedCustomerAndProducts();

    // Seed Customer A cart item first
    const seedAdd = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: chickenBowl.id, quantity: 2 });
    expect([200, 201]).toContain(seedAdd.status);

    // 1. Unauthenticated & invalid JWT cookies
    const guestGet = await api().get(CART_URL);
    expect(guestGet.status).toBe(401);
    expect(errorCode(guestGet)).toBe('UNAUTHORIZED');

    const guestAdd = await api()
      .post(`${CART_URL}/items`)
      .send({ productId: chickenBowl.id, quantity: 1 });
    expect(guestAdd.status).toBe(401);
    expect(errorCode(guestAdd)).toBe('UNAUTHORIZED');

    const guestCheckout = await api().post(`${CART_URL}/checkout`).send({});
    expect(guestCheckout.status).toBe(401);
    expect(errorCode(guestCheckout)).toBe('UNAUTHORIZED');

    const expiredGet = await api()
      .get(CART_URL)
      .set('Cookie', cookieFor(expiredTokenFor(customerA)));
    expect(expiredGet.status).toBe(401);

    const wrongSecretGet = await api()
      .get(CART_URL)
      .set('Cookie', cookieFor(wrongSecretTokenFor(customerA)));
    expect(wrongSecretGet.status).toBe(401);

    // 2. ADMIN forbidden on all cart routes
    const adminGet = await api().get(CART_URL).set('Cookie', adminCookie);
    expect(adminGet.status).toBe(403);
    expect(errorCode(adminGet)).toBe('FORBIDDEN_ROLE');

    const adminAdd = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', adminCookie)
      .send({ productId: chickenBowl.id, quantity: 1 });
    expect(adminAdd.status).toBe(403);
    expect(errorCode(adminAdd)).toBe('FORBIDDEN_ROLE');

    const adminCheckout = await api()
      .post(`${CART_URL}/checkout`)
      .set('Cookie', adminCookie)
      .send({});
    expect(adminCheckout.status).toBe(403);
    expect(errorCode(adminCheckout)).toBe('FORBIDDEN_ROLE');

    // 3. Customer B isolation & forged userId rejection
    const customerBGet = await api().get(CART_URL).set('Cookie', cookieB);
    expect(customerBGet.status).toBe(200);
    expect(customerBGet.body.data).toEqual({
      items: [],
      itemCount: 0,
      totalAmount: '0.00',
    });

    const customerBDeleteA = await api()
      .delete(`${CART_URL}/items/${chickenBowl.id}`)
      .set('Cookie', cookieB);
    expect(customerBDeleteA.status).toBe(404);
    expect(errorCode(customerBDeleteA)).toBe('CART_ITEM_NOT_FOUND');

    const forgedAdd = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieB)
      .send({
        userId: customerA.id,
        productId: chickenBowl.id,
        quantity: 1,
      });
    expect(forgedAdd.status).toBe(403);
    expect(errorCode(forgedAdd)).toBe('FORBIDDEN_RESOURCE');

    const forgedCheckout = await api()
      .post(`${CART_URL}/checkout`)
      .set('Cookie', cookieB)
      .send({ userId: customerA.id });
    expect(forgedCheckout.status).toBe(403);
    expect(errorCode(forgedCheckout)).toBe('FORBIDDEN_RESOURCE');

    // Customer A's cart must remain untouched
    const customerACheck = await api().get(CART_URL).set('Cookie', cookieA);
    expect(customerACheck.status).toBe(200);
    expect(customerACheck.body.data.itemCount).toBe(2);
  });

  it('STS-F07-08 prevents duplicate orders and double stock deduction on concurrent cart checkout', async () => {
    const { customerA, thaiTea, cookieA } = await seedCustomerAndProducts();

    const addRes = await api()
      .post(`${CART_URL}/items`)
      .set('Cookie', cookieA)
      .send({ productId: thaiTea.id, quantity: 2 });
    expect([200, 201]).toContain(addRes.status);

    const [res1, res2] = await Promise.all([
      api().post(`${CART_URL}/checkout`).set('Cookie', cookieA).send({}),
      api().post(`${CART_URL}/checkout`).set('Cookie', cookieA).send({}),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const loser = res1.status === 400 ? res1 : res2;
    expect(errorCode(loser)).toBe('EMPTY_CART');

    expect(await prisma.order.count({ where: { userId: customerA.id } })).toBe(
      1,
    );
    expect(await getStock(thaiTea.id)).toBe(3); // 5 - 2 once
    expect(await getDbCartRows(customerA.id)).toHaveLength(0);
  });
});
