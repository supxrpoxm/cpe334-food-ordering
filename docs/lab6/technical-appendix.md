# Technical Appendix — Lab 6 Evidence / ภาคผนวกหลักฐานทางเทคนิค

## 1. Baseline RED run / ผลก่อนแก้จาก source baseline

Baseline checkout: `113a72a27dbf076f2007105cd5216a8d587c7b88` (revision reported as `food-ordering-00011-w6r`). The temporary baseline worktree contained the unpatched production sources. A baseline-adapted Vitest harness asserted against those real source files: the order ID expression, Prisma seed upsert update object, and `/me` route registration. This harness is intentionally distinguished from the current five-test file, which did not exist in identical form at the baseline.

Command: `./node_modules/.bin/vitest.cmd run --config docs/lab6/_baseline.vitest.config.ts`

```text
RUN  v3.2.7 C:/Users/panuw/OneDrive/Desktop/cpe334-food-ordering

stdout | docs/lab6/_wt-113a72a/server/tests/baseline-regressions.test.ts > Authentic baseline 113a72a regression assertions > REG-24-SEED-01 refreshes existing Customer B passwordHash/name/role
Ensured 7 menu items and 3 account(s).

[FAIL] docs/lab6/_wt-113a72a/server/tests/baseline-regressions.test.ts (3 tests | 3 failed)
[FAIL] REG-23-01 maps server data.id to the order confirmation ID: expected undefined to be '9ccac378-f23f-473b-95dd-dc1e50c9308f'
[FAIL] REG-24-SEED-01 refreshes existing Customer B passwordHash/name/role: expected {} to deeply equal { name: 'Demo Customer B', ...(2) }
[FAIL] REG-24-ME-01 exposes the session profile route: expected undefined to be defined

Test Files  1 failed (1)
Tests      3 failed (3)
Exit code  1
```

The run used ephemeral test values only; no credentials or tokens were printed. It proves these three regression assertions fail against baseline source. It is not a live-service test.

## 2. Regression test source / source code

Exact current test source: `server/tests/lab6-regressions.test.tsx`.

