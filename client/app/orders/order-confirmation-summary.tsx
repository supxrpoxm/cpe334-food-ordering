type OrderConfirmationSummaryProps = {
  orderId: string;
  status: string;
  totalAmount: string;
  canCancel?: boolean;
  cancelling?: boolean;
  onCancel?: () => void;
  cancelMessage?: string;
  cancelError?: string;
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
}: OrderConfirmationSummaryProps) {
  const isCancelled = status === 'CANCELLED';

  return <section className={`mx-auto max-w-2xl rounded-2xl border bg-white p-8 shadow-sm sm:p-12 ${isCancelled ? 'border-red-300' : 'border-green-300'}`}>
    <p className={`font-bold uppercase tracking-widest ${isCancelled ? 'text-red-800' : 'text-green-800'}`}>
      {isCancelled ? 'Order cancelled' : 'Order confirmed'}
    </p>
    <h1 className="mt-2 text-4xl font-bold">
      {isCancelled ? 'Your order has been cancelled' : 'Thank you for your order'}
    </h1>
    {cancelMessage && <div role="status" className="mt-6 rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950">{cancelMessage}</div>}
    {cancelError && <div role="alert" className="mt-6 rounded-lg border-2 border-red-700 bg-red-50 p-4 font-semibold text-red-950">{cancelError}</div>}
    <dl className="mt-8 space-y-5 text-lg">
      <div><dt className="font-semibold text-stone-600">Order ID</dt><dd className="mt-1 break-all font-mono" data-testid="order-id">{orderId}</dd></div>
      <div><dt className="font-semibold text-stone-600">Status</dt><dd className="mt-1 font-bold" data-testid="order-status">{status}</dd></div>
      <div><dt className="font-semibold text-stone-600">Total</dt><dd className="mt-1 text-2xl font-bold">฿{Number(totalAmount).toFixed(2)}</dd></div>
    </dl>
    {canCancel && onCancel && <div className="mt-8 border-t border-stone-200 pt-6">
      <button
        type="button"
        disabled={cancelling}
        onClick={onCancel}
        className="min-h-12 rounded-lg border-2 border-red-700 bg-red-700 px-6 font-bold text-white hover:bg-red-800 disabled:opacity-60"
      >
        {cancelling ? 'Cancelling order…' : 'Cancel order'}
      </button>
      <p className="mt-3 text-sm text-stone-600">Pending orders can be cancelled before kitchen confirmation. Reserved items will be returned to stock.</p>
    </div>}
  </section>;
}
