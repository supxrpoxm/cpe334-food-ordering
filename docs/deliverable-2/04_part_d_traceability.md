# Part D: Updated SRS, Feature Inventory, System-Level SDS & Complete Traceability Matrix

> **Baseline Synchronization Note:** Fully synchronized with the integrated Deliverable 2 codebase (`v1.0.0-sprint1` + Lab 6 UAT `09c173b` + Lab 7 CR #25 `v1.1-lab7-cr#25` + Sprint 2 `v2.0.0-sprint2` (`F-07`, `F-08`, `F-09`) + Sprint 3 working progress `F-06` & `F-10` @ `39fd15b`, with `F-11` transparently marked **Planned**). Matching repository baseline specifications are updated in `docs/srs.md`, `docs/features.md`, `docs/system-sds.md`, and `docs/traceability.md`.

---

## 1. Updated Software Requirements Specification (SRS)

### 1.1 Actors & Role Baseline
- **Guest (Unauthenticated):** Browse public product catalog, search by name/description, filter by multi-category/in-stock/price range, sort, and view active category counts (`/products`, `GET /api/v1/products`, `GET /api/v1/products/categories`), plus authenticate via `/login`.
- **Customer (`Role.CUSTOMER`):** All Guest catalog capabilities, plus Persistent Shopping Cart management & atomic checkout (`F-07`, `/cart`), direct order placement & own order confirmation/history (`F-02`, strict ownership isolation), self-cancellation of own `PENDING` orders with atomic stock restoration (`CR #25`), Mock Payment Gateway settlement & payment history viewing (`F-09`, `POST /api/orders/:id/pay`, `GET /api/orders/:id/payments`), and post-payment Refund/Return request submission & status tracking (`F-10`, `POST/GET /api/orders/:id/refunds`).
- **Admin (`Role.ADMIN`):** View and filter all system orders, perform validated lifecycle transitions with atomic stock restoration on `CANCELLED` (`F-04`, `CR #25`), audit payment histories (`F-09`), manage suppliers, monitor low-stock alerts, record atomic inventory restocks and audit movements (`F-06`, `/admin/inventory`), review and approve/reject customer refund requests with optional atomic restock (`F-10`, `/admin/refunds`), and view aggregated sales analytics (`F-11` — *Planned for Sprint 3 completion before 13 Dec*).
- **Role Constraint (`Decision-04`):** Prisma `Role` enum enforces `CUSTOMER` and `ADMIN` only (`STAFF` remains outside current scope; store operators use `ADMIN`).

### 1.2 Functional Requirements (FR)
- **FR-01 (Product Catalog Browsing — Sprint 1 `F-01`):** Retrieve and display active menu items, descriptions, prices, categories, and live stock quantities to all users.
- **FR-02 (Customer Order Placement & Self-Cancellation — Sprint 1 `F-02` + Lab 7 `CR #25`):** Authenticated `CUSTOMER` users can place orders, view confirmation details (`/orders/[id]`), view their own orders, and self-cancel their own orders strictly while `status === PENDING` (`PATCH /api/orders/:id/cancel`).
- **FR-03 (Admin Order Status Management — Sprint 1 `F-04` + Lab 7 `CR #25`):** Authenticated `ADMIN` users can view all orders, filter by status, and transition orders through permitted states (with atomic stock restoration when transitioning to `CANCELLED`).
- **FR-04 (Persistent Shopping Cart & Checkout — Sprint 2 `F-07`):** Authenticated `CUSTOMER` users can add, increment, update quantity, remove, clear, reload across sessions, and atomically checkout persisted cart items (`cart_items`) into a `PENDING` order (`POST /api/cart/checkout`).
- **FR-05 (Advanced Search & Multi-Category Filtering — Sprint 2 `F-08`):** Public and authenticated users can search across both product `name` and `description`, filter by multiple categories (`?categories=` or repeated `?category=`), filter by `inStock` and `minPrice`/`maxPrice`, sort deterministically (`price_asc`, `price_desc`, `name_asc`, `name_desc`, `newest`), and fetch active category counts (`GET /api/v1/products/categories`).
- **FR-06 (Mock Payment Gateway Integration — Sprint 2 `F-09`, replacing `EX-01`):** Owning `CUSTOMER` users can initiate simulated payment (`MOCK_CARD` / `MOCK_PROMPTPAY`, `APPROVE` / `DECLINE`) on own `PENDING` orders via `POST /api/orders/:id/pay`, transitioning approved orders `PENDING → PAID` with a recorded `Payment` receipt (`providerRef`) and exposing payment history (`GET /api/orders/:id/payments`) to the owner and `ADMIN`.
- **FR-07 (Advanced Inventory & Supplier Management — Sprint 3 `F-06`, replacing `EX-02`):** Authenticated `ADMIN` users can register/list suppliers (`GET`/`POST /api/v1/admin/suppliers`), monitor low-stock active products (`GET /api/v1/admin/inventory/low-stock`), perform atomic stock replenishments (`POST /api/v1/admin/inventory/restock`), and audit all inventory movements (`GET /api/v1/admin/inventory/movements`).
- **FR-08 (Post-Payment Refund & Return Workflow — Sprint 3 `F-10`, replacing `EX-03`):** Owning `CUSTOMER` users can submit refund/return requests on eligible post-payment orders (`PAID`, `SHIPPED`, `COMPLETED`) via `POST /api/orders/:id/refunds` and track decisions (`GET /api/orders/:id/refunds`); `ADMIN` users can list/filter requests (`GET /api/v1/admin/refunds`) and approve or reject them (`PATCH /api/v1/admin/refunds/:id`) with optional atomic stock restoration.
- **FR-09 (Admin Sales Analytics Dashboard — Planned Sprint 3 `F-11`):** Authenticated `ADMIN` users can retrieve aggregated sales KPIs, order status distributions, refund summaries, and top-selling products with optional ISO date-range filtering (`GET /api/v1/admin/analytics/summary`, `/admin/analytics`).

### 1.3 Business Rules (BR)
- **BR-01 (Stock Validation & Atomic Stock Restoration — revised `v1.1-lab7-cr#25`):** Reject order creation when `quantity > stockQuantity` (`409 INSUFFICIENT_STOCK`) or `quantity <= 0` (`400 VALIDATION_ERROR`). Any valid transition to `CANCELLED` (Customer or Admin) MUST atomically restore every `OrderItem.quantity` back to `Product.stockQuantity` without double-restock.
- **BR-02 (Authoritative Server-Side Pricing):** Reject client-supplied prices (`400 CLIENT_PRICE_NOT_ALLOWED`), snapshot `Product.price` from DB into `OrderItem.unitPrice`, and compute `Order.totalAmount` strictly server-side.
- **BR-03 (Order State Transition Constraint — revised `v1.1-lab7-cr#25`):** Only permitted state transitions are allowed (`PENDING → CONFIRMED/PAID/CANCELLED`, `PAID → SHIPPED → COMPLETED`, etc.); `COMPLETED` and `CANCELLED` are terminal states. Concurrent double-cancellations are prevented via conditional atomic updates.
- **BR-04 (Cart Integrity & Stock Boundary — Sprint 2 `F-07`):** Only active products (`isActive: true`) with integer `1 <= quantity <= stockQuantity` may be stored in `cart_items`; cart checkout executes atomically with live DB prices (`BR-02`) and stock deduction (`BR-01`), rolling back both order creation and cart clearing on insufficient stock (`409`) or DB error.
- **BR-05 (Server-Authoritative Payment Amount & Single-Settlement Guard — Sprint 2 `F-09`):** Payment amount is read strictly from `Order.totalAmount` (client-supplied amounts rejected `400 CLIENT_AMOUNT_NOT_ALLOWED`); only `PENDING` orders may be paid; `idempotencyKey` replays return the original receipt without double-charging; conditional `updateMany` prevents double-pay or pay-vs-cancel races (`409 PAYMENT_ALREADY_PROCESSED`); declined mock payments return `402 PAYMENT_DECLINED` and log a `FAILED` payment without mutating `Order.status` or stock.
- **BR-06 (Inventory Replenishment Integrity — Sprint 3 `F-06`):** Supplier names are unique case-insensitively (`409 DUPLICATE_SUPPLIER`); restock quantities must be positive integers (`>= 1`); every replenishment locks the product row (`FOR UPDATE`), increments `Product.stockQuantity`, and persists an `InventoryMovement` (`previousStock`, `newStock`, `quantityDelta`, `performedById`) atomically.
- **BR-07 (Refund Eligibility, Server-Authoritative Amount & Single-Resolution Guard — Sprint 3 `F-10`):** Only `PAID`, `SHIPPED`, or `COMPLETED` orders are refund-eligible (`400 REFUND_NOT_ELIGIBLE` for `PENDING`/`CANCELLED`/kitchen states); refund amount equals `Order.totalAmount` (`400 CLIENT_AMOUNT_NOT_ALLOWED` for forged amounts); at most one `REQUESTED` or `APPROVED` refund may exist per order (`409 REFUND_ALREADY_EXISTS`); Admin resolution uses a conditional `REQUESTED`-only atomic update preventing double-approval or double-restock (`409 REFUND_ALREADY_RESOLVED`).

### 1.4 Non-Functional Requirements (NFR)
- **NFR-01 (Security, Auth & RBAC):** Passwords hashed with `bcrypt` (10 rounds); JWT stored in HTTP-Only Cookie; session verified via `GET /api/auth/me` and auth middleware; unauthorized requests return `401 UNAUTHORIZED`, wrong-role requests return `403 FORBIDDEN_ROLE`, and cross-customer access returns `403 FORBIDDEN_RESOURCE` with zero data leakage.
- **NFR-02 (Data Integrity & ACID Transactional Consistency):** Order creation, cart checkout, cancellations/restocks, payment settlements, inventory replenishments, and refund approvals with restock execute atomically inside `prisma.$transaction` with row locking (`FOR UPDATE`), conditional `updateMany` guards, and deterministic `productId` ordering to prevent race conditions and deadlocks.
- **NFR-03 (Query Optimization, Cloud Deployability & CI Verification):** Catalog and analytics queries use B-tree indexes, parallel `Promise.all` count/page fetches, and bounded pagination (`limit <= 100`); unified multi-stage `Dockerfile` builds cleanly, passes GitHub Actions `test-and-docker` on live PostgreSQL 16, deploys to GCP Cloud Run via keyless Workload Identity Federation, and passes `deploy/smoke_test.py`.

---

## 2. Updated Feature Inventory

| Feature ID | Feature Name | Description | Related Requirements | Planned Sprint | Current Status | Primary Actor |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| **F-01** | Product Catalog Browsing | Display active menu items, categories, prices, and real-time stock quantities. | `FR-01` | Sprint 1 | Done (Maintained) | Guest / Customer / Admin |
| **F-02** | Customer Order Placement & Self-Cancellation | Place orders, view confirmation/history, and self-cancel own `PENDING` orders (`CR #25`). | `FR-02`, `BR-01`, `BR-03` | Sprint 1 + Lab 7 | Done (Maintained) | Customer |
| **F-03** | Server-Side Stock & Pricing Engine | Transactional stock validation/deduction, authoritative server pricing, and atomic stock restoration (`CR #25`). | `BR-01`, `BR-02`, `NFR-02` | Sprint 1 + Lab 7 | Done (Maintained) | System (Backend) |
| **F-04** | Admin Order Status Management | List/filter all orders and perform validated lifecycle transitions with history audit & restock on cancel (`CR #25`). | `FR-03`, `BR-03`, `BR-01` | Sprint 1 + Lab 7 | Done (Maintained) | Admin |
| **F-05** | Role-Based Access Control & Auth | Login/Logout, HTTP-Only JWT cookie, `GET /api/auth/me`, role & ownership enforcement. | `NFR-01` | Sprint 1 + Lab 6/7 | Done (Maintained) | All Actors |
| **F-07** | Persistent Shopping Cart Management & Checkout | Persistent DB cart (`cart_items`) with add/update/remove/clear and atomic cart-to-order checkout. | `FR-04`, `BR-04`, `BR-01`, `BR-02`, `NFR-01`, `NFR-02` | Sprint 2 | Done (`v2.0.0-sprint2`) | Customer |
| **F-08** | Advanced Catalog Search, Multi-Category Filter & Query Optimization | Multi-category filtering, `name`+`description` search, `inStock`/price range filters, deterministic sorting, `/categories` active counts, and `Promise.all` optimization. | `FR-05`, `FR-01`, `NFR-03`, `NFR-01` | Sprint 2 | Done (`v2.0.0-sprint2`) | Guest / Customer / Admin |
| **F-09** | Mock Payment Gateway Integration (`EX-01`) | Simulated payment settlement (`MOCK_CARD`/`MOCK_PROMPTPAY`, `APPROVE`/`DECLINE`), server-enforced amount, idempotency, and `PENDING → PAID` transaction. | `FR-06`, `BR-05`, `BR-02`, `BR-03`, `NFR-01`, `NFR-02` | Sprint 2 | Done (`v2.0.0-sprint2`) | Customer / Admin (audit) |
| **F-06** | Advanced Inventory & Supplier Management (`EX-02`) | Supplier creation/listing, low-stock threshold alerts, row-locked atomic stock restock, and `InventoryMovement` audit ledger (`/admin/inventory`). | `FR-07`, `BR-06`, `NFR-01`, `NFR-02` | Sprint 3 | Implemented & Tested (Sprint 3 Progress) | Admin |
| **F-10** | Post-Payment Refund & Return Workflow (`EX-03`) | Customer refund requests on `PAID`/`SHIPPED`/`COMPLETED` orders and Admin approve/reject resolution with optional atomic restock (`/admin/refunds`). | `FR-08`, `BR-07`, `NFR-01`, `NFR-02` | Sprint 3 | Implemented & Tested (Sprint 3 Progress) | Customer / Admin |
| **F-11** | Admin Sales Analytics Dashboard & Final Hardening | Aggregated Admin KPIs (revenue, order status counts, refund summary, top products) with date-range filter (`/admin/analytics`). | `FR-09`, `NFR-01`, `NFR-03` | Sprint 3 | **Planned** (Target: `2026-12-10`, before Dec 13) | Admin |

---

## 3. Updated System-Level Software Design Specification (System-Level SDS)

### 3.1 Architecture & Deployment Topology
- **Presentation Layer:** Next.js `15.5.6` (React `19.1.1`, Tailwind CSS `4`) standalone build serving UI on port `3000` and proxying `/api/*` to the Express backend (`/products`, `/cart`, `/order`, `/orders/[id]`, `/login`, `/admin/orders`, `/admin/inventory`, `/admin/refunds`).
- **Application & API Layer:** Node.js `24` + Express `4.21.2` (`server/src/app.ts`) with modular route handlers (`authRoutes.ts`, `productRoutes.ts`, `cartRoutes.ts`, `orderRoutes.ts`, `adminOrderRoutes.ts`, `adminInventoryRoutes.ts`, `adminRefundRoutes.ts`), shared auth middleware (`server/src/middleware/auth.ts`), and ACID domain services (`orderService.ts`, `cartService.ts`, `paymentService.ts`, `mockPaymentGateway.ts`, `inventoryService.ts`, `refundService.ts`).
- **Persistence Layer:** PostgreSQL `16` accessed via Prisma ORM `6.19.3` (`server/prisma/schema.prisma`) using additive SQL migrations only.
- **Runtime Container & Cloud Topology:** Unified production `Dockerfile` orchestrated by `server/container-entrypoint.cjs` on GCP Cloud Run (`food-ordering`, `asia-southeast1`), connected to Cloud SQL PostgreSQL with dedicated migration/seed job (`food-ordering-migrate`) deployed via GitHub Actions WIF (`.github/workflows/deploy.yml`).

### 3.2 Data Model Overview (Current Verified Prisma Schema — 11 Tables & 5 Additive Migrations)
1. `users` (`User`): `id`, `email` (unique), `passwordHash`, `name`, `role` (`CUSTOMER` | `ADMIN`), timestamps.
2. `categories` (`Category`): `id`, `name` (unique).
3. `products` (`Product`): `id`, `name`, `description`, `price` (`Decimal(10,2)`), `stockQuantity`, `isActive`, `imageUrl`, `categoryId` (indexed on `name`, `categoryId`, `isActive`).
4. `orders` (`Order`): `id`, `userId`, `totalAmount` (`Decimal(10,2)`), `status` (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`, `PAID`, `SHIPPED`).
5. `order_items` (`OrderItem`): `id`, `orderId`, `productId`, `quantity`, `unitPrice` (`Decimal(10,2)`).
6. `order_status_history` (`OrderStatusHistory`): `id`, `orderId`, `previousStatus`, `newStatus`, `changedById`, `createdAt`.
7. `cart_items` (`CartItem` — **Sprint 2 `F-07`**, migration `20261202000000_add_cart_items`): `id`, `userId`, `productId`, `quantity`, timestamps (`@@unique([userId, productId])`, `@@index([userId])`).
8. `payments` (`Payment` — **Sprint 2 `F-09`**, migration `20261203000000_add_payments`): `id`, `orderId`, `userId`, `method` (`MOCK_CARD` | `MOCK_PROMPTPAY`), `status` (`SUCCEEDED` | `FAILED`), `amount` (`Decimal(10,2)`), `providerRef` (unique), `idempotencyKey`, `failureReason`, `createdAt` (`@@unique([orderId, idempotencyKey])`, `@@index([orderId])`).
9. `suppliers` (`Supplier` — **Sprint 3 `F-06`**, migration `20261203010000_add_suppliers_and_inventory_movements`): `id`, `name`, `normalizedName` (unique case-insensitive index + `LOWER(BTRIM(name))` expression unique index), `contactEmail`, `contactPhone`, `isActive`, timestamps.
10. `inventory_movements` (`InventoryMovement` — **Sprint 3 `F-06`/`F-10`**, migration `20261203010000_add_suppliers_and_inventory_movements`): `id`, `productId`, `supplierId` (nullable), `type` (`RESTOCK` | `ADJUSTMENT`), `quantityDelta`, `previousStock`, `newStock`, `reason`, `performedById`, `createdAt` (`@@index([productId])`, `@@index([supplierId])`).
11. `refund_requests` (`RefundRequest` — **Sprint 3 `F-10`**, migration `20261203020000_add_refund_requests`): `id`, `orderId`, `userId`, `amount` (`Decimal(10,2)`), `reason`, `status` (`REQUESTED` | `APPROVED` | `REJECTED`), `resolutionNote`, `restockItems`, `reviewedById`, `reviewedAt`, timestamps (`@@index([orderId])`, `@@index([userId])`, `@@index([status])`).

### 3.3 Updated Access & Authorization Matrix

| Operation / Endpoint | Method | Guest (Unauth) | `CUSTOMER` | `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| Health & Readiness (`/api/health`, `/api/ready`) | `GET` | Permitted | Permitted | Permitted |
| Login / Logout (`/api/auth/login`, `/api/auth/logout`) | `POST` | Permitted | Permitted | Permitted |
| Session Introspection (`/api/auth/me`) | `GET` | `401` | Permitted (own profile) | Permitted (own profile) |
| Browse/Search/Filter Products & Categories (`/api/v1/products`, `.../categories`, `.../:id`) | `GET` | Permitted | Permitted | Permitted |
| Shopping Cart & Checkout (`/api/cart`, `.../items`, `.../items/:productId`, `.../checkout`) | `GET`/`POST`/`PATCH`/`DELETE` | `401` | Permitted (own cart; `403 FORBIDDEN_RESOURCE` on forged `userId`) | `403 FORBIDDEN_ROLE` |
| Place Order (`/api/orders`) | `POST` | `401` | Permitted (own `userId`) | `403 FORBIDDEN_ROLE` |
| View Orders / Detail (`/api/orders`, `/api/orders/:id`) | `GET` | `401` | Own orders only (`403 FORBIDDEN_RESOURCE` for others) | All orders |
| Self-Cancel Pending Order (`/api/orders/:id/cancel`) | `PATCH` | `401` | Own `PENDING` order only (`403` for others, `400` if non-`PENDING`) | `403 FORBIDDEN_ROLE` |
| Mock Payment (`/api/orders/:id/pay`) | `POST` | `401` | Own `PENDING` order only (`403`/`409`/`400`) | `403 FORBIDDEN_ROLE` |
| Order Payment History (`/api/orders/:id/payments`) | `GET` | `401` | Own order only (`403 FORBIDDEN_RESOURCE`) | All orders |
| Customer Refund Request (`/api/orders/:id/refunds`) | `POST` | `401` | Own `PAID`/`SHIPPED`/`COMPLETED` order only (`403`/`400`/`409`) | `403 FORBIDDEN_ROLE` |
| Order Refund History (`/api/orders/:id/refunds`) | `GET` | `401` | Own order only (`403 FORBIDDEN_RESOURCE`) | All orders |
| Admin Orders & Status (`/api/v1/admin/orders`, `.../:id/status`) | `GET` / `PATCH` | `401` | `403 FORBIDDEN_ROLE` | Permitted |
| Admin Suppliers & Inventory (`/api/v1/admin/suppliers`, `/api/v1/admin/inventory/*`) | `GET` / `POST` | `401` | `403 FORBIDDEN_ROLE` | Permitted |
| Admin Refund Resolution (`/api/v1/admin/refunds`, `.../:id`) | `GET` / `PATCH` | `401` | `403 FORBIDDEN_ROLE` | Permitted |
| Admin Analytics (`/api/v1/admin/analytics/summary` — Planned `F-11`) | `GET` | `401` | `403 FORBIDDEN_ROLE` | Permitted *(Planned)* |

---

## 4. Complete Requirements Traceability Matrix (RTM)

> **Honest Coverage Rule:** Every AC/NFR below distinguishes implemented & executed tests (`PASS` with commit SHA) from unexecuted planned Sprint 3 work (`PLANNED — Not yet implemented/executed`).

| Req ID | Feature / Responsibility | Sprint | AC / NFR | Planned Test | Actual File / Verification | Result & Version |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `FR-01` | `F-01` Product Catalog Browsing | Sprint 1 | `AC-F01-01`–`03` | `STS-F01-01`–`03` | `tests/f01-product-catalog.test.ts` (9 tests) | **PASS** (`v1.0.0-sprint1`, `v2.0.0-sprint2`, `39fd15b`) |
| `FR-02` | `F-02` Order Placement & Self-Cancel (`CR #25`) | Sprint 1 + Lab 7 | `AC-02`, `AC-02.1`–`02.6` | `STS-F02-01`–`18`; `REG-23-01`–`02` | `tests/f02-order-placement.test.ts` (37 tests); `server/tests/lab6-regressions.test.tsx` | **PASS** (`09c173b`, `f84d19a`, `v2.0.0-sprint2`, `39fd15b`) |
| `FR-03` | `F-04` Admin Order Status Management (`CR #25`) | Sprint 1 + Lab 7 | `AC-F04-01`–`04` | `STS-F04-01`–`08` | `tests/f04-admin-order-status.test.ts` (19 tests) | **PASS** (`v1.0.0-sprint1`, `f84d19a`, `v2.0.0-sprint2`, `39fd15b`) |
| `FR-04` | `F-07` Persistent Shopping Cart & Checkout | Sprint 2 | `AC-F07-01`–`06` | `STS-F07-01`–`08` | `tests/f07-cart-management.test.ts` (8 tests) | **PASS** (`v2.0.0-sprint2` `7f4962b`, `39fd15b`) |
| `FR-05` | `F-08` Advanced Search & Multi-Category Filter | Sprint 2 | `AC-F08-01`–`05` | `STS-F08-01`–`06` | `tests/f08-advanced-search-filter.test.ts` (6 tests) | **PASS** (`v2.0.0-sprint2` `b6bbeb0`, `39fd15b`) |
| `FR-06` | `F-09` Mock Payment Gateway (`EX-01`) | Sprint 2 | `AC-F09-01`–`06` | `STS-F09-01`–`08` | `tests/f09-mock-payment.test.ts` (8 tests) | **PASS** (`v2.0.0-sprint2` `644555f`, `39fd15b`) |
| `FR-07` | `F-06` Advanced Inventory & Supplier Mgmt (`EX-02`) | Sprint 3 | `AC-F06-01`–`06` | `STS-F06-01`–`06` | `tests/f06-inventory-supplier.test.ts` (6 tests) | **PASS** (`095ca3c`, `39fd15b` — Implemented & Tested) |
| `FR-08` | `F-10` Post-Payment Refund & Return (`EX-03`) | Sprint 3 | `AC-F10-01`–`06` | `STS-F10-01`–`06` | `tests/f10-refund-return.test.ts` (6 tests) | **PASS** (`39fd15b` — Implemented & Tested) |
| `FR-09` | `F-11` Admin Sales Analytics Dashboard | Sprint 3 | `AC-F11-01`–`03` | `STS-F11-01`–`03` | `tests/f11-admin-analytics.test.ts` *(Not yet created)* | **PLANNED** (Not yet implemented or executed; target `2026-12-10`) |
| `BR-01` | `F-03` Stock Validation & Atomic Restock (`CR #25`) | Sprint 1 + Lab 7 | `AC-04`, `AC-04.1`, `AC-02.6`, `AC-F04-04` | `STS-F03-*`, `STS-F02-13/16/17`, `STS-F04-05`–`07` | `tests/f03-stock-pricing-engine.test.ts` (15 tests), `f02`, `f04` | **PASS** (`f84d19a`, `v2.0.0-sprint2`, `39fd15b`) |
| `BR-02` | `F-03` Authoritative Server-Side Pricing | Sprint 1 + Sprint 2 | `AC-05`, `AC-05.1`, `AC-F07-04` | `STS-F03-*`, `STS-F02-04`, `STS-F07-04` | `tests/f03-stock-pricing-engine.test.ts`, `f02`, `f07` | **PASS** (`v2.0.0-sprint2`, `39fd15b`) |
| `BR-03` | `F-04`, `F-02`, `F-09` Order State Machine | Sprint 1 + Lab 7 + Sprint 2 | `AC-F04-02`–`04`, `AC-02.6`, `AC-F09-04/05` | `STS-F04-02`–`08`, `STS-F02-13`–`17`, `STS-F09-04/06` | `tests/f04-admin-order-status.test.ts`, `f02`, `f09` | **PASS** (`v2.0.0-sprint2`, `39fd15b`) |
| `BR-04` | `F-07` Cart Integrity & Atomic Checkout | Sprint 2 | `AC-F07-03`–`05` | `STS-F07-03`–`06`, `08` | `tests/f07-cart-management.test.ts` | **PASS** (`v2.0.0-sprint2`, `39fd15b`) |
| `BR-05` | `F-09` Server Payment Amount & Single Settlement | Sprint 2 | `AC-F09-01`–`04` | `STS-F09-01`–`05`, `08` | `tests/f09-mock-payment.test.ts` | **PASS** (`v2.0.0-sprint2`, `39fd15b`) |
| `BR-06` | `F-06` Supplier Uniqueness & Atomic Restock Ledger | Sprint 3 | `AC-F06-01`–`05` | `STS-F06-01`–`05` | `tests/f06-inventory-supplier.test.ts` | **PASS** (`095ca3c`, `39fd15b`) |
| `BR-07` | `F-10` Refund Eligibility & Single Resolution Guard | Sprint 3 | `AC-F10-01`–`05` | `STS-F10-01`–`05` | `tests/f10-refund-return.test.ts` | **PASS** (`39fd15b`) |
| `NFR-01` | `F-05` & Cross-Feature Auth, RBAC & Ownership | All Sprints | `AC-07`–`07.8`, `AC-F07-06`, `AC-F09-06`, `AC-F06-06`, `AC-F10-06`, `AC-F11-03` | `STS-F05-01`–`13`; `REG-24-*`; `STS-F07-07`; `STS-F09-07`; `STS-F06-06`; `STS-F10-06`; `STS-F11-03` | `tests/f05-auth-rbac.test.ts` (19 tests), `f02`, `f04`, `f06`, `f07`, `f09`, `f10`, `lab6-regressions.test.tsx` | **PARTIAL-PASS** (`F-01`–`F-10` PASS @ `39fd15b`; `STS-F11-03` Planned) |
| `NFR-02` | `F-03` & Cross-Feature ACID Transactions | All Sprints | `AC-08`, `AC-08.1`, `AC-02.6`, `AC-F07-04/05`, `AC-F09-04`, `AC-F06-05`, `AC-F10-04/05` | Concurrency & DB-trigger rollback STS across `f02`, `f03`, `f04`, `f06`, `f07`, `f09`, `f10` | `tests/f02`, `f03`, `f04`, `f06`, `f07`, `f09`, `f10` | **PASS** (`39fd15b`) |
| `NFR-03` | Query Performance, Docker Build & Cloud Run CI/CD | Lab 5 + Sprint 2/3 | `AC-F08-03/04`, `AC-F11-01`, Lab 5 CI/Smoke | `STS-F08-03/04`, `ci-docker.yml`, `deploy.yml`, `deploy/smoke_test.py` | `tests/f08-advanced-search-filter.test.ts`, GitHub Actions `test-and-docker`, `deploy/tests/*` | **PARTIAL-PASS** (`F-08` + CI/Docker/Cloud Run PASS; `F-11` aggregation Planned) |

---

## 5. Explicit Coverage Gaps & Uncovered Requirements

> Honestly discloses every remaining requirement, enhancement, or non-executed test not yet covered in Deliverable 2, with planned closure targets before `2026-12-13`.

| Gap ID | Uncovered Req / Feature / Defect | Gap Type | Impact / Honest Disclosure | Planned Closure (Target Date) |
| :--- | :--- | :--- | :--- | :--- |
| `GAP-01` | `F-11` (`FR-09`, `AC-F11-01`–`03`, `STS-F11-01`–`03`) — Admin Sales Analytics Dashboard | Planned Sprint 3 Scope (Not Implemented) | Contract, API shape, AC, and STS are finalized in Part C §1.3, but endpoint `/api/v1/admin/analytics/summary`, `/admin/analytics` UI, and `tests/f11-admin-analytics.test.ts` are **not yet implemented or executed**. | Implement via TDD RED → GREEN + PR review — Target: `2026-12-10` (before `2026-12-13`) |
| `GAP-02` | `F-06` Optional Supplier Edit/Deactivation & Negative Stock Shrinkage Adjustment | Bounded Sprint 3 Polish | Core `F-06` workflow (`AC-F06-01`–`06`: supplier creation/listing, atomic restock, low-stock alerts, audit ledger, RBAC) is implemented & passing `6/6` tests; editing/deactivating suppliers and recording negative spoilage adjustments remain optional polish. | Complete bounded polish & final UAT verification — Target: `2026-12-08` |
| `GAP-03` | Automated Browser E2E Suite (Playwright/Cypress) & Load/Stress Testing | Test Level Coverage Gap | Current verification combines `133` real-PostgreSQL API/DB/concurrency integration tests + `5` Lab 6 SSR/unit regressions + manual Cloud Run UI/DevTools walkthroughs; headless browser E2E automation and high-concurrency load tests are not yet automated in CI. | Add final cross-feature UAT re-test checklist and scripted smoke coverage before final release — Target: `2026-12-11` |
| `GAP-04` | `STAFF` Role Separation (`Decision-04` in `docs/srs.md`) & Real Bank Settlement | Explicit Baseline Scope Boundary | System intentionally implements `CUSTOMER` and `ADMIN` roles (`STAFF` deferred) and simulates payment settlement via `F-09` Mock Payment Gateway without external banking/PCI credentials. | Documented design boundary (N/A unless scope revised) |
| `GAP-05` | Lab 6 Minor UI Observations (`OBS-L6-01` & `OBS-L6-02`) | **Closed in Sprint 2** *(Retained for Traceability)* | `OBS-L6-01` (`/order` signed-in helper text) was fixed in `F-07` (`16d7e21` / PR #30); `OBS-L6-02` (`/products` interim `"Release 2"` banner) was removed in `F-08` (`62d32c0` / PR #31). Both are verified closed and tracked for zero regression. | Closed in `v2.0.0-sprint2`; re-verified through final release |
