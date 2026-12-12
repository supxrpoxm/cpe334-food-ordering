'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, Order } from '../../api';

const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'PAID',
  'SHIPPED',
  'COMPLETED',
  'CANCELLED',
] as const;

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
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const reload = useCallback(async (filter: string) => {
    setLoading(true);
    try {
      const qs = filter ? `?status=${encodeURIComponent(filter)}` : '';
      setOrders(await api<Order[]>(`/v1/admin/orders${qs}`));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload(statusFilter);
  }, [reload, statusFilter]);

  async function update(id: string, status: string) {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      const result = await api<{
        currentStatus?: string;
        stockRestored?: boolean;
      }>(`/v1/admin/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (result?.currentStatus === 'CANCELLED' && result?.stockRestored) {
        setNotice(
          `Order ${id.slice(0, 8).toUpperCase()} cancelled and reserved item stock was restored.`,
        );
      }
      await reload(statusFilter);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update order.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <p className="font-bold uppercase tracking-widest text-amber-800">
        Administration
      </p>
      <h1 className="mb-3 mt-2 text-4xl font-bold">Order management</h1>
      <p className="mb-6 text-stone-700">
        Review orders, filter by status, and update fulfillment progress.
      </p>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-3 font-semibold text-stone-800">
          Filter by status
          <select
            aria-label="Filter orders by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-11 rounded-lg border border-stone-400 bg-white px-3 font-normal text-stone-900"
          >
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>

      {notice && (
        <div
          role="status"
          className="mb-6 rounded-lg border-2 border-green-700 bg-green-50 p-5 font-semibold text-green-950"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border-2 border-red-700 bg-red-50 p-5 text-red-950"
        >
          {error}
          {error.toLowerCase().includes('authentication') && (
            <>
              {' '}
              <a className="font-bold underline" href="/login">
                Sign in
              </a>
            </>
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
            <caption className="sr-only">
              Customer orders and status management
            </caption>
            <thead className="bg-stone-100">
              <tr>
                {[
                  'Order',
                  'Customer',
                  'Placed',
                  'Items',
                  'Total',
                  'Status',
                  'Update status',
                ].map((x) => (
                  <th key={x} scope="col" className="px-5 py-4 text-base font-bold">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {orders.map((order) => (
                <tr key={order.id}>
                  <td className="px-5 py-5 font-mono text-sm">
                    {order.id.slice(0, 8).toUpperCase()}
                  </td>
                  <td className="px-5 py-5 text-sm">
                    {order.userId.slice(0, 8)}
                  </td>
                  <td className="px-5 py-5">
                    {new Date(order.createdAt).toLocaleString()}
                  </td>
                  <td className="px-5 py-5">
                    {order.items.reduce((sum, i) => sum + i.quantity, 0)} items
                  </td>
                  <td className="px-5 py-5 font-bold">
                    ฿{Number(order.totalAmount).toFixed(2)}
                  </td>
                  <td className="px-5 py-5">
                    <span
                      className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${
                        statusColor[order.status] ||
                        'bg-stone-200 text-stone-900'
                      }`}
                    >
                      {order.status}
                    </span>
                  </td>
                  <td className="px-5 py-5">
                    <label className="sr-only" htmlFor={`status-${order.id}`}>
                      Update status for order {order.id.slice(0, 8)}
                    </label>
                    <select
                      id={`status-${order.id}`}
                      disabled={
                        !transitions[order.status]?.length ||
                        busyId === order.id
                      }
                      value=""
                      onChange={(e) => {
                        if (e.target.value) void update(order.id, e.target.value);
                      }}
                      className="min-h-12 rounded-lg border border-stone-500 bg-white px-3"
                    >
                      <option value="">
                        {transitions[order.status]?.length
                          ? 'Choose status'
                          : 'No further changes'}
                      </option>
                      {(transitions[order.status] || []).map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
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
