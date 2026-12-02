export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: 'CUSTOMER' | 'ADMIN';
};

export const AUTH_STATE_CHANGED = 'good-table:auth-state-changed';
export const CART_STATE_CHANGED = 'good-table:cart-state-changed';

export function notifyAuthStateChanged(user: AuthUser | null): void {
  window.dispatchEvent(new CustomEvent<AuthUser | null>(AUTH_STATE_CHANGED, { detail: user }));
}

export function notifyCartStateChanged(itemCount?: number): void {
  window.dispatchEvent(new CustomEvent<number | undefined>(CART_STATE_CHANGED, { detail: itemCount }));
}
