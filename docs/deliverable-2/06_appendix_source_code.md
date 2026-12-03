# Appendix: Deliverable 2 Complete Source Code & Automated Test Suites

> **Purpose:** Verbatim source code appendix accompanying Deliverable 2 (`v2.1.0-d2-rc1`, deployed commit `201d14c` on Cloud Run revision `food-ordering-00027-xpn`), covering Prisma schema & additive SQL migrations, Sprint 2 core services (`F-07`–`F-09`), Sprint 3 backend services/routes/UI (`F-06` & `F-10`), and Sprint 3 Vitest TDD suites (`STS-F06-01`–`06`, `STS-F10-01`–`06`).

---

## A.1 Database Schema & Additive SQL Migrations

### Prisma Schema (`server/prisma/schema.prisma`)

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Role {
  CUSTOMER
  ADMIN
}

enum OrderStatus {
  PENDING
  CONFIRMED
  PREPARING
  READY
  COMPLETED
  CANCELLED
  PAID
  SHIPPED
}

enum PaymentStatus {
  SUCCEEDED
  FAILED
}

enum PaymentMethod {
  MOCK_CARD
  MOCK_PROMPTPAY
}

enum InventoryMovementType {
  RESTOCK
  ADJUSTMENT
}

enum RefundStatus {
  REQUESTED
  APPROVED
  REJECTED
}

model User {
  id            String               @id @default(uuid())
  email         String               @unique
  passwordHash  String               @map("password_hash")
  name          String
  role          Role                 @default(CUSTOMER)
  createdAt     DateTime             @default(now()) @map("created_at")
  updatedAt     DateTime             @updatedAt @map("updated_at")
  orders        Order[]
  statusChanges OrderStatusHistory[]
  cartItems          CartItem[]
  payments           Payment[]
  inventoryMovements InventoryMovement[]
  refundRequests     RefundRequest[]      @relation("CustomerRefundRequests")
  reviewedRefunds    RefundRequest[]      @relation("AdminRefundReviews")

  @@map("users")
}

model Category {
  id       String    @id @default(uuid())
  name     String    @unique
  products Product[]

  @@map("categories")
}

model Product {
  id            String      @id @default(uuid())
  name          String
  description   String?
  price         Decimal     @db.Decimal(10, 2)
  stockQuantity Int         @map("stock_quantity")
  isActive      Boolean     @default(true) @map("is_active")
  imageUrl      String?     @map("image_url")
  categoryId    String?     @map("category_id")
  category      Category?   @relation(fields: [categoryId], references: [id])
  orderItems         OrderItem[]
  cartItems          CartItem[]
  inventoryMovements InventoryMovement[]
  createdAt          DateTime            @default(now()) @map("created_at")
  updatedAt     DateTime    @updatedAt @map("updated_at")

  @@index([name])
  @@index([categoryId])
  @@index([isActive])
  @@map("products")
}

model Order {
  id          String               @id @default(uuid())
  userId      String               @map("user_id")
  user        User                 @relation(fields: [userId], references: [id])
  totalAmount Decimal              @db.Decimal(10, 2) @map("total_amount")
  status      OrderStatus          @default(PENDING)
  items          OrderItem[]
  history        OrderStatusHistory[]
  payments       Payment[]
  refundRequests RefundRequest[]
  createdAt      DateTime             @default(now()) @map("created_at")
  updatedAt   DateTime             @updatedAt @map("updated_at")

  @@map("orders")
}

model OrderItem {
  id        String   @id @default(uuid())
  orderId   String   @map("order_id")
  order     Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  productId String   @map("product_id")
  product   Product  @relation(fields: [productId], references: [id])
  quantity  Int
  unitPrice Decimal  @db.Decimal(10, 2) @map("unit_price")

  @@map("order_items")
}

model OrderStatusHistory {
  id             String       @id @default(uuid())
  orderId        String       @map("order_id")
  order          Order        @relation(fields: [orderId], references: [id], onDelete: Cascade)
  previousStatus OrderStatus? @map("previous_status")
  newStatus      OrderStatus  @map("new_status")
  changedById    String?      @map("changed_by_id")
  changedBy      User?        @relation(fields: [changedById], references: [id])
  createdAt      DateTime     @default(now()) @map("created_at")

  @@map("order_status_history")
}

model CartItem {
  id        String   @id @default(uuid())
  userId    String   @map("user_id")
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  productId String   @map("product_id")
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  quantity  Int
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@unique([userId, productId])
  @@index([userId])
  @@map("cart_items")
}

model Payment {
  id             String        @id @default(uuid())
  orderId        String        @map("order_id")
  order          Order         @relation(fields: [orderId], references: [id], onDelete: Cascade)
  userId         String        @map("user_id")
  user           User          @relation(fields: [userId], references: [id])
  method         PaymentMethod
  status         PaymentStatus
  amount         Decimal       @db.Decimal(10, 2)
  providerRef    String        @unique @map("provider_ref")
  idempotencyKey String?       @map("idempotency_key")
  failureReason  String?       @map("failure_reason")
  createdAt      DateTime      @default(now()) @map("created_at")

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
  createdAt      DateTime            @default(now()) @map("created_at")
  updatedAt      DateTime            @updatedAt @map("updated_at")

  @@map("suppliers")
}

model InventoryMovement {
  id            String                @id @default(uuid())
  productId     String                @map("product_id")
  product       Product               @relation(fields: [productId], references: [id])
  supplierId    String?               @map("supplier_id")
  supplier      Supplier?             @relation(fields: [supplierId], references: [id])
  type          InventoryMovementType @default(RESTOCK)
  quantityDelta Int                   @map("quantity_delta")
  previousStock Int                   @map("previous_stock")
  newStock      Int                   @map("new_stock")
  reason        String?
  performedById String                @map("performed_by_id")
  performedBy   User                  @relation(fields: [performedById], references: [id])
  createdAt     DateTime              @default(now()) @map("created_at")

  @@index([productId])
  @@index([supplierId])
  @@map("inventory_movements")
}

model RefundRequest {
  id             String       @id @default(uuid())
  orderId        String       @map("order_id")
  order          Order        @relation(fields: [orderId], references: [id], onDelete: Cascade)
  userId         String       @map("user_id")
  user           User         @relation("CustomerRefundRequests", fields: [userId], references: [id])
  amount         Decimal      @db.Decimal(10, 2)
  reason         String
  status         RefundStatus @default(REQUESTED)
  resolutionNote String?      @map("resolution_note")
  restockItems   Boolean      @default(false) @map("restock_items")
  reviewedById   String?      @map("reviewed_by_id")
  reviewedBy     User?        @relation("AdminRefundReviews", fields: [reviewedById], references: [id])
  reviewedAt     DateTime?    @map("reviewed_at")
  createdAt      DateTime     @default(now()) @map("created_at")
  updatedAt      DateTime     @updatedAt @map("updated_at")

  @@index([orderId])
  @@index([userId])
  @@index([status])
  @@map("refund_requests")
}
```

### Sprint 2 Migration — `cart_items` (`20261202000000_add_cart_items/migration.sql`)

```sql
-- CreateTable
CREATE TABLE "cart_items" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cart_items_user_id_idx" ON "cart_items"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_user_id_product_id_key" ON "cart_items"("user_id", "product_id");

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

### Sprint 2 Migration — `payments` (`20261203000000_add_payments/migration.sql`)

```sql
-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('MOCK_CARD', 'MOCK_PROMPTPAY');

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "status" "PaymentStatus" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "provider_ref" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_ref_key" ON "payments"("provider_ref");

-- CreateIndex
CREATE INDEX "payments_order_id_idx" ON "payments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_order_id_idempotency_key_key" ON "payments"("order_id", "idempotency_key");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
```

### Sprint 3 Migration — `suppliers` & `inventory_movements` (`20261203010000_add_suppliers_and_inventory_movements/migration.sql`)

```sql
-- CreateEnum
CREATE TYPE "InventoryMovementType" AS ENUM ('RESTOCK', 'ADJUSTMENT');

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "contact_email" TEXT,
    "contact_phone" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_movements" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "supplier_id" TEXT,
    "type" "InventoryMovementType" NOT NULL DEFAULT 'RESTOCK',
    "quantity_delta" INTEGER NOT NULL,
    "previous_stock" INTEGER NOT NULL,
    "new_stock" INTEGER NOT NULL,
    "reason" TEXT,
    "performed_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex (database-enforced case-insensitive uniqueness)
CREATE UNIQUE INDEX "suppliers_normalized_name_key" ON "suppliers"("normalized_name");

-- CreateIndex (expression unique index guarding direct SQL inserts)
CREATE UNIQUE INDEX "suppliers_name_lower_key" ON "suppliers"(LOWER(BTRIM("name")));

-- CreateIndex
CREATE INDEX "inventory_movements_product_id_idx" ON "inventory_movements"("product_id");

-- CreateIndex
CREATE INDEX "inventory_movements_supplier_id_idx" ON "inventory_movements"("supplier_id");

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_performed_by_id_fkey" FOREIGN KEY ("performed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
```

### Sprint 3 Migration — `refund_requests` (`20261203020000_add_refund_requests/migration.sql`)

```sql
-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "refund_requests" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "resolution_note" TEXT,
    "restock_items" BOOLEAN NOT NULL DEFAULT false,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refund_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "refund_requests_order_id_idx" ON "refund_requests"("order_id");

-- CreateIndex
CREATE INDEX "refund_requests_user_id_idx" ON "refund_requests"("user_id");

-- CreateIndex
CREATE INDEX "refund_requests_status_idx" ON "refund_requests"("status");

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_requests" ADD CONSTRAINT "refund_requests_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```


## A.2 Sprint 2 Core Backend Implementation (`F-07`, `F-08`, `F-09`)

### Application Router Mounting (`server/src/app.ts`)

