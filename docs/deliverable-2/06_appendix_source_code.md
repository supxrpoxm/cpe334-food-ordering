# Appendix: Deliverable 2 Key Source Code Excerpts & Test Highlights

> **Purpose:** Concise, high-signal code excerpts accompanying Deliverable 2 (`v2.1.0-d2-rc1`, deployed commit `201d14c` on Cloud Run revision `food-ordering-00027-xpn`), highlighting additive Prisma models & DB constraints, ACID transactional guards, RBAC boundaries, key UI handlers, and Sprint 3 TDD concurrency/security assertions. Complete unabridged files remain auditable in the repository at <https://github.com/supxrpoxm/cpe334-food-ordering>.

---

## A.1 Additive Prisma Models & Database-Level Constraints

### New Sprint 2 & Sprint 3 Models (`server/prisma/schema.prisma`)
```prisma
model CartItem {
  id        String   @id @default(uuid())
  userId    String   @map("user_id")
  productId String   @map("product_id")
  quantity  Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@unique([userId, productId])
  @@index([userId])
  @@map("cart_items")
}

model Payment {
  id             String        @id @default(uuid())
  orderId        String        @map("order_id")
  userId         String        @map("user_id")
  method         PaymentMethod
  status         PaymentStatus
  amount         Decimal       @db.Decimal(10, 2)
  providerRef    String        @unique @map("provider_ref")
  idempotencyKey String?       @map("idempotency_key")
  failureReason  String?       @map("failure_reason")
  @@unique([orderId, idempotencyKey])
  @@index([orderId])
  @@map("payments")
}

model Supplier {
  id             String              @id @default(uuid())
  name           String
  normalizedName String              @unique @map("normalized_name")
  contactEmail   String?             @map("contact_email")
  contactPhone   String?             @map("contact_phone")
  isActive       Boolean             @default(true) @map("is_active")
  movements      InventoryMovement[]
  @@map("suppliers")
}

model InventoryMovement {
  id            String                @id @default(uuid())
  productId     String                @map("product_id")
  supplierId    String?               @map("supplier_id")
  type          InventoryMovementType @default(RESTOCK)
  quantityDelta Int                   @map("quantity_delta")
  previousStock Int                   @map("previous_stock")
  newStock      Int                   @map("new_stock")
  reason        String?
  performedById String                @map("performed_by_id")
  @@index([productId])
  @@index([supplierId])
  @@map("inventory_movements")
}

model RefundRequest {
  id             String       @id @default(uuid())
  orderId        String       @map("order_id")
  userId         String       @map("user_id")
  amount         Decimal      @db.Decimal(10, 2)
  reason         String
  status         RefundStatus @default(REQUESTED)
  resolutionNote String?      @map("resolution_note")
  restockItems   Boolean      @default(false) @map("restock_items")
  reviewedById   String?      @map("reviewed_by_id")
  reviewedAt     DateTime?    @map("reviewed_at")
  @@index([orderId])
  @@index([userId])
  @@index([status])
  @@map("refund_requests")
}
```

### Case-Insensitive Unique Supplier Constraint (`20261203010000_add_suppliers_and_inventory_movements/migration.sql` — PR #33 Review Fix `713aca9`)
```sql
-- Database-enforced case-insensitive uniqueness (prevents concurrent "Acme" vs "acme" race)
CREATE UNIQUE INDEX "suppliers_normalized_name_key" ON "suppliers"("normalized_name");
CREATE UNIQUE INDEX "suppliers_name_lower_key" ON "suppliers"(LOWER(BTRIM("name")));
```

---

## A.2 Sprint 2 Core Highlights (`F-07`, `F-08`, `F-09`)

