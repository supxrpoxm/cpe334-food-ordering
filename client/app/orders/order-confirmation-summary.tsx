import type {
  PaymentMethod,
  PaymentRecord,
  PaymentScenario,
  RefundRequestRecord,
} from '../api';

type OrderConfirmationSummaryProps = {
  orderId: string;
  status: string;
  totalAmount: string;
  canCancel?: boolean;
  cancelling?: boolean;
  onCancel?: () => void;
  cancelMessage?: string;
  cancelError?: string;
  canPay?: boolean;
  paying?: boolean;
  selectedMethod?: PaymentMethod;
  onMethodChange?: (method: PaymentMethod) => void;
  selectedScenario?: PaymentScenario;
  onScenarioChange?: (scenario: PaymentScenario) => void;
  onPay?: () => void;
  payMessage?: string;
  payError?: string;
  payments?: PaymentRecord[];
  canRequestRefund?: boolean;
  refundReason?: string;
  onRefundReasonChange?: (reason: string) => void;
  submittingRefund?: boolean;
  onRequestRefund?: () => void;
  refundMessage?: string;
  refundError?: string;
  refunds?: RefundRequestRecord[];
};

const ORDER_HEADING: Record<string, { eyebrow: string; heading: string }> = {
  PENDING: { eyebrow: 'Order confirmed', heading: 'Thank you for your order' },
  CONFIRMED: {
    eyebrow: 'Order confirmed by kitchen',
    heading: 'Your order is confirmed',
  },
  PREPARING: {
    eyebrow: 'In the kitchen',
    heading: 'Your order is being prepared',
  },
  READY: { eyebrow: 'Ready for pickup', heading: 'Your order is ready' },
  PAID: {
    eyebrow: 'Payment received',
    heading: 'Thank you — your order is paid',
  },
  SHIPPED: { eyebrow: 'Order shipped', heading: 'Your order is on the way' },
  COMPLETED: {
    eyebrow: 'Order completed',
    heading: 'Thank you — your order is complete',
  },
  CANCELLED: {
    eyebrow: 'Order cancelled',
    heading: 'Your order has been cancelled',
  },
};