```ts
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import express from 'express';
import { ApiError } from './lib/errors';
import { prisma } from './lib/prisma';
import adminOrderRoutes from './routes/adminOrderRoutes';
import {
  adminInventoryRouter,
  adminSupplierRouter,
} from './routes/adminInventoryRoutes';
import adminRefundRoutes from './routes/adminRefundRoutes';
import authRoutes from './routes/authRoutes';
import cartRoutes from './routes/cartRoutes';
import orderRoutes from './routes/orderRoutes';
import productRoutes from './routes/productRoutes';

const app = express();

app.set('trust proxy', 1);
app.use(cors({ origin: 'http://localhost:3000', credentials: true }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/api/ready', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ready', db: 'connected' });
  } catch (error) {
    console.error('Database readiness check failed', error);
    res.status(503).json({ status: 'not_ready', db: 'disconnected' });
  }
});

app.get('/', (_req, res) =>
  res.json({ status: 'ok', message: 'Backend is running' }),
);

app.use('/api/auth', authRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/v1/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/v1/admin/orders', adminOrderRoutes);
app.use('/api/v1/admin/suppliers', adminSupplierRouter);
app.use('/api/v1/admin/inventory', adminInventoryRouter);
app.use('/api/v1/admin/refunds', adminRefundRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `No route implemented for ${req.method} ${req.originalUrl}`,
    },
  });
});

app.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction,
  ) => {
    if (error instanceof ApiError) {
      res.status(error.status).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details === undefined
            ? {}
            : { details: error.details }),
        },
      });
      return;
    }

    if (error instanceof SyntaxError) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Malformed JSON request body',
        },
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      },
    });
  },
);

export default app;
```

### F-07 Cart Checkout & Persistence Service (`server/src/services/cartService.ts` — Core Checkout & Upsert)

```ts
import { Prisma } from '@prisma/client';
import { ApiError, validationError } from '../lib/errors';
import { isUuid } from '../lib/http';
import { prisma } from '../lib/prisma';
import {
  createOrderInTransaction,
  type CreatedOrderResult,
} from './orderService';

export type SerializedCartItem = {
  id: string;
  productId: string;
  name: string;
  unitPrice: string;
  stockQuantity: number;
  quantity: number;
  lineTotal: string;
  inStock: boolean;
};

export type CartSummary = {
  items: SerializedCartItem[];
  itemCount: number;
  totalAmount: string;
};

function formatAmount(value: Prisma.Decimal): string {
  return new Prisma.Decimal(value).toFixed(2);
}

function validatePositiveQuantity(quantity: unknown): number {
  if (
    typeof quantity !== 'number' ||
    !Number.isInteger(quantity) ||
    quantity <= 0
  ) {
    throw validationError('quantity must be a positive integer');
  }

  return quantity;
}

async function buildCartSummary(
  db: Prisma.TransactionClient | typeof prisma,
  userId: string,
): Promise<CartSummary> {
  const rows = await db.cartItem.findMany({
    where: { userId },
    include: { product: true },
    orderBy: [{ createdAt: 'asc' }, { productId: 'asc' }],
  });

  let itemCount = 0;
  let totalAmount = new Prisma.Decimal(0);

  const items: SerializedCartItem[] = rows.map((row) => {
    const unitPrice = new Prisma.Decimal(row.product.price);
    const lineTotal = unitPrice.times(row.quantity);
    itemCount += row.quantity;
    totalAmount = totalAmount.plus(lineTotal);

    return {
      id: row.id,
      productId: row.productId,
      name: row.product.name,
      unitPrice: formatAmount(unitPrice),
      stockQuantity: row.product.stockQuantity,
      quantity: row.quantity,
      lineTotal: formatAmount(lineTotal),
      inStock: row.product.isActive && row.product.stockQuantity > 0,
    };
  });

  return {
    items,
    itemCount,
    totalAmount: formatAmount(totalAmount),
  };
}

export async function getCartForCustomer(userId: string): Promise<CartSummary> {
  return buildCartSummary(prisma, userId);
}

export async function addCartItemForCustomer(input: {
  userId: string;
  productId: unknown;
  quantity: unknown;
}): Promise<CartSummary> {
  const { userId } = input;
  const quantity = validatePositiveQuantity(input.quantity);

  if (typeof input.productId !== 'string' || !isUuid(input.productId)) {
    throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
  }

  const productId = input.productId;

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id: productId, isActive: true },
    });

    if (!product) {
      throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
    }

    const existing = await tx.cartItem.findUnique({
      where: {
        userId_productId: { userId, productId },
      },
    });

    const nextQuantity = (existing?.quantity ?? 0) + quantity;

    if (nextQuantity > product.stockQuantity) {
      throw new ApiError(
        409,
        'INSUFFICIENT_STOCK',
        `Insufficient stock for product ${productId}`,
        [
          {
            productId,
            requested: nextQuantity,
            available: product.stockQuantity,
          },
        ],
      );
    }

    await tx.cartItem.upsert({
      where: {
        userId_productId: { userId, productId },
      },
      update: {
        quantity: nextQuantity,
      },
      create: {
        userId,
        productId,
        quantity: nextQuantity,
      },
    });

    return buildCartSummary(tx, userId);
  });
}

export async function updateCartItemForCustomer(input: {
  userId: string;
  productId: string;
  quantity: unknown;
}): Promise<CartSummary> {
  const { userId, productId } = input;
  const quantity = validatePositiveQuantity(input.quantity);

  if (!isUuid(productId)) {
    throw new ApiError(
      404,
      'CART_ITEM_NOT_FOUND',
      'Cart item was not found',
    );
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.cartItem.findUnique({
      where: {
        userId_productId: { userId, productId },
      },
      include: { product: true },
    });

    if (!existing) {
      throw new ApiError(
        404,
        'CART_ITEM_NOT_FOUND',
        'Cart item was not found',
      );
    }

    if (!existing.product.isActive) {
      throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
    }

    if (quantity > existing.product.stockQuantity) {
      throw new ApiError(
        409,
        'INSUFFICIENT_STOCK',
        `Insufficient stock for product ${productId}`,
        [
          {
            productId,
            requested: quantity,
            available: existing.product.stockQuantity,
          },
        ],
      );
    }

    await tx.cartItem.update({
      where: {
        userId_productId: { userId, productId },
      },
      data: { quantity },
    });

    return buildCartSummary(tx, userId);
  });
}

export async function removeCartItemForCustomer(input: {
  userId: string;
  productId: string;
}): Promise<CartSummary> {
  const { userId, productId } = input;

  if (!isUuid(productId)) {
    throw new ApiError(
      404,
      'CART_ITEM_NOT_FOUND',
      'Cart item was not found',
    );
  }

  return prisma.$transaction(async (tx) => {
    const deleted = await tx.cartItem.deleteMany({
      where: { userId, productId },
    });

    if (deleted.count === 0) {
      throw new ApiError(
        404,
        'CART_ITEM_NOT_FOUND',
        'Cart item was not found',
      );
    }

    return buildCartSummary(tx, userId);
  });
}

export async function clearCartForCustomer(
  userId: string,
): Promise<CartSummary> {
  await prisma.cartItem.deleteMany({ where: { userId } });

  return {
    items: [],
    itemCount: 0,
    totalAmount: '0.00',
  };
}

export async function checkoutCartForCustomer(
  userId: string,
): Promise<CreatedOrderResult> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        // Serialize concurrent checkout calls for the same customer so only
        // one transaction can consume the cart and decrement stock.
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;

        const cartRows = await tx.cartItem.findMany({
          where: { userId },
          orderBy: { productId: 'asc' },
        });

        if (cartRows.length === 0) {
          throw new ApiError(
            400,
            'EMPTY_CART',
            'Cannot checkout an empty cart',
          );
        }

        const order = await createOrderInTransaction(tx, {
          userId,
          items: cartRows.map((row) => ({
            productId: row.productId,
            quantity: row.quantity,
          })),
          requireActiveProducts: true,
        });

        await tx.cartItem.deleteMany({ where: { userId } });

        return order;
      },
      {
        maxWait: 10_000,
        timeout: 20_000,
      },
    );
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      500,
      'INTERNAL_ERROR',
      'Failed to checkout cart',
    );
  }
}
```

### F-09 Mock Payment Gateway Adapter (`server/src/services/mockPaymentGateway.ts`)

```ts
import { randomUUID } from 'node:crypto';
import { PaymentMethod, PaymentStatus } from '@prisma/client';

export type MockPaymentScenario = 'APPROVE' | 'DECLINE';

export type MockGatewayChargeRequest = {
  orderId: string;
  amount: string;
  method: PaymentMethod;
  scenario: MockPaymentScenario;
};

export type MockGatewayChargeResponse = {
  status: PaymentStatus;
  providerRef: string;
  failureReason: string | null;
};

export interface MockPaymentGatewayAdapter {
  charge(request: MockGatewayChargeRequest): MockGatewayChargeResponse;
}

export const defaultMockPaymentGateway: MockPaymentGatewayAdapter = {
  charge(request: MockGatewayChargeRequest): MockGatewayChargeResponse {
    const providerRef = `MOCK-PAY-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;

    if (request.scenario === 'DECLINE') {
      return {
        status: PaymentStatus.FAILED,
        providerRef,
        failureReason: `Mock ${request.method} gateway declined transaction for order ${request.orderId}`,
      };
    }

    return {
      status: PaymentStatus.SUCCEEDED,
      providerRef,
      failureReason: null,
    };
  },
};
```


## A.3 Sprint 3 `F-06` Advanced Inventory & Supplier Management Backend

### Inventory & Supplier Service (`server/src/services/inventoryService.ts`)

```ts
import { InventoryMovementType, Prisma } from '@prisma/client';
import { ApiError, validationError } from '../lib/errors';
import { isPlainObject, isUuid } from '../lib/http';
import { prisma } from '../lib/prisma';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SerializedSupplier = {
  id: string;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  isActive: boolean;
  restockCount: number;
  createdAt: string;
};

export type LowStockProductSummary = {
  id: string;
  name: string;
  price: string;
  stockQuantity: number;
  category: string | null;
};

export type SerializedInventoryMovement = {
  id: string;
  movementId: string;
  productId: string;
  productName: string;
  supplierId: string | null;
  supplierName: string | null;
  type: InventoryMovementType;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reason: string | null;
  performedById: string;
  performedByName: string;
  createdAt: string;
};

function parseOptionalText(
  raw: unknown,
  fieldName: string,
  maxLength: number,
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string') {
    throw validationError(`${fieldName} must be a string`);
  }

  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }

  if (trimmed.length > maxLength) {
    throw validationError(
      `${fieldName} must be at most ${maxLength} characters`,
    );
  }

  return trimmed;
}

export async function listSuppliers(): Promise<SerializedSupplier[]> {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { normalizedName: 'asc' },
    include: {
      _count: {
        select: { movements: true },
      },
    },
  });

  return suppliers.map((supplier) => ({
    id: supplier.id,
    name: supplier.name,
    contactEmail: supplier.contactEmail,
    contactPhone: supplier.contactPhone,
    isActive: supplier.isActive,
    restockCount: supplier._count.movements,
    createdAt: supplier.createdAt.toISOString(),
  }));
}