### `F-07` Atomic Cart Checkout (`server/src/services/cartService.ts`)
```ts
export async function checkoutCartForCustomer(userId: string): Promise<CreatedOrderResult> {
  return prisma.$transaction(async (tx) => {
    // Lock customer row to serialize concurrent checkout attempts for the same cart
    await tx.$queryRaw(Prisma.sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);

    const rows = await tx.cartItem.findMany({
      where: { userId },
      orderBy: { productId: 'asc' },
    });
    if (rows.length === 0) {
      throw new ApiError(400, 'EMPTY_CART', 'Your cart is empty');
    }

    const order = await createOrderInsideTransaction(tx, {
      userId,
      items: rows.map((row) => ({ productId: row.productId, quantity: row.quantity })),
    });

    await tx.cartItem.deleteMany({ where: { userId } });
    return order;
  }, { maxWait: 10_000, timeout: 20_000 });
}
```

### `F-08` Parallel Multi-Category Search & Filter (`server/src/routes/productRoutes.ts`)
```ts
const [totalItems, products] = await Promise.all([
  prisma.product.count({ where }),
  prisma.product.findMany({
    where,
    include: { category: true },
    orderBy: buildOrderBy(sort),
    skip: (page - 1) * limit,
    take: limit,
  }),
]);
```

### `F-09` Single-Settlement Mock Payment Guard (`server/src/services/paymentService.ts`)
```ts
// Conditional atomic transition prevents double-pay or pay-vs-cancel races
const updated = await tx.order.updateMany({
  where: { id: order.id, status: OrderStatus.PENDING },
  data: { status: OrderStatus.PAID, updatedAt: new Date() },
});
if (updated.count !== 1) {
  throw new ApiError(409, 'PAYMENT_ALREADY_PROCESSED', 'Order was already settled or transitioned');
}
const payment = await tx.payment.create({
  data: {
    orderId: order.id, userId, method, status: PaymentStatus.SUCCEEDED,
    amount: order.totalAmount, providerRef: gatewayResult.providerRef, idempotencyKey,
  },
});
await tx.orderStatusHistory.create({
  data: { orderId: order.id, previousStatus: OrderStatus.PENDING, newStatus: OrderStatus.PAID, changedById: userId },
});
```

---

## A.3 Sprint 3 `F-06` Advanced Inventory & Supplier Management

### Case-Insensitive Supplier Creation & Row-Locked Atomic Restock (`server/src/services/inventoryService.ts`)
```ts
export async function createSupplier(rawBody: unknown): Promise<SerializedSupplier> {
  const body = isPlainObject(rawBody) ? rawBody : {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 2 || name.length > 120) {
    throw validationError('Supplier name must be between 2 and 120 characters');
  }
  const normalizedName = name.toLowerCase();

  try {
    const created = await prisma.supplier.create({
      data: { name, normalizedName, contactEmail, contactPhone, isActive: true },
    });
    return { ...created, restockCount: 0, createdAt: created.createdAt.toISOString() };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ApiError(409, 'DUPLICATE_SUPPLIER', `A supplier named "${name}" already exists`);
    }
    throw error;
  }
}

export async function restockProductInventory(input: { adminUserId: string; body: unknown }) {
  return prisma.$transaction(async (tx) => {
    // Row lock guarantees exact sequential previousStock -> newStock under concurrent restocks
    const lockedRows = await tx.$queryRaw<Array<{ id: string; name: string; stock_quantity: number }>>(
      Prisma.sql`SELECT id, name, stock_quantity FROM products WHERE id = ${productId} FOR UPDATE`,
    );
    const lockedProduct = lockedRows[0];
    if (!lockedProduct) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');

    const previousStock = lockedProduct.stock_quantity;
    const newStock = previousStock + quantity;

    await tx.product.update({
      where: { id: productId },
      data: { stockQuantity: { increment: quantity } },
    });

    const movement = await tx.inventoryMovement.create({
      data: {
        productId, supplierId, type: InventoryMovementType.RESTOCK,
        quantityDelta: quantity, previousStock, newStock, reason,
        performedById: input.adminUserId,
      },
      include: { performedBy: { select: { name: true } } },
    });
    return { ...movement, productName: lockedProduct.name, supplierName };
  }, { maxWait: 10_000, timeout: 20_000 });
}
```

