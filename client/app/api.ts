export type Product = { id: string; name: string; description: string | null; price: string; stockQuantity: number; imageUrl: string | null; category: string | null };
export type CategorySummary = { id: string; name: string; productCount: number };
export type PaginationMeta = { page: number; limit: number; totalItems: number; totalPages: number };
export type Order = { id: string; userId: string; status: string; totalAmount: string; createdAt: string; items: { productId: string; quantity: number; unitPrice: string }[] };
export type CartItem = { id: string; productId: string; name: string; unitPrice: string; stockQuantity: number; quantity: number; lineTotal: string; inStock: boolean };
export type CartSummary = { items: CartItem[]; itemCount: number; totalAmount: string };
export type PaymentMethod = 'MOCK_CARD' | 'MOCK_PROMPTPAY';
export type PaymentScenario = 'APPROVE' | 'DECLINE';
export type PaymentRecord = { id: string; orderId: string; providerRef: string; method: PaymentMethod; amount: string; status: 'SUCCEEDED' | 'FAILED'; failureReason: string | null; createdAt: string };
export type PayOrderResponse = { paymentId: string; orderId: string; providerRef: string; method: PaymentMethod; amount: string; paymentStatus: 'SUCCEEDED' | 'FAILED'; orderStatus: string; createdAt: string };
export type SupplierRecord = { id: string; name: string; contactEmail: string | null; contactPhone: string | null; isActive: boolean; restockCount: number; createdAt: string };
export type LowStockProduct = { id: string; name: string; price: string; stockQuantity: number; category: string | null };
export type InventoryMovementRecord = { id: string; movementId: string; productId: string; productName: string; supplierId: string | null; supplierName: string | null; type: 'RESTOCK' | 'ADJUSTMENT'; quantityDelta: number; previousStock: number; newStock: number; reason: string | null; performedById: string; performedByName: string; createdAt: string };
export type RefundStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED';
export type RefundRequestRecord = { id: string; orderId: string; userId: string; amount: string; reason: string; status: RefundStatus; resolutionNote: string | null; restockItems: boolean; reviewedById: string | null; reviewedAt: string | null; createdAt: string };
export type AdminRefundRequestRecord = RefundRequestRecord & { orderStatus: string; customerEmail: string; customerName: string; reviewedByName: string | null };
export type ResolveRefundResponse = { id: string; orderId: string; status: RefundStatus; amount: string; resolutionNote: string | null; restockItems: boolean; stockRestored: boolean; reviewedById: string; reviewedAt: string };
export type TopProductMetric = { productId: string; name: string; unitsSold: number; revenue: string };
export type SalesAnalyticsSummary = { range: { from: string | null; to: string | null }; totalRevenue: string; netRevenue: string; totalOrders: number; ordersByStatus: Record<string, number>; refundSummary: { requested: number; approved: number; rejected: number; refundedAmount: string }; topProducts: TopProductMetric[] };
export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'ApiRequestError';
  }
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { ...init, credentials: 'include', headers: { 'Content-Type': 'application/json', ...init?.headers }, cache: 'no-store' });
  if (!response.ok) { let message = `Request failed (${response.status})`; let code: string | undefined; try { const body = await response.json(); message = body.error?.message || message; code = body.error?.code; } catch {} throw new ApiRequestError(message, response.status, code); }
  if (response.status === 204) return undefined as T;
  const body = await response.json(); return body.data as T;
}