export async function createSupplier(
  rawBody: unknown,
): Promise<SerializedSupplier> {
  const body = isPlainObject(rawBody) ? rawBody : {};

  if (typeof body.name !== 'string') {
    throw validationError('Supplier name is required');
  }

  const name = body.name.trim();
  if (name.length < 2 || name.length > 120) {
    throw validationError('Supplier name must be between 2 and 120 characters');
  }

  const contactEmail = parseOptionalText(body.contactEmail, 'contactEmail', 200);
  if (contactEmail !== null && !EMAIL_PATTERN.test(contactEmail)) {
    throw validationError('contactEmail must be a valid email address');
  }

  const contactPhone = parseOptionalText(body.contactPhone, 'contactPhone', 40);
  const normalizedName = name.toLowerCase();

  try {
    const created = await prisma.supplier.create({
      data: {
        name,
        normalizedName,
        contactEmail,
        contactPhone,
        isActive: true,
      },
    });

    return {
      id: created.id,
      name: created.name,
      contactEmail: created.contactEmail,
      contactPhone: created.contactPhone,
      isActive: created.isActive,
      restockCount: 0,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ApiError(
        409,
        'DUPLICATE_SUPPLIER',
        `A supplier named "${name}" already exists`,
      );
    }

    throw error;
  }
}

export async function listLowStockProducts(rawThreshold: unknown): Promise<{
  threshold: number;
  items: LowStockProductSummary[];
}> {
  let threshold = 5;

  if (rawThreshold !== undefined && rawThreshold !== null && rawThreshold !== '') {
    if (typeof rawThreshold !== 'string' || !/^-?\d+$/.test(rawThreshold.trim())) {
      throw validationError('threshold must be a non-negative integer');
    }

    const parsed = Number(rawThreshold.trim());
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 100_000) {
      throw validationError('threshold must be a non-negative integer');
    }

    threshold = parsed;
  }

  const products = await prisma.product.findMany({
    where: {
      isActive: true,
      stockQuantity: { lte: threshold },
    },
    include: { category: true },
    orderBy: [{ stockQuantity: 'asc' }, { name: 'asc' }],
  });

  return {
    threshold,
    items: products.map((product) => ({
      id: product.id,
      name: product.name,
      price: new Prisma.Decimal(product.price).toFixed(2),
      stockQuantity: product.stockQuantity,
      category: product.category?.name ?? null,
    })),
  };
}

export async function restockProductInventory(input: {
  adminUserId: string;
  body: unknown;
}): Promise<SerializedInventoryMovement> {
  const body = isPlainObject(input.body) ? input.body : {};

  if (typeof body.productId !== 'string' || body.productId.trim() === '') {
    throw validationError('productId is required');
  }

  const productId = body.productId.trim();
  const quantity = body.quantity;

  if (
    typeof quantity !== 'number' ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 100_000
  ) {
    throw validationError('quantity must be a positive integer between 1 and 100000');
  }

  let supplierId: string | null = null;
  if (body.supplierId !== undefined && body.supplierId !== null && body.supplierId !== '') {
    if (typeof body.supplierId !== 'string') {
      throw validationError('supplierId must be a string UUID');
    }
    supplierId = body.supplierId.trim();
  }

  const reason = parseOptionalText(body.reason, 'reason', 255);

  if (!isUuid(productId)) {
    throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
  }

  if (supplierId !== null && !isUuid(supplierId)) {
    throw new ApiError(404, 'SUPPLIER_NOT_FOUND', 'Supplier was not found');
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        const lockedRows = await tx.$queryRaw<
          Array<{ id: string; name: string; stock_quantity: number }>
        >(
          Prisma.sql`SELECT id, name, stock_quantity FROM products WHERE id = ${productId} FOR UPDATE`,
        );

        const lockedProduct = lockedRows[0];
        if (!lockedProduct) {
          throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product was not found');
        }

        let supplierName: string | null = null;
        if (supplierId !== null) {
          const supplier = await tx.supplier.findFirst({
            where: { id: supplierId, isActive: true },
            select: { id: true, name: true },
          });

          if (!supplier) {
            throw new ApiError(
              404,
              'SUPPLIER_NOT_FOUND',
              'Supplier was not found',
            );
          }

          supplierName = supplier.name;
        }

        const previousStock = lockedProduct.stock_quantity;
        const newStock = previousStock + quantity;

        await tx.product.update({
          where: { id: productId },
          data: {
            stockQuantity: { increment: quantity },
          },
        });

        const movement = await tx.inventoryMovement.create({
          data: {
            productId,
            supplierId,
            type: InventoryMovementType.RESTOCK,
            quantityDelta: quantity,
            previousStock,
            newStock,
            reason,
            performedById: input.adminUserId,
          },
          include: {
            performedBy: {
              select: { name: true },
            },
          },
        });

        return {
          id: movement.id,
          movementId: movement.id,
          productId: lockedProduct.id,
          productName: lockedProduct.name,
          supplierId: movement.supplierId,
          supplierName,
          type: movement.type,
          quantityDelta: movement.quantityDelta,
          previousStock: movement.previousStock,
          newStock: movement.newStock,
          reason: movement.reason,
          performedById: movement.performedById,
          performedByName: movement.performedBy.name,
          createdAt: movement.createdAt.toISOString(),
        };
      },
      {
        maxWait: 10_000,
        timeout: 20_000,
      },
    );
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      500,
      'INTERNAL_ERROR',
      'Failed to restock product inventory',
    );
  }
}

export async function listInventoryMovements(filters: {
  productId?: unknown;
  supplierId?: unknown;
}): Promise<SerializedInventoryMovement[]> {
  const where: Prisma.InventoryMovementWhereInput = {};

  if (typeof filters.productId === 'string' && filters.productId.trim() !== '') {
    const productId = filters.productId.trim();
    if (!isUuid(productId)) {
      throw validationError('productId filter must be a valid UUID');
    }
    where.productId = productId;
  }

  if (
    typeof filters.supplierId === 'string' &&
    filters.supplierId.trim() !== ''
  ) {
    const supplierId = filters.supplierId.trim();
    if (!isUuid(supplierId)) {
      throw validationError('supplierId filter must be a valid UUID');
    }
    where.supplierId = supplierId;
  }

  const movements = await prisma.inventoryMovement.findMany({
    where,
    include: {
      product: { select: { name: true } },
      supplier: { select: { name: true } },
      performedBy: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return movements.map((movement) => ({
    id: movement.id,
    movementId: movement.id,
    productId: movement.productId,
    productName: movement.product.name,
    supplierId: movement.supplierId,
    supplierName: movement.supplier?.name ?? null,
    type: movement.type,
    quantityDelta: movement.quantityDelta,
    previousStock: movement.previousStock,
    newStock: movement.newStock,
    reason: movement.reason,
    performedById: movement.performedById,
    performedByName: movement.performedBy.name,
    createdAt: movement.createdAt.toISOString(),
  }));
}
```

### Admin Supplier & Inventory Routes (`server/src/routes/adminInventoryRoutes.ts`)

```ts
import { Role } from '@prisma/client';
import { Router } from 'express';
import { ApiError } from '../lib/errors';
import { asyncHandler } from '../lib/http';
import { authenticate, authorize } from '../middleware/auth';
import {
  createSupplier,
  listInventoryMovements,
  listLowStockProducts,
  listSuppliers,
  restockProductInventory,
} from '../services/inventoryService';

export const adminSupplierRouter = Router();
adminSupplierRouter.use(authenticate);
adminSupplierRouter.use(authorize(Role.ADMIN));

adminSupplierRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const suppliers = await listSuppliers();
    res.status(200).json({
      success: true,
      data: suppliers,
    });
  }),
);

adminSupplierRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const created = await createSupplier(req.body);
    res.status(201).json({
      success: true,
      data: created,
    });
  }),
);

export const adminInventoryRouter = Router();
adminInventoryRouter.use(authenticate);
adminInventoryRouter.use(authorize(Role.ADMIN));

adminInventoryRouter.get(
  '/low-stock',
  asyncHandler(async (req, res) => {
    const result = await listLowStockProducts(req.query.threshold);
    res.status(200).json({
      success: true,
      data: result.items,
      meta: {
        threshold: result.threshold,
        count: result.items.length,
      },
    });
  }),
);

adminInventoryRouter.post(
  '/restock',
  asyncHandler(async (req, res) => {
    const admin = req.user;

    if (!admin) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const movement = await restockProductInventory({
      adminUserId: admin.userId,
      body: req.body,
    });

    res.status(201).json({
      success: true,
      data: movement,
    });
  }),
);

adminInventoryRouter.get(
  '/movements',
  asyncHandler(async (req, res) => {
    const movements = await listInventoryMovements({
      productId: req.query.productId,
      supplierId: req.query.supplierId,
    });

    res.status(200).json({
      success: true,
      data: movements,
    });
  }),
);
```


## A.4 Sprint 3 `F-10` Post-Payment Refund & Return Workflow Backend

### Refund & Return Transactional Service (`server/src/services/refundService.ts`)

```ts
import {
  InventoryMovementType,
  OrderStatus,
  Prisma,
  RefundStatus,
  Role,
} from '@prisma/client';
import { ApiError, validationError } from '../lib/errors';
import { hasOwn, isPlainObject, isUuid } from '../lib/http';
import { prisma } from '../lib/prisma';

const CLIENT_AMOUNT_FIELDS = [
  'amount',
  'totalAmount',
  'price',
  'unitPrice',
  'subtotal',
];

const ELIGIBLE_ORDER_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.SHIPPED,
  OrderStatus.COMPLETED,
];

const ALLOWED_REFUND_STATUSES = Object.values(RefundStatus) as string[];

