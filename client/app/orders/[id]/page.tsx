'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, Order } from '../../api';
import { OrderConfirmationSummary } from '../order-confirmation-summary';

export default function OrderConfirmationPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderId) return;
    api<Order>(`/orders/${encodeURIComponent(orderId)}`)
      .then(setOrder)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load this order.'));
  }, [orderId]);

  if (error) return <section className="mx-auto max-w-2xl" role="alert"><h1 className="text-3xl font-bold">Order unavailable</h1><p className="mt-4 text-stone-700">{error}</p></section>;
  if (!order) return <p role="status">Loading order confirmation…</p>;

  return <OrderConfirmationSummary orderId={order.id} status={order.status} totalAmount={order.totalAmount} />;
}