```tsx
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import authRoutes from '../src/routes/authRoutes';
import { prisma } from '../src/lib/prisma';
import { buildOrderConfirmation } from '../../client/app/order/confirmation';
import { OrderConfirmationSummary } from '../../client/app/orders/order-confirmation-summary';
import { ApiError } from '../src/lib/errors';

const doubles = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  userUpsert: vi.fn(),
  categoryUpsert: vi.fn(),
  productUpsert: vi.fn(),
  disconnect: vi.fn(),
  bcryptHash: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: { user: { findUnique: doubles.userFindUnique } },
}));

vi.mock('@prisma/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@prisma/client')>();
  return {
    ...actual,
    PrismaClient: class MockPrismaClient {
      category = { upsert: doubles.categoryUpsert };
      product = { upsert: doubles.productUpsert };
      user = { upsert: doubles.userUpsert };
      $disconnect = doubles.disconnect;
    },
  };
});

vi.mock('bcryptjs', () => ({
  default: { hash: doubles.bcryptHash, compare: vi.fn() },
}));

async function invokeMe(cookie?: string) {
  const route = authRoutes.stack.find((layer) => layer.route?.path === '/me')?.route;
  if (!route) throw new Error('GET /me route not found');
  const handler = route.stack[0].handle;
  const req = { headers: cookie ? { cookie } : {} } as Request;
  const response = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  } as unknown as Response & { statusCode: number; body: unknown };
  let nextError: unknown;
  await new Promise<void>((resolve) => {
    const next: NextFunction = (error?: unknown) => { nextError = error; resolve(); };
    const result = handler(req, response, next);
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      (result as Promise<unknown>).then(() => resolve(), (error) => { nextError = error; resolve(); });
    } else {
      queueMicrotask(resolve);
    }
  });
  return { response, error: nextError };
}

const orderId = '9ccac378-f23f-473b-95dd-dc1e50c9308f';
const customer = {
  id: '57efb17c-1b7e-4c09-b30c-4786b14ff630',
  email: 'customer-b@example.test',
  name: 'Customer B',
  role: 'CUSTOMER',
};

describe('CPE334 Lab 6 issue regression evidence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('REG-23-01 uses the created UUID, server status/total, and the order detail redirect', () => {
    const confirmation = buildOrderConfirmation({
      data: { id: orderId },
      status: 'PENDING',
      totalAmount: '178.00',
    });

    expect(confirmation).toEqual({
      orderId,
      status: 'PENDING',
      totalAmount: '178.00',
      detailHref: `/orders/${orderId}`,
    });

    const markup = renderToStaticMarkup(createElement(OrderConfirmationSummary, {
      orderId: confirmation.orderId,
      status: confirmation.status,
      totalAmount: confirmation.totalAmount,
    }));
    expect(markup).toContain(orderId);
    expect(markup).toContain('PENDING');
    expect(markup).toContain('฿178.00');
  });

  it('REG-23-02 retains the documented id and legacy orderId response fallbacks', () => {
    expect(buildOrderConfirmation({ id: orderId, status: 'PENDING', totalAmount: '178.00' }).orderId).toBe(orderId);
    expect(buildOrderConfirmation({ orderId, status: 'PENDING', totalAmount: '178.00' }).orderId).toBe(orderId);
  });

  it('REG-24-SEED-01 refreshes an existing seed user hash, name, and role', async () => {
    const originalEnvironment = {
      NODE_ENV: process.env.NODE_ENV,
      SEED_DEMO_DATA: process.env.SEED_DEMO_DATA,
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
      DEMO_USER_PASSWORD: process.env.DEMO_USER_PASSWORD,
      DEMO_USER_B_PASSWORD: process.env.DEMO_USER_B_PASSWORD,
    };
    process.env.NODE_ENV = 'test';
    process.env.SEED_DEMO_DATA = 'true';
    process.env.ADMIN_PASSWORD = randomBytes(24).toString('base64url');
    process.env.DEMO_USER_PASSWORD = randomBytes(24).toString('base64url');
    process.env.DEMO_USER_B_PASSWORD = randomBytes(24).toString('base64url');
    doubles.categoryUpsert.mockResolvedValue({ id: 'synthetic-category' });
    doubles.productUpsert.mockResolvedValue({});
    doubles.userUpsert.mockResolvedValue({});
    doubles.disconnect.mockResolvedValue(undefined);
    doubles.bcryptHash.mockResolvedValue('fixture-bcrypt-hash');

    try {
      vi.resetModules();
      await import('../prisma/seed');
      await vi.waitFor(() => expect(doubles.userUpsert).toHaveBeenCalledTimes(3));

      const customerBCall = doubles.userUpsert.mock.calls
        .map(([args]) => args as { where: { email: string }; update: Record<string, unknown> })
        .find(({ where }) => where.email === 'customer-b@example.com');
      expect(customerBCall?.update).toEqual({
        name: 'Demo Customer B',
        role: 'CUSTOMER',
        passwordHash: 'fixture-bcrypt-hash',
      });
      await vi.waitFor(() => expect(doubles.disconnect).toHaveBeenCalled());
    } finally {
      for (const [key, value] of Object.entries(originalEnvironment)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it('REG-24-ME-01 returns the authenticated user identity and role from the access_token cookie', async () => {
    const jwtSecret = randomBytes(32).toString('hex');
    process.env.JWT_SECRET = jwtSecret;
    doubles.userFindUnique.mockResolvedValue(customer);
    const token = jwt.sign({ userId: customer.id, role: customer.role }, jwtSecret, { expiresIn: '5m' });

    const { response, error } = await invokeMe(`access_token=${token}`);

    expect(error).toBeUndefined();
    expect(response.statusCode).toBe(200);
    expect((response.body as { data: unknown }).data).toEqual(customer);
    expect((response.body as { data: Record<string, unknown> }).data).not.toHaveProperty('passwordHash');
    expect(doubles.userFindUnique).toHaveBeenCalledWith({
      where: { id: customer.id },
      select: { id: true, email: true, name: true, role: true },
    });
  });

  it('REG-24-ME-02 denies a missing access_token with UNAUTHENTICATED', async () => {
    const previousSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    try {
      const { error } = await invokeMe();
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
      expect(doubles.userFindUnique).not.toHaveBeenCalled();
    } finally {
      if (previousSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previousSecret;
    }
  });
});
```

