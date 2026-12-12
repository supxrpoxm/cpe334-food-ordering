# System-Level Software Design Specification (System-Level SDS)

> **Version:** `v3.0.0-final-rc` (Synchronized with complete 3-sprint codebase: Sprint 1 + Labs 5–7 + Sprint 2 `F-07`–`F-09` + Sprint 3 `F-06`, `F-10`, `F-11`).

## 1. System Architecture & Deployment Topology

### 1.1 Architecture & Stack Choice
- **Presentation Layer (Frontend):** Next.js `15.5.6` (React `19.1.1`, Tailwind CSS `4`, `output: "standalone"`) ให้บริการ UI ผ่านพอร์ต `3000` และ Proxy คำขอ `/api/*` ไปยัง Backend
  - Customer/Public Pages: `/products`, `/cart`, `/order`, `/orders`, `/orders/[id]`, `/login`
  - Admin Pages: `/admin/orders`, `/admin/inventory`, `/admin/refunds`, `/admin/analytics`
- **Application & API Layer (Backend):** Node.js `24` + Express `4.21.2` (`server/src/app.ts`) แยกโครงสร้างชัดเจนระหว่าง:
  - Middleware: `server/src/middleware/auth.ts` (`authenticate`, `authorize`)
  - Routes: `authRoutes.ts`, `productRoutes.ts`, `cartRoutes.ts`, `orderRoutes.ts`, `adminOrderRoutes.ts`, `adminInventoryRoutes.ts`, `adminRefundRoutes.ts`, `adminAnalyticsRoutes.ts`
  - Transactional & Aggregation Services: `orderService.ts`, `cartService.ts`, `paymentService.ts`, `mockPaymentGateway.ts`, `inventoryService.ts`, `refundService.ts`, `analyticsService.ts`
- **Persistence Layer (Database):** PostgreSQL `16` จัดการ Schema & Additive Migrations ผ่าน Prisma ORM `6.19.3` (`server/prisma/schema.prisma`)
- **Container & Cloud Topology:** Multi-stage `Dockerfile` + `server/container-entrypoint.cjs` บน Google Cloud Run (`cpe334-th-048-p4`, `asia-southeast1`, service `food-ordering`, migration job `food-ordering-migrate`) พร้อม Cloud SQL PostgreSQL และ Keyless WIF CI/CD (`.github/workflows/ci-docker.yml`, `deploy.yml`)

---

## 2. Data Model & Additive Prisma Migrations (`server/prisma/schema.prisma`)

### 2.1 Implemented Tables (11 Tables)
1. **`users` (`User`):** `id`, `email` (`@unique`), `passwordHash`, `name`, `role` (`CUSTOMER` | `ADMIN`), timestamps
2. **`categories` (`Category`):** `id`, `name` (`@unique`)
3. **`products` (`Product`):** `id`, `name`, `description`, `price` (`Decimal(10,2)`), `stockQuantity`, `isActive`, `imageUrl`, `categoryId`, timestamps (`@@index([name])`, `@@index([categoryId])`, `@@index([isActive])`)
4. **`orders` (`Order`):** `id`, `userId`, `totalAmount` (`Decimal(10,2)`), `status` (`OrderStatus`: `PENDING`, `CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`, `PAID`, `SHIPPED`), timestamps
5. **`order_items` (`OrderItem`):** `id`, `orderId`, `productId`, `quantity`, `unitPrice` (`Decimal(10,2)`)
6. **`order_status_history` (`OrderStatusHistory`):** `id`, `orderId`, `previousStatus`, `newStatus`, `changedById`, `createdAt`
7. **`cart_items` (`CartItem` — Sprint 2 `F-07`):** `id`, `userId`, `productId`, `quantity`, timestamps (`@@unique([userId, productId])`, `@@index([userId])`)
8. **`payments` (`Payment` — Sprint 2 `F-09`):** `id`, `orderId`, `userId`, `method` (`MOCK_CARD` | `MOCK_PROMPTPAY`), `status` (`SUCCEEDED` | `FAILED`), `amount` (`Decimal(10,2)`), `providerRef` (`@unique`), `idempotencyKey`, `failureReason`, `createdAt` (`@@unique([orderId, idempotencyKey])`, `@@index([orderId])`)
9. **`suppliers` (`Supplier` — Sprint 3 `F-06`):** `id`, `name`, `normalizedName` (`@unique`, case-insensitive DB unique index + `LOWER(BTRIM(name))` index), `contactEmail`, `contactPhone`, `isActive`, timestamps
10. **`inventory_movements` (`InventoryMovement` — Sprint 3 `F-06` & `F-10`):** `id`, `productId`, `supplierId` (nullable), `type` (`RESTOCK` | `ADJUSTMENT`), `quantityDelta`, `previousStock`, `newStock`, `reason`, `performedById`, `createdAt` (`@@index([productId])`, `@@index([supplierId])`)
11. **`refund_requests` (`RefundRequest` — Sprint 3 `F-10`):** `id`, `orderId`, `userId`, `amount` (`Decimal(10,2)`), `reason`, `status` (`REQUESTED` | `APPROVED` | `REJECTED`), `resolutionNote`, `restockItems`, `reviewedById`, `reviewedAt`, timestamps (`@@index([orderId])`, `@@index([userId])`, `@@index([status])`)

