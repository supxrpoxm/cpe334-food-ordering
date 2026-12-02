'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  api,
  Order,
  PaymentMethod,
  PaymentRecord,
  PaymentScenario,
  PayOrderResponse,
  RefundRequestRecord,
} from '../../api';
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
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRequestRecord[]>([]);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState('');

  const [cancelling, setCancelling] = useState(false);
  const [cancelMessage, setCancelMessage] = useState('');
  const [cancelError, setCancelError] = useState('');

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('MOCK_PROMPTPAY');
  const [selectedScenario, setSelectedScenario] = useState<PaymentScenario>('APPROVE');
  const [paying, setPaying] = useState(false);
  const [payMessage, setPayMessage] = useState('');
  const [payError, setPayError] = useState('');

  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [refundMessage, setRefundMessage] = useState('');
  const [refundError, setRefundError] = useState('');

  const loadPayments = useCallback(async () => {
    if (!orderId) return;
    try {
      const loaded = await api<PaymentRecord[]>(`/orders/${encodeURIComponent(orderId)}/payments`);
      setPayments(loaded);
    } catch {
      setPayments([]);
    }
  }, [orderId]);

  const loadRefunds = useCallback(async () => {
    if (!orderId) return;
    try {
      const loaded = await api<RefundRequestRecord[]>(`/orders/${encodeURIComponent(orderId)}/refunds`);
      setRefunds(loaded);
    } catch {
      setRefunds([]);
    }
  }, [orderId]);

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
    void loadPayments();
    void loadRefunds();
    fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        const body = await response.json();
        return (body.data as AuthUser) ?? null;
      })
      .then(setCurrentUser)
      .catch(() => setCurrentUser(null));
  }, [loadOrder, loadPayments, loadRefunds]);

  async function handlePay() {
    if (!order || paying) return;
    setPaying(true);
    setPayMessage('');
    setPayError('');
    setCancelError('');

    try {
      const receipt = await api<PayOrderResponse>(
        `/orders/${encodeURIComponent(order.id)}/pay`,
        {
          method: 'POST',
          body: JSON.stringify({
            method: selectedMethod,
            scenario: selectedScenario,
          }),
        },
      );
      setOrder((previous) =>
        previous ? { ...previous, status: receipt.orderStatus } : previous,
      );
      setPayMessage(
        `Payment approved (${receipt.providerRef}). Order status updated to ${receipt.orderStatus}.`,
      );
      void loadPayments();
    } catch (cause: unknown) {
      setPayError(
        cause instanceof Error ? cause.message : 'Payment could not be processed.',
      );
      void loadOrder();
      void loadPayments();
    } finally {
      setPaying(false);
    }
  }

  async function handleCancel() {
    if (!order || cancelling) return;
    setCancelling(true);
    setCancelMessage('');
    setCancelError('');
    setPayError('');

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

  async function handleRefundRequest() {
    if (!order || submittingRefund) return;
    setSubmittingRefund(true);
    setRefundMessage('');
    setRefundError('');

    try {
      const created = await api<RefundRequestRecord>(
        `/orders/${encodeURIComponent(order.id)}/refunds`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: refundReason }),
        },
      );
      setRefundReason('');
      setRefundMessage(
        `Refund request submitted (฿${created.amount}, status: ${created.status}). An administrator will review your request.`,
      );
      void loadRefunds();
    } catch (cause: unknown) {
      setRefundError(
        cause instanceof Error ? cause.message : 'Could not submit refund request.',
      );
    } finally {
      setSubmittingRefund(false);
    }
  }

  if (error) {
    return (
      <section className="mx-auto max-w-2xl" role="alert">
        <h1 className="text-3xl font-bold">Order unavailable</h1>
        <p className="mt-4 text-stone-700">{error}</p>
      </section>
    );
  }
  if (!order) return <p role="status">Loading order confirmation…</p>;

  const isOwningCustomer =
    currentUser?.role === 'CUSTOMER' && currentUser.id === order.userId;
  const isOwningPendingCustomer = isOwningCustomer && order.status === 'PENDING';
  const hasOpenOrApprovedRefund = refunds.some(
    (r) => r.status === 'REQUESTED' || r.status === 'APPROVED',
  );
  const canRequestRefund =
    isOwningCustomer &&
    (order.status === 'PAID' ||
      order.status === 'SHIPPED' ||
      order.status === 'COMPLETED') &&
    !hasOpenOrApprovedRefund;

  return (
    <OrderConfirmationSummary
      orderId={order.id}
      status={order.status}
      totalAmount={order.totalAmount}
      canCancel={isOwningPendingCustomer}
      cancelling={cancelling}
      onCancel={() => void handleCancel()}
      cancelMessage={cancelMessage}
      cancelError={cancelError}
      canPay={isOwningPendingCustomer}
      paying={paying}
      selectedMethod={selectedMethod}
      onMethodChange={setSelectedMethod}
      selectedScenario={selectedScenario}
      onScenarioChange={setSelectedScenario}
      onPay={() => void handlePay()}
      payMessage={payMessage}
      payError={payError}
      payments={payments}
      canRequestRefund={canRequestRefund}
      refundReason={refundReason}
      onRefundReasonChange={setRefundReason}
      submittingRefund={submittingRefund}
      onRequestRefund={() => void handleRefundRequest()}
      refundMessage={refundMessage}
      refundError={refundError}
      refunds={refunds}
    />
  );
}