## 3. Focused fix diff / การเปลี่ยนแปลงที่เกี่ยวข้อง

This is the focused `git diff 113a72a ab3e0cc1990d1bb4bfdd841fabbd9d3cfab84e95` for the order confirmation, auth navigation, seed upsert, auth profile route, and proxy configuration paths.

```diff
diff --git a/client/app/auth-header.tsx b/client/app/auth-header.tsx
new file mode 100644
index 0000000..bf9489a
--- /dev/null
+++ b/client/app/auth-header.tsx
@@ -0,0 +1,46 @@
+'use client';
+
+import Link from 'next/link';
+import { useCallback, useEffect, useState } from 'react';
+import { AUTH_STATE_CHANGED, AuthUser } from './auth-state';
+import { LogoutButton } from './logout-button';
+
+export function AuthHeader() {
+  const [user, setUser] = useState<AuthUser | null>(null);
+
+  const refresh = useCallback(async () => {
+    try {
+      const response = await fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' });
+      if (!response.ok) {
+        setUser(null);
+        return;
+      }
+      const body = await response.json();
+      setUser(body.data as AuthUser);
+    } catch {
+      setUser(null);
+    }
+  }, []);
+
+  useEffect(() => {
+    void refresh();
+    const onAuthChanged = (event: Event) => {
+      const changed = event as CustomEvent<AuthUser | null>;
+      if (changed.detail === null) setUser(null);
+      else if (changed.detail) setUser(changed.detail);
+      else void refresh();
+    };
+    window.addEventListener(AUTH_STATE_CHANGED, onAuthChanged);
+    return () => window.removeEventListener(AUTH_STATE_CHANGED, onAuthChanged);
+  }, [refresh]);
+
+  return <div className="flex flex-wrap items-center gap-5 text-base font-semibold">
+    <Link className="hover:underline" href="/products">Menu</Link>
+    {user?.role === 'ADMIN'
+      ? <Link className="hover:underline" href="/admin/orders">Manage orders</Link>
+      : <Link className="hover:underline" href="/order">Place an order</Link>}
+    {user
+      ? <><span aria-label="Signed-in user" className="text-sm text-stone-700">{user.name} · {user.role}</span><LogoutButton /></>
+      : <Link className="hover:underline" href="/login">Sign in</Link>}
+  </div>;
+}
diff --git a/client/app/auth-state.ts b/client/app/auth-state.ts
new file mode 100644
index 0000000..54ef1c4
--- /dev/null
+++ b/client/app/auth-state.ts
@@ -0,0 +1,12 @@
+export type AuthUser = {
+  id: string;
+  email: string;
+  name: string;
+  role: 'CUSTOMER' | 'ADMIN';
+};
+
+export const AUTH_STATE_CHANGED = 'good-table:auth-state-changed';
+
+export function notifyAuthStateChanged(user: AuthUser | null): void {
+  window.dispatchEvent(new CustomEvent<AuthUser | null>(AUTH_STATE_CHANGED, { detail: user }));
+}
diff --git a/client/app/layout.tsx b/client/app/layout.tsx
index 49f68ba..9632330 100644
--- a/client/app/layout.tsx
+++ b/client/app/layout.tsx
@@ -2,8 +2,8 @@ import type { Metadata } from 'next';
 import './globals.css';
 import Link from 'next/link';
-import { LogoutButton } from './logout-button';
+import { AuthHeader } from './auth-header';
 
 export const metadata: Metadata = { title: 'Good Table | Food ordering', description: 'A simple, comfortable food ordering experience.' };
 export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
-  return <html lang="en"><body><header className="border-b border-stone-200 bg-[#fffefa]"><nav aria-label="Main navigation" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5"><Link href="/products" className="text-2xl font-bold tracking-tight text-stone-800">Good Table</Link><div className="flex flex-wrap items-center gap-5 text-base font-semibold"><Link className="hover:underline" href="/products">Menu</Link><Link className="hover:underline" href="/order">Place an order</Link><Link className="hover:underline" href="/admin/orders">Manage orders</Link><Link className="hover:underline" href="/login">Sign in</Link><LogoutButton /></div></nav></header><main className="mx-auto min-h-[calc(100vh-160px)] max-w-6xl px-6 py-10">{children}</main><footer className="border-t border-stone-200 bg-[#fffefa] px-6 py-6 text-center text-stone-600">Good food, made simple.</footer></body></html>;
+  return <html lang="en"><body><header className="border-b border-stone-200 bg-[#fffefa]"><nav aria-label="Main navigation" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5"><Link href="/products" className="text-2xl font-bold tracking-tight text-stone-800">Good Table</Link><AuthHeader /></nav></header><main className="mx-auto min-h-[calc(100vh-160px)] max-w-6xl px-6 py-10">{children}</main><footer className="border-t border-stone-200 bg-[#fffefa] px-6 py-6 text-center text-stone-600">Good food, made simple.</footer></body></html>;
 }
diff --git a/client/app/logout-button.tsx b/client/app/logout-button.tsx
index 4bde8b6..d0be016 100644
--- a/client/app/logout-button.tsx
+++ b/client/app/logout-button.tsx
@@ -1,3 +1,26 @@
 'use client';
 import { useState } from 'react';
-export function LogoutButton() { const [message, setMessage] = useState(''); async function logout() { setMessage(''); try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }); setMessage('Signed out.'); } catch { setMessage('Could not sign out. Please try again.'); } } return <span className="flex items-center gap-2"><button onClick={logout} className="min-h-11 rounded-lg border border-stone-400 px-4 text-base hover:bg-stone-100">Sign out</button><span role="status" className="sr-only">{message}</span></span>; }
+import { useRouter } from 'next/navigation';
+import { notifyAuthStateChanged } from './auth-state';
+
+export function LogoutButton() {
+  const [message, setMessage] = useState('');
+  const [busy, setBusy] = useState(false);
+  const router = useRouter();
+  async function logout() {
+    setMessage('');
+    setBusy(true);
+    try {
+      const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
+      if (!response.ok) throw new Error('Sign out failed');
+      notifyAuthStateChanged(null);
+      router.push('/login');
+      router.refresh();
+    } catch {
+      setMessage('Could not sign out. Please try again.');
+    } finally {
+      setBusy(false);
+    }
+  }
+  return <span className="flex items-center gap-2"><button onClick={logout} disabled={busy} className="min-h-11 rounded-lg border border-stone-400 px-4 text-base hover:bg-stone-100 disabled:opacity-60">Sign out</button><span role="status" className="sr-only">{message}</span></span>;
+}
diff --git a/client/app/order/page.tsx b/client/app/order/page.tsx
index a6ab9e1..a5ccebe 100644
--- a/client/app/order/page.tsx
+++ b/client/app/order/page.tsx
@@ -1,9 +1,10 @@
 'use client';
 import { FormEvent, useEffect, useMemo, useState } from 'react';
-import { api, Product } from '../api';
-export default function OrderPage() { const [products, setProducts] = useState<Product[]>([]); const [quantities, setQuantities] = useState<Record<string, number>>({}); const [message, setMessage] = useState(''); const [success, setSuccess] = useState(false); const [busy, setBusy] = useState(false);
+import { useRouter } from 'next/navigation';
+import { api, ApiRequestError, Product } from '../api';
+export default function OrderPage() { const router = useRouter(); const [products, setProducts] = useState<Product[]>([]); const [quantities, setQuantities] = useState<Record<string, number>>({}); const [message, setMessage] = useState(''); const [success, setSuccess] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { api<Product[]>('/v1/products?limit=100').then(setProducts).catch(e => setMessage(e.message)); }, []);
  const total = useMemo(() => products.reduce((sum, p) => sum + Number(p.price) * (quantities[p.id] || 0), 0), [products, quantities]);
- async function submit(event: FormEvent) { event.preventDefault(); setMessage(''); setSuccess(false); const items = Object.entries(quantities).filter(([, quantity]) => quantity > 0).map(([productId, quantity]) => ({ productId, quantity })); if (!items.length) { setMessage('Choose at least one item and quantity.'); return; } setBusy(true); try { const result = await api<{ orderId: string; totalAmount: string }>('/orders', { method: 'POST', body: JSON.stringify({ items }) }); setSuccess(true); setMessage(`Order placed successfully. Order number ${result.orderId}. Total ฿${result.totalAmount}.`); setQuantities({}); } catch (e) { setMessage(e instanceof Error ? e.message : 'We could not place your order.'); } finally { setBusy(false); } }
+ async function submit(event: FormEvent) { event.preventDefault(); setMessage(''); setSuccess(false); const items = Object.entries(quantities).filter(([, quantity]) => quantity > 0).map(([productId, quantity]) => ({ productId, quantity })); if (!items.length) { setMessage('Choose at least one item and quantity.'); return; } setBusy(true); try { const result = await api<{ data?: { id?: string }; id?: string; orderId?: string; status: string; totalAmount: string }>('/orders', { method: 'POST', body: JSON.stringify({ items }) }); const orderId = result.data?.id ?? result.id ?? result.orderId; if (!orderId) throw new Error('Order was created, but the response did not include an order ID.'); setSuccess(true); setMessage(`Order placed successfully. Order ID ${orderId}. Status ${result.status}. Total ฿${result.totalAmount}.`); setQuantities({}); router.push(`/orders/${encodeURIComponent(orderId)}`); router.refresh(); } catch (e) { if (e instanceof ApiRequestError && e.status === 401) { router.push('/login'); return; } if (e instanceof ApiRequestError && e.status === 409) { api<Product[]>('/v1/products?limit=100').then(setProducts).catch(() => undefined); } setMessage(e instanceof Error ? e.message : 'We could not place your order.'); } finally { setBusy(false); } }
  return <section className="mx-auto max-w-3xl"><p className="font-bold uppercase tracking-widest text-amber-800">Checkout</p><h1 className="mt-2 text-4xl font-bold">Place an order</h1><p className="mb-8 mt-3 text-stone-700">Choose the quantity for each item. Prices are calculated by the kitchen when your order is placed.</p>{message && <div role={success ? 'status' : 'alert'} className={`mb-6 rounded-lg border-2 p-5 font-semibold ${success ? 'border-green-700 bg-green-50 text-green-950' : 'border-red-700 bg-red-50 text-red-950'}`}>{message}</div>}<form onSubmit={submit} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"><div className="divide-y divide-stone-200">{products.map(p => <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-5"><div><h2 className="text-xl font-bold">{p.name}</h2><p className="text-stone-700">฿{Number(p.price).toFixed(2)} each · {p.stockQuantity > 0 ? `${p.stockQuantity} available` : 'Out of stock'}</p></div><label className="font-semibold">Quantity<input aria-label={`${p.name} quantity`} className="ml-3 min-h-12 w-24 rounded-lg border border-stone-500 px-3" type="number" min="0" max={p.stockQuantity} value={quantities[p.id] || 0} disabled={p.stockQuantity < 1} onChange={e => setQuantities({ ...quantities, [p.id]: Number(e.target.value) })} /></label></div>)}</div><div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-stone-300 pt-6"><p className="text-2xl font-bold">Estimated total ฿{total.toFixed(2)}</p><button disabled={busy} className="min-h-14 rounded-lg bg-amber-800 px-8 font-bold text-white hover:bg-amber-900 disabled:opacity-60">{busy ? 'Placing order…' : 'Place order'}</button></div><p className="mt-4 text-base text-stone-600">You’ll need to sign in before placing your order.</p></form></section>;
 }
diff --git a/client/app/orders/[id]/page.tsx b/client/app/orders/[id]/page.tsx
new file mode 100644
index 0000000..d1cbcb6
--- /dev/null
+++ b/client/app/orders/[id]/page.tsx
@@ -0,0 +1,32 @@
+'use client';
+
+import { useParams } from 'next/navigation';
+import { useEffect, useState } from 'react';
+import { api, Order } from '../../api';
+
+export default function OrderConfirmationPage() {
+  const params = useParams<{ id: string }>();
+  const orderId = params.id;
+  const [order, setOrder] = useState<Order | null>(null);
+  const [error, setError] = useState('');
+
+  useEffect(() => {
+    if (!orderId) return;
+    api<Order>(`/orders/${encodeURIComponent(orderId)}`)
+      .then(setOrder)
+      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load this order.'));
+  }, [orderId]);
+
+  if (error) return <section className="mx-auto max-w-2xl" role="alert"><h1 className="text-3xl font-bold">Order unavailable</h1><p className="mt-4 text-stone-700">{error}</p></section>;
+  if (!order) return <p role="status">Loading order confirmation…</p>;
+
+  return <section className="mx-auto max-w-2xl rounded-2xl border border-green-300 bg-white p-8 shadow-sm sm:p-12">
+    <p className="font-bold uppercase tracking-widest text-green-800">Order confirmed</p>
+    <h1 className="mt-2 text-4xl font-bold">Thank you for your order</h1>
+    <dl className="mt-8 space-y-5 text-lg">
+      <div><dt className="font-semibold text-stone-600">Order ID</dt><dd className="mt-1 break-all font-mono" data-testid="order-id">{order.id}</dd></div>
+      <div><dt className="font-semibold text-stone-600">Status</dt><dd className="mt-1 font-bold">{order.status}</dd></div>
+      <div><dt className="font-semibold text-stone-600">Total</dt><dd className="mt-1 text-2xl font-bold">฿{Number(order.totalAmount).toFixed(2)}</dd></div>
+    </dl>
+  </section>;
+}
diff --git a/server/prisma/seed.ts b/server/prisma/seed.ts
index 53cea38..aa34b49 100644
--- a/server/prisma/seed.ts
+++ b/server/prisma/seed.ts
@@ -83,5 +83,9 @@ async function seed(): Promise<void> {
     await prisma.user.upsert({
       where: { email: account.email },
-      update: {},
+      update: {
+        name: account.name,
+        role: account.role,
+        passwordHash,
+      },
       create: {
         email: account.email,
diff --git a/server/src/app.ts b/server/src/app.ts
index 6bf6492..870a6c9 100644
--- a/server/src/app.ts
+++ b/server/src/app.ts
@@ -11,4 +11,5 @@ import productRoutes from './routes/productRoutes';
 const app = express();
 
+app.set('trust proxy', 1);
 app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
 app.use(express.json());
diff --git a/server/src/routes/authRoutes.ts b/server/src/routes/authRoutes.ts
index 90f01f1..13eecec 100644
--- a/server/src/routes/authRoutes.ts
+++ b/server/src/routes/authRoutes.ts
@@ -6,8 +6,11 @@ import { ApiError, validationError } from '../lib/errors';
 import { asyncHandler, isPlainObject } from '../lib/http';
 import {
+  ACCESS_TOKEN_COOKIE,
   ACCESS_TOKEN_TTL_SECONDS,
   clearAccessTokenCookie,
+  readCookie,
   setAccessTokenCookie,
 } from '../lib/cookies';
+import { Role } from '@prisma/client';
 
 const router = Router();
@@ -99,4 +102,33 @@ router.post(
 );
 
+router.get(
+  '/me',
+  asyncHandler(async (req, res) => {
+    const token = readCookie(req, ACCESS_TOKEN_COOKIE);
+    const secret = getJwtSecret();
+    let decoded: unknown;
+    try {
+      if (!token) throw new Error('Missing access token');
+      decoded = jwt.verify(token, secret);
+    } catch {
+      throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication required.');
+    }
+
+    if (!isPlainObject(decoded) || typeof decoded.userId !== 'string' ||
+      (decoded.role !== Role.CUSTOMER && decoded.role !== Role.ADMIN)) {
+      throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication required.');
+    }
+
+    const user = await prisma.user.findUnique({
+      where: { id: decoded.userId },
+      select: { id: true, email: true, name: true, role: true },
+    });
+    if (!user) {
+      throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication required.');
+    }
+    res.status(200).json({ success: true, data: user });
+  }),
+);
+
 router.post('/logout', (_req, res) => {
   clearAccessTokenCookie(res);
```

