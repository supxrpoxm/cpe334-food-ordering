'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  api,
  InventoryMovementRecord,
  LowStockProduct,
  Product,
  SupplierRecord,
} from '../../api';

export default function AdminInventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [lowStock, setLowStock] = useState<LowStockProduct[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [threshold, setThreshold] = useState(5);

  const [supplierName, setSupplierName] = useState('');
  const [supplierEmail, setSupplierEmail] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');

  const [restockProductId, setRestockProductId] = useState('');
  const [restockSupplierId, setRestockSupplierId] = useState('');
  const [restockQty, setRestockQty] = useState(5);
  const [restockReason, setRestockReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const reload = useCallback(async (activeThreshold: number) => {
    setLoading(true);
    try {
      const [loadedProducts, loadedLowStock, loadedSuppliers, loadedMovements] =
        await Promise.all([
          api<Product[]>('/v1/products?limit=100'),
          api<LowStockProduct[]>(
            `/v1/admin/inventory/low-stock?threshold=${activeThreshold}`,
          ),
          api<SupplierRecord[]>('/v1/admin/suppliers'),
          api<InventoryMovementRecord[]>('/v1/admin/inventory/movements'),
        ]);

      setProducts(loadedProducts);
      setLowStock(loadedLowStock);
      setSuppliers(loadedSuppliers);
      setMovements(loadedMovements);
      setRestockProductId((prev) => prev || loadedProducts[0]?.id || '');
      setError('');
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to load inventory data.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload(threshold);
  }, [reload, threshold]);

  async function handleCreateSupplier(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const created = await api<SupplierRecord>('/v1/admin/suppliers', {
        method: 'POST',
        body: JSON.stringify({
          name: supplierName,
          contactEmail: supplierEmail || undefined,
          contactPhone: supplierPhone || undefined,
        }),
      });
      setSupplierName('');
      setSupplierEmail('');
      setSupplierPhone('');
      setRestockSupplierId(created.id);
      setNotice(`Supplier "${created.name}" created.`);
      await reload(threshold);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create supplier.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestock(event: FormEvent) {
    event.preventDefault();
    if (!restockProductId) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const result = await api<InventoryMovementRecord>(
        '/v1/admin/inventory/restock',
        {
          method: 'POST',
          body: JSON.stringify({
            productId: restockProductId,
            supplierId: restockSupplierId || undefined,
            quantity: Number(restockQty),
            reason: restockReason || undefined,
          }),
        },
      );
      setRestockReason('');
      setNotice(
        `Restocked ${result.productName}: +${result.quantityDelta} (${result.previousStock} → ${result.newStock} in stock).`,
      );
      await reload(threshold);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to restock product.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-8">
      <div>
        <p className="font-bold uppercase tracking-widest text-amber-800">
          Administration · Sprint 3 (F-06)
        </p>
        <h1 className="mb-2 mt-2 text-4xl font-bold">
          Inventory &amp; Supplier Management
        </h1>
        <p className="text-stone-700">
          Monitor low-stock items, register suppliers, and record atomic stock
          replenishments with full audit history.
        </p>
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
        <p role="status">Loading inventory dashboard…</p>
      ) : (
        <>
          <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-2xl font-bold text-stone-900">
                Low-stock alerts (≤ {threshold})
              </h2>
              <label className="text-sm font-semibold text-stone-700">
                Threshold
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={threshold}
                  onChange={(e) =>
                    setThreshold(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="ml-2 w-20 rounded-lg border border-stone-400 bg-white px-2 py-1"
                />
              </label>
            </div>
            {lowStock.length === 0 ? (
              <p className="mt-3 text-stone-700">
                All active menu items are above the low-stock threshold.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {lowStock.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm"
                  >
                    <p className="font-bold text-stone-900">{item.name}</p>
                    <p className="text-sm text-stone-600">
                      {item.category ?? 'Uncategorized'} · ฿{item.price}
                    </p>
                    <p
                      className={`mt-2 text-sm font-bold ${
                        item.stockQuantity === 0
                          ? 'text-red-700'
                          : 'text-amber-800'
                      }`}
                    >
                      {item.stockQuantity === 0
                        ? 'Out of stock (0)'
                        : `${item.stockQuantity} remaining`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleRestock}
              className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
            >
              <h2 className="text-2xl font-bold">Atomic stock restock</h2>
              <label className="block text-sm font-semibold text-stone-700">
                Menu product
                <select
                  value={restockProductId}
                  onChange={(e) => setRestockProductId(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 bg-white px-3 text-base font-normal"
                  required
                >
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} (Current stock: {product.stockQuantity})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-semibold text-stone-700">
                Supplier (optional)
                <select
                  value={restockSupplierId}
                  onChange={(e) => setRestockSupplierId(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 bg-white px-3 text-base font-normal"
                >
                  <option value="">Direct / Unassigned</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-stone-700">
                  Quantity to add
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={restockQty}
                    onChange={(e) => setRestockQty(Number(e.target.value))}
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                    required
                  />
                </label>

                <label className="block text-sm font-semibold text-stone-700">
                  Reason / batch note
                  <input
                    type="text"
                    value={restockReason}
                    onChange={(e) => setRestockReason(e.target.value)}
                    placeholder="e.g. Morning delivery"
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy || !restockProductId}
                className="min-h-12 rounded-lg bg-amber-800 px-6 font-bold text-white hover:bg-amber-900 disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Record restock'}
              </button>
            </form>

            <form
              onSubmit={handleCreateSupplier}
              className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
            >
              <h2 className="text-2xl font-bold">Register supplier</h2>
              <label className="block text-sm font-semibold text-stone-700">
                Supplier name
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g. Bangkok Fresh Produce"
                  className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                  required
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-stone-700">
                  Contact email (optional)
                  <input
                    type="email"
                    value={supplierEmail}
                    onChange={(e) => setSupplierEmail(e.target.value)}
                    placeholder="orders@supplier.example.com"
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                  />
                </label>
                <label className="block text-sm font-semibold text-stone-700">
                  Contact phone (optional)
                  <input
                    type="text"
                    value={supplierPhone}
                    onChange={(e) => setSupplierPhone(e.target.value)}
                    placeholder="02-555-0100"
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-12 rounded-lg bg-stone-800 px-6 font-bold text-white hover:bg-stone-900 disabled:opacity-60"
              >
                {busy ? 'Creating…' : 'Add supplier'}
              </button>

              {suppliers.length > 0 && (
                <div className="border-t border-stone-200 pt-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-stone-600">
                    Registered suppliers ({suppliers.length})
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm text-stone-800">
                    {suppliers.map((s) => (
                      <li key={s.id} className="flex justify-between">
                        <span className="font-semibold">{s.name}</span>
                        <span className="text-stone-600">
                          {s.restockCount} restocks
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </form>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-2xl font-bold">
              Inventory movement audit ledger
            </h2>
            {movements.length === 0 ? (
              <p className="text-stone-600">
                No inventory movements recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead className="bg-stone-100">
                    <tr>
                      <th className="px-4 py-3 font-bold">Time</th>
                      <th className="px-4 py-3 font-bold">Product</th>
                      <th className="px-4 py-3 font-bold">Type</th>
                      <th className="px-4 py-3 font-bold">Change</th>
                      <th className="px-4 py-3 font-bold">Supplier</th>
                      <th className="px-4 py-3 font-bold">Reason</th>
                      <th className="px-4 py-3 font-bold">Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3">
                          {new Date(m.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {m.productName}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-green-100 px-2.5 py-0.5 font-bold text-green-900">
                            {m.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-green-800">
                          +{m.quantityDelta} ({m.previousStock} → {m.newStock})
                        </td>
                        <td className="px-4 py-3">{m.supplierName ?? '—'}</td>
                        <td className="px-4 py-3">{m.reason ?? '—'}</td>
                        <td className="px-4 py-3">{m.performedByName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
