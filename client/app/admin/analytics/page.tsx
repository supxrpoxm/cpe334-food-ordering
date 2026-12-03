'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, SalesAnalyticsSummary } from '../../api';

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

export default function AdminAnalyticsPage() {
  const [summary, setSummary] = useState<SalesAnalyticsSummary | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async (from: string, to: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const loaded = await api<SalesAnalyticsSummary>(
        `/v1/admin/analytics/summary${qs}`,
      );
      setSummary(loaded);
      setError('');
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to load sales analytics.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary('', '');
  }, [loadSummary]);

  function handleFilter(event: FormEvent) {
    event.preventDefault();
    void loadSummary(fromDate, toDate);
  }

  function handleReset() {
    setFromDate('');
    setToDate('');
    void loadSummary('', '');
  }

  return (
    <section className="space-y-8">
      <div>
        <p className="font-bold uppercase tracking-widest text-amber-800">
          Administration · Sprint 3 (F-11)
        </p>
        <h1 className="mb-2 mt-2 text-4xl font-bold">
          Sales Analytics Dashboard
        </h1>
        <p className="text-stone-700">
          Server-aggregated revenue, order lifecycle distribution, refund
          totals, and top-selling menu items directly from PostgreSQL.
        </p>
      </div>

      <form
        onSubmit={handleFilter}
        className="flex flex-wrap items-end gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
      >
        <label className="flex flex-col text-sm font-semibold text-stone-700">
          From date
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 min-h-11 rounded-lg border border-stone-400 px-3 text-base font-normal"
          />
        </label>
        <label className="flex flex-col text-sm font-semibold text-stone-700">
          To date
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1 min-h-11 rounded-lg border border-stone-400 px-3 text-base font-normal"
          />
        </label>
        <button
          type="submit"
          className="min-h-11 rounded-lg bg-amber-800 px-5 font-bold text-white hover:bg-amber-900"
        >
          Apply filter
        </button>
        {(fromDate || toDate) && (
          <button
            type="button"
            onClick={handleReset}
            className="min-h-11 rounded-lg border border-stone-400 bg-white px-5 font-bold text-stone-800 hover:bg-stone-100"
          >
            Clear
          </button>
        )}
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-lg border-2 border-red-700 bg-red-50 p-4 text-red-950"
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
        <p role="status">Loading sales analytics…</p>
      ) : (
        summary && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-semibold text-stone-600">
                  Gross Revenue (Paid/Shipped/Completed)
                </p>
                <p className="mt-2 text-3xl font-bold text-green-900">
                  ฿{summary.totalRevenue}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-semibold text-stone-600">
                  Approved Refunds
                </p>
                <p className="mt-2 text-3xl font-bold text-red-800">
                  ฿{summary.refundSummary.refundedAmount}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-semibold text-stone-600">
                  Net Revenue
                </p>
                <p className="mt-2 text-3xl font-bold text-stone-900">
                  ฿{summary.netRevenue}
                </p>
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-semibold text-stone-600">
                  Total Orders
                </p>
                <p className="mt-2 text-3xl font-bold text-amber-900">
                  {summary.totalOrders}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-2xl font-bold">
                  Order status distribution
                </h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Object.entries(summary.ordersByStatus).map(
                    ([status, count]) => (
                      <div
                        key={status}
                        className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-center"
                      >
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            STATUS_BADGE[status] || 'bg-stone-200 text-stone-900'
                          }`}
                        >
                          {status}
                        </span>
                        <p className="mt-2 text-2xl font-bold text-stone-900">
                          {count}
                        </p>
                      </div>
                    ),
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-2xl font-bold">Refund overview</h2>
                <dl className="grid grid-cols-3 gap-4 text-center">
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <dt className="text-xs font-bold uppercase text-amber-900">
                      Requested
                    </dt>
                    <dd className="mt-1 text-3xl font-bold text-amber-950">
                      {summary.refundSummary.requested}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                    <dt className="text-xs font-bold uppercase text-green-900">
                      Approved
                    </dt>
                    <dd className="mt-1 text-3xl font-bold text-green-950">
                      {summary.refundSummary.approved}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                    <dt className="text-xs font-bold uppercase text-red-900">
                      Rejected
                    </dt>
                    <dd className="mt-1 text-3xl font-bold text-red-950">
                      {summary.refundSummary.rejected}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-2xl font-bold">
                Top-selling menu items (Paid/Shipped/Completed orders)
              </h2>
              {summary.topProducts.length === 0 ? (
                <p className="text-stone-600">
                  No paid or completed orders in the selected period.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                    <thead className="bg-stone-100">
                      <tr>
                        <th className="px-4 py-3 font-bold">#</th>
                        <th className="px-4 py-3 font-bold">Menu Item</th>
                        <th className="px-4 py-3 font-bold text-right">
                          Units Sold
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Revenue
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {summary.topProducts.map((item, idx) => (
                        <tr key={item.productId}>
                          <td className="px-4 py-3 font-mono font-bold">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-3 font-semibold">
                            {item.name}
                          </td>
                          <td className="px-4 py-3 text-right font-mono">
                            {item.unitsSold}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-green-900">
                            ฿{item.revenue}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )
      )}
    </section>
  );
}