## 4. Deployment and smoke-check record / บันทึก deploy ที่มี

The following deployment details were supplied in the project/UAT handoff and screenshot evidence; they were not obtained by running `gh` or `gcloud` in this workspace:

| Item | Supplied evidence |
|---|---|
| GitHub Actions workflow | `Deploy demo`, run `46121352266` |
| Corrected release source | `09c173b6bd4b5c78af74ef83c828a81c828bb55` (short `09c173b`) |
| Cloud Run revision | `food-ordering-00013-7xn`, reported at 100% traffic |
| Image digest | `sha256:d57ebeef3852f6352b8de3cbd79ffba81d4aeaa9094a3bd2fa67977514a34e94` |
| Seed job | `food-ordering-migrate`; supplied output: `Ensured 7 menu items and 3 account(s)`; Customer B sign-in reported successful |
| Partner retest | TH-040 supplied Issue #23/#24 retest and acceptance observations; see Part C screenshots and records |

Available local merge history (`git log --merges --oneline -5`):

```text
c140c16 Merge pull request #21 from supxrpoxm/chore/food-ordering-cloud-resources
bf2c67b Merge pull request #19 from supxrpoxm/staging
b8fdaa0 Merge pull request #18 from supxrpoxm/fix/ci-docker-build
5fbaba2 Merge pull request #17 from supxrpoxm/ci/fix-workflow
a5671a7 Merge pull request #16 from supxrpoxm/revert-15-update
```

