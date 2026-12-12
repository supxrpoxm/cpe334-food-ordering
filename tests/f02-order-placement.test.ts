import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderStatus, Role } from '@prisma/client';
import { api, errorCode } from './support/http';
import {
  authCookieFor,
  cookieFor,
  corruptSignature,
  expiredTokenFor,
  signToken,
  wrongSecretTokenFor,
} from './support/auth';
import {
  createOrder,
  createProduct,
  createUser,
  dropTestTriggers,
  getStock,
  installOrderItemFailureTrigger,
  installOrderStatusHistoryFailureTrigger,
  prisma,
  resetDatabase,
} from './support/db';

const ORDERS_URL = '/api/orders';
const ADMIN_ORDERS_URL = '/api/v1/admin/orders';

beforeEach(async () => {
  await resetDatabase();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await dropTestTriggers();
});

async function seedCustomerAndProduct(options?: {
  price?: string;
  stockQuantity?: number;
}) {
  const customer = await createUser({
    email: 'customer@example.com',
    name: 'Customer One',
    role: Role.CUSTOMER,
  });
  const product = await createProduct({
    name: 'Product A',
    price: options?.price ?? '125.00',
    stockQuantity: options?.stockQuantity ?? 10,
    categoryName: 'Main Course',
  });

  return {
    customer,
    product,
    cookie: authCookieFor(customer),
  };
}

function postOrder(cookie: string, body: object) {
  return api().post(ORDERS_URL).set('Cookie', cookie).send(body);
}

function cancelOrder(cookie: string, orderId: string) {
  return api().patch(`${ORDERS_URL}/${orderId}/cancel`).set('Cookie', cookie);
}

async function expectNoOrders() {
  expect(await prisma.order.count()).toBe(0);
  expect(await prisma.orderItem.count()).toBe(0);
}