### 2.2 Ordered Additive SQL Migration History
1. `20261119000000_init` — Sprint 1 core tables (`users`, `categories`, `products`, `orders`, `order_items`, `order_status_history`)
2. `20261202000000_add_cart_items` — Sprint 2 `F-07` (`cart_items`)
3. `20261203000000_add_payments` — Sprint 2 `F-09` (`payments`, `PaymentStatus`, `PaymentMethod`)
4. `20261203010000_add_suppliers_and_inventory_movements` — Sprint 3 `F-06` (`suppliers`, `inventory_movements`, `InventoryMovementType`)
5. `20261203020000_add_refund_requests` — Sprint 3 `F-10` (`refund_requests`, `RefundStatus`)

---

## 3. Access & Authorization Matrix (Complete Current API Surface)

| Operation / Resource Endpoint | Method | Guest (Unauth) | `CUSTOMER` | `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| Health & Readiness (`/api/health`, `/api/ready`) | `GET` | Permitted | Permitted | Permitted |
| Login / Logout (`/api/auth/login`, `/api/auth/logout`) | `POST` | Permitted | Permitted | Permitted |
| Session Profile (`/api/auth/me`) | `GET` | `401` | Permitted (own) | Permitted (own) |
| Catalog, Search, Filter & Categories (`/api/v1/products`, `.../categories`, `.../:id`) | `GET` | Permitted | Permitted | Permitted |
| Shopping Cart & Checkout (`/api/cart`, `.../items`, `.../items/:productId`, `.../checkout`) | `GET`/`POST`/`PATCH`/`DELETE` | `401` | Permitted (own cart only; `403 FORBIDDEN_RESOURCE` for forged `userId`) | `403 FORBIDDEN_ROLE` |
| Create Order (`/api/orders`) | `POST` | `401` | Permitted (own `userId`) | `403 FORBIDDEN_ROLE` |
| View Orders & Detail (`/api/orders`, `/api/orders/:id`) | `GET` | `401` | Own orders only (`403 FORBIDDEN_RESOURCE` for others) | All orders |
| Self-Cancel Pending Order (`/api/orders/:id/cancel`) | `PATCH` | `401` | Own `PENDING` order only (`403`/`400`) | `403 FORBIDDEN_ROLE` |
| Mock Payment (`/api/orders/:id/pay`) | `POST` | `401` | Own `PENDING` order only (`403`/`409`/`400`) | `403 FORBIDDEN_ROLE` |
| View Order Payments (`/api/orders/:id/payments`) | `GET` | `401` | Own order only (`403 FORBIDDEN_RESOURCE`) | All orders |
| Submit Refund Request (`/api/orders/:id/refunds`) | `POST` | `401` | Own `PAID`/`SHIPPED`/`COMPLETED` order only (`403`/`400`/`409`) | `403 FORBIDDEN_ROLE` |
| View Order Refund Requests (`/api/orders/:id/refunds`) | `GET` | `401` | Own order only (`403 FORBIDDEN_RESOURCE`) | All orders |
| Admin Order Management (`/api/v1/admin/orders`, `.../:id/status`) | `GET` / `PATCH` | `401` | `403 FORBIDDEN_ROLE` | Permitted |
| Admin Suppliers & Inventory (`/api/v1/admin/suppliers`, `/api/v1/admin/inventory/*`) | `GET` / `POST` | `401` | `403 FORBIDDEN_ROLE` | Permitted |
| Admin Refund Resolution (`/api/v1/admin/refunds`, `.../:id`) | `GET` / `PATCH` | `401` | `403 FORBIDDEN_ROLE` | Permitted |
| Admin Analytics (`/api/v1/admin/analytics/summary` — Sprint 3 `F-11`) | `GET` | `401` | `403 FORBIDDEN_ROLE` | Permitted |
