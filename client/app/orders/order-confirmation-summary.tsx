type OrderConfirmationSummaryProps = {
  orderId: string;
  status: string;
  totalAmount: string;
};

export function OrderConfirmationSummary({ orderId, status, totalAmount }: OrderConfirmationSummaryProps) {
  return <section className="mx-auto max-w-2xl rounded-2xl border border-green-300 bg-white p-8 shadow-sm sm:p-12">
    <p className="font-bold uppercase tracking-widest text-green-800">Order confirmed</p>
    <h1 className="mt-2 text-4xl font-bold">Thank you for your order</h1>
    <dl className="mt-8 space-y-5 text-lg">
      <div><dt className="font-semibold text-stone-600">Order ID</dt><dd className="mt-1 break-all font-mono" data-testid="order-id">{orderId}</dd></div>
      <div><dt className="font-semibold text-stone-600">Status</dt><dd className="mt-1 font-bold">{status}</dd></div>
      <div><dt className="font-semibold text-stone-600">Total</dt><dd className="mt-1 text-2xl font-bold">฿{Number(totalAmount).toFixed(2)}</dd></div>
    </dl>
  </section>;
}
