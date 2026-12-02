'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AdminRefundRequestRecord,
  api,
  ResolveRefundResponse,
} from '../../api';

const statusBadge: Record<string, string> = {
  REQUESTED: 'bg-amber-100 text-amber-950',
  APPROVED: 'bg-green-100 text-green-950',
  REJECTED: 'bg-red-100 text-red-950',
};

export default function AdminRefundsPage() {
  const [refunds, setRefunds] = useState<AdminRefundRequestRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [restockFlags, setRestockFlags] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const reload = useCallback(async (filter: string) => {
    setLoading(true);
    try {
      const qs = filter ? `?status=${encodeURIComponent(filter)}` : '';
      const loaded = await api<AdminRefundRequestRecord[]>(
        `/v1/admin/refunds${qs}`,
      );
      setRefunds(loaded);
      setError('');
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to load refund requests.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload(statusFilter);
  }, [reload, statusFilter]);

  async function resolve(id: string, decision: 'APPROVE' | 'REJECT') {
    setBusyId(id);
    setNotice('');
    setError('');
    try {
      const result = await api<ResolveRefundResponse>(
        `/v1/admin/refunds/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            decision,
            resolutionNote: notes[id] || undefined,
            restockItems: decision === 'APPROVE' ? Boolean(restockFlags[id]) : false,
          }),
        },
      );
      setNotice(
        `Refund for order ${result.orderId.slice(0, 8).toUpperCase()} marked ${result.status}${result.stockRestored ? ' and returned items were restored to stock.' : '.'}`,
      );
      await reload(statusFilter);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to resolve refund request.',
      );
    } finally {
      setBusyId('');
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <p className="font-bold uppercase tracking-widest text-amber-800">
          Administration · Sprint 3 (F-10)
        </p>
        <h1 className="mb-2 mt-2 text-4xl font-bold">
          Refund &amp; Return Management
        </h1>
        <p className="text-stone-700">
          Review customer post-payment refund requests, approve or reject with
          audit notes, and optionally restock returned items atomically.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-semibold text-stone-700">
          Filter by status
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ml-2 min-h-11 rounded-lg border border-stone-400 bg-white px-3 text-base font-normal"
          >
            <option value="">All requests</option>
            <option value="REQUESTED">REQUESTED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </label>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950"
        >
          {notice}
        </div>
      )}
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
        <p role="status">Loading refund requests…</p>
      ) : refunds.length === 0 ? (
        <p className="text-stone-600">No refund requests match the selected filter.</p>
      ) : (
        <div className="space-y-4">
          {refunds.map((refund) => (
            <article
              key={refund.id}
              className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-sm text-stone-600">
                    Order {refund.orderId.slice(0, 8).toUpperCase()} ·{' '}
                    {refund.orderStatus} · {refund.customerName} (
                    {refund.customerEmail})
                  </p>
                  <h2 className="mt-1 text-xl font-bold">
                    ฿{refund.amount} — {refund.reason}
                  </h2>
                  <p className="mt-1 text-xs text-stone-500">
                    Requested {new Date(refund.createdAt).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${
                    statusBadge[refund.status] || 'bg-stone-200 text-stone-900'
                  }`}
                >
                  {refund.status}
                </span>
              </div>

              {refund.status === 'REQUESTED' ? (
                <div className="mt-5 space-y-3 border-t border-stone-200 pt-4">
                  <label className="block text-sm font-semibold text-stone-700">
                    Resolution note (optional)
                    <input
                      type="text"
                      value={notes[refund.id] ?? ''}
                      onChange={(e) =>
                        setNotes((prev) => ({
                          ...prev,
                          [refund.id]: e.target.value,
                        }))
                      }
                      placeholder="e.g. Verified unopened return; refund approved"
                      className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-stone-700">
                    <input
                      type="checkbox"
                      checked={Boolean(restockFlags[refund.id])}
                      onChange={(e) =>
                        setRestockFlags((prev) => ({
                          ...prev,
                          [refund.id]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4"
                    />
                    Atomically restore order items to inventory stock upon approval
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={busyId === refund.id}
                      onClick={() => void resolve(refund.id, 'APPROVE')}
                      className="min-h-11 rounded-lg bg-green-700 px-5 font-bold text-white hover:bg-green-800 disabled:opacity-60"
                    >
                      Approve refund
                    </button>
                    <button
                      type="button"
                      disabled={busyId === refund.id}
                      onClick={() => void resolve(refund.id, 'REJECT')}
                      className="min-h-11 rounded-lg border-2 border-red-700 bg-white px-5 font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"
                    >
                      Reject refund
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 border-t border-stone-200 pt-3 text-sm text-stone-700">
                  <p>
                    <strong>Resolution:</strong>{' '}
                    {refund.resolutionNote ?? 'No note recorded'}
                    {refund.restockItems ? ' · Items returned to stock' : ''}
                  </p>
                  {refund.reviewedByName && refund.reviewedAt && (
                    <p className="text-xs text-stone-500">
                      Reviewed by {refund.reviewedByName} on{' '}
                      {new Date(refund.reviewedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