### Admin-Only Route Guard (`server/src/routes/adminInventoryRoutes.ts`)
```ts
export const adminSupplierRouter = Router();
adminSupplierRouter.use(authenticate, authorize(Role.ADMIN));
adminSupplierRouter.get('/', asyncHandler(async (_req, res) => {
  res.status(200).json({ success: true, data: await listSuppliers() });
}));
adminSupplierRouter.post('/', asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await createSupplier(req.body) });
}));

export const adminInventoryRouter = Router();
adminInventoryRouter.use(authenticate, authorize(Role.ADMIN));
adminInventoryRouter.get('/low-stock', asyncHandler(async (req, res) => {
  const result = await listLowStockProducts(req.query.threshold);
  res.status(200).json({ success: true, data: result.items, meta: { threshold: result.threshold, count: result.items.length } });
}));
adminInventoryRouter.post('/restock', asyncHandler(async (req, res) => {
  const movement = await restockProductInventory({ adminUserId: req.user!.userId, body: req.body });
  res.status(201).json({ success: true, data: movement });
}));
adminInventoryRouter.get('/movements', asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: await listInventoryMovements(req.query) });
}));
```

---

## A.4 Sprint 3 `F-10` Post-Payment Refund & Return Workflow

### Customer Submission & Single-Resolution Admin Approval (`server/src/services/refundService.ts`)
```ts
const ELIGIBLE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PAID, OrderStatus.SHIPPED, OrderStatus.COMPLETED,
];

export async function createRefundRequestForCustomer(input: { orderId: string; userId: string; body: unknown }) {
  if (CLIENT_AMOUNT_FIELDS.some((field) => hasOwn(body, field))) {
    throw new ApiError(400, 'CLIENT_AMOUNT_NOT_ALLOWED', 'Refund amount is authoritative on the server');
  }
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`);
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.userId !== userId) throw new ApiError(403, 'FORBIDDEN_RESOURCE', 'You do not have access to this order');
    if (!ELIGIBLE_ORDER_STATUSES.includes(order.status)) {
      throw new ApiError(400, 'REFUND_NOT_ELIGIBLE', `Orders in status ${order.status} are not eligible`);
    }
    const existingActive = await tx.refundRequest.findFirst({
      where: { orderId: order.id, status: { in: [RefundStatus.REQUESTED, RefundStatus.APPROVED] } },
    });
    if (existingActive) throw new ApiError(409, 'REFUND_ALREADY_EXISTS', 'Active or approved refund already exists');

    return tx.refundRequest.create({
      data: { orderId: order.id, userId, amount: order.totalAmount, reason, status: RefundStatus.REQUESTED },
    });
  }, { maxWait: 10_000, timeout: 20_000 });
}

export async function resolveRefundRequestByAdmin(input: { refundId: string; adminUserId: string; body: unknown }) {
  return prisma.$transaction(async (tx) => {
    // Single-winner conditional update prevents concurrent double-approval / double-restock
    const updated = await tx.refundRequest.updateMany({
      where: { id: existing.id, status: RefundStatus.REQUESTED },
      data: { status: nextStatus, resolutionNote, restockItems, reviewedById: adminUserId, reviewedAt },
    });
    if (updated.count !== 1) {
      throw new ApiError(409, 'REFUND_ALREADY_RESOLVED', 'Refund request was already resolved');
    }

    if (nextStatus === RefundStatus.APPROVED && restockItems) {
      // Sort deterministically by productId to prevent deadlocks
      const sortedItems = [...existing.order.items].sort((a, b) => a.productId.localeCompare(b.productId));
      for (const item of sortedItems) {
        const locked = await tx.$queryRaw<Array<{ stock_quantity: number }>>(
          Prisma.sql`SELECT stock_quantity FROM products WHERE id = ${item.productId} FOR UPDATE`,
        );
        const previousStock = locked[0]?.stock_quantity ?? 0;
        await tx.product.update({ where: { id: item.productId }, data: { stockQuantity: { increment: item.quantity } } });
        await tx.inventoryMovement.create({
          data: {
            productId: item.productId, type: InventoryMovementType.ADJUSTMENT,
            quantityDelta: item.quantity, previousStock, newStock: previousStock + item.quantity,
            reason: `Refund approved for order ${existing.orderId}`, performedById: adminUserId,
          },
        });
      }
    }
    return { id: existing.id, orderId: existing.orderId, status: nextStatus, stockRestored: nextStatus === RefundStatus.APPROVED && restockItems };
  }, { maxWait: 10_000, timeout: 20_000 });
}
```

---

## A.5 Sprint 3 Frontend UI Key Handlers

### Admin Restock & Refund Resolution (`client/app/admin/inventory/page.tsx` & `client/app/admin/refunds/page.tsx`)
```tsx
// client/app/admin/inventory/page.tsx — Atomic restock submission
async function handleRestock(event: FormEvent) {
  event.preventDefault();
  const result = await api<InventoryMovementRecord>('/v1/admin/inventory/restock', {
    method: 'POST',
    body: JSON.stringify({
      productId: restockProductId,
      supplierId: restockSupplierId || undefined,
      quantity: Number(restockQty),
      reason: restockReason || undefined,
    }),
  });
  setNotice(`Restocked ${result.productName}: +${result.quantityDelta} (${result.previousStock} → ${result.newStock} in stock).`);
  await reload(threshold);
}