This local merge list does not establish that Issues #23/#24 were merged through a particular PR. `gh` and `gcloud` executables were unavailable in the workspace, and GitHub network access could not resolve; therefore no live workflow job log, PR review, or Cloud Run API output is claimed here.

## 5. Live smoke attempt from this workspace / ผลตรวจ endpoint สด

Commands attempted:

```text
curl.exe -i --max-time 15 https://food-ordering-905668196750.asia-southeast1.run.app/api/health
curl.exe -i --max-time 15 https://food-ordering-905668196750.asia-southeast1.run.app/api/ready
```

Observed output for each command:

```text
curl: (6) Could not resolve host: food-ordering-905668196750.asia-southeast1.run.app
```

These live checks were blocked at DNS resolution in this environment. No HTTP status or response body was obtained. The supplied deploy/partner evidence above is retained with that limitation clearly stated.

## 6. Verbatim partner screenshot evidence / ข้อความจากภาพ

Partner comments readable in screenshots are transcribed in Part C with their original screenshots embedded immediately beneath each transcription (`EVID-C-02.png`, `EVID-C-03.png`). They document the #23 retest and `UAT Sprint 1: Accepted` decision. Full GitHub issue threads for #48, #23, and #24 could not be fetched from this workspace; absent text is not fabricated.
