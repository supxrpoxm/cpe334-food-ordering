'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, Order } from '../../api';
import type { AuthUser } from '../../auth-state';
import { OrderConfirmationSummary } from '../order-confirmation-summary';

type CancelOrderResponse = {
  orderId: string;
  previousStatus: string;
  currentStatus: string;
  stockRestored?: boolean;
  updatedAt: string;
};

export default function OrderConfirmationPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const [order, setOrder] = useState<Order | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelMessage, setCancelMessage] = useState('');
  const [cancelError, setCancelError] = useState('');

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const loaded = await api<Order>(`/orders/${encodeURIComponent(orderId)}`);
      setOrder(loaded);
      setError('');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not load this order.');
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
    fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        const body = await response.json();
        return (body.data as AuthUser) ?? null;
      })
      .then(setCurrentUser)
      .catch(() => setCurrentUser(null));
  }, [loadOrder]);

  async function handleCancel() {
    if (!order || cancelling) return;
    setCancelling(true);
    setCancelMessage('');
    setCancelError('');

    try {
      const result = await api<CancelOrderResponse>(
        `/orders/${encodeURIComponent(order.id)}/cancel`,
        { method: 'PATCH' },
      );
      setOrder((previous) =>
        previous ? { ...previous, status: result.currentStatus } : previous,
      );
      setCancelMessage(
        result.stockRestored
          ? 'Order cancelled. Reserved items have been returned to stock.'
          : 'Order cancelled.',
      );
    } catch (cause: unknown) {
      setCancelError(
        cause instanceof Error ? cause.message : 'Could not cancel this order.',
      );
      void loadOrder();
    } finally {
      setCancelling(false);
    }
  }

  if (error) return <section className="mx-auto max-w-2xl" role="alert"><h1 className="text-3xl font-bold">Order unavailable</h1><p className="mt-4 text-stone-700">{error}</p></section>;
  if (!order) return <p role="status">Loading order confirmation…</p>;

  const canCancel =
    currentUser?.role === 'CUSTOMER' &&
    currentUser.id === order.userId &&
    order.status === 'PENDING';

  return (
    <OrderConfirmationSummary
      orderId={order.id}
      status={order.status}
      totalAmount={order.totalAmount}
      canCancel={canCancel}
      cancelling={cancelling}
      onCancel={() => void handleCancel()}
      cancelMessage={cancelMessage}
      cancelError={cancelError}
    />
  );
}