describe('F-02 Customer Order Placement', () => {
  it('STS-F02-01 creates a PENDING order using server-side price and decrements stock', async () => {
    const { customer, product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: 2 }],
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      userId: customer.id,
      status: 'PENDING',
      totalAmount: '250.00',
    });
    expect(response.body.data.items).toHaveLength(1);
    expect(response.body.data.items[0]).toMatchObject({
      productId: product.id,
      quantity: 2,
      unitPrice: '125.00',
    });

    expect(await getStock(product.id)).toBe(8);

    const storedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: response.body.data.id },
      include: { items: true },
    });
    expect(storedOrder.userId).toBe(customer.id);
    expect(storedOrder.status).toBe(OrderStatus.PENDING);
    expect(storedOrder.totalAmount.toString()).toBe('250');
    expect(storedOrder.items).toHaveLength(1);
    expect(storedOrder.items[0].unitPrice.toString()).toBe('125');
  });

  it('STS-F02-02 rejects an empty items array', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, { items: [] });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('VALIDATION_ERROR');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-02 rejects quantity 0', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: 0 }],
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('VALIDATION_ERROR');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-02 rejects negative quantity', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: -1 }],
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('VALIDATION_ERROR');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-02 rejects non-integer quantity 1.5', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: 1.5 }],
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('VALIDATION_ERROR');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-02 rejects items that are not an array', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: { productId: product.id, quantity: 1 },
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('VALIDATION_ERROR');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-02 rejects duplicate productId values', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [
        { productId: product.id, quantity: 1 },
        { productId: product.id, quantity: 2 },
      ],
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('DUPLICATE_ITEM');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-03 returns 404 PRODUCT_NOT_FOUND for an unknown productId', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [
        {
          productId: '00000000-0000-4000-8000-000000000000',
          quantity: 1,
        },
      ],
    });

    expect(response.status).toBe(404);
    expect(errorCode(response)).toBe('PRODUCT_NOT_FOUND');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-19 rejects creating an order containing an inactive product with 404 PRODUCT_NOT_FOUND', async () => {
    const { cookie } = await seedCustomerAndProduct();
    const inactiveProduct = await createProduct({
      name: 'Archived Dish',
      price: '99.00',
      stockQuantity: 10,
      categoryName: 'Main Course',
      isActive: false,
    });

    const response = await postOrder(cookie, {
      items: [{ productId: inactiveProduct.id, quantity: 1 }],
    });

    expect(response.status).toBe(404);
    expect(errorCode(response)).toBe('PRODUCT_NOT_FOUND');
    await expectNoOrders();
    expect(await getStock(inactiveProduct.id)).toBe(10);
  });

  it('STS-F02-04 rejects client-supplied unitPrice', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: 1, unitPrice: '1.00' }],
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('CLIENT_PRICE_NOT_ALLOWED');
    await expectNoOrders();

    const storedProduct = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    expect(storedProduct.price.toString()).toBe('125');
  });

  it('STS-F02-04 rejects client-supplied totalAmount', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: 1 }],
      totalAmount: '1.00',
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('CLIENT_PRICE_NOT_ALLOWED');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-04 rejects client-supplied price field', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: 1, price: '1.00' }],
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('CLIENT_PRICE_NOT_ALLOWED');
    await expectNoOrders();
  });

  it('STS-F02-04 rejects client-supplied status and never accepts PAID', async () => {
    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: 1 }],
      status: 'PAID',
    });

    expect(response.status).toBe(400);
    expect(errorCode(response)).toBe('VALIDATION_ERROR');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);
  });

  it('STS-F02-05 rejects an unauthenticated request with 401', async () => {
    const { product } = await seedCustomerAndProduct();

    const response = await api()
      .post(ORDERS_URL)
      .send({ items: [{ productId: product.id, quantity: 1 }] });

    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('UNAUTHORIZED');
    await expectNoOrders();
  });

  it('STS-F02-05 rejects an ADMIN with 403 FORBIDDEN_ROLE', async () => {
    const admin = await createUser({
      email: 'admin@example.com',
      name: 'Admin One',
      role: Role.ADMIN,
    });
    const product = await createProduct({
      name: 'Product A',
      price: '125.00',
      stockQuantity: 10,
      categoryName: 'Main Course',
    });

    const response = await postOrder(authCookieFor(admin), {
      items: [{ productId: product.id, quantity: 1 }],
    });

    expect(response.status).toBe(403);
    expect(errorCode(response)).toBe('FORBIDDEN_ROLE');
    await expectNoOrders();
  });

  it('STS-F02-05 rejects creating an order for another userId', async () => {
    const { customer, product, cookie } = await seedCustomerAndProduct();
    const otherCustomer = await createUser({
      email: 'customer2@example.com',
      name: 'Customer Two',
      role: Role.CUSTOMER,
    });

    const response = await postOrder(cookie, {
      userId: otherCustomer.id,
      items: [{ productId: product.id, quantity: 1 }],
    });

    expect(response.status).toBe(403);
    expect(errorCode(response)).toBe('FORBIDDEN_RESOURCE');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(10);

    expect(response.body.data?.userId).not.toBe(otherCustomer.id);
    expect(customer.id).not.toBe(otherCustomer.id);
  });

  it('STS-F02-06 rejects an expired JWT with 401', async () => {
    const { customer, product } = await seedCustomerAndProduct();

    const response = await postOrder(
      cookieFor(expiredTokenFor(customer)),
      { items: [{ productId: product.id, quantity: 1 }] },
    );

    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('UNAUTHORIZED');
    await expectNoOrders();
  });

  it('STS-F02-06 rejects a JWT with a corrupted signature', async () => {
    const { customer, product } = await seedCustomerAndProduct();
    const validToken = signToken({
      userId: customer.id,
      role: customer.role,
    });

    const response = await postOrder(cookieFor(corruptSignature(validToken)), {
      items: [{ productId: product.id, quantity: 1 }],
    });

    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('UNAUTHORIZED');
    await expectNoOrders();
  });

  it('STS-F02-06 rejects a malformed JWT with 401', async () => {
    const { product } = await seedCustomerAndProduct();

    const response = await postOrder(cookieFor('not-a-real-jwt'), {
      items: [{ productId: product.id, quantity: 1 }],
    });

    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('UNAUTHORIZED');
    await expectNoOrders();
  });

  it('STS-F02-06 rejects a JWT signed with a different secret', async () => {
    const { customer, product } = await seedCustomerAndProduct();

    const response = await postOrder(
      cookieFor(wrongSecretTokenFor(customer)),
      { items: [{ productId: product.id, quantity: 1 }] },
    );

    expect(response.status).toBe(401);
    expect(errorCode(response)).toBe('UNAUTHORIZED');
    await expectNoOrders();
  });

  it('STS-F02-07 succeeds when quantity equals stock and leaves stock at 0', async () => {
    const customer = await createUser({
      email: 'customer@example.com',
      name: 'Customer One',
      role: Role.CUSTOMER,
    });
    const product = await createProduct({
      name: 'Product B',
      price: '100.00',
      stockQuantity: 5,
      categoryName: 'Main Course',
    });

    const response = await postOrder(authCookieFor(customer), {
      items: [{ productId: product.id, quantity: 5 }],
    });

    expect(response.status).toBe(201);
    expect(response.body.data.totalAmount).toBe('500.00');
    expect(response.body.data.items[0].unitPrice).toBe('100.00');
    expect(await getStock(product.id)).toBe(0);

    const orderItems = await prisma.orderItem.findMany({
      where: { orderId: response.body.data.id },
    });
    expect(orderItems).toHaveLength(1);
    expect(orderItems[0].quantity).toBe(5);
  });

  it('STS-F02-08 rejects quantity greater than stock with 409 and no writes', async () => {
    const customer = await createUser({
      email: 'customer@example.com',
      name: 'Customer One',
      role: Role.CUSTOMER,
    });
    const product = await createProduct({
      name: 'Product B',
      price: '100.00',
      stockQuantity: 5,
      categoryName: 'Main Course',
    });

    const response = await postOrder(authCookieFor(customer), {
      items: [{ productId: product.id, quantity: 6 }],
    });

    expect(response.status).toBe(409);
    expect(errorCode(response)).toBe('INSUFFICIENT_STOCK');
    await expectNoOrders();
    expect(await getStock(product.id)).toBe(5);
  });

  it('STS-F02-09 rolls back all items when one item has insufficient stock', async () => {
    const customer = await createUser({
      email: 'customer@example.com',
      name: 'Customer One',
      role: Role.CUSTOMER,
    });
    const productC = await createProduct({
      name: 'Product C',
      price: '50.00',
      stockQuantity: 10,
      categoryName: 'Main Course',
    });
    const productD = await createProduct({
      name: 'Product D',
      price: '60.00',
      stockQuantity: 1,
      categoryName: 'Main Course',
    });

    const response = await postOrder(authCookieFor(customer), {
      items: [
        { productId: productC.id, quantity: 2 },
        { productId: productD.id, quantity: 2 },
      ],
    });

    expect(response.status).toBe(409);
    expect(errorCode(response)).toBe('INSUFFICIENT_STOCK');
    await expectNoOrders();
    expect(await getStock(productC.id)).toBe(10);
    expect(await getStock(productD.id)).toBe(1);
  });

  it('STS-F02-10 creates PENDING without any payment gateway call or payment fields', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal('fetch', fetchSpy);

    const { product, cookie } = await seedCustomerAndProduct();

    const response = await postOrder(cookie, {
      items: [{ productId: product.id, quantity: 1 }],
    });

    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe('PENDING');
    expect(JSON.stringify(response.body)).not.toMatch(/payment/i);
    expect(fetchSpy).not.toHaveBeenCalled();

    const storedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(storedOrder.status).toBe(OrderStatus.PENDING);
    expect(storedOrder.status).not.toBe(OrderStatus.PAID);
  });

  it('STS-F02-11 allows only one winner when two customers race for the last item', async () => {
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
    const product = await createProduct({
      name: 'Product E',
      price: '30.00',
      stockQuantity: 1,
      categoryName: 'Main Course',
    });

    const [responseA, responseB] = await Promise.all([
      postOrder(authCookieFor(customerA), {
        items: [{ productId: product.id, quantity: 1 }],
      }),
      postOrder(authCookieFor(customerB), {
        items: [{ productId: product.id, quantity: 1 }],
      }),
    ]);

    const statuses = [responseA.status, responseB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const failedResponse =
      responseA.status === 409 ? responseA : responseB;
    expect(errorCode(failedResponse)).toBe('INSUFFICIENT_STOCK');

    expect(await getStock(product.id)).toBe(0);
    const orders = await prisma.order.findMany({
      include: { items: true },
    });
    expect(orders).toHaveLength(1);
    expect(orders[0].items).toHaveLength(1);
    expect([customerA.id, customerB.id]).toContain(orders[0].userId);
  });

  it('STS-F02-12 rolls back when a database error occurs while creating OrderItem', async () => {
    const customer = await createUser({
      email: 'customer@example.com',
      name: 'Customer One',
      role: Role.CUSTOMER,
    });
    const productA = await createProduct({
      name: 'Product A',
      price: '125.00',
      stockQuantity: 10,
      categoryName: 'Main Course',
    });
    const productB = await createProduct({
      name: 'Product B',
      price: '100.00',
      stockQuantity: 10,
      categoryName: 'Main Course',
    });

    await installOrderItemFailureTrigger(productB.id);

    const response = await postOrder(authCookieFor(customer), {
      items: [
        { productId: productA.id, quantity: 2 },
        { productId: productB.id, quantity: 2 },
      ],
    });

    expect(response.status).toBe(500);
    expect(errorCode(response)).toBe('INTERNAL_ERROR');
    await expectNoOrders();
    expect(await getStock(productA.id)).toBe(10);
    expect(await getStock(productB.id)).toBe(10);
  });

  describe('CR #25 Customer Self-Cancellation & Atomic Stock Restoration', () => {
    it('STS-F02-13 allows a customer to cancel their own PENDING order and atomically restores multi-item stock', async () => {
      const customer = await createUser({
        email: 'customer@example.com',
        name: 'Customer One',
        role: Role.CUSTOMER,
      });
      const product1 = await createProduct({
        name: 'Pad Thai',
        price: '80.00',
        stockQuantity: 5,
        categoryName: 'Main Course',
      });
      const product2 = await createProduct({
        name: 'Thai Tea',
        price: '35.00',
        stockQuantity: 2,
        categoryName: 'Beverage',
      });
      const cookie = authCookieFor(customer);

      const placed = await postOrder(cookie, {
        items: [
          { productId: product1.id, quantity: 2 },
          { productId: product2.id, quantity: 2 },
        ],
      });
      expect(placed.status).toBe(201);
      expect(await getStock(product1.id)).toBe(3);
      expect(await getStock(product2.id)).toBe(0);

      const orderId = placed.body.data.id as string;
      const response = await cancelOrder(cookie, orderId);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        orderId,
        previousStatus: 'PENDING',
        currentStatus: 'CANCELLED',
        stockRestored: true,
      });
      expect(response.body.data.restoredItems).toHaveLength(2);
      expect(response.body.data.restoredItems).toEqual(
        expect.arrayContaining([
          { productId: product1.id, quantity: 2 },
          { productId: product2.id, quantity: 2 },
        ]),
      );
      expect(typeof response.body.data.updatedAt).toBe('string');

      const storedOrder = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
      });
      expect(storedOrder.status).toBe(OrderStatus.CANCELLED);
      expect(await getStock(product1.id)).toBe(5);
      expect(await getStock(product2.id)).toBe(2);

      const history = await prisma.orderStatusHistory.findMany({
        where: { orderId },
      });
      expect(history).toHaveLength(1);
      expect(history[0]).toMatchObject({
        orderId,
        previousStatus: OrderStatus.PENDING,
        newStatus: OrderStatus.CANCELLED,
        changedById: customer.id,
      });
    });

    it.each([
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.PAID,
      OrderStatus.SHIPPED,
      OrderStatus.COMPLETED,
      OrderStatus.CANCELLED,
    ])(
      'STS-F02-14 rejects customer cancellation when order status is %s',
      async (status) => {
        const customer = await createUser({
          email: 'customer@example.com',
          name: 'Customer One',
          role: Role.CUSTOMER,
        });
        const product = await createProduct({
          name: 'Product A',
          price: '125.00',
          stockQuantity: 8,
          categoryName: 'Main Course',
        });
        const order = await createOrder({
          userId: customer.id,
          status,
          items: [{ productId: product.id, quantity: 2 }],
        });

        const response = await cancelOrder(authCookieFor(customer), order.id);

        expect(response.status).toBe(400);
        expect(errorCode(response)).toBe('INVALID_STATUS_TRANSITION');

        const unchanged = await prisma.order.findUniqueOrThrow({
          where: { id: order.id },
        });
        expect(unchanged.status).toBe(status);
        expect(await getStock(product.id)).toBe(8);
        expect(
          await prisma.orderStatusHistory.count({ where: { orderId: order.id } }),
        ).toBe(0);
      },
    );

    it('STS-F02-15 returns 404 ORDER_NOT_FOUND for unknown or malformed order IDs', async () => {
      const customer = await createUser({
        email: 'customer@example.com',
        name: 'Customer One',
        role: Role.CUSTOMER,
      });
      const cookie = authCookieFor(customer);

      const unknownResponse = await cancelOrder(
        cookie,
        '00000000-0000-4000-8000-000000000000',
      );
      expect(unknownResponse.status).toBe(404);
      expect(errorCode(unknownResponse)).toBe('ORDER_NOT_FOUND');

      const malformedResponse = await cancelOrder(cookie, 'not-a-uuid');
      expect(malformedResponse.status).toBe(404);
      expect(errorCode(malformedResponse)).toBe('ORDER_NOT_FOUND');
    });

    it('STS-F02-16 prevents double stock restoration on concurrent customer double-cancel and cross-actor races', async () => {
      const customer = await createUser({
        email: 'customer@example.com',
        name: 'Customer One',
        role: Role.CUSTOMER,
      });
      const admin = await createUser({
        email: 'admin@example.com',
        name: 'Admin One',
        role: Role.ADMIN,
      });
      const product = await createProduct({
        name: 'Product Race',
        price: '100.00',
        stockQuantity: 10,
        categoryName: 'Main Course',
      });
      const customerCookie = authCookieFor(customer);
      const adminCookie = authCookieFor(admin);

      // (a) Two concurrent customer cancel requests on the same PENDING order
      const placedA = await postOrder(customerCookie, {
        items: [{ productId: product.id, quantity: 4 }],
      });
      expect(placedA.status).toBe(201);
      expect(await getStock(product.id)).toBe(6);
      const orderAId = placedA.body.data.id as string;

      const [firstCancel, secondCancel] = await Promise.all([
        cancelOrder(customerCookie, orderAId),
        cancelOrder(customerCookie, orderAId),
      ]);

      expect([firstCancel.status, secondCancel.status].sort((a, b) => a - b)).toEqual([
        200, 400,
      ]);
      const loserA = firstCancel.status === 400 ? firstCancel : secondCancel;
      expect(errorCode(loserA)).toBe('INVALID_STATUS_TRANSITION');
      expect(await getStock(product.id)).toBe(10);
      expect(
        await prisma.orderStatusHistory.count({ where: { orderId: orderAId } }),
      ).toBe(1);

      // (b) Cross-actor race: customer cancel vs admin CANCELLED on same PENDING order
      const placedB = await postOrder(customerCookie, {
        items: [{ productId: product.id, quantity: 4 }],
      });
      expect(placedB.status).toBe(201);
      expect(await getStock(product.id)).toBe(6);
      const orderBId = placedB.body.data.id as string;

      const [customerCancelB, adminCancelB] = await Promise.all([
        cancelOrder(customerCookie, orderBId),
        api()
          .patch(`${ADMIN_ORDERS_URL}/${orderBId}/status`)
          .set('Cookie', adminCookie)
          .send({ status: 'CANCELLED' }),
      ]);

      expect([customerCancelB.status, adminCancelB.status].sort((a, b) => a - b)).toEqual([
        200, 400,
      ]);
      const loserB = customerCancelB.status === 400 ? customerCancelB : adminCancelB;
      expect(errorCode(loserB)).toBe('INVALID_STATUS_TRANSITION');
      expect(await getStock(product.id)).toBe(10);
      expect(
        await prisma.orderStatusHistory.count({ where: { orderId: orderBId } }),
      ).toBe(1);

      // (c) Cross-actor race: customer cancel vs admin CONFIRMED on same PENDING order
      const placedC = await postOrder(customerCookie, {
        items: [{ productId: product.id, quantity: 4 }],
      });
      expect(placedC.status).toBe(201);
      expect(await getStock(product.id)).toBe(6);
      const orderCId = placedC.body.data.id as string;

      const [customerCancelC, adminConfirmC] = await Promise.all([
        cancelOrder(customerCookie, orderCId),
        api()
          .patch(`${ADMIN_ORDERS_URL}/${orderCId}/status`)
          .set('Cookie', adminCookie)
          .send({ status: 'CONFIRMED' }),
      ]);

      expect([customerCancelC.status, adminConfirmC.status].sort((a, b) => a - b)).toEqual([
        200, 400,
      ]);
      const storedOrderC = await prisma.order.findUniqueOrThrow({
        where: { id: orderCId },
      });
      if (customerCancelC.status === 200) {
        expect(storedOrderC.status).toBe(OrderStatus.CANCELLED);
        expect(await getStock(product.id)).toBe(10);
      } else {
        expect(storedOrderC.status).toBe(OrderStatus.CONFIRMED);
        expect(await getStock(product.id)).toBe(6);
      }
      expect(
        await prisma.orderStatusHistory.count({ where: { orderId: orderCId } }),
      ).toBe(1);
    });

    it('STS-F02-17 rolls back order status and stock restoration when history write fails', async () => {
      const customer = await createUser({
        email: 'customer@example.com',
        name: 'Customer One',
        role: Role.CUSTOMER,
      });
      const product1 = await createProduct({
        name: 'Product 1',
        price: '50.00',
        stockQuantity: 6,
        categoryName: 'Main Course',
      });
      const product2 = await createProduct({
        name: 'Product 2',
        price: '75.00',
        stockQuantity: 4,
        categoryName: 'Main Course',
      });
      const order = await createOrder({
        userId: customer.id,
        status: OrderStatus.PENDING,
        items: [
          { productId: product1.id, quantity: 2 },
          { productId: product2.id, quantity: 1 },
        ],
      });

      await installOrderStatusHistoryFailureTrigger(order.id);

      const response = await cancelOrder(authCookieFor(customer), order.id);

      expect(response.status).toBe(500);
      expect(errorCode(response)).toBe('INTERNAL_ERROR');

      const storedOrder = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(storedOrder.status).toBe(OrderStatus.PENDING);
      expect(await getStock(product1.id)).toBe(6);
      expect(await getStock(product2.id)).toBe(4);
      expect(
        await prisma.orderStatusHistory.count({ where: { orderId: order.id } }),
      ).toBe(0);
    });

    it('STS-F02-18 enforces authentication, ownership, and role boundaries on customer cancellation', async () => {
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
        name: 'Admin One',
        role: Role.ADMIN,
      });
      const product = await createProduct({
        name: 'Product A',
        price: '125.00',
        stockQuantity: 8,
        categoryName: 'Main Course',
      });
      const orderA = await createOrder({
        userId: customerA.id,
        status: OrderStatus.PENDING,
        items: [{ productId: product.id, quantity: 2 }],
      });

      const unauthResponse = await api().patch(`${ORDERS_URL}/${orderA.id}/cancel`);
      expect(unauthResponse.status).toBe(401);
      expect(errorCode(unauthResponse)).toBe('UNAUTHORIZED');

      const otherCustomerResponse = await cancelOrder(
        authCookieFor(customerB),
        orderA.id,
      );
      expect(otherCustomerResponse.status).toBe(403);
      expect(errorCode(otherCustomerResponse)).toBe('FORBIDDEN_RESOURCE');
      expect(JSON.stringify(otherCustomerResponse.body)).not.toContain(orderA.id);

      const adminResponse = await cancelOrder(authCookieFor(admin), orderA.id);
      expect(adminResponse.status).toBe(403);
      expect(errorCode(adminResponse)).toBe('FORBIDDEN_ROLE');

      const unchanged = await prisma.order.findUniqueOrThrow({
        where: { id: orderA.id },
      });
      expect(unchanged.status).toBe(OrderStatus.PENDING);
      expect(await getStock(product.id)).toBe(8);
      expect(
        await prisma.orderStatusHistory.count({ where: { orderId: orderA.id } }),
      ).toBe(0);
    });
  });
});
