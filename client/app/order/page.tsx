'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiRequestError, Product } from '../api';
import type { AuthUser } from '../auth-state';
import { buildOrderConfirmation } from './confirmation';

export default function OrderPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Product[]>('/v1/products?limit=100')
      .then(setProducts)
      .catch((e) => setMessage(e.message));
    fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        const body = await response.json();
        return (body.data as AuthUser) ?? null;
      })
      .then(setCurrentUser)
      .catch(() => setCurrentUser(null));
  }, []);

  const total = useMemo(
    () => products.reduce((sum, p) => sum + Number(p.price) * (quantities[p.id] || 0), 0),
    [products, quantities],
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setSuccess(false);
    const items = Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    if (!items.length) {
      setMessage('Choose at least one item and quantity.');
      return;
    }
    setBusy(true);
    try {
      const result = await api<{
        data?: { id?: string };
        id?: string;
        orderId?: string;
        status: string;
        totalAmount: string;
      }>('/orders', {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
      const confirmation = buildOrderConfirmation(result);
      setSuccess(true);
      setMessage(
        `Order placed successfully. Order ID ${confirmation.orderId}. Status ${confirmation.status}. Total ฿${confirmation.totalAmount}.`,
      );
      setQuantities({});
      router.push(confirmation.detailHref);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiRequestError && e.status === 401) {
        router.push('/login');
        return;
      }
      if (e instanceof ApiRequestError && e.status === 409) {
        api<Product[]>('/v1/products?limit=100').then(setProducts).catch(() => undefined);
      }
      setMessage(e instanceof Error ? e.message : 'We could not place your order.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl">
      <p className="font-bold uppercase tracking-widest text-amber-800">Checkout</p>
      <h1 className="mt-2 text-4xl font-bold">Place an order</h1>
      <p className="mb-8 mt-3 text-stone-700">
        Choose the quantity for each item. Prices are calculated by the kitchen when your order is placed.
      </p>
      {message && (
        <div
          role={success ? 'status' : 'alert'}
          className={`mb-6 rounded-lg border-2 p-5 font-semibold ${
            success
              ? 'border-green-700 bg-green-50 text-green-950'
              : 'border-red-700 bg-red-50 text-red-950'
          }`}
        >
          {message}
        </div>
      )}
      <form onSubmit={submit} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="divide-y divide-stone-200">
          {products.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
              <div>
                <h2 className="text-xl font-bold">{p.name}</h2>
                <p className="text-stone-700">
                  ฿{Number(p.price).toFixed(2)} each ·{' '}
                  {p.stockQuantity > 0 ? `${p.stockQuantity} available` : 'Out of stock'}
                </p>
              </div>
              <label className="font-semibold">
                Quantity
                <input
                  aria-label={`${p.name} quantity`}
                  className="ml-3 min-h-12 w-24 rounded-lg border border-stone-500 px-3"
                  type="number"
                  min="0"
                  max={p.stockQuantity}
                  value={quantities[p.id] || 0}
                  disabled={p.stockQuantity < 1}
                  onChange={(e) => setQuantities({ ...quantities, [p.id]: Number(e.target.value) })}
                />
              </label>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-stone-300 pt-6">
          <p className="text-2xl font-bold">Estimated total ฿{total.toFixed(2)}</p>
          <button
            disabled={busy}
            className="min-h-14 rounded-lg bg-amber-800 px-8 font-bold text-white hover:bg-amber-900 disabled:opacity-60"
          >
            {busy ? 'Placing order…' : 'Place order'}
          </button>
        </div>
        {!currentUser && (
          <p className="mt-4 text-base text-stone-600">You’ll need to sign in before placing your order.</p>
        )}
      </form>
    </section>
  );
}
