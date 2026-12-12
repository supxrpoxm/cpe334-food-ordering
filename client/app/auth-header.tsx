'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AUTH_STATE_CHANGED, AuthUser, CART_STATE_CHANGED } from './auth-state';
import { LogoutButton } from './logout-button';

export function AuthHeader() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [cartCount, setCartCount] = useState(0);

  const refreshCart = useCallback(async (role?: AuthUser['role']) => {
    if (role !== 'CUSTOMER') {
      setCartCount(0);
      return;
    }
    try {
      const response = await fetch('/api/cart', { credentials: 'include', cache: 'no-store' });
      if (!response.ok) {
        setCartCount(0);
        return;
      }
      const body = await response.json();
      setCartCount(typeof body.data?.itemCount === 'number' ? body.data.itemCount : 0);
    } catch {
      setCartCount(0);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' });
      if (!response.ok) {
        setUser(null);
        setCartCount(0);
        return;
      }
      const body = await response.json();
      const loadedUser = body.data as AuthUser;
      setUser(loadedUser);
      void refreshCart(loadedUser.role);
    } catch {
      setUser(null);
      setCartCount(0);
    }
  }, [refreshCart]);

  useEffect(() => {
    void refresh();
    const onAuthChanged = (event: Event) => {
      const changed = event as CustomEvent<AuthUser | null>;
      if (changed.detail === null) {
        setUser(null);
        setCartCount(0);
      } else if (changed.detail) {
        setUser(changed.detail);
        void refreshCart(changed.detail.role);
      } else {
        void refresh();
      }
    };
    const onCartChanged = (event: Event) => {
      const changed = event as CustomEvent<number | undefined>;
      if (typeof changed.detail === 'number') {
        setCartCount(changed.detail);
      } else {
        void refreshCart('CUSTOMER');
      }
    };
    window.addEventListener(AUTH_STATE_CHANGED, onAuthChanged);
    window.addEventListener(CART_STATE_CHANGED, onCartChanged);
    return () => {
      window.removeEventListener(AUTH_STATE_CHANGED, onAuthChanged);
      window.removeEventListener(CART_STATE_CHANGED, onCartChanged);
    };
  }, [refresh, refreshCart]);

  return (
    <div className="flex flex-wrap items-center gap-5 text-base font-semibold">
      <Link className="hover:underline" href="/products">Menu</Link>
      {user?.role === 'ADMIN' ? (
        <>
          <Link className="hover:underline" href="/admin/orders">Manage orders</Link>
          <Link className="hover:underline" href="/admin/inventory">Inventory</Link>
          <Link className="hover:underline" href="/admin/refunds">Refunds</Link>
          <Link className="hover:underline" href="/admin/analytics">Analytics</Link>
        </>
      ) : (
        <>
          <Link className="hover:underline" href="/order">Place an order</Link>
          {user?.role === 'CUSTOMER' && (
            <>
              <Link className="hover:underline" href="/orders">My orders</Link>
              <Link className="hover:underline" href="/cart" aria-label="Shopping cart">
                Cart{cartCount > 0 ? ` (${cartCount})` : ''}
              </Link>
            </>
          )}
        </>
      )}
      {user ? (
        <>
          <span aria-label="Signed-in user" className="text-sm text-stone-700">
            {user.name} · {user.role}
          </span>
          <LogoutButton />
        </>
      ) : (
        <Link className="hover:underline" href="/login">Sign in</Link>
      )}
    </div>
  );
}
