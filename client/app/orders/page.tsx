'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiRequestError, Order } from '../api';

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-950',
  CONFIRMED: 'bg-blue-100 text-blue-950',
  PREPARING: 'bg-violet-100 text-violet-950',
  READY: 'bg-cyan-100 text-cyan-950',
  PAID: 'bg-green-100 text-green-950',
  SHIPPED: 'bg-indigo-100 text-indigo-950',
  COMPLETED: 'bg-emerald-100 text-emerald-950',
  CANCELLED: 'bg-red-100 text-red-950',
};

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requiresAuth, setRequiresAuth] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const loaded = await api<Order[]>('/orders');
        if (!active) return;
        setOrders(loaded);
        setError('');
        setRequiresAuth(false);
      } catch (cause: unknown) {
        if (!active) return;
        if (cause instanceof ApiRequestError && cause.status === 401) {
          setRequiresAuth(true);
        }
        setError(
          cause instanceof Error ? cause.message : 'Unable to load your orders.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="space-y-6">
      <div>
        <p className="font-bold uppercase tracking-widest text-amber-800">
          Customer account
        </p>
        <h1 className="mt-2 text-4xl font-bold">My orders</h1>
        <p className="mt-2 text-stone-700">
          View your persisted orders, check payment and fulfillment status, or
          open an order to pay, cancel, or request a refund.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border-2 border-red-700 bg-red-50 p-5 text-red-950"
        >
          {error}
          {requiresAuth && (
            <>
              {' '}
              <Link className="font-bold underline" href="/login">
                Sign in
              </Link>
            </>
          )}
        </div>
      )}

      {loading ? (
        <p role="status">Loading your orders…</p>
      ) : (
        !error &&
        (orders.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
            <p className="text-lg font-semibold text-stone-800">
              You have not placed any orders yet.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/products"
                className="rounded-lg bg-amber-800 px-5 py-2.5 font-bold text-white hover:bg-amber-900"
              >
                Browse menu
              </Link>
              <Link
                href="/order"
                className="rounded-lg border border-stone-400 px-5 py-2.5 font-bold text-stone-800 hover:bg-stone-100"
              >
                Place an order
              </Link>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-300 bg-white shadow-sm">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <caption className="sr-only">Your persisted orders</caption>
              <thead className="bg-stone-100">
                <tr>
                  <th scope="col" className="px-5 py-4 text-base font-bold">
                    Order
                  </th>
                  <th scope="col" className="px-5 py-4 text-base font-bold">
                    Placed
                  </th>
                  <th scope="col" className="px-5 py-4 text-base font-bold">
                    Items
                  </th>
                  <th scope="col" className="px-5 py-4 text-base font-bold">
                    Total
                  </th>
                  <th scope="col" className="px-5 py-4 text-base font-bold">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-4 text-base font-bold">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-5 py-4 font-mono text-sm font-bold">
                      {order.id.slice(0, 8).toUpperCase()}
                    </td>
                    <td className="px-5 py-4 text-sm text-stone-700">
                      {new Date(order.createdAt).toLocaleString()}
                    </td>
                    <td className="px-5 py-4">
                      {order.items.reduce((sum, item) => sum + item.quantity, 0)}{' '}
                      item(s)
                    </td>
                    <td className="px-5 py-4 font-bold">
                      ฿{Number(order.totalAmount).toFixed(2)}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${
                          STATUS_BADGE[order.status] ||
                          'bg-stone-200 text-stone-900'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <Link
                        href={`/orders/${order.id}`}
                        className="font-bold text-amber-800 underline hover:text-amber-950"
                      >
                        View details →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      )}
    </section>
  );
}