export function OrderConfirmationSummary({
  orderId,
  status,
  totalAmount,
  canCancel = false,
  cancelling = false,
  onCancel,
  cancelMessage,
  cancelError,
  canPay = false,
  paying = false,
  selectedMethod = 'MOCK_PROMPTPAY',
  onMethodChange,
  selectedScenario = 'APPROVE',
  onScenarioChange,
  onPay,
  payMessage,
  payError,
  payments = [],
  canRequestRefund = false,
  refundReason = '',
  onRefundReasonChange,
  submittingRefund = false,
  onRequestRefund,
  refundMessage,
  refundError,
  refunds = [],
}: OrderConfirmationSummaryProps) {
  const isCancelled = status === 'CANCELLED';
  const headingMeta = ORDER_HEADING[status] || {
    eyebrow: `Order · ${status}`,
    heading: 'Order details',
  };

  return (
    <section
      className={`mx-auto max-w-2xl rounded-2xl border bg-white p-8 shadow-sm sm:p-12 ${
        isCancelled ? 'border-red-300' : 'border-green-300'
      }`}
    >
      <p
        className={`font-bold uppercase tracking-widest ${
          isCancelled ? 'text-red-800' : 'text-green-800'
        }`}
      >
        {headingMeta.eyebrow}
      </p>
      <h1 className="mt-2 text-4xl font-bold">{headingMeta.heading}</h1>

      {payMessage && (
        <div
          role="status"
          className="mt-6 rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950"
        >
          {payMessage}
        </div>
      )}
      {payError && (
        <div
          role="alert"
          className="mt-6 rounded-lg border-2 border-red-700 bg-red-50 p-4 font-semibold text-red-950"
        >
          {payError}
        </div>
      )}
      {cancelMessage && (
        <div
          role="status"
          className="mt-6 rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950"
        >
          {cancelMessage}
        </div>
      )}
      {cancelError && (
        <div
          role="alert"
          className="mt-6 rounded-lg border-2 border-red-700 bg-red-50 p-4 font-semibold text-red-950"
        >
          {cancelError}
        </div>
      )}

      <dl className="mt-8 space-y-5 text-lg">
        <div>
          <dt className="font-semibold text-stone-600">Order ID</dt>
          <dd className="mt-1 break-all font-mono" data-testid="order-id">
            {orderId}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-stone-600">Status</dt>
          <dd className="mt-1 font-bold" data-testid="order-status">
            {status}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-stone-600">Total</dt>
          <dd className="mt-1 text-2xl font-bold">฿{Number(totalAmount).toFixed(2)}</dd>
        </div>
      </dl>

      {canPay && onPay && (
        <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50/50 p-5">
          <h2 className="text-xl font-bold text-stone-900">Mock Payment Gateway</h2>
          <p className="mt-1 text-sm text-stone-700">
            Simulated payment settlement (no real money is charged). Amount ฿{Number(totalAmount).toFixed(2)} is enforced by the server.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col text-sm font-semibold text-stone-700">
              Payment method
              <select
                value={selectedMethod}
                disabled={paying || cancelling}
                onChange={(e) => onMethodChange?.(e.target.value as PaymentMethod)}
                className="mt-1 min-h-11 rounded-lg border border-stone-400 bg-white px-3 text-base font-normal text-stone-900"
              >
                <option value="MOCK_PROMPTPAY">Mock PromptPay</option>
                <option value="MOCK_CARD">Mock Card</option>
              </select>
            </label>

            <label className="flex flex-col text-sm font-semibold text-stone-700">
              Gateway simulation
              <select
                value={selectedScenario}
                disabled={paying || cancelling}
                onChange={(e) => onScenarioChange?.(e.target.value as PaymentScenario)}
                className="mt-1 min-h-11 rounded-lg border border-stone-400 bg-white px-3 text-base font-normal text-stone-900"
              >
                <option value="APPROVE">Approve (Mock)</option>
                <option value="DECLINE">Decline (Mock)</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={paying || cancelling}
            onClick={onPay}
            className="mt-4 min-h-12 rounded-lg bg-amber-800 px-6 font-bold text-white hover:bg-amber-900 disabled:opacity-60"
          >
            {paying ? 'Processing payment…' : `Pay ฿${Number(totalAmount).toFixed(2)} now`}
          </button>
        </div>
      )}

      {payments.length > 0 && (
        <div className="mt-8 border-t border-stone-200 pt-6">
          <h2 className="text-xl font-bold text-stone-900">Payment history</h2>
          <ul className="mt-3 space-y-3">
            {payments.map((payment) => (
              <li
                key={payment.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50 p-4 text-sm"
              >
                <div>
                  <p className="font-mono font-bold text-stone-900">{payment.providerRef}</p>
                  <p className="text-stone-700">
                    {payment.method} · ฿{payment.amount}
                    {payment.failureReason ? ` · ${payment.failureReason}` : ''}
                  </p>
                </div>
                <span
                  className={`rounded-md px-3 py-1 font-bold ${
                    payment.status === 'SUCCEEDED'
                      ? 'bg-green-100 text-green-900'
                      : 'bg-red-100 text-red-900'
                  }`}
                >
                  {payment.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {canCancel && onCancel && (
        <div className="mt-8 border-t border-stone-200 pt-6">
          <button
            type="button"
            disabled={cancelling || paying}
            onClick={onCancel}
            className="min-h-12 rounded-lg border-2 border-red-700 bg-red-700 px-6 font-bold text-white hover:bg-red-800 disabled:opacity-60"
          >
            {cancelling ? 'Cancelling order…' : 'Cancel order'}
          </button>
          <p className="mt-3 text-sm text-stone-600">
            Pending orders can be cancelled before kitchen confirmation or payment. Reserved items will be returned to stock.
          </p>
        </div>
      )}

      {refundMessage && (
        <div
          role="status"
          className="mt-6 rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950"
        >
          {refundMessage}
        </div>
      )}
      {refundError && (
        <div
          role="alert"
          className="mt-6 rounded-lg border-2 border-red-700 bg-red-50 p-4 font-semibold text-red-950"
        >
          {refundError}
        </div>
      )}

      {canRequestRefund && onRequestRefund && (
        <div className="mt-8 rounded-xl border border-stone-300 bg-stone-50 p-5">
          <h2 className="text-xl font-bold text-stone-900">Request Refund / Return</h2>
          <p className="mt-1 text-sm text-stone-700">
            Eligible paid orders may request a refund for ฿{Number(totalAmount).toFixed(2)}. Amount is enforced by the server.
          </p>
          <label className="mt-4 block text-sm font-semibold text-stone-700">
            Reason for refund or return
            <textarea
              rows={3}
              value={refundReason}
              disabled={submittingRefund}
              onChange={(e) => onRefundReasonChange?.(e.target.value)}
              placeholder="Describe the issue with your order (at least 5 characters)"
              className="mt-1 w-full rounded-lg border border-stone-400 bg-white p-3 text-base font-normal text-stone-900"
            />
          </label>
          <button
            type="button"
            disabled={submittingRefund || refundReason.trim().length < 5}
            onClick={onRequestRefund}
            className="mt-3 min-h-12 rounded-lg bg-stone-800 px-6 font-bold text-white hover:bg-stone-900 disabled:opacity-60"
          >
            {submittingRefund ? 'Submitting refund request…' : 'Submit refund request'}
          </button>
        </div>
      )}

      {refunds.length > 0 && (
        <div className="mt-8 border-t border-stone-200 pt-6">
          <h2 className="text-xl font-bold text-stone-900">Refund &amp; Return Requests</h2>
          <ul className="mt-3 space-y-3">
            {refunds.map((refund) => (
              <li
                key={refund.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-stone-200 bg-stone-50 p-4 text-sm"
              >
                <div>
                  <p className="font-bold text-stone-900">
                    ฿{refund.amount} · {refund.reason}
                  </p>
                  {refund.resolutionNote && (
                    <p className="mt-1 text-stone-700">
                      Admin note: {refund.resolutionNote}
                    </p>
                  )}
                </div>
                <span
                  className={`rounded-md px-3 py-1 font-bold ${
                    refund.status === 'APPROVED'
                      ? 'bg-green-100 text-green-900'
                      : refund.status === 'REJECTED'
                        ? 'bg-red-100 text-red-900'
                        : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {refund.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
