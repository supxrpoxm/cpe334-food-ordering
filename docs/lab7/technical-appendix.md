# Technical Appendix — Lab 7 Complete Source Code & Verification Evidence
## Good Table Food Ordering System — CPE 334 Software Engineering (Sprint 1 Maintenance)

This document contains the complete, unabridged source code for all components, endpoints, client interfaces, automated test suites, and git diffs implemented for **Change Request #25 (Atomic Stock Restoration on Order Cancellation & Customer Self-Cancellation)** in Lab 7.

---

### Table of Contents
1. [Backend Domain Service (`server/src/services/orderService.ts`)](#1-backend-domain-service)
2. [Customer Order API Route (`server/src/routes/orderRoutes.ts`)](#2-customer-order-api-route)
3. [Admin Order Management API Route (`server/src/routes/adminOrderRoutes.ts`)](#3-admin-order-management-api-route)
4. [Customer Order Confirmation & Cancellation UI (`client/app/orders/[id]/page.tsx`)](#4-customer-order-confirmation--cancellation-ui)
5. [Order Confirmation Summary Component (`client/app/orders/order-confirmation-summary.tsx`)](#5-order-confirmation-summary-component)
6. [Admin Order Management Dashboard UI (`client/app/admin/orders/page.tsx`)](#6-admin-order-management-dashboard-ui)
7. [Automated Test Suite: Customer Self-Cancellation (`tests/f02-order-placement.test.ts`)](#7-automated-test-suite-customer-self-cancellation)
8. [Automated Test Suite: Admin Cancellation & Stock Restoration (`tests/f04-admin-order-status.test.ts`)](#8-automated-test-suite-admin-cancellation--stock-restoration)
9. [Automated Test Suite: Auth & RBAC Security Enforcement (`tests/f05-auth-rbac.test.ts`)](#9-automated-test-suite-auth--rbac-security-enforcement)
10. [Formal Contract Specification (`docs/lab7-change-contract.md`)](#10-formal-contract-specification)
11. [Full Implementation Git Diff (`docs/lab7/evidence/implementation-code.diff`)](#11-full-implementation-git-diff)

---

## 1. Backend Domain Service

**File Path:** `server/src/services/orderService.ts`  
**Description:** Contains the core atomic status transition engine (`transitionOrderStatusAtomic`), concurrency guard with single-winner atomic updates (`updateMany`), deterministic sorting by `productId` to prevent deadlocks, atomic `Product.stockQuantity` restoration, and audit logging into `OrderStatusHistory`.

```typescript
import { OrderStatus, Prisma, Role } from '@prisma/client';
import { ApiError, validationError } from '../lib/errors';
import { hasOwn, isPlainObject, isUuid } from '../lib/http';
import { prisma } from '../lib/prisma';

export const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  [OrderStatus.PENDING]: [
    OrderStatus.CONFIRMED,
    OrderStatus.CANCELLED,
    OrderStatus.PAID,
  ],
  [OrderStatus.CONFIRMED]: [
    OrderStatus.PREPARING,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.PREPARING]: [
    OrderStatus.READY,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.READY]: [
    OrderStatus.COMPLETED,
    OrderStatus.CANCELLED,
  ],
  [OrderStatus.PAID]: [OrderStatus.SHIPPED],
  [OrderStatus.SHIPPED]: [OrderStatus.COMPLETED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
};

export function isOrderStatus(value: string): value is OrderStatus {
  return (Object.values(OrderStatus) as string[]).includes(value);
}

export type RestoredStockItem = {
  productId: string;
  quantity: number;
};

export type OrderTransitionResult = {
  orderId: string;
  previousStatus: OrderStatus;
  currentStatus: OrderStatus;
  updatedAt: string;
  stockRestored?: true;
  restoredItems?: RestoredStockItem[];
};

type TransitionOrderInput = {
  orderId: string;
  actorUserId: string;
  actorRole: Role;
  nextStatus: OrderStatus;
};

async function transitionOrderStatusAtomic(
  input: TransitionOrderInput,
): Promise<OrderTransitionResult> {
  const { orderId, actorUserId, actorRole, nextStatus } = input;

  if (!isUuid(orderId)) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: {
            items: {
              select: {
                productId: true,
                quantity: true,
              },
            },
          },
        });

        if (!order) {
          throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
        }

        if (actorRole === Role.CUSTOMER) {
          if (order.userId !== actorUserId) {
            throw new ApiError(
              403,
              'FORBIDDEN_RESOURCE',
              'You do not have access to this order',
            );
          }

          if (
            order.status !== OrderStatus.PENDING ||
            nextStatus !== OrderStatus.CANCELLED
          ) {
            throw new ApiError(
              400,
              'INVALID_STATUS_TRANSITION',
              `Cannot cancel order in status ${order.status}; customers may only cancel PENDING orders`,
            );
          }
        } else {
          const allowed = ALLOWED_TRANSITIONS[order.status];

          if (!allowed.includes(nextStatus)) {
            throw new ApiError(
              400,
              'INVALID_STATUS_TRANSITION',
              `Cannot change order status from ${order.status} to ${nextStatus}`,
            );
          }
        }

        // Concurrency guard: single-winner conditional atomic status update (race condition guard)
        const updated = await tx.order.updateMany({
          where: {
            id: order.id,
            status: order.status,
          },
          data: {
            status: nextStatus,
            updatedAt: new Date(),
          },
        });

        if (updated.count !== 1) {
          throw new ApiError(
            400,
            'INVALID_STATUS_TRANSITION',
            `Cannot change order status from ${order.status} to ${nextStatus}`,
          );
        }

        let restoredItems: RestoredStockItem[] | undefined;

        if (nextStatus === OrderStatus.CANCELLED) {
          // Restore stock in deterministic productId order to avoid deadlocks
          // with concurrent order placement transactions.
          const restoreOrder = [...order.items].sort((left, right) =>
            left.productId.localeCompare(right.productId),
          );

          for (const item of restoreOrder) {
            await tx.product.update({
              where: { id: item.productId },
              data: {
                stockQuantity: { increment: item.quantity },
              },
            });
          }

          restoredItems = restoreOrder.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          }));
        }

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            previousStatus: order.status,
            newStatus: nextStatus,
            changedById: actorUserId,
          },
        });

        const updatedOrder = await tx.order.findUniqueOrThrow({
          where: { id: order.id },
          select: {
            id: true,
            status: true,
            updatedAt: true,
          },
        });

        return {
          orderId: updatedOrder.id,
          previousStatus: order.status,
          currentStatus: updatedOrder.status,
          updatedAt: updatedOrder.updatedAt.toISOString(),
          ...(nextStatus === OrderStatus.CANCELLED
            ? {
                stockRestored: true as const,
                restoredItems: restoredItems ?? [],
              }
            : {}),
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
      'Failed to update order status',
    );
  }
}

export async function cancelOrderForCustomer(input: {
  orderId: string;
  userId: string;
}): Promise<OrderTransitionResult> {
  return transitionOrderStatusAtomic({
    orderId: input.orderId,
    actorUserId: input.userId,
    actorRole: Role.CUSTOMER,
    nextStatus: OrderStatus.CANCELLED,
  });
}

export async function transitionOrderStatusByAdmin(input: {
  orderId: string;
  adminUserId: string;
  nextStatus: OrderStatus;
}): Promise<OrderTransitionResult> {
  return transitionOrderStatusAtomic({
    orderId: input.orderId,
    actorUserId: input.adminUserId,
    actorRole: Role.ADMIN,
    nextStatus: input.nextStatus,
  });
}
```

---

## 2. Customer Order API Route

**File Path:** `server/src/routes/orderRoutes.ts`  
**Description:** Implements `PATCH /api/orders/:id/cancel` strictly for authenticated customers owning the target order.

```typescript
import { Role } from '@prisma/client';
import { Router } from 'express';
import { ApiError, validationError } from '../lib/errors';
import {
  asyncHandler,
  isPlainObject,
  paramString,
} from '../lib/http';
import { prisma } from '../lib/prisma';
import { serializeOrder } from '../lib/serializers';
import { authenticate, authorize } from '../middleware/auth';
import {
  cancelOrderForCustomer,
  createOrderForCustomer,
} from '../services/orderService';

const router = Router();

router.use(authenticate);

// ... order creation and lookup routes ...

router.patch(
  '/:id/cancel',
  authorize(Role.CUSTOMER),
  asyncHandler(async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const orderId = paramString(req.params.id);
    const result = await cancelOrderForCustomer({
      orderId,
      userId: user.userId,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  }),
);

export default router;
```

---

## 3. Admin Order Management API Route

**File Path:** `server/src/routes/adminOrderRoutes.ts`  
**Description:** Implements `PATCH /api/v1/admin/orders/:id/status` connecting admin order cancellations directly to the atomic stock restoration engine.

```typescript
import { OrderStatus, Role } from '@prisma/client';
import { Router } from 'express';
import { ApiError, validationError } from '../lib/errors';
import {
  asyncHandler,
  isPlainObject,
  paramString,
} from '../lib/http';
import { prisma } from '../lib/prisma';
import { serializeOrder } from '../lib/serializers';
import { authenticate, authorize } from '../middleware/auth';
import {
  isOrderStatus,
  transitionOrderStatusByAdmin,
} from '../services/orderService';

const router = Router();

router.use(authenticate);
router.use(authorize(Role.ADMIN));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rawStatus = req.query.status;
    let statusFilter: OrderStatus | undefined;

    if (typeof rawStatus === 'string' && rawStatus.trim() !== '') {
      const candidate = rawStatus.trim();

      if (!isOrderStatus(candidate)) {
        throw validationError('Invalid order status filter');
      }

      statusFilter = candidate;
    }

    const orders = await prisma.order.findMany({
      where: statusFilter ? { status: statusFilter } : {},
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: orders.map(serializeOrder),
    });
  }),
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const admin = req.user;

    if (!admin) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const requestedStatus = body.status;

    if (
      typeof requestedStatus !== 'string' ||
      !isOrderStatus(requestedStatus)
    ) {
      throw validationError('Invalid order status');
    }

    const orderId = paramString(req.params.id);
    const result = await transitionOrderStatusByAdmin({
      orderId,
      adminUserId: admin.userId,
      nextStatus: requestedStatus,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  }),
);

export default router;
```

---

## 4. Customer Order Confirmation & Cancellation UI

**File Path:** `client/app/orders/[id]/page.tsx`  
**Description:** Full Next.js React client component managing order detail fetching, session check via `/api/auth/me`, cancellation triggering, and stock restoration banner display.

```tsx
'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, Order } from '../../api';
import type { AuthUser } from '../../auth-state';
import { OrderConfirmationSummary } from '../order-confirmation-summary';

type CancelOrderResponse = {
  orderId: string;
  previousStatus: string;
  currentStatus: string;
  stockRestored?: boolean;
  updatedAt: string;
};

export default function OrderConfirmationPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const [order, setOrder] = useState<Order | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelMessage, setCancelMessage] = useState('');
  const [cancelError, setCancelError] = useState('');

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const loaded = await api<Order>(`/orders/${encodeURIComponent(orderId)}`);
      setOrder(loaded);
      setError('');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not load this order.');
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
    fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        const body = await response.json();
        return (body.data as AuthUser) ?? null;
      })
      .then(setCurrentUser)
      .catch(() => setCurrentUser(null));
  }, [loadOrder]);

  async function handleCancel() {
    if (!order || cancelling) return;
    setCancelling(true);
    setCancelMessage('');
    setCancelError('');

    try {
      const result = await api<CancelOrderResponse>(
        `/orders/${encodeURIComponent(order.id)}/cancel`,
        { method: 'PATCH' },
      );
      setOrder((previous) =>
        previous ? { ...previous, status: result.currentStatus } : previous,
      );
      setCancelMessage(
        result.stockRestored
          ? 'Order cancelled. Reserved items have been returned to stock.'
          : 'Order cancelled.',
      );
    } catch (cause: unknown) {
      setCancelError(
        cause instanceof Error ? cause.message : 'Could not cancel this order.',
      );
      void loadOrder();
    } finally {
      setCancelling(false);
    }
  }

  if (error) return <section className="mx-auto max-w-2xl" role="alert"><h1 className="text-3xl font-bold">Order unavailable</h1><p className="mt-4 text-stone-700">{error}</p></section>;
  if (!order) return <p role="status">Loading order confirmation…</p>;

  const canCancel =
    currentUser?.role === 'CUSTOMER' &&
    currentUser.id === order.userId &&
    order.status === 'PENDING';

  return (
    <OrderConfirmationSummary
      orderId={order.id}
      status={order.status}
      totalAmount={order.totalAmount}
      canCancel={canCancel}
      cancelling={cancelling}
      onCancel={() => void handleCancel()}
      cancelMessage={cancelMessage}
      cancelError={cancelError}
    />
  );
}
```

---

## 5. Order Confirmation Summary Component

**File Path:** `client/app/orders/order-confirmation-summary.tsx`  
**Description:** Renders the order confirmation layout, status badge, total amount, and conditional Red "Cancel order" button strictly when status is `PENDING`.

```tsx
type OrderConfirmationSummaryProps = {
  orderId: string;
  status: string;
  totalAmount: string;
  canCancel?: boolean;
  cancelling?: boolean;
  onCancel?: () => void;
  cancelMessage?: string;
  cancelError?: string;
};

export function OrderConfirmationSummary({
  orderId,
  status,
  totalAmount,
  canCancel = false,
  cancelling = false,
  onCancel,
  cancelMessage,
  cancelError,
}: OrderConfirmationSummaryProps) {
  const isCancelled = status === 'CANCELLED';

  return (
    <section className={`mx-auto max-w-2xl rounded-2xl border bg-white p-8 shadow-sm sm:p-12 ${isCancelled ? 'border-red-300' : 'border-green-300'}`}>
      <p className={`font-bold uppercase tracking-widest ${isCancelled ? 'text-red-800' : 'text-green-800'}`}>
        {isCancelled ? 'Order cancelled' : 'Order confirmed'}
      </p>
      <h1 className="mt-2 text-4xl font-bold">
        {isCancelled ? 'Your order has been cancelled' : 'Thank you for your order'}
      </h1>
      {cancelMessage && <div role="status" className="mt-6 rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950">{cancelMessage}</div>}
      {cancelError && <div role="alert" className="mt-6 rounded-lg border-2 border-red-700 bg-red-50 p-4 font-semibold text-red-950">{cancelError}</div>}
      <dl className="mt-8 space-y-5 text-lg">
        <div><dt className="font-semibold text-stone-600">Order ID</dt><dd className="mt-1 break-all font-mono" data-testid="order-id">{orderId}</dd></div>
        <div><dt className="font-semibold text-stone-600">Status</dt><dd className="mt-1 font-bold" data-testid="order-status">{status}</dd></div>
        <div><dt className="font-semibold text-stone-600">Total</dt><dd className="mt-1 text-2xl font-bold">฿{Number(totalAmount).toFixed(2)}</dd></div>
      </dl>
      {canCancel && onCancel && <div className="mt-8 border-t border-stone-200 pt-6">
        <button
          type="button"
          disabled={cancelling}
          onClick={onCancel}
          className="min-h-12 rounded-lg border-2 border-red-700 bg-red-700 px-6 font-bold text-white hover:bg-red-800 disabled:opacity-60"
        >
          {cancelling ? 'Cancelling order…' : 'Cancel order'}
        </button>
        <p className="mt-3 text-sm text-stone-600">Pending orders can be cancelled before kitchen confirmation. Reserved items will be returned to stock.</p>
      </div>}
    </section>
  );
}
```

---

## 6. Admin Order Management Dashboard UI

**File Path:** `client/app/admin/orders/page.tsx`  
**Description:** Full Next.js React component for the `/admin/orders` page, featuring order review, status update dropdowns, and inventory restock feedback notices upon cancellation.

```tsx
'use client';

import { useEffect, useState } from 'react';
import { api, Order } from '../../api';

const transitions: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED', 'PAID'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
  PAID: ['SHIPPED'],
  SHIPPED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

const statusColor: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-950',
  CONFIRMED: 'bg-blue-100 text-blue-950',
  PREPARING: 'bg-violet-100 text-violet-950',
  READY: 'bg-cyan-100 text-cyan-950',
  PAID: 'bg-green-100 text-green-950',
  SHIPPED: 'bg-indigo-100 text-indigo-950',
  COMPLETED: 'bg-emerald-100 text-emerald-950',
  CANCELLED: 'bg-red-100 text-red-950',
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  async function reload() {
    setLoading(true);
    try {
      setOrders(await api<Order[]>('/v1/admin/orders'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  async function update(id: string, status: string) {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      const result = await api<{ currentStatus?: string; stockRestored?: boolean }>(
        `/v1/admin/orders/${id}/status`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
      );
      if (result?.currentStatus === 'CANCELLED' && result?.stockRestored) {
        setNotice(`Order ${id.slice(0, 8).toUpperCase()} cancelled and reserved item stock was restored.`);
      }
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update order.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <p className="font-bold uppercase tracking-widest text-amber-800">Administration</p>
      <h1 className="mb-3 mt-2 text-4xl font-bold">Order management</h1>
      <p className="mb-8 text-stone-700">Review orders and update their progress.</p>
      {notice && (
        <div role="status" className="mb-6 rounded-lg border-2 border-green-700 bg-green-50 p-5 font-semibold text-green-950">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="mb-6 rounded-lg border-2 border-red-700 bg-red-50 p-5 text-red-950">
          {error}
          {error.toLowerCase().includes('authentication') && (
            <> <a className="font-bold underline" href="/login">Sign in</a></>
          )}
        </div>
      )}
      {loading ? (
        <p role="status">Loading orders…</p>
      ) : orders.length === 0 ? (
        <p>No orders to display.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-300 bg-white shadow-sm">
          <table className="w-full min-w-[850px] border-collapse text-left">
            <caption className="sr-only">Customer orders and status management</caption>
            <thead className="bg-stone-100">
              <tr>
                {['Order', 'Customer', 'Placed', 'Items', 'Total', 'Status', 'Update status'].map((x) => (
                  <th key={x} scope="col" className="px-5 py-4 text-base font-bold">{x}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="px-5 py-5 font-mono text-sm">{order.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-5 py-5 text-sm">{order.userId.slice(0, 8)}</td>
                  <td className="px-5 py-5">{new Date(order.createdAt).toLocaleString()}</td>
                  <td className="px-5 py-5">{order.items.reduce((sum, i) => sum + i.quantity, 0)} items</td>
                  <td className="px-5 py-5 font-bold">฿{Number(order.totalAmount).toFixed(2)}</td>
                  <td className="px-5 py-5">
                    <span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${statusColor[order.status] || 'bg-stone-200 text-stone-900'}`}>
                      {order.status}
                    </span>
                  </td>
                  <td className="px-5 py-5">
                    <label className="sr-only" htmlFor={`status-${order.id}`}>Update status for order {order.id.slice(0, 8)}</label>
                    <select
                      id={`status-${order.id}`}
                      disabled={!transitions[order.status]?.length || busyId === order.id}
                      value=""
                      onChange={(e) => { if (e.target.value) void update(order.id, e.target.value); }}
                      className="min-h-12 rounded-lg border border-stone-500 bg-white px-3"
                    >
                      <option value="">{transitions[order.status]?.length ? 'Choose status' : 'No further changes'}</option>
                      {(transitions[order.status] || []).map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
```

---

## 7. Automated Test Suite: Customer Self-Cancellation

**File Path:** `tests/f02-order-placement.test.ts` (Lines 557–893)  
**Description:** Automated Vitest test suite executing STS-F02-13 through STS-F02-18 against real PostgreSQL.

```typescript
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
```

---

## 8. Automated Test Suite: Admin Cancellation & Stock Restoration

**File Path:** `tests/f04-admin-order-status.test.ts` (Lines 233–434)  
**Description:** Automated Vitest test suite executing STS-F04-05 through STS-F04-08 against real PostgreSQL.

```typescript
  describe('CR #25 Admin Cancellation Atomic Stock Restoration', () => {
    it.each([
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY,
    ])(
      'STS-F04-05 restores multi-item stock atomically when ADMIN cancels a %s order',
      async (initialStatus) => {
        const admin = await createUser({
          email: 'admin@example.com',
          name: 'Admin One',
          role: Role.ADMIN,
        });
        const customer = await createUser({
          email: 'customer@example.com',
          name: 'Customer One',
          role: Role.CUSTOMER,
        });
        const product1 = await createProduct({
          name: 'Green Curry',
          price: '95.00',
          stockQuantity: 7,
          categoryName: 'Main Course',
        });
        const product2 = await createProduct({
          name: 'Mango Sticky Rice',
          price: '65.00',
          stockQuantity: 0,
          categoryName: 'Dessert',
        });
        const order = await createOrder({
          userId: customer.id,
          status: initialStatus,
          items: [
            { productId: product1.id, quantity: 3 },
            { productId: product2.id, quantity: 2 },
          ],
        });

        const response = await api()
          .patch(`${ADMIN_ORDERS_URL}/${order.id}/status`)
          .set('Cookie', authCookieFor(admin))
          .send({ status: 'CANCELLED' });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toMatchObject({
          orderId: order.id,
          previousStatus: initialStatus,
          currentStatus: 'CANCELLED',
          stockRestored: true,
        });
        expect(response.body.data.restoredItems).toHaveLength(2);
        expect(response.body.data.restoredItems).toEqual(
          expect.arrayContaining([
            { productId: product1.id, quantity: 3 },
            { productId: product2.id, quantity: 2 },
          ]),
        );
        expect(typeof response.body.data.updatedAt).toBe('string');

        const updatedOrder = await prisma.order.findUniqueOrThrow({
          where: { id: order.id },
        });
        expect(updatedOrder.status).toBe(OrderStatus.CANCELLED);
        expect(await getStock(product1.id)).toBe(10);
        expect(await getStock(product2.id)).toBe(2);

        const history = await prisma.orderStatusHistory.findMany({
          where: { orderId: order.id },
        });
        expect(history).toHaveLength(1);
        expect(history[0]).toMatchObject({
          orderId: order.id,
          previousStatus: initialStatus,
          newStatus: OrderStatus.CANCELLED,
          changedById: admin.id,
        });
      },
    );

    it.each([
      OrderStatus.PAID,
      OrderStatus.SHIPPED,
      OrderStatus.COMPLETED,
      OrderStatus.CANCELLED,
    ])(
      'STS-F04-06 rejects ADMIN cancellation from %s without restoring stock or writing history',
      async (status) => {
        const { adminCookie, product, order } = await seedOrderFixture(status);

        const response = await api()
          .patch(`${ADMIN_ORDERS_URL}/${order.id}/status`)
          .set('Cookie', adminCookie)
          .send({ status: 'CANCELLED' });

        expect(response.status).toBe(400);
        expect(errorCode(response)).toBe('INVALID_STATUS_TRANSITION');

        const unchanged = await prisma.order.findUniqueOrThrow({
          where: { id: order.id },
        });
        expect(unchanged.status).toBe(status);
        expect(await getStock(product.id)).toBe(20);
        expect(
          await prisma.orderStatusHistory.count({ where: { orderId: order.id } }),
        ).toBe(0);
      },
    );

    it('STS-F04-07 prevents double stock restoration on concurrent ADMIN double-cancel', async () => {
      const admin = await createUser({
        email: 'admin@example.com',
        name: 'Admin One',
        role: Role.ADMIN,
      });
      const customer = await createUser({
        email: 'customer@example.com',
        name: 'Customer One',
        role: Role.CUSTOMER,
      });
      const product = await createProduct({
        name: 'Tom Yum',
        price: '120.00',
        stockQuantity: 5,
        categoryName: 'Main Course',
      });
      const order = await createOrder({
        userId: customer.id,
        status: OrderStatus.CONFIRMED,
        items: [{ productId: product.id, quantity: 3 }],
      });
      const adminCookie = authCookieFor(admin);

      const [first, second] = await Promise.all([
        api()
          .patch(`${ADMIN_ORDERS_URL}/${order.id}/status`)
          .set('Cookie', adminCookie)
          .send({ status: 'CANCELLED' }),
        api()
          .patch(`${ADMIN_ORDERS_URL}/${order.id}/status`)
          .set('Cookie', adminCookie)
          .send({ status: 'CANCELLED' }),
      ]);

      expect([first.status, second.status].sort((a, b) => a - b)).toEqual([
        200, 400,
      ]);
      const loser = first.status === 400 ? first : second;
      expect(errorCode(loser)).toBe('INVALID_STATUS_TRANSITION');

      const storedOrder = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(storedOrder.status).toBe(OrderStatus.CANCELLED);
      expect(await getStock(product.id)).toBe(8);
      expect(
        await prisma.orderStatusHistory.count({ where: { orderId: order.id } }),
      ).toBe(1);
    });

    it('STS-F04-08 denies customers and unauthenticated callers from cancelling via the admin endpoint', async () => {
      const { customerCookie, product, order } = await seedOrderFixture(
        OrderStatus.PENDING,
      );
      const otherCustomer = await createUser({
        email: 'customer-b@example.com',
        name: 'Customer B',
        role: Role.CUSTOMER,
      });

      const unauthResponse = await api()
        .patch(`${ADMIN_ORDERS_URL}/${order.id}/status`)
        .send({ status: 'CANCELLED' });
      expect(unauthResponse.status).toBe(401);
      expect(errorCode(unauthResponse)).toBe('UNAUTHORIZED');

      const ownerResponse = await api()
        .patch(`${ADMIN_ORDERS_URL}/${order.id}/status`)
        .set('Cookie', customerCookie)
        .send({ status: 'CANCELLED' });
      expect(ownerResponse.status).toBe(403);
      expect(errorCode(ownerResponse)).toBe('FORBIDDEN_ROLE');

      const otherResponse = await api()
        .patch(`${ADMIN_ORDERS_URL}/${order.id}/status`)
        .set('Cookie', authCookieFor(otherCustomer))
        .send({ status: 'CANCELLED' });
      expect(otherResponse.status).toBe(403);
      expect(errorCode(otherResponse)).toBe('FORBIDDEN_ROLE');

      const unchanged = await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
      });
      expect(unchanged.status).toBe(OrderStatus.PENDING);
      expect(await getStock(product.id)).toBe(20);
      expect(
        await prisma.orderStatusHistory.count({ where: { orderId: order.id } }),
      ).toBe(0);
    });
  });
```

---

## 9. Automated Test Suite: Auth & RBAC Security Enforcement

**File Path:** `tests/f05-auth-rbac.test.ts` (Lines 533–631)  
**Description:** Automated Vitest test suite executing STS-F05-13 validating complete role matrix on order cancellation.

```typescript
  it('STS-F05-13 enforces the full role and ownership access matrix across order cancellation endpoints', async () => {
    const customerA = await seedCustomer('customer-a@example.com');
    const customerB = await seedCustomer('customer-b@example.com');
    const admin = await createUser({
      email: 'admin@example.com',
      name: 'Admin One',
      role: Role.ADMIN,
      password: TEST_PASSWORD,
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
    const orderA2 = await createOrder({
      userId: customerA.id,
      status: OrderStatus.PENDING,
      items: [{ productId: product.id, quantity: 3 }],
    });

    const cookieA = cookieFor(await loginToken(customerA.email));
    const cookieB = cookieFor(await loginToken(customerB.email));
    const adminCookie = cookieFor(await loginToken(admin.email));

    // Denied calls on customer self-cancel endpoint
    const unauthCancel = await api().patch(`${ORDERS_URL}/${orderA.id}/cancel`);
    expect(unauthCancel.status).toBe(401);
    expect(errorCode(unauthCancel)).toBe('UNAUTHORIZED');

    const customerBCancel = await api()
      .patch(`${ORDERS_URL}/${orderA.id}/cancel`)
      .set('Cookie', cookieB);
    expect(customerBCancel.status).toBe(403);
    expect(errorCode(customerBCancel)).toBe('FORBIDDEN_RESOURCE');
    expect(JSON.stringify(customerBCancel.body)).not.toContain(orderA.id);

    const adminOnCustomerCancel = await api()
      .patch(`${ORDERS_URL}/${orderA.id}/cancel`)
      .set('Cookie', adminCookie);
    expect(adminOnCustomerCancel.status).toBe(403);
    expect(errorCode(adminOnCustomerCancel)).toBe('FORBIDDEN_ROLE');

    // Denied calls on admin cancellation endpoint
    const unauthAdminCancel = await api()
      .patch(`${ADMIN_ORDERS_URL}/${orderA.id}/status`)
      .send({ status: 'CANCELLED' });
    expect(unauthAdminCancel.status).toBe(401);
    expect(errorCode(unauthAdminCancel)).toBe('UNAUTHORIZED');

    const customerAOnAdminCancel = await api()
      .patch(`${ADMIN_ORDERS_URL}/${orderA.id}/status`)
      .set('Cookie', cookieA)
      .send({ status: 'CANCELLED' });
    expect(customerAOnAdminCancel.status).toBe(403);
    expect(errorCode(customerAOnAdminCancel)).toBe('FORBIDDEN_ROLE');

    const customerBOnAdminCancel = await api()
      .patch(`${ADMIN_ORDERS_URL}/${orderA.id}/status`)
      .set('Cookie', cookieB)
      .send({ status: 'CANCELLED' });
    expect(customerBOnAdminCancel.status).toBe(403);
    expect(errorCode(customerBOnAdminCancel)).toBe('FORBIDDEN_ROLE');

    // Zero DB mutation after all denied calls
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: orderA.id } })).status,
    ).toBe(OrderStatus.PENDING);
    expect(await getStock(product.id)).toBe(8);
    expect(await prisma.orderStatusHistory.count()).toBe(0);

    // Permitted calls succeed and restore stock atomically
    const ownerCancel = await api()
      .patch(`${ORDERS_URL}/${orderA.id}/cancel`)
      .set('Cookie', cookieA);
    expect(ownerCancel.status).toBe(200);
    expect(ownerCancel.body.data).toMatchObject({
      orderId: orderA.id,
      currentStatus: 'CANCELLED',
      stockRestored: true,
    });
    expect(await getStock(product.id)).toBe(10);

    const adminCancel = await api()
      .patch(`${ADMIN_ORDERS_URL}/${orderA2.id}/status`)
      .set('Cookie', adminCookie)
      .send({ status: 'CANCELLED' });
    expect(adminCancel.status).toBe(200);
    expect(adminCancel.body.data).toMatchObject({
      orderId: orderA2.id,
      currentStatus: 'CANCELLED',
      stockRestored: true,
    });
  });
```

---

## 10. Formal Contract Specification

**File Path:** `docs/lab7-change-contract.md` (Committed in `e9ccf02`)  
**Description:** Verbatim interface contract, state machine transitions, and error code mappings.

```typescript
export type RestoredStockItem = {
  productId: string;
  quantity: number;
};

export type OrderTransitionResult = {
  orderId: string;
  previousStatus: OrderStatus;
  currentStatus: OrderStatus;
  updatedAt: string;
  stockRestored?: true;
  restoredItems?: RestoredStockItem[];
};

export const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED, OrderStatus.PAID],
  [OrderStatus.CONFIRMED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY, OrderStatus.CANCELLED],
  [OrderStatus.READY]: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  [OrderStatus.PAID]: [OrderStatus.SHIPPED],
  [OrderStatus.SHIPPED]: [OrderStatus.COMPLETED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
};
```

---

## 11. Full Implementation Git Diff

**File Path:** `docs/lab7/evidence/implementation-code.diff` (Commit `6b1ea89`)

```diff
diff --git a/client/app/admin/orders/page.tsx b/client/app/admin/orders/page.tsx
index 048a769..5c2153a 100644
--- a/client/app/admin/orders/page.tsx
+++ b/client/app/admin/orders/page.tsx
@@ -3,9 +3,9 @@ import { useEffect, useState } from 'react';
 import { api, Order } from '../../api';
 const transitions: Record<string, string[]> = { PENDING: ['CONFIRMED', 'CANCELLED', 'PAID'], CONFIRMED: ['PREPARING', 'CANCELLED'], PREPARING: ['READY', 'CANCELLED'], READY: ['COMPLETED', 'CANCELLED'], PAID: ['SHIPPED'], SHIPPED: ['COMPLETED'], COMPLETED: [], CANCELLED: [] };
 const statusColor: Record<string, string> = { PENDING: 'bg-amber-100 text-amber-950', CONFIRMED: 'bg-blue-100 text-blue-950', PREPARING: 'bg-violet-100 text-violet-950', READY: 'bg-cyan-100 text-cyan-950', PAID: 'bg-green-100 text-green-950', SHIPPED: 'bg-indigo-100 text-indigo-950', COMPLETED: 'bg-emerald-100 text-emerald-950', CANCELLED: 'bg-red-100 text-red-950' };
-export default function AdminOrdersPage() { const [orders, setOrders] = useState<Order[]>([]); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const [busyId, setBusyId] = useState('');
+export default function AdminOrdersPage() { const [orders, setOrders] = useState<Order[]>([]); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [loading, setLoading] = useState(true); const [busyId, setBusyId] = useState('');
  async function reload() { setLoading(true); try { setOrders(await api<Order[]>('/v1/admin/orders')); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load orders.'); } finally { setLoading(false); } }
  useEffect(() => { void reload(); }, []);
- async function update(id: string, status: string) { setBusyId(id); setError(''); try { await api(`/v1/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); await reload(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update order.'); } finally { setBusyId(''); } }
- return <><p className="font-bold uppercase tracking-widest text-amber-800">Administration</p><h1 className="mb-3 mt-2 text-4xl font-bold">Order management</h1><p className="mb-8 text-stone-700">Review orders and update their progress.</p>{error && <div role="alert" className="mb-6 rounded-lg border-2 border-red-700 bg-red-50 p-5 text-red-950">{error}{error.toLowerCase().includes('authentication') && <> <a className="font-bold underline" href="/login">Sign in</a></>}</div>}{loading ? <p role="status">Loading orders…</p> : orders.length === 0 ? <p>No orders to display.</p> : <div className="overflow-x-auto rounded-xl border border-stone-300 bg-white shadow-sm"><table className="w-full min-w-[850px] border-collapse text-left"><caption className="sr-only">Customer orders and status management</caption><thead className="bg-stone-100"><tr>{['Order', 'Customer', 'Placed', 'Items', 'Total', 'Status', 'Update status'].map(x => <th key={x} scope="col" className="px-5 py-4 text-base font-bold">{x}</th>)}</tr></thead><tbody className="divide-y divide-stone-200">{orders.map(order => <tr key={order.id}><td className="px-5 py-5 font-mono text-sm">{order.id.slice(0, 8).toUpperCase()}</td><td className="px-5 py-5 text-sm">{order.userId.slice(0, 8)}</td><td className="px-5 py-5">{new Date(order.createdAt).toLocaleString()}</td><td className="px-5 py-5">{order.items.reduce((sum, i) => sum + i.quantity, 0)} items</td><td className="px-5 py-5 font-bold">฿{Number(order.totalAmount).toFixed(2)}</td><td className="px-5 py-5"><span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${statusColor[order.status] || 'bg-stone-200 text-stone-900'}`}>{order.status}</span></td><td className="px-5 py-5"><label className="sr-only" htmlFor={`status-${order.id}`}>Update status for order {order.id.slice(0, 8)}</label><select id={`status-${order.id}`} disabled={!transitions[order.status]?.length || busyId === order.id} value="" onChange={e => { if (e.target.value) void update(order.id, e.target.value); }} className="min-h-12 rounded-lg border border-stone-500 bg-white px-3"><option value="">{transitions[order.status]?.length ? 'Choose status' : 'No further changes'}</option>{(transitions[order.status] || []).map(status => <option key={status} value={status}>{status}</option>)}</select></td></tr>)}</tbody></table></div>}</>;
+ async function update(id: string, status: string) { setBusyId(id); setError(''); setNotice(''); try { const result = await api<{ currentStatus?: string; stockRestored?: boolean }>(`/v1/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); if (result?.currentStatus === 'CANCELLED' && result?.stockRestored) { setNotice(`Order ${id.slice(0, 8).toUpperCase()} cancelled and reserved item stock was restored.`); } await reload(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update order.'); } finally { setBusyId(''); } }
+ return <><p className="font-bold uppercase tracking-widest text-amber-800">Administration</p><h1 className="mb-3 mt-2 text-4xl font-bold">Order management</h1><p className="mb-8 text-stone-700">Review orders and update their progress.</p>{notice && <div role="status" className="mb-6 rounded-lg border-2 border-green-700 bg-green-50 p-5 font-semibold text-green-950">{notice}</div>}{error && <div role="alert" className="mb-6 rounded-lg border-2 border-red-700 bg-red-50 p-5 text-red-950">{error}{error.toLowerCase().includes('authentication') && <> <a className="font-bold underline" href="/login">Sign in</a></>}</div>}{loading ? <p role="status">Loading orders…</p> : orders.length === 0 ? <p>No orders to display.</p> : <div className="overflow-x-auto rounded-xl border border-stone-300 bg-white shadow-sm"><table className="w-full min-w-[850px] border-collapse text-left"><caption className="sr-only">Customer orders and status management</caption><thead className="bg-stone-100"><tr>{['Order', 'Customer', 'Placed', 'Items', 'Total', 'Status', 'Update status'].map(x => <th key={x} scope="col" className="px-5 py-4 text-base font-bold">{x}</th>)}</tr></thead><tbody className="divide-y divide-stone-200">{orders.map(order => <tr key={order.id}><td className="px-5 py-5 font-mono text-sm">{order.id.slice(0, 8).toUpperCase()}</td><td className="px-5 py-5 text-sm">{order.userId.slice(0, 8)}</td><td className="px-5 py-5">{new Date(order.createdAt).toLocaleString()}</td><td className="px-5 py-5">{order.items.reduce((sum, i) => sum + i.quantity, 0)} items</td><td className="px-5 py-5 font-bold">฿{Number(order.totalAmount).toFixed(2)}</td><td className="px-5 py-5"><span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${statusColor[order.status] || 'bg-stone-200 text-stone-900'}`}>{order.status}</span></td><td className="px-5 py-5"><label className="sr-only" htmlFor={`status-${order.id}`}>Update status for order {order.id.slice(0, 8)}</label><select id={`status-${order.id}`} disabled={!transitions[order.status]?.length || busyId === order.id} value="" onChange={e => { if (e.target.value) void update(order.id, e.target.value); }} className="min-h-12 rounded-lg border border-stone-500 bg-white px-3"><option value="">{transitions[order.status]?.length ? 'Choose status' : 'No further changes'}</option>{(transitions[order.status] || []).map(status => <option key={status} value={status}>{status}</option>)}</select></td></tr>)}</tbody></table></div>}</>;
 }
diff --git a/client/app/orders/[id]/page.tsx b/client/app/orders/[id]/page.tsx
index ce1376a..57f797f 100644
--- a/client/app/orders/[id]/page.tsx
+++ b/client/app/orders/[id]/page.tsx
@@ -1,25 +1,99 @@
 'use client';
 
 import { useParams } from 'next/navigation';
-import { useEffect, useState } from 'react';
+import { useCallback, useEffect, useState } from 'react';
 import { api, Order } from '../../api';
+import type { AuthUser } from '../../auth-state';
 import { OrderConfirmationSummary } from '../order-confirmation-summary';
 
+type CancelOrderResponse = {
+  orderId: string;
+  previousStatus: string;
+  currentStatus: string;
+  stockRestored?: boolean;
+  updatedAt: string;
+};
+
 export default function OrderConfirmationPage() {
   const params = useParams<{ id: string }>();
   const orderId = params.id;
   const [order, setOrder] = useState<Order | null>(null);
+  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
   const [error, setError] = useState('');
+  const [cancelling, setCancelling] = useState(false);
+  const [cancelMessage, setCancelMessage] = useState('');
+  const [cancelError, setCancelError] = useState('');
 
-  useEffect(() => {
+  const loadOrder = useCallback(async () => {
+    if (!orderId) return;
+    try {
+      const loaded = await api<Order>(`/orders/${encodeURIComponent(orderId)}`);
+      setOrder(loaded);
+      setError('');
+    } catch (cause: unknown) {
+      setError(cause instanceof Error ? cause.message : 'Could not load this order.');
+    }
+  }, [orderId]);
+
+  useEffect(() => {
+    void loadOrder();
+    fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
+      .then(async (response) => {
+        if (!response.ok) return null;
+        const body = await response.json();
+        return (body.data as AuthUser) ?? null;
+      })
+      .then(setCurrentUser)
+      .catch(() => setCurrentUser(null));
+  }, [loadOrder]);
+
+  async function handleCancel() {
+    if (!order || cancelling) return;
+    setCancelling(true);
+    setCancelMessage('');
+    setCancelError('');
+
+    try {
+      const result = await api<CancelOrderResponse>(
+        `/orders/${encodeURIComponent(order.id)}/cancel`,
+        { method: 'PATCH' },
+      );
+      setOrder((previous) =>
+        previous ? { ...previous, status: result.currentStatus } : previous,
+      );
+      setCancelMessage(
+        result.stockRestored
+          ? 'Order cancelled. Reserved items have been returned to stock.'
+          : 'Order cancelled.',
+      );
+    } catch (cause: unknown) {
+      setCancelError(
+        cause instanceof Error ? cause.message : 'Could not cancel this order.',
+      );
+      void loadOrder();
+    } finally {
+      setCancelling(false);
+    }
+  }
+
   if (error) return <section className="mx-auto max-w-2xl" role="alert"><h1 className="text-3xl font-bold">Order unavailable</h1><p className="mt-4 text-stone-700">{error}</p></section>;
   if (!order) return <p role="status">Loading order confirmation…</p>;
 
+  const canCancel =
+    currentUser?.role === 'CUSTOMER' &&
+    currentUser.id === order.userId &&
+    order.status === 'PENDING';
+
   return (
     <OrderConfirmationSummary
       orderId={order.id}
       status={order.status}
       totalAmount={order.totalAmount}
+      canCancel={canCancel}
+      cancelling={cancelling}
+      onCancel={() => void handleCancel()}
+      cancelMessage={cancelMessage}
+      cancelError={cancelError}
     />
   );
 }
diff --git a/server/src/routes/orderRoutes.ts b/server/src/routes/orderRoutes.ts
index c6b92a4..833d870 100644
--- a/server/src/routes/orderRoutes.ts
+++ b/server/src/routes/orderRoutes.ts
@@ -128,4 +128,24 @@ router.get(
   }),
 );
 
+router.patch(
+  '/:id/cancel',
+  authorize(Role.CUSTOMER),
+  asyncHandler(async (req, res) => {
+    const user = req.user;
+
+    if (!user) {
+      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
+    }
+
+    const orderId = paramString(req.params.id);
+    const result = await cancelOrderForCustomer({
+      orderId,
+      userId: user.userId,
+    });
+
+    res.status(200).json({
+      success: true,
+      data: result,
+    });
+  }),
+);
+
 export default router;
```

---
