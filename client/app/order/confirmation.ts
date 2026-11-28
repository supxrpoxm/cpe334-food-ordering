export type CreatedOrderResult = {
  data?: { id?: string } | null;
  id?: string | null;
  orderId?: string | null;
  status?: string;
  totalAmount?: string;
};

export type OrderConfirmation = {
  orderId: string;
  status: string;
  totalAmount: string;
  detailHref: string;
};

export function buildOrderConfirmation(result: CreatedOrderResult): OrderConfirmation {
  const orderId = result.data?.id ?? result.id ?? result.orderId;
  if (!orderId) throw new Error('Order was created, but the response did not include an order ID.');
  if (!result.status || !result.totalAmount) {
    throw new Error('Order was created, but the response did not include confirmation details.');
  }

  return {
    orderId,
    status: result.status,
    totalAmount: result.totalAmount,
    detailHref: `/orders/${encodeURIComponent(orderId)}`,
  };
}