export type SerializedRefundRequest = {
  id: string;
  orderId: string;
  userId: string;
  amount: string;
  reason: string;
  status: RefundStatus;
  resolutionNote: string | null;
  restockItems: boolean;
  reviewedById: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

export type SerializedAdminRefundRequest = SerializedRefundRequest & {
  orderStatus: OrderStatus;
  customerEmail: string;
  customerName: string;
  reviewedByName: string | null;
};

export type ResolveRefundResult = {
  id: string;
  orderId: string;
  status: RefundStatus;
  amount: string;
  resolutionNote: string | null;
  restockItems: boolean;
  stockRestored: boolean;
  restoredItems?: Array<{ productId: string; quantity: number }>;
  reviewedById: string;
  reviewedAt: string;
};

function formatAmount(value: Prisma.Decimal): string {
  return new Prisma.Decimal(value).toFixed(2);
}

export async function createRefundRequestForCustomer(input: {
  orderId: string;
  userId: string;
  body: unknown;
}): Promise<SerializedRefundRequest> {
  const { orderId, userId } = input;
  const body = isPlainObject(input.body) ? input.body : {};

  if (CLIENT_AMOUNT_FIELDS.some((field) => hasOwn(body, field))) {
    throw new ApiError(
      400,
      'CLIENT_AMOUNT_NOT_ALLOWED',
      'Refund amount is authoritative on the server and cannot be supplied by the client',
    );
  }

  if (hasOwn(body, 'status')) {
    throw validationError('status cannot be set by the client');
  }

  if (typeof body.reason !== 'string') {
    throw validationError('reason is required and must be a string');
  }

  const reason = body.reason.trim();
  if (reason.length < 5 || reason.length > 500) {
    throw validationError('reason must be between 5 and 500 characters');
  }

  if (!isUuid(orderId)) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  try {
    return await prisma.$transaction(
      async (tx) => {
        const lockedOrders = await tx.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`,
        );

        if (lockedOrders.length === 0) {
          throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
        }

        const order = await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          select: {
            id: true,
            userId: true,
            status: true,
            totalAmount: true,
          },
        });

        if (order.userId !== userId) {
          throw new ApiError(
            403,
            'FORBIDDEN_RESOURCE',
            'You do not have access to this order',
          );
        }

        if (!ELIGIBLE_ORDER_STATUSES.includes(order.status)) {
          throw new ApiError(
            400,
            'REFUND_NOT_ELIGIBLE',
            `Orders in status ${order.status} are not eligible for a refund request`,
          );
        }

        const existingActive = await tx.refundRequest.findFirst({
          where: {
            orderId: order.id,
            status: {
              in: [RefundStatus.REQUESTED, RefundStatus.APPROVED],
            },
          },
          select: { id: true, status: true },
        });

        if (existingActive) {
          throw new ApiError(
            409,
            'REFUND_ALREADY_EXISTS',
            `This order already has a refund request in status ${existingActive.status}`,
          );
        }

        const created = await tx.refundRequest.create({
          data: {
            orderId: order.id,
            userId,
            amount: order.totalAmount,
            reason,
            status: RefundStatus.REQUESTED,
            restockItems: false,
          },
        });

        return {
          id: created.id,
          orderId: created.orderId,
          userId: created.userId,
          amount: formatAmount(created.amount),
          reason: created.reason,
          status: created.status,
          resolutionNote: created.resolutionNote,
          restockItems: created.restockItems,
          reviewedById: created.reviewedById,
          reviewedAt: created.reviewedAt ? created.reviewedAt.toISOString() : null,
          createdAt: created.createdAt.toISOString(),
        };
      },
      {
        maxWait: 10_000,
        timeout: 20_000,
      },
    );
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      500,
      'INTERNAL_ERROR',
      'Failed to create refund request',
    );
  }
}

export async function getRefundRequestsForOrder(input: {
  orderId: string;
  actorUserId: string;
  actorRole: Role;
}): Promise<SerializedRefundRequest[]> {
  if (!isUuid(input.orderId)) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    select: { id: true, userId: true },
  });

  if (!order) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  if (input.actorRole !== Role.ADMIN && order.userId !== input.actorUserId) {
    throw new ApiError(
      403,
      'FORBIDDEN_RESOURCE',
      'You do not have access to this order',
    );
  }

  const refunds = await prisma.refundRequest.findMany({
    where: { orderId: order.id },
    orderBy: { createdAt: 'desc' },
  });

  return refunds.map((refund) => ({
    id: refund.id,
    orderId: refund.orderId,
    userId: refund.userId,
    amount: formatAmount(refund.amount),
    reason: refund.reason,
    status: refund.status,
    resolutionNote: refund.resolutionNote,
    restockItems: refund.restockItems,
    reviewedById: refund.reviewedById,
    reviewedAt: refund.reviewedAt ? refund.reviewedAt.toISOString() : null,
    createdAt: refund.createdAt.toISOString(),
  }));
}

export async function listAdminRefundRequests(
  rawStatus: unknown,
): Promise<SerializedAdminRefundRequest[]> {
  let statusFilter: RefundStatus | undefined;

  if (typeof rawStatus === 'string' && rawStatus.trim() !== '') {
    const candidate = rawStatus.trim();
    if (!ALLOWED_REFUND_STATUSES.includes(candidate)) {
      throw validationError(
        `Invalid refund status filter. Allowed values: ${ALLOWED_REFUND_STATUSES.join(', ')}`,
      );
    }
    statusFilter = candidate as RefundStatus;
  }

  const refunds = await prisma.refundRequest.findMany({
    where: statusFilter ? { status: statusFilter } : {},
    include: {
      order: { select: { status: true } },
      user: { select: { email: true, name: true } },
      reviewedBy: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return refunds.map((refund) => ({
    id: refund.id,
    orderId: refund.orderId,
    orderStatus: refund.order.status,
    userId: refund.userId,
    customerEmail: refund.user.email,
    customerName: refund.user.name,
    amount: formatAmount(refund.amount),
    reason: refund.reason,
    status: refund.status,
    resolutionNote: refund.resolutionNote,
    restockItems: refund.restockItems,
    reviewedById: refund.reviewedById,
    reviewedByName: refund.reviewedBy?.name ?? null,
    reviewedAt: refund.reviewedAt ? refund.reviewedAt.toISOString() : null,
    createdAt: refund.createdAt.toISOString(),
  }));
}

export async function resolveRefundRequestByAdmin(input: {
  refundId: string;
  adminUserId: string;
  body: unknown;
}): Promise<ResolveRefundResult> {
  const { refundId, adminUserId } = input;
  const body = isPlainObject(input.body) ? input.body : {};

  const decision = body.decision;
  if (decision !== 'APPROVE' && decision !== 'REJECT') {
    throw validationError('decision must be "APPROVE" or "REJECT"');
  }

  let resolutionNote: string | null = null;
  if (body.resolutionNote !== undefined && body.resolutionNote !== null) {
    if (typeof body.resolutionNote !== 'string') {
      throw validationError('resolutionNote must be a string');
    }
    const trimmed = body.resolutionNote.trim();
    if (trimmed.length > 500) {
      throw validationError('resolutionNote must be at most 500 characters');
    }
    resolutionNote = trimmed === '' ? null : trimmed;
  }

  let restockItems = false;
  if (body.restockItems !== undefined) {
    if (typeof body.restockItems !== 'boolean') {
      throw validationError('restockItems must be a boolean');
    }
    restockItems = decision === 'APPROVE' ? body.restockItems : false;
  }

  if (!isUuid(refundId)) {
    throw new ApiError(404, 'REFUND_NOT_FOUND', 'Refund request was not found');
  }

  const nextStatus =
    decision === 'APPROVE' ? RefundStatus.APPROVED : RefundStatus.REJECTED;

  try {
    return await prisma.$transaction(
      async (tx) => {
        const existing = await tx.refundRequest.findUnique({
          where: { id: refundId },
          include: {
            order: {
              include: {
                items: {
                  select: {
                    productId: true,
                    quantity: true,
                  },
                },
              },
            },
          },
        });

        if (!existing) {
          throw new ApiError(
            404,
            'REFUND_NOT_FOUND',
            'Refund request was not found',
          );
        }

        if (existing.status !== RefundStatus.REQUESTED) {
          throw new ApiError(
            409,
            'REFUND_ALREADY_RESOLVED',
            `Refund request is already in status ${existing.status}`,
          );
        }

        const reviewedAt = new Date();

        // Single-winner conditional update prevents concurrent double-resolution/double-restock
        const updated = await tx.refundRequest.updateMany({
          where: {
            id: existing.id,
            status: RefundStatus.REQUESTED,
          },
          data: {
            status: nextStatus,
            resolutionNote,
            restockItems,
            reviewedById: adminUserId,
            reviewedAt,
          },
        });

        if (updated.count !== 1) {
          throw new ApiError(
            409,
            'REFUND_ALREADY_RESOLVED',
            'Refund request was already resolved by another request',
          );
        }

        let restoredItems: Array<{ productId: string; quantity: number }> | undefined;

        if (nextStatus === RefundStatus.APPROVED && restockItems) {
          const sortedItems = [...existing.order.items].sort((left, right) =>
            left.productId.localeCompare(right.productId),
          );

          restoredItems = [];

          for (const item of sortedItems) {
            const lockedRows = await tx.$queryRaw<
              Array<{ id: string; stock_quantity: number }>
            >(
              Prisma.sql`SELECT id, stock_quantity FROM products WHERE id = ${item.productId} FOR UPDATE`,
            );

            const previousStock = lockedRows[0]?.stock_quantity ?? 0;
            const newStock = previousStock + item.quantity;

            await tx.product.update({
              where: { id: item.productId },
              data: {
                stockQuantity: { increment: item.quantity },
              },
            });

            await tx.inventoryMovement.create({
              data: {
                productId: item.productId,
                supplierId: null,
                type: InventoryMovementType.ADJUSTMENT,
                quantityDelta: item.quantity,
                previousStock,
                newStock,
                reason: `Refund approved for order ${existing.orderId}`,
                performedById: adminUserId,
              },
            });

            restoredItems.push({
              productId: item.productId,
              quantity: item.quantity,
            });
          }
        }

        return {
          id: existing.id,
          orderId: existing.orderId,
          status: nextStatus,
          amount: formatAmount(existing.amount),
          resolutionNote,
          restockItems,
          stockRestored: Boolean(nextStatus === RefundStatus.APPROVED && restockItems),
          ...(restoredItems ? { restoredItems } : {}),
          reviewedById: adminUserId,
          reviewedAt: reviewedAt.toISOString(),
        };
      },
      {
        maxWait: 10_000,
        timeout: 20_000,
      },
    );
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      500,
      'INTERNAL_ERROR',
      'Failed to resolve refund request',
    );
  }
}
```

### Admin Refund Routes (`server/src/routes/adminRefundRoutes.ts`)

```ts
import { Role } from '@prisma/client';
import { Router } from 'express';
import { ApiError } from '../lib/errors';
import { asyncHandler, paramString } from '../lib/http';
import { authenticate, authorize } from '../middleware/auth';
import {
  listAdminRefundRequests,
  resolveRefundRequestByAdmin,
} from '../services/refundService';

const router = Router();

router.use(authenticate);
router.use(authorize(Role.ADMIN));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const refunds = await listAdminRefundRequests(req.query.status);
    res.status(200).json({
      success: true,
      data: refunds,
    });
  }),
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const admin = req.user;

    if (!admin) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const refundId = paramString(req.params.id);
    const resolved = await resolveRefundRequestByAdmin({
      refundId,
      adminUserId: admin.userId,
      body: req.body,
    });

    res.status(200).json({
      success: true,
      data: resolved,
    });
  }),
);

export default router;
```


## A.5 Sprint 3 Frontend UI Pages (`F-06` & `F-10`)

### Admin Inventory & Supplier Dashboard (`client/app/admin/inventory/page.tsx`)

```tsx
'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  api,
  InventoryMovementRecord,
  LowStockProduct,
  Product,
  SupplierRecord,
} from '../../api';

export default function AdminInventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [lowStock, setLowStock] = useState<LowStockProduct[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [threshold, setThreshold] = useState(5);

  const [supplierName, setSupplierName] = useState('');
  const [supplierEmail, setSupplierEmail] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');

  const [restockProductId, setRestockProductId] = useState('');
  const [restockSupplierId, setRestockSupplierId] = useState('');
  const [restockQty, setRestockQty] = useState(5);
  const [restockReason, setRestockReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const reload = useCallback(async (activeThreshold: number) => {
    setLoading(true);
    try {
      const [loadedProducts, loadedLowStock, loadedSuppliers, loadedMovements] =
        await Promise.all([
          api<Product[]>('/v1/products?limit=100'),
          api<LowStockProduct[]>(
            `/v1/admin/inventory/low-stock?threshold=${activeThreshold}`,
          ),
          api<SupplierRecord[]>('/v1/admin/suppliers'),
          api<InventoryMovementRecord[]>('/v1/admin/inventory/movements'),
        ]);

      setProducts(loadedProducts);
      setLowStock(loadedLowStock);
      setSuppliers(loadedSuppliers);
      setMovements(loadedMovements);
      setRestockProductId((prev) => prev || loadedProducts[0]?.id || '');
      setError('');
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to load inventory data.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload(threshold);
  }, [reload, threshold]);

  async function handleCreateSupplier(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const created = await api<SupplierRecord>('/v1/admin/suppliers', {
        method: 'POST',
        body: JSON.stringify({
          name: supplierName,
          contactEmail: supplierEmail || undefined,
          contactPhone: supplierPhone || undefined,
        }),
      });
      setSupplierName('');
      setSupplierEmail('');
      setSupplierPhone('');
      setRestockSupplierId(created.id);
      setNotice(`Supplier "${created.name}" created.`);
      await reload(threshold);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create supplier.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestock(event: FormEvent) {
    event.preventDefault();
    if (!restockProductId) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const result = await api<InventoryMovementRecord>(
        '/v1/admin/inventory/restock',
        {
          method: 'POST',
          body: JSON.stringify({
            productId: restockProductId,
            supplierId: restockSupplierId || undefined,
            quantity: Number(restockQty),
            reason: restockReason || undefined,
          }),
        },
      );
      setRestockReason('');
      setNotice(
        `Restocked ${result.productName}: +${result.quantityDelta} (${result.previousStock} → ${result.newStock} in stock).`,
      );
      await reload(threshold);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to restock product.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-8">
      <div>
        <p className="font-bold uppercase tracking-widest text-amber-800">
          Administration · Sprint 3 (F-06)
        </p>
        <h1 className="mb-2 mt-2 text-4xl font-bold">
          Inventory &amp; Supplier Management
        </h1>
        <p className="text-stone-700">
          Monitor low-stock items, register suppliers, and record atomic stock
          replenishments with full audit history.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border-2 border-red-700 bg-red-50 p-4 text-red-950"
        >
          {error}
          {error.toLowerCase().includes('authentication') && (
            <>
              {' '}
              <a className="font-bold underline" href="/login">
                Sign in
              </a>
            </>
          )}
        </div>
      )}

      {loading ? (
        <p role="status">Loading inventory dashboard…</p>
      ) : (
        <>
          <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-2xl font-bold text-stone-900">
                Low-stock alerts (≤ {threshold})
              </h2>
              <label className="text-sm font-semibold text-stone-700">
                Threshold
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={threshold}
                  onChange={(e) =>
                    setThreshold(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="ml-2 w-20 rounded-lg border border-stone-400 bg-white px-2 py-1"
                />
              </label>
            </div>
            {lowStock.length === 0 ? (
              <p className="mt-3 text-stone-700">
                All active menu items are above the low-stock threshold.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {lowStock.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm"
                  >
                    <p className="font-bold text-stone-900">{item.name}</p>
                    <p className="text-sm text-stone-600">
                      {item.category ?? 'Uncategorized'} · ฿{item.price}
                    </p>
                    <p
                      className={`mt-2 text-sm font-bold ${
                        item.stockQuantity === 0
                          ? 'text-red-700'
                          : 'text-amber-800'
                      }`}
                    >
                      {item.stockQuantity === 0
                        ? 'Out of stock (0)'
                        : `${item.stockQuantity} remaining`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleRestock}
              className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
            >
              <h2 className="text-2xl font-bold">Atomic stock restock</h2>
              <label className="block text-sm font-semibold text-stone-700">
                Menu product
                <select
                  value={restockProductId}
                  onChange={(e) => setRestockProductId(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 bg-white px-3 text-base font-normal"
                  required
                >
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} (Current stock: {product.stockQuantity})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-semibold text-stone-700">
                Supplier (optional)
                <select
                  value={restockSupplierId}
                  onChange={(e) => setRestockSupplierId(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 bg-white px-3 text-base font-normal"
                >
                  <option value="">Direct / Unassigned</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-stone-700">
                  Quantity to add
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={restockQty}
                    onChange={(e) => setRestockQty(Number(e.target.value))}
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                    required
                  />
                </label>

                <label className="block text-sm font-semibold text-stone-700">
                  Reason / batch note
                  <input
                    type="text"
                    value={restockReason}
                    onChange={(e) => setRestockReason(e.target.value)}
                    placeholder="e.g. Morning delivery"
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy || !restockProductId}
                className="min-h-12 rounded-lg bg-amber-800 px-6 font-bold text-white hover:bg-amber-900 disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Record restock'}
              </button>
            </form>

            <form
              onSubmit={handleCreateSupplier}
              className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4"
            >
              <h2 className="text-2xl font-bold">Register supplier</h2>
              <label className="block text-sm font-semibold text-stone-700">
                Supplier name
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g. Bangkok Fresh Produce"
                  className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                  required
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-stone-700">
                  Contact email (optional)
                  <input
                    type="email"
                    value={supplierEmail}
                    onChange={(e) => setSupplierEmail(e.target.value)}
                    placeholder="orders@supplier.example.com"
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                  />
                </label>
                <label className="block text-sm font-semibold text-stone-700">
                  Contact phone (optional)
                  <input
                    type="text"
                    value={supplierPhone}
                    onChange={(e) => setSupplierPhone(e.target.value)}
                    placeholder="02-555-0100"
                    className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-12 rounded-lg bg-stone-800 px-6 font-bold text-white hover:bg-stone-900 disabled:opacity-60"
              >
                {busy ? 'Creating…' : 'Add supplier'}
              </button>

              {suppliers.length > 0 && (
                <div className="border-t border-stone-200 pt-4">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-stone-600">
                    Registered suppliers ({suppliers.length})
                  </h3>
                  <ul className="mt-2 space-y-1 text-sm text-stone-800">
                    {suppliers.map((s) => (
                      <li key={s.id} className="flex justify-between">
                        <span className="font-semibold">{s.name}</span>
                        <span className="text-stone-600">
                          {s.restockCount} restocks
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </form>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-2xl font-bold">
              Inventory movement audit ledger
            </h2>
            {movements.length === 0 ? (
              <p className="text-stone-600">
                No inventory movements recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead className="bg-stone-100">
                    <tr>
                      <th className="px-4 py-3 font-bold">Time</th>
                      <th className="px-4 py-3 font-bold">Product</th>
                      <th className="px-4 py-3 font-bold">Type</th>
                      <th className="px-4 py-3 font-bold">Change</th>
                      <th className="px-4 py-3 font-bold">Supplier</th>
                      <th className="px-4 py-3 font-bold">Reason</th>
                      <th className="px-4 py-3 font-bold">Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3">
                          {new Date(m.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {m.productName}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-green-100 px-2.5 py-0.5 font-bold text-green-900">
                            {m.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-green-800">
                          +{m.quantityDelta} ({m.previousStock} → {m.newStock})
                        </td>
                        <td className="px-4 py-3">{m.supplierName ?? '—'}</td>
                        <td className="px-4 py-3">{m.reason ?? '—'}</td>
                        <td className="px-4 py-3">{m.performedByName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
```

### Admin Refund & Return Management Dashboard (`client/app/admin/refunds/page.tsx`)

```tsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AdminRefundRequestRecord,
  api,
  ResolveRefundResponse,
} from '../../api';

const statusBadge: Record<string, string> = {
  REQUESTED: 'bg-amber-100 text-amber-950',
  APPROVED: 'bg-green-100 text-green-950',
  REJECTED: 'bg-red-100 text-red-950',
};

export default function AdminRefundsPage() {
  const [refunds, setRefunds] = useState<AdminRefundRequestRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [restockFlags, setRestockFlags] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const reload = useCallback(async (filter: string) => {
    setLoading(true);
    try {
      const qs = filter ? `?status=${encodeURIComponent(filter)}` : '';
      const loaded = await api<AdminRefundRequestRecord[]>(
        `/v1/admin/refunds${qs}`,
      );
      setRefunds(loaded);
      setError('');
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to load refund requests.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload(statusFilter);
  }, [reload, statusFilter]);

  async function resolve(id: string, decision: 'APPROVE' | 'REJECT') {
    setBusyId(id);
    setNotice('');
    setError('');
    try {
      const result = await api<ResolveRefundResponse>(
        `/v1/admin/refunds/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            decision,
            resolutionNote: notes[id] || undefined,
            restockItems: decision === 'APPROVE' ? Boolean(restockFlags[id]) : false,
          }),
        },
      );
      setNotice(
        `Refund for order ${result.orderId.slice(0, 8).toUpperCase()} marked ${result.status}${result.stockRestored ? ' and returned items were restored to stock.' : '.'}`,
      );
      await reload(statusFilter);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to resolve refund request.',
      );
    } finally {
      setBusyId('');
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <p className="font-bold uppercase tracking-widest text-amber-800">
          Administration · Sprint 3 (F-10)
        </p>
        <h1 className="mb-2 mt-2 text-4xl font-bold">
          Refund &amp; Return Management
        </h1>
        <p className="text-stone-700">
          Review customer post-payment refund requests, approve or reject with
          audit notes, and optionally restock returned items atomically.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-semibold text-stone-700">
          Filter by status
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ml-2 min-h-11 rounded-lg border border-stone-400 bg-white px-3 text-base font-normal"
          >
            <option value="">All requests</option>
            <option value="REQUESTED">REQUESTED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </label>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border-2 border-green-700 bg-green-50 p-4 font-semibold text-green-950"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border-2 border-red-700 bg-red-50 p-4 text-red-950"
        >
          {error}
          {error.toLowerCase().includes('authentication') && (
            <>
              {' '}
              <a className="font-bold underline" href="/login">
                Sign in
              </a>
            </>
          )}
        </div>
      )}

      {loading ? (
        <p role="status">Loading refund requests…</p>
      ) : refunds.length === 0 ? (
        <p className="text-stone-600">No refund requests match the selected filter.</p>
      ) : (
        <div className="space-y-4">
          {refunds.map((refund) => (
            <article
              key={refund.id}
              className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-sm text-stone-600">
                    Order {refund.orderId.slice(0, 8).toUpperCase()} ·{' '}
                    {refund.orderStatus} · {refund.customerName} (
                    {refund.customerEmail})
                  </p>
                  <h2 className="mt-1 text-xl font-bold">
                    ฿{refund.amount} — {refund.reason}
                  </h2>
                  <p className="mt-1 text-xs text-stone-500">
                    Requested {new Date(refund.createdAt).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${
                    statusBadge[refund.status] || 'bg-stone-200 text-stone-900'
                  }`}
                >
                  {refund.status}
                </span>
              </div>

              {refund.status === 'REQUESTED' ? (
                <div className="mt-5 space-y-3 border-t border-stone-200 pt-4">
                  <label className="block text-sm font-semibold text-stone-700">
                    Resolution note (optional)
                    <input
                      type="text"
                      value={notes[refund.id] ?? ''}
                      onChange={(e) =>
                        setNotes((prev) => ({
                          ...prev,
                          [refund.id]: e.target.value,
                        }))
                      }
                      placeholder="e.g. Verified unopened return; refund approved"
                      className="mt-1 min-h-11 w-full rounded-lg border border-stone-400 px-3 text-base font-normal"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-stone-700">
                    <input
                      type="checkbox"
                      checked={Boolean(restockFlags[refund.id])}
                      onChange={(e) =>
                        setRestockFlags((prev) => ({
                          ...prev,
                          [refund.id]: e.target.checked,
                        }))
                      }
                      className="h-4 w-4"
                    />
                    Atomically restore order items to inventory stock upon approval
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={busyId === refund.id}
                      onClick={() => void resolve(refund.id, 'APPROVE')}
                      className="min-h-11 rounded-lg bg-green-700 px-5 font-bold text-white hover:bg-green-800 disabled:opacity-60"
                    >
                      Approve refund
                    </button>
                    <button
                      type="button"
                      disabled={busyId === refund.id}
                      onClick={() => void resolve(refund.id, 'REJECT')}
                      className="min-h-11 rounded-lg border-2 border-red-700 bg-white px-5 font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"
                    >
                      Reject refund
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 border-t border-stone-200 pt-3 text-sm text-stone-700">
                  <p>
                    <strong>Resolution:</strong>{' '}
                    {refund.resolutionNote ?? 'No note recorded'}
                    {refund.restockItems ? ' · Items returned to stock' : ''}
                  </p>
                  {refund.reviewedByName && refund.reviewedAt && (
                    <p className="text-xs text-stone-500">
                      Reviewed by {refund.reviewedByName} on{' '}
                      {new Date(refund.reviewedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
```


## A.6 Sprint 3 Automated TDD Integration Test Suites (`F-06` & `F-10`)

### F-06 Automated Integration & Concurrency Tests (`tests/f06-inventory-supplier.test.ts`)

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '@prisma/client';
import { api, errorCode } from './support/http';
import {
  authCookieFor,
  cookieFor,
  expiredTokenFor,
  wrongSecretTokenFor,
} from './support/auth';
import {
  createProduct,
  createUser,
  dropTestTriggers,
  getStock,
  prisma,
  resetDatabase,
} from './support/db';

const SUPPLIERS_URL = '/api/v1/admin/suppliers';
const INVENTORY_URL = '/api/v1/admin/inventory';
const ORDERS_URL = '/api/orders';

type DbSupplierRow = {
  id: string;
  name: string;
  contact_email: string | null;
  contact_phone: string | null;
  is_active: boolean;
};

type DbMovementRow = {
  id: string;
  product_id: string;
  supplier_id: string | null;
  type: string;
  quantity_delta: number;
  previous_stock: number;
  new_stock: number;
  reason: string | null;
  performed_by_id: string;
};

async function dropInventoryFailureTrigger(): Promise<void> {
  await prisma
    .$executeRawUnsafe(
      'DROP TRIGGER IF EXISTS test_fail_inventory_movement_trigger ON inventory_movements',
    )
    .catch(() => undefined);
  await prisma
    .$executeRawUnsafe('DROP FUNCTION IF EXISTS test_fail_inventory_movement()')
    .catch(() => undefined);
}

async function installInventoryMovementFailureTrigger(
  productId: string,
): Promise<void> {
  await dropInventoryFailureTrigger();

  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION test_fail_inventory_movement() RETURNS trigger AS $$
    BEGIN
      IF NEW.product_id = '${productId}' THEN
        RAISE EXCEPTION 'simulated inventory movement insert failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER test_fail_inventory_movement_trigger
    BEFORE INSERT ON inventory_movements
    FOR EACH ROW
    EXECUTE FUNCTION test_fail_inventory_movement();
  `);
}

async function getDbSuppliers(): Promise<DbSupplierRow[]> {
  return prisma.$queryRawUnsafe<DbSupplierRow[]>(
    'SELECT id, name, contact_email, contact_phone, is_active FROM suppliers ORDER BY name ASC',
  );
}

async function getDbMovements(productId?: string): Promise<DbMovementRow[]> {
  if (productId) {
    return prisma.$queryRawUnsafe<DbMovementRow[]>(
      'SELECT id, product_id, supplier_id, type::text, quantity_delta, previous_stock, new_stock, reason, performed_by_id FROM inventory_movements WHERE product_id = $1 ORDER BY created_at DESC',
      productId,
    );
  }
  return prisma.$queryRawUnsafe<DbMovementRow[]>(
    'SELECT id, product_id, supplier_id, type::text, quantity_delta, previous_stock, new_stock, reason, performed_by_id FROM inventory_movements ORDER BY created_at DESC',
  );
}

beforeEach(async () => {
  await dropInventoryFailureTrigger();
  await resetDatabase();
});

afterEach(async () => {
  await dropInventoryFailureTrigger();
  await dropTestTriggers();
});

async function seedActorsAndProducts() {
  const admin = await createUser({
    email: 'admin@example.com',
    name: 'Store Admin',
    role: Role.ADMIN,
  });
  const customer = await createUser({
    email: 'customer@example.com',
    name: 'Demo Customer',
    role: Role.CUSTOMER,
  });

  const tofuBowl = await createProduct({
    name: 'Crispy Tofu Rice Bowl',
    price: '75.00',
    stockQuantity: 0,
    categoryName: 'Rice Bowls',
  });
  const chickenBowl = await createProduct({
    name: 'Grilled Chicken Rice Bowl',
    price: '89.00',
    stockQuantity: 5,
    categoryName: 'Rice Bowls',
  });
  const thaiTea = await createProduct({
    name: 'Thai Iced Tea',
    price: '45.00',
    stockQuantity: 12,
    categoryName: 'Drinks',
  });
  const archivedDish = await createProduct({
    name: 'Archived Seasonal Bowl',
    price: '99.00',
    stockQuantity: 1,
    isActive: false,
    categoryName: 'Rice Bowls',
  });

  return {
    admin,
    customer,
    tofuBowl,
    chickenBowl,
    thaiTea,
    archivedDish,
    adminCookie: authCookieFor(admin),
    customerCookie: authCookieFor(customer),
  };
}

describe('F-06 Advanced Inventory & Supplier Management (EX-02)', () => {
  it('STS-F06-01 creates and lists suppliers while rejecting duplicates and invalid inputs', async () => {
    const { adminCookie } = await seedActorsAndProducts();

    const created = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({
        name: 'Bangkok Fresh Produce',
        contactEmail: 'supply@bkkfresh.example.com',
        contactPhone: '02-555-0100',
      });

    expect(created.status).toBe(201);
    expect(created.body.success).toBe(true);
    expect(created.body.data).toMatchObject({
      name: 'Bangkok Fresh Produce',
      contactEmail: 'supply@bkkfresh.example.com',
      contactPhone: '02-555-0100',
      isActive: true,
      restockCount: 0,
    });
    expect(typeof created.body.data.id).toBe('string');

    // Case-insensitive duplicate name rejected by DB unique constraint
    const dup = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({ name: 'bangkok fresh produce' });
    expect(dup.status).toBe(409);
    expect(errorCode(dup)).toBe('DUPLICATE_SUPPLIER');

    // Concurrent case-insensitive race ("Acme" vs "acme"): single winner 201, loser 409
    const [raceA, raceB] = await Promise.all([
      api()
        .post(SUPPLIERS_URL)
        .set('Cookie', adminCookie)
        .send({ name: 'Acme Kitchen Supply' }),
      api()
        .post(SUPPLIERS_URL)
        .set('Cookie', adminCookie)
        .send({ name: 'acme kitchen supply' }),
    ]);
    expect([raceA.status, raceB.status].sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
    const raceLoser = raceA.status === 409 ? raceA : raceB;
    expect(errorCode(raceLoser)).toBe('DUPLICATE_SUPPLIER');

    // Invalid blank name & malformed email rejected
    const blankName = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({ name: '   ' });
    expect(blankName.status).toBe(400);
    expect(errorCode(blankName)).toBe('VALIDATION_ERROR');

    const badEmail = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({ name: 'Thai Spice Co', contactEmail: 'not-an-email' });
    expect(badEmail.status).toBe(400);
    expect(errorCode(badEmail)).toBe('VALIDATION_ERROR');

    // List suppliers (Bangkok Fresh Produce + 1 Acme winner)
    const list = await api().get(SUPPLIERS_URL).set('Cookie', adminCookie);
    expect(list.status).toBe(200);
    expect(list.body.success).toBe(true);
    expect(list.body.data).toHaveLength(2);
    expect(
      (list.body.data as { name: string }[]).map((s) => s.name.toLowerCase()),
    ).toEqual(['acme kitchen supply', 'bangkok fresh produce']);

    const dbRows = await getDbSuppliers();
    expect(dbRows).toHaveLength(2);
  });

  it('STS-F06-02 atomically restocks an out-of-stock product, records audit ledger, and enables customer ordering', async () => {
    const { admin, adminCookie, customerCookie, tofuBowl } =
      await seedActorsAndProducts();

    const supplierRes = await api()
      .post(SUPPLIERS_URL)
      .set('Cookie', adminCookie)
      .send({
        name: 'Tofu Direct Supply',
        contactEmail: 'orders@tofudirect.example.com',
      });
    expect(supplierRes.status).toBe(201);
    const supplierId = supplierRes.body.data.id as string;

    const restockRes = await api()
      .post(`${INVENTORY_URL}/restock`)
      .set('Cookie', adminCookie)
      .send({
        productId: tofuBowl.id,
        supplierId,
        quantity: 10,
        reason: 'Morning kitchen replenishment batch #1',
      });

    expect(restockRes.status).toBe(201);
    expect(restockRes.body.success).toBe(true);
    expect(restockRes.body.data).toMatchObject({
      productId: tofuBowl.id,
      productName: 'Crispy Tofu Rice Bowl',
      supplierId,
      supplierName: 'Tofu Direct Supply',
      type: 'RESTOCK',
      quantityDelta: 10,
      previousStock: 0,
      newStock: 10,
      reason: 'Morning kitchen replenishment batch #1',
      performedById: admin.id,
    });

    expect(await getStock(tofuBowl.id)).toBe(10);

    const movementsRes = await api()
      .get(`${INVENTORY_URL}/movements?productId=${tofuBowl.id}`)
      .set('Cookie', adminCookie);
    expect(movementsRes.status).toBe(200);
    expect(movementsRes.body.data).toHaveLength(1);
    expect(movementsRes.body.data[0]).toMatchObject({
      productId: tofuBowl.id,
      supplierId,
      quantityDelta: 10,
      previousStock: 0,
      newStock: 10,
      performedByName: 'Store Admin',
    });

    // Cross-feature continuity: previously out-of-stock product can now be ordered by Customer
    const orderRes = await api()
      .post(ORDERS_URL)
      .set('Cookie', customerCookie)
      .send({ items: [{ productId: tofuBowl.id, quantity: 2 }] });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.totalAmount).toBe('150.00');
    expect(await getStock(tofuBowl.id)).toBe(8);
  });

  it('STS-F06-03 rejects invalid quantities and unknown product or supplier IDs without DB mutations', async () => {
    const { adminCookie, chickenBowl } = await seedActorsAndProducts();

    for (const badQty of [0, -3, 1.5, '5']) {
      const res = await api()
        .post(`${INVENTORY_URL}/restock`)
        .set('Cookie', adminCookie)
        .send({ productId: chickenBowl.id, quantity: badQty });
      expect(res.status).toBe(400);
      expect(errorCode(res)).toBe('VALIDATION_ERROR');
    }

    const unknownProduct = await api()
      .post(`${INVENTORY_URL}/restock`)
      .set('Cookie', adminCookie)
      .send({
        productId: '00000000-0000-4000-8000-000000000000',
        quantity: 5,
      });
    expect(unknownProduct.status).toBe(404);
    expect(errorCode(unknownProduct)).toBe('PRODUCT_NOT_FOUND');

    const unknownSupplier = await api()
      .post(`${INVENTORY_URL}/restock`)
      .set('Cookie', adminCookie)
      .send({
        productId: chickenBowl.id,
        supplierId: '00000000-0000-4000-8000-000000000000',
        quantity: 5,
      });
    expect(unknownSupplier.status).toBe(404);
    expect(errorCode(unknownSupplier)).toBe('SUPPLIER_NOT_FOUND');

    expect(await getStock(chickenBowl.id)).toBe(5);
    expect(await getDbMovements(chickenBowl.id)).toHaveLength(0);
  });

  it('STS-F06-04 returns active low-stock products sorted ascending and rejects invalid thresholds', async () => {
    const { adminCookie } = await seedActorsAndProducts();

    const lowStock = await api()
      .get(`${INVENTORY_URL}/low-stock?threshold=5`)
      .set('Cookie', adminCookie);

    expect(lowStock.status).toBe(200);
    expect(lowStock.body.success).toBe(true);
    expect(lowStock.body.meta).toEqual({ threshold: 5, count: 2 });
    expect(
      (lowStock.body.data as { name: string; stockQuantity: number }[]).map(
        (p) => ({ name: p.name, stockQuantity: p.stockQuantity }),
      ),
    ).toEqual([
      { name: 'Crispy Tofu Rice Bowl', stockQuantity: 0 },
      { name: 'Grilled Chicken Rice Bowl', stockQuantity: 5 },
    ]);

    const invalidThreshold = await api()
      .get(`${INVENTORY_URL}/low-stock?threshold=-1`)
      .set('Cookie', adminCookie);
    expect(invalidThreshold.status).toBe(400);
    expect(errorCode(invalidThreshold)).toBe('VALIDATION_ERROR');
  });

  it('STS-F06-05 rolls back stock on ledger failure and preserves exact totals under concurrent restocks', async () => {
    const { adminCookie, chickenBowl } = await seedActorsAndProducts();

    // (a) Concurrent restocks preserve exact cumulative total (5 + 4 + 6 = 15)
    const [r1, r2] = await Promise.all([
      api()
        .post(`${INVENTORY_URL}/restock`)
        .set('Cookie', adminCookie)
        .send({ productId: chickenBowl.id, quantity: 4, reason: 'Batch A' }),
      api()
        .post(`${INVENTORY_URL}/restock`)
        .set('Cookie', adminCookie)
        .send({ productId: chickenBowl.id, quantity: 6, reason: 'Batch B' }),
    ]);

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(await getStock(chickenBowl.id)).toBe(15);
    expect(await getDbMovements(chickenBowl.id)).toHaveLength(2);

    // (b) Rollback on movement insert trigger failure
    await installInventoryMovementFailureTrigger(chickenBowl.id);

    const failedRestock = await api()
      .post(`${INVENTORY_URL}/restock`)
      .set('Cookie', adminCookie)
      .send({ productId: chickenBowl.id, quantity: 10, reason: 'Should rollback' });

    expect(failedRestock.status).toBe(500);
    expect(errorCode(failedRestock)).toBe('INTERNAL_ERROR');
    expect(await getStock(chickenBowl.id)).toBe(15);
    expect(await getDbMovements(chickenBowl.id)).toHaveLength(2);
  });

  it('STS-F06-06 enforces 401 for unauthenticated/invalid tokens and 403 FORBIDDEN_ROLE for Customers across all admin inventory routes', async () => {
    const { admin, customerCookie, chickenBowl } = await seedActorsAndProducts();

    const endpoints: Array<() => ReturnType<ReturnType<typeof api>['get']>> = [
      () => api().get(SUPPLIERS_URL),
      () => api().post(SUPPLIERS_URL).send({ name: 'Unauthorized Supplier' }),
      () => api().get(`${INVENTORY_URL}/low-stock`),
      () => api().get(`${INVENTORY_URL}/movements`),
      () =>
        api()
          .post(`${INVENTORY_URL}/restock`)
          .send({ productId: chickenBowl.id, quantity: 5 }),
    ];

    for (const makeReq of endpoints) {
      const guestRes = await makeReq();
      expect(guestRes.status).toBe(401);
      expect(errorCode(guestRes)).toBe('UNAUTHORIZED');

      const expiredRes = await makeReq().set(
        'Cookie',
        cookieFor(expiredTokenFor(admin)),
      );
      expect(expiredRes.status).toBe(401);

      const wrongSecretRes = await makeReq().set(
        'Cookie',
        cookieFor(wrongSecretTokenFor(admin)),
      );
      expect(wrongSecretRes.status).toBe(401);

      const customerRes = await makeReq().set('Cookie', customerCookie);
      expect(customerRes.status).toBe(403);
      expect(errorCode(customerRes)).toBe('FORBIDDEN_ROLE');
    }

    expect(await getStock(chickenBowl.id)).toBe(5);
  });
});
```

### F-10 Automated Integration, Rollback & RBAC Tests (`tests/f10-refund-return.test.ts`)

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OrderStatus, Role } from '@prisma/client';
import { api, errorCode } from './support/http';
import { authCookieFor } from './support/auth';
import {
  createOrder,
  createProduct,
  createUser,
  dropTestTriggers,
  getStock,
  prisma,
  resetDatabase,
} from './support/db';

const ORDERS_URL = '/api/orders';
const ADMIN_REFUNDS_URL = '/api/v1/admin/refunds';

type DbRefundRow = {
  id: string;
  order_id: string;
  user_id: string;
  amount: string;
  reason: string;
  status: string;
  resolution_note: string | null;
  restock_items: boolean;
  reviewed_by_id: string | null;
};

async function installInventoryMovementFailureTrigger(
  productId: string,
): Promise<void> {
  await dropTestTriggers();

  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION test_fail_inventory_movement() RETURNS trigger AS $$
    BEGIN
      IF NEW.product_id = '${productId}' THEN
        RAISE EXCEPTION 'simulated inventory movement insert failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER test_fail_inventory_movement_trigger
    BEFORE INSERT ON inventory_movements
    FOR EACH ROW
    EXECUTE FUNCTION test_fail_inventory_movement();
  `);
}

async function getDbRefunds(orderId?: string): Promise<DbRefundRow[]> {
  if (orderId) {
    return prisma.$queryRawUnsafe<DbRefundRow[]>(
      'SELECT id, order_id, user_id, amount::text, reason, status::text, resolution_note, restock_items, reviewed_by_id FROM refund_requests WHERE order_id = $1 ORDER BY created_at DESC',
      orderId,
    );
  }
  return prisma.$queryRawUnsafe<DbRefundRow[]>(
    'SELECT id, order_id, user_id, amount::text, reason, status::text, resolution_note, restock_items, reviewed_by_id FROM refund_requests ORDER BY created_at DESC',
  );
}

beforeEach(async () => {
  await resetDatabase();
});

afterEach(async () => {
  await dropTestTriggers();
});

async function seedRefundFixture() {
  const customerA = await createUser({
    email: 'customer-a@example.com',
    name: 'Customer A',
    role: Role.CUSTOMER,
  });
  const customerB = await createUser({
    email: 'customer-b@example.com',
    name: 'Customer B',
    role: Role.CUSTOMER,
  });
  const admin = await createUser({
    email: 'admin@example.com',
    name: 'Store Admin',
    role: Role.ADMIN,
  });

  const chickenBowl = await createProduct({
    name: 'Grilled Chicken Rice Bowl',
    price: '89.00',
    stockQuantity: 10,
    categoryName: 'Rice Bowls',
  });
  const thaiTea = await createProduct({
    name: 'Thai Iced Tea',
    price: '45.00',
    stockQuantity: 5,
    categoryName: 'Drinks',
  });

  const paidOrder = await createOrder({
    userId: customerA.id,
    status: OrderStatus.PAID,
    items: [
      { productId: chickenBowl.id, quantity: 2 },
    ],
  });

  return {
    customerA,
    customerB,
    admin,
    chickenBowl,
    thaiTea,
    paidOrder,
    cookieA: authCookieFor(customerA),
    cookieB: authCookieFor(customerB),
    adminCookie: authCookieFor(admin),
  };
}

describe('F-10 Post-Payment Refund & Return Workflow (EX-03)', () => {
  it('STS-F10-01 lets owning Customer submit a refund request on a PAID order with server-authoritative amount and exposes it to Customer and Admin', async () => {
    const { customerA, paidOrder, cookieA, adminCookie } =
      await seedRefundFixture();

    const createRes = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Wrong item delivered in package' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data).toMatchObject({
      orderId: paidOrder.id,
      userId: customerA.id,
      amount: '178.00',
      reason: 'Wrong item delivered in package',
      status: 'REQUESTED',
      restockItems: false,
      resolutionNote: null,
    });

    const customerList = await api()
      .get(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA);
    expect(customerList.status).toBe(200);
    expect(customerList.body.data).toHaveLength(1);
    expect(customerList.body.data[0].status).toBe('REQUESTED');

    const adminList = await api()
      .get(`${ADMIN_REFUNDS_URL}?status=REQUESTED`)
      .set('Cookie', adminCookie);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data).toHaveLength(1);
    expect(adminList.body.data[0]).toMatchObject({
      orderId: paidOrder.id,
      customerEmail: 'customer-a@example.com',
      amount: '178.00',
      status: 'REQUESTED',
    });

    const dbRows = await getDbRefunds(paidOrder.id);
    expect(dbRows).toHaveLength(1);
  });

  it('STS-F10-02 rejects ineligible order statuses, client-supplied amounts, invalid reasons, and duplicate active refunds', async () => {
    const { customerA, chickenBowl, paidOrder, cookieA } =
      await seedRefundFixture();

    const pendingOrder = await createOrder({
      userId: customerA.id,
      status: OrderStatus.PENDING,
      items: [{ productId: chickenBowl.id, quantity: 1 }],
    });
    const cancelledOrder = await createOrder({
      userId: customerA.id,
      status: OrderStatus.CANCELLED,
      items: [{ productId: chickenBowl.id, quantity: 1 }],
    });

    const pendingRes = await api()
      .post(`${ORDERS_URL}/${pendingOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Trying to refund unpaid pending order' });
    expect(pendingRes.status).toBe(400);
    expect(errorCode(pendingRes)).toBe('REFUND_NOT_ELIGIBLE');

    const cancelledRes = await api()
      .post(`${ORDERS_URL}/${cancelledOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Trying to refund cancelled order' });
    expect(cancelledRes.status).toBe(400);
    expect(errorCode(cancelledRes)).toBe('REFUND_NOT_ELIGIBLE');

    const forgedAmount = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Forged refund amount attempt', amount: '9999.00' });
    expect(forgedAmount.status).toBe(400);
    expect(errorCode(forgedAmount)).toBe('CLIENT_AMOUNT_NOT_ALLOWED');

    const shortReason = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'no' });
    expect(shortReason.status).toBe(400);
    expect(errorCode(shortReason)).toBe('VALIDATION_ERROR');

    // First valid submission succeeds; duplicate active submission returns 409
    const first = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Order arrived cold and spilled' });
    expect(first.status).toBe(201);

    const dup = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Submitting duplicate refund request' });
    expect(dup.status).toBe(409);
    expect(errorCode(dup)).toBe('REFUND_ALREADY_EXISTS');
  });

  it('STS-F10-03 allows Admin to approve with atomic restock + audit movement or reject without stock mutation', async () => {
    const { customerA, admin, chickenBowl, thaiTea, cookieA, adminCookie } =
      await seedRefundFixture();

    const order1 = await createOrder({
      userId: customerA.id,
      status: OrderStatus.COMPLETED,
      items: [
        { productId: chickenBowl.id, quantity: 2 },
        { productId: thaiTea.id, quantity: 1 },
      ],
    });
    const order2 = await createOrder({
      userId: customerA.id,
      status: OrderStatus.SHIPPED,
      items: [{ productId: chickenBowl.id, quantity: 1 }],
    });

    const req1 = await api()
      .post(`${ORDERS_URL}/${order1.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Unopened items returned by customer' });
    expect(req1.status).toBe(201);
    const refund1Id = req1.body.data.id as string;

    const req2 = await api()
      .post(`${ORDERS_URL}/${order2.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Changed mind after consuming meal' });
    expect(req2.status).toBe(201);
    const refund2Id = req2.body.data.id as string;

    // Approve refund 1 with restockItems = true
    const approveRes = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refund1Id}`)
      .set('Cookie', adminCookie)
      .send({
        decision: 'APPROVE',
        resolutionNote: 'Verified sealed items returned; stock restored.',
        restockItems: true,
      });

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data).toMatchObject({
      id: refund1Id,
      orderId: order1.id,
      status: 'APPROVED',
      restockItems: true,
      stockRestored: true,
      reviewedById: admin.id,
    });
    expect(await getStock(chickenBowl.id)).toBe(12);
    expect(await getStock(thaiTea.id)).toBe(6);

    const movements = await prisma.inventoryMovement.findMany({
      where: { productId: { in: [chickenBowl.id, thaiTea.id] } },
    });
    expect(movements).toHaveLength(2);
    expect(movements.every((m) => m.type === 'ADJUSTMENT')).toBe(true);

    // Reject refund 2
    const rejectRes = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refund2Id}`)
      .set('Cookie', adminCookie)
      .send({
        decision: 'REJECT',
        resolutionNote: 'Items already consumed; outside return policy.',
      });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data).toMatchObject({
      id: refund2Id,
      status: 'REJECTED',
      restockItems: false,
      stockRestored: false,
      reviewedById: admin.id,
    });
    expect(await getStock(chickenBowl.id)).toBe(12);
  });

  it('STS-F10-04 prevents double-approval and duplicate stock restoration on concurrent Admin resolutions', async () => {
    const { chickenBowl, paidOrder, cookieA, adminCookie } =
      await seedRefundFixture();

    const created = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Returned sealed order before opening' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id as string;

    const [r1, r2] = await Promise.all([
      api()
        .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
        .set('Cookie', adminCookie)
        .send({ decision: 'APPROVE', restockItems: true }),
      api()
        .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
        .set('Cookie', adminCookie)
        .send({ decision: 'APPROVE', restockItems: true }),
    ]);

    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([200, 409]);
    const loser = r1.status === 409 ? r1 : r2;
    expect(errorCode(loser)).toBe('REFUND_ALREADY_RESOLVED');

    // Stock restored exactly once (10 + 2 = 12, never 14)
    expect(await getStock(chickenBowl.id)).toBe(12);

    // Subsequent resolution attempt also returns 409
    const lateReject = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
      .set('Cookie', adminCookie)
      .send({ decision: 'REJECT' });
    expect(lateReject.status).toBe(409);
    expect(errorCode(lateReject)).toBe('REFUND_ALREADY_RESOLVED');
  });

  it('STS-F10-05 rolls back RefundRequest approval and stock increment when inventory ledger write fails', async () => {
    const { chickenBowl, paidOrder, cookieA, adminCookie } =
      await seedRefundFixture();

    const created = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Trigger rollback check on restock approval' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id as string;

    await installInventoryMovementFailureTrigger(chickenBowl.id);

    const res = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
      .set('Cookie', adminCookie)
      .send({ decision: 'APPROVE', restockItems: true });

    expect(res.status).toBe(500);
    expect(errorCode(res)).toBe('INTERNAL_ERROR');

    // Both stock and refund status rolled back cleanly
    expect(await getStock(chickenBowl.id)).toBe(10);
    const rows = await getDbRefunds(paidOrder.id);
    expect(rows[0].status).toBe('REQUESTED');
  });

  it('STS-F10-06 enforces 401 UNAUTHORIZED, 403 FORBIDDEN_ROLE, and 403 FORBIDDEN_RESOURCE across refund endpoints', async () => {
    const { paidOrder, cookieA, cookieB, adminCookie } =
      await seedRefundFixture();

    // Guest denied everywhere
    expect(
      (
        await api()
          .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
          .send({ reason: 'Guest refund attempt' })
      ).status,
    ).toBe(401);
    expect(
      (await api().get(`${ORDERS_URL}/${paidOrder.id}/refunds`)).status,
    ).toBe(401);
    expect((await api().get(ADMIN_REFUNDS_URL)).status).toBe(401);

    // Admin forbidden from submitting customer refund
    const adminPost = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', adminCookie)
      .send({ reason: 'Admin impersonating customer' });
    expect(adminPost.status).toBe(403);
    expect(errorCode(adminPost)).toBe('FORBIDDEN_ROLE');

    // Customer B forbidden from submitting or reading Customer A's refunds
    const custBPost = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieB)
      .send({ reason: 'Customer B accessing Customer A order' });
    expect(custBPost.status).toBe(403);
    expect(errorCode(custBPost)).toBe('FORBIDDEN_RESOURCE');
    expect(JSON.stringify(custBPost.body)).not.toContain(paidOrder.id);

    const custBGet = await api()
      .get(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieB);
    expect(custBGet.status).toBe(403);
    expect(errorCode(custBGet)).toBe('FORBIDDEN_RESOURCE');

    // Seed real refund by owner A
    const created = await api()
      .post(`${ORDERS_URL}/${paidOrder.id}/refunds`)
      .set('Cookie', cookieA)
      .send({ reason: 'Owner legitimate refund request' });
    expect(created.status).toBe(201);
    const refundId = created.body.data.id as string;

    // Customers forbidden from Admin refund endpoints
    const custAdminList = await api()
      .get(ADMIN_REFUNDS_URL)
      .set('Cookie', cookieA);
    expect(custAdminList.status).toBe(403);
    expect(errorCode(custAdminList)).toBe('FORBIDDEN_ROLE');

    const custAdminApprove = await api()
      .patch(`${ADMIN_REFUNDS_URL}/${refundId}`)
      .set('Cookie', cookieA)
      .send({ decision: 'APPROVE' });
    expect(custAdminApprove.status).toBe(403);
    expect(errorCode(custAdminApprove)).toBe('FORBIDDEN_ROLE');
  });
});
```

