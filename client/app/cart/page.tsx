'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiRequestError, CartSummary } from '../api';
import { notifyCartStateChanged } from '../auth-state';
import { buildOrderConfirmation } from '../order/confirmation';

export default function CartPage() {
  const router = useRouter();
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);

  const loadCart = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<CartSummary>('/cart');
      setCart(data);
      setError('');
      setNeedsLogin(false);
      notifyCartStateChanged(data.itemCount);
    } catch (cause: unknown) {
      if (cause instanceof ApiRequestError && cause.status === 401) {
        setNeedsLogin(true);
        setCart(null);
        setError('Please sign in with a customer account to view your cart.');
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not load your cart.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  async function updateQuantity(productId: string, quantity: number) {
    if (quantity < 1) return;
    setBusyId(productId);
    setError('');
    setMessage('');
    try {
      const updated = await api<CartSummary>(`/cart/items/${encodeURIComponent(productId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      });
      setCart(updated);
      notifyCartStateChanged(updated.itemCount);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not update item quantity.');
      void loadCart();
    } finally {
      setBusyId(null);
    }
  }

  async function removeItem(productId: string) {
    setBusyId(productId);
    setError('');
    setMessage('');
    try {
      const updated = await api<CartSummary>(`/cart/items/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
      });
      setCart(updated);
      notifyCartStateChanged(updated.itemCount);
      setMessage('Item removed from your cart.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not remove item.');
    } finally {
      setBusyId(null);
    }
  }

  async function clearCart() {
    setBusyId('clear');
    setError('');
    setMessage('');
    try {
      const cleared = await api<CartSummary>('/cart', { method: 'DELETE' });
      setCart(cleared);
      notifyCartStateChanged(0);
      setMessage('Your cart has been cleared.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not clear cart.');
    } finally {
      setBusyId(null);
    }
  }

  async function checkout() {
    setCheckingOut(true);
    setError('');
    setMessage('');
    try {
      const result = await api<{
        data?: { id?: string };
        id?: string;
        orderId?: string;
        status: string;
        totalAmount: string;
      }>('/cart/checkout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const confirmation = buildOrderConfirmation(result);
      notifyCartStateChanged(0);
      router.push(confirmation.detailHref);
      router.refresh();
    } catch (cause: unknown) {
      if (cause instanceof ApiRequestError && cause.status === 401) {
        router.push('/login');
        return;
      }
      setError(cause instanceof Error ? cause.message : 'Could not complete cart checkout.');
      void loadCart();
    } finally {
      setCheckingOut(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl">
      <p className="font-bold uppercase tracking-widest text-amber-800">Shopping Cart</p>
      <h1 className="mt-2 text-4xl font-bold">Your cart</h1>
      <p className="mb-8 mt-3 text-stone-700">
        Your items are saved to your account. Final prices and stock availability are verified by the kitchen at checkout.
      </p>

      {message && (
        <div role="status" className="mb-6 rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950">
          {message}
        </div>
      )}

      {error && (
        <div role="alert" className="mb-6 rounded-lg border-2 border-red-700 bg-red-50 p-4 font-semibold text-red-950">
          <p>{error}</p>
          {needsLogin && (
            <Link className="mt-3 inline-block rounded-lg bg-amber-800 px-5 py-2 font-bold text-white hover:bg-amber-900" href="/login">
              Sign in
            </Link>
          )}
        </div>
      )}

      {loading && <p role="status">Loading your cart…</p>}

      {!loading && cart && cart.items.length === 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <p className="text-xl font-semibold text-stone-800">Your cart is empty.</p>
          <p className="mt-2 text-stone-600">Browse the menu to add dishes to your cart.</p>
          <Link className="mt-5 inline-block rounded-lg bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900" href="/products">
            Browse menu
          </Link>
        </div>
      )}

      {!loading && cart && cart.items.length > 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="divide-y divide-stone-200">
            {cart.items.map((item) => {
              const isBusy = busyId === item.productId || checkingOut;
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                  <div>
                    <h2 className="text-xl font-bold">{item.name}</h2>
                    <p className="text-stone-700">
                      ฿{item.unitPrice} each · {item.stockQuantity} in stock · Subtotal{' '}
                      <span className="font-bold">฿{item.lineTotal}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label={`Decrease quantity for ${item.name}`}
                      disabled={isBusy || item.quantity <= 1}
                      onClick={() => void updateQuantity(item.productId, item.quantity - 1)}
                      className="min-h-10 min-w-10 rounded-lg border border-stone-400 px-3 font-bold hover:bg-stone-100 disabled:opacity-50"
                    >
                      −
                    </button>
                    <span className="min-w-8 text-center font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      aria-label={`Increase quantity for ${item.name}`}
                      disabled={isBusy || item.quantity >= item.stockQuantity}
                      onClick={() => void updateQuantity(item.productId, item.quantity + 1)}
                      className="min-h-10 min-w-10 rounded-lg border border-stone-400 px-3 font-bold hover:bg-stone-100 disabled:opacity-50"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void removeItem(item.productId)}
                      className="ml-2 min-h-10 rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-stone-300 pt-6">
            <div>
              <p className="text-sm font-semibold text-stone-600">{cart.itemCount} item(s)</p>
              <p className="text-2xl font-bold">Total ฿{cart.totalAmount}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busyId !== null || checkingOut}
                onClick={() => void clearCart()}
                className="min-h-12 rounded-lg border border-stone-400 px-5 font-semibold text-stone-800 hover:bg-stone-100 disabled:opacity-50"
              >
                Clear cart
              </button>
              <button
                type="button"
                disabled={busyId !== null || checkingOut}
                onClick={() => void checkout()}
                className="min-h-14 rounded-lg bg-amber-800 px-8 font-bold text-white hover:bg-amber-900 disabled:opacity-60"
              >
                {checkingOut ? 'Checking out…' : 'Checkout cart'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
