'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  api,
  ApiRequestError,
  CartSummary,
  CategorySummary,
  PaginationMeta,
  Product,
} from '../api';
import { notifyCartStateChanged } from '../auth-state';

const PAGE_LIMIT = 12;

export default function ProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    totalItems: 0,
    totalPages: 0,
  });

  const [search, setSearch] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('default');
  const [page, setPage] = useState(1);

  const [error, setError] = useState('');
  const [cartMessage, setCartMessage] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<CategorySummary[]>('/v1/products/categories')
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(PAGE_LIMIT));
      if (search.trim() !== '') params.set('search', search.trim());
      if (selectedCategories.length > 0) {
        params.set('categories', selectedCategories.join(','));
      }
      if (inStockOnly) params.set('inStock', 'true');
      if (minPrice.trim() !== '') params.set('minPrice', minPrice.trim());
      if (maxPrice.trim() !== '') params.set('maxPrice', maxPrice.trim());
      if (sort !== 'default') params.set('sort', sort);

      const response = await fetch(`/api/v1/products?${params.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error?.message || `Request failed (${response.status})`);
      }

      setProducts((body.data as Product[]) ?? []);
      setPagination(
        (body.pagination as PaginationMeta) ?? {
          page,
          limit: PAGE_LIMIT,
          totalItems: 0,
          totalPages: 0,
        },
      );
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not load menu items.');
    } finally {
      setLoading(false);
    }
  }, [page, search, selectedCategories, inStockOnly, minPrice, maxPrice, sort]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  function toggleCategory(name: string) {
    setPage(1);
    setSelectedCategories((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    );
  }

  function clearFilters() {
    setSearch('');
    setSelectedCategories([]);
    setInStockOnly(false);
    setMinPrice('');
    setMaxPrice('');
    setSort('default');
    setPage(1);
  }

  const hasActiveFilters =
    search.trim() !== '' ||
    selectedCategories.length > 0 ||
    inStockOnly ||
    minPrice.trim() !== '' ||
    maxPrice.trim() !== '' ||
    sort !== 'default';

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
      setCartMessage(
        `Added "${product.name}" to your cart (${updated.itemCount} item(s), ฿${updated.totalAmount}).`,
      );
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
      <div className="mb-8">
        <p className="font-bold uppercase tracking-widest text-amber-800">Our menu</p>
        <h1 className="mt-2 text-4xl font-bold">A good meal starts here</h1>
        <p className="mt-3 max-w-2xl text-stone-700">
          Browse today’s selection. Search by dish or ingredient, filter across multiple categories, and check live kitchen stock.
        </p>
      </div>

      <section
        aria-label="Menu search and filters"
        className="mb-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
      >
        <div className="grid gap-4 md:grid-cols-3">
          <label className="flex flex-col text-sm font-semibold text-stone-700 md:col-span-2">
            Search menu
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search dishes or descriptions (e.g., basil, noodles, tea)…"
              className="mt-1 min-h-11 rounded-lg border border-stone-400 px-3 text-base font-normal text-stone-900"
            />
          </label>

          <label className="flex flex-col text-sm font-semibold text-stone-700">
            Sort by
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="mt-1 min-h-11 rounded-lg border border-stone-400 bg-white px-3 text-base font-normal text-stone-900"
            >
              <option value="default">Default order</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name_asc">Name: A to Z</option>
              <option value="name_desc">Name: Z to A</option>
              <option value="newest">Newest first</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Category filters">
            {categories.map((category) => {
              const active = selectedCategories.includes(category.name);
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCategory(category.name)}
                  className={`min-h-10 rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                    active
                      ? 'border-amber-800 bg-amber-800 text-white'
                      : 'border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100'
                  }`}
                >
                  {category.name} ({category.productCount})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5 text-sm font-semibold text-stone-700">
              Min ฿
              <input
                type="number"
                min="0"
                step="1"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="0"
                className="min-h-10 w-24 rounded-lg border border-stone-400 px-2.5 text-sm font-normal text-stone-900"
              />
            </label>

            <label className="flex items-center gap-1.5 text-sm font-semibold text-stone-700">
              Max ฿
              <input
                type="number"
                min="0"
                step="1"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="Any"
                className="min-h-10 w-24 rounded-lg border border-stone-400 px-2.5 text-sm font-normal text-stone-900"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-stone-800">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 accent-amber-800"
              />
              In stock only
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-sm font-semibold text-amber-800 underline hover:text-amber-900"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </section>

      {cartMessage && (
        <div
          role="status"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950"
        >
          <span>{cartMessage}</span>
          <Link className="underline" href="/cart">
            View cart →
          </Link>
        </div>
      )}

      {error && (
        <div role="alert" className="mb-6 rounded-lg border-2 border-red-700 bg-red-50 p-5 text-red-900">
          {error}
        </div>
      )}

      {loading && <p role="status">Loading the menu…</p>}

      {!loading && !error && products.length === 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <p className="text-xl font-semibold text-stone-800">No menu items match your filters.</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 rounded-lg bg-amber-800 px-5 py-2.5 font-bold text-white hover:bg-amber-900"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {!loading && !error && products.length > 0 && (
        <>
          <p className="mb-4 text-sm font-semibold text-stone-600">
            Showing {products.length} of {pagination.totalItems} item(s)
          </p>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <article
                key={product.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"
              >
                <div className="flex h-52 items-center justify-center bg-[#eee8df]">
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden="true" className="text-6xl">
                      🍲
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <div className="mb-2 flex items-start justify-between gap-3">
                    <h2 className="text-2xl font-bold">{product.name}</h2>
                    {product.stockQuantity < 1 ? (
                      <span className="shrink-0 rounded-md bg-red-100 px-3 py-1 text-sm font-bold text-red-900">
                        Out of stock
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-md bg-green-100 px-3 py-1 text-sm font-bold text-green-900">
                        In stock
                      </span>
                    )}
                  </div>
                  {product.category && (
                    <p className="text-base font-semibold text-amber-800">{product.category}</p>
                  )}
                  <p className="my-3 flex-1 text-stone-700">
                    {product.description || 'Prepared fresh for you.'}
                  </p>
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

          {pagination.totalPages > 1 && (
            <nav
              aria-label="Catalog pagination"
              className="mt-8 flex items-center justify-center gap-4"
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-11 rounded-lg border border-stone-400 px-4 font-semibold hover:bg-stone-100 disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-sm font-semibold text-stone-700">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-11 rounded-lg border border-stone-400 px-4 font-semibold hover:bg-stone-100 disabled:opacity-50"
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
