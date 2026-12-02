'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiRequestError, CartSummary, Product } from '../api';
import { notifyCartStateChanged } from '../auth-state';

export default function ProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState('');
  const [cartMessage, setCartMessage] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<Product[]>('/v1/products?limit=100')
      .then(setProducts)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function addToCart(product: Product) {
    setAddingId(product.id);
    setError('');
    setCartMessage('');
    try {
      const updated = await api<CartSummary>('/cart/items', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, quantity: 1 }),
      });
      notifyCartStateChanged(updated.itemCount);
      setCartMessage(`Added "${product.name}" to your cart (${updated.itemCount} item(s), ฿${updated.totalAmount}).`);
    } catch (cause: unknown) {
      if (cause instanceof ApiRequestError && cause.status === 401) {
        router.push('/login');
        return;
      }
      setError(cause instanceof Error ? cause.message : 'Could not add item to cart.');
    } finally {
      setAddingId(null);
    }
  }

  return (
    <>
      <div className="mb-9">
        <p className="font-bold uppercase tracking-widest text-amber-800">Our menu</p>
        <h1 className="mt-2 text-4xl font-bold">A good meal starts here (Release 2)</h1>
        <p className="mt-3 max-w-2xl text-stone-700">
          Browse today’s selection. Availability is updated from our kitchen stock.
        </p>
      </div>

      {cartMessage && (
        <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950">
          <span>{cartMessage}</span>
          <Link className="underline" href="/cart">View cart →</Link>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-6 rounded-lg border-2 border-red-700 bg-red-50 p-5 text-red-900">
          {error}
        </div>
      )}

      {loading && <p role="status">Loading the menu…</p>}
      {!loading && !error && products.length === 0 && <p>No menu items are available right now.</p>}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <article key={product.id} className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
            <div className="flex h-52 items-center justify-center bg-[#eee8df]">
              {product.imageUrl ? (
                <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
              ) : (
                <span aria-hidden="true" className="text-6xl">🍲</span>
              )}
            </div>
            <div className="flex flex-1 flex-col p-6">
              <div className="mb-2 flex items-start justify-between gap-3">
                <h2 className="text-2xl font-bold">{product.name}</h2>
                {product.stockQuantity < 1 ? (
                  <span className="shrink-0 rounded-md bg-red-100 px-3 py-1 text-sm font-bold text-red-900">Out of stock</span>
                ) : (
                  <span className="shrink-0 rounded-md bg-green-100 px-3 py-1 text-sm font-bold text-green-900">In stock</span>
                )}
              </div>
              {product.category && <p className="text-base font-semibold text-amber-800">{product.category}</p>}
              <p className="my-3 flex-1 text-stone-700">{product.description || 'Prepared fresh for you.'}</p>
              <p className="mb-4 text-2xl font-bold">฿{Number(product.price).toFixed(2)}</p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={product.stockQuantity < 1 || addingId === product.id}
                  onClick={() => void addToCart(product)}
                  className={`min-h-12 rounded-lg px-5 py-2 text-center font-bold ${
                    product.stockQuantity < 1
                      ? 'cursor-not-allowed bg-stone-200 text-stone-500'
                      : 'bg-amber-800 text-white hover:bg-amber-900 disabled:opacity-60'
                  }`}
                >
                  {product.stockQuantity < 1
                    ? 'Unavailable'
                    : addingId === product.id
                      ? 'Adding…'
                      : 'Add to cart'}
                </button>
                {product.stockQuantity >= 1 && (
                  <Link
                    href="/order"
                    className="min-h-11 rounded-lg border border-stone-300 px-5 py-2 text-center font-semibold text-stone-800 hover:bg-stone-100"
                  >
                    Quick order
                  </Link>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