// client/app/admin/refunds/page.tsx — Admin approve/reject with optional atomic restock
async function resolve(id: string, decision: 'APPROVE' | 'REJECT') {
  const result = await api<ResolveRefundResponse>(`/v1/admin/refunds/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      decision,
      resolutionNote: notes[id] || undefined,
      restockItems: decision === 'APPROVE' ? Boolean(restockFlags[id]) : false,
    }),
  });
  setNotice(`Refund for order ${result.orderId.slice(0, 8).toUpperCase()} marked ${result.status}${result.stockRestored ? ' and returned items were restored to stock.' : '.'}`);
  await reload(statusFilter);
}
```

---

## A.6 Sprint 3 Key TDD Concurrency, Rollback & RBAC Test Excerpts

### `F-06` Concurrent Case-Insensitive Supplier Race (`tests/f06-inventory-supplier.test.ts` — `STS-F06-01`)
```ts
// Concurrent case-insensitive race ("Acme" vs "acme"): single winner 201, loser 409 DUPLICATE_SUPPLIER
const [raceA, raceB] = await Promise.all([
  api().post(SUPPLIERS_URL).set('Cookie', adminCookie).send({ name: 'Acme Kitchen Supply' }),
  api().post(SUPPLIERS_URL).set('Cookie', adminCookie).send({ name: 'acme kitchen supply' }),
]);
expect([raceA.status, raceB.status].sort((a, b) => a - b)).toEqual([201, 409]);
const raceLoser = raceA.status === 409 ? raceA : raceB;
expect(errorCode(raceLoser)).toBe('DUPLICATE_SUPPLIER');
```

### `F-10` Concurrent Double-Approval Guard & ACID Rollback (`tests/f10-refund-return.test.ts` — `STS-F10-04` & `STS-F10-05`)
```ts
// STS-F10-04: Concurrent Admin double-approval restores stock at most once (10 + 2 = 12, never 14)
const [r1, r2] = await Promise.all([
  api().patch(`${ADMIN_REFUNDS_URL}/${refundId}`).set('Cookie', adminCookie).send({ decision: 'APPROVE', restockItems: true }),
  api().patch(`${ADMIN_REFUNDS_URL}/${refundId}`).set('Cookie', adminCookie).send({ decision: 'APPROVE', restockItems: true }),
]);
expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([200, 409]);
expect(errorCode(r1.status === 409 ? r1 : r2)).toBe('REFUND_ALREADY_RESOLVED');
expect(await getStock(chickenBowl.id)).toBe(12);

// STS-F10-05: Trigger failure on inventory_movements rolls back both RefundRequest.status and stock
await installInventoryMovementFailureTrigger(chickenBowl.id);
const res = await api().patch(`${ADMIN_REFUNDS_URL}/${refundId}`).set('Cookie', adminCookie)
  .send({ decision: 'APPROVE', restockItems: true });
expect(res.status).toBe(500);
expect(await getStock(chickenBowl.id)).toBe(10);
expect((await getDbRefunds(paidOrder.id))[0].status).toBe('REQUESTED');
```
