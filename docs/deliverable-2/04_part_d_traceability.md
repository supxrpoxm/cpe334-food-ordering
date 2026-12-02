# Part D: Updated SRS, Feature Inventory, System-Level SDS & Complete Traceability Matrix

> **Baseline Synchronization Note:** Pre-filled with verified requirements, schema, and RBAC rules through Sprint 1 (`v1.0.0-sprint1`) + Lab 6 UAT fixes (`09c173b`) + Lab 7 CR #25 (`v1.1-lab7-cr#25` @ `f84d19a` on `origin/main`). Update `[TODO]` rows and sections as Sprint 2 and Sprint 3 changes are finalized.

---

## 1. Updated Software Requirements Specification (SRS)

### 1.1 Actors & Role Baseline
- **Guest (Unauthenticated):** Browse public product catalog (`/products`, `GET /api/products`, `GET /api/v1/products`) and authenticate via `/login`.
- **Customer (`Role.CUSTOMER`):** Browse catalog, place orders (`F-02`), view own order history/details (strict ownership isolation), self-cancel own `PENDING` orders (`CR #25`), plus `[TODO: Sprint 2/3 Customer capabilities — Cart, Search/Filter, Mock Payment, Refund Request]`.
- **Admin (`Role.ADMIN`):** View all system orders, filter by status, manage valid order lifecycle transitions & cancellations with atomic stock restoration (`F-04`, `CR #25`), plus `[TODO: Sprint 2/3 Admin capabilities — Supplier/Inventory Management F-06, Refund Approval, Analytics]`.
- **Role Constraint:** Prisma `Role` enum enforces `CUSTOMER` and `ADMIN` only (`STAFF` remains outside current role enum unless revised in `[TODO]`).

### 1.2 Functional Requirements (FR)
- **FR-01 (Product Catalog Browsing):** Retrieve and display active menu items, descriptions, prices, categories, and live stock quantities to all users.
- **FR-02 (Customer Order Placement & Self-Cancellation — revised `v1.1-lab7-cr#25`):** Authenticated `CUSTOMER` users can place orders, view confirmation details (`/orders/[id]`), view their own orders, and self-cancel their own orders strictly while `status === PENDING` (`PATCH /api/orders/:id/cancel`).
- **FR-03 (Admin Order Status Management — revised `v1.1-lab7-cr#25`):** Authenticated `ADMIN` users can view all orders, filter by status, and transition orders through permitted states (with atomic stock restoration when transitioning to `CANCELLED`).
- **`[TODO: FR-04]` (Sprint 2 — e.g., Persistent Cart Management):** `[TODO: Full requirement statement]`
- **`[TODO: FR-05]` (Sprint 2 — e.g., Advanced Search & Category Filtering):** `[TODO: Full requirement statement]`
- **`[TODO: FR-06]` (Sprint 2 — e.g., Mock Payment Gateway Integration, replacing `EX-01`):** `[TODO: Full requirement statement]`
- **`[TODO: FR-07]` (Sprint 3 — Advanced Inventory & Supplier Management, `F-06`/`EX-02`):** `[TODO: Full requirement statement]`
- **`[TODO: FR-08]` (Sprint 3 — Refund & Return Workflow, `EX-03`):** `[TODO: Full requirement statement]`

### 1.3 Business Rules (BR)
- **BR-01 (Stock Validation & Atomic Stock Restoration — revised `v1.1-lab7-cr#25`):** Reject order creation when `quantity > stockQuantity` (`409 INSUFFICIENT_STOCK`) or `quantity <= 0` (`400 VALIDATION_ERROR`). Any valid transition to `CANCELLED` (Customer or Admin) MUST atomically restore every `OrderItem.quantity` back to `Product.stockQuantity`.
- **BR-02 (Authoritative Server-Side Pricing):** Reject client-supplied prices (`400 CLIENT_PRICE_NOT_ALLOWED`), snapshot `Product.price` from DB into `OrderItem.unitPrice`, and compute `Order.totalAmount` strictly server-side.
- **BR-03 (Order State Transition Constraint — revised `v1.1-lab7-cr#25`):** Only permitted state transitions are allowed (`PENDING` → `CONFIRMED`/`PAID`/`CANCELLED`, etc.); `COMPLETED` and `CANCELLED` are terminal states. Concurrent double-cancellations are prevented via conditional atomic updates.
- **`[TODO: BR-04+]` (Sprint 2/3 Business Rules):** `[TODO: Add cart/payment/supplier/refund business rules]`

### 1.4 Non-Functional Requirements (NFR)
- **NFR-01 (Security, Auth & RBAC — revised `v1.1-lab7-cr#25`):** Passwords hashed with `bcrypt` (10 rounds); JWT stored in HTTP-Only Cookie; session verified via `GET /api/auth/me` and auth middleware; unauthorized requests return `401`, wrong-role requests return `403 FORBIDDEN_ROLE`, and cross-customer access returns `403 FORBIDDEN_RESOURCE`.
- **NFR-02 (Data Integrity & Transactional Consistency — revised `v1.1-lab7-cr#25`):** Stock checks, deductions, order/item creation, cancellations, stock restorations (sorted by `productId` to prevent deadlocks), and `OrderStatusHistory` inserts execute atomically inside `prisma.$transaction`.
- **`[TODO: NFR-03]` (Cloud Deployability & CI Verification — Lab 5+):** Application builds reproducibly via unified `Dockerfile`, passes GitHub Actions `test-and-docker` with live PostgreSQL, deploys to GCP Cloud Run via Workload Identity Federation, and passes `deploy/smoke_test.py` (`/api/health`, `/api/ready`, `/`, `/api/v1/products`).

---

## 2. Updated Feature Inventory

| Feature ID | Feature Name | Description | Related Requirements | Planned Sprint | Status | Primary Actor |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| **F-01** | Product Catalog Browsing | Display menu items, categories, prices, and real-time stock quantities. | `FR-01` | Sprint 1 | Done (Maintained) | Guest / Customer / Admin |
| **F-02** | Customer Order Placement & Self-Cancellation | Place orders, view confirmation/history, and self-cancel own `PENDING` orders (`CR #25`). | `FR-02`, `BR-01`, `BR-03` | Sprint 1 + Lab 7 | Done (Maintained) | Customer |
| **F-03** | Server-Side Stock & Pricing Engine | Transactional stock validation/deduction, authoritative server pricing, and atomic stock restoration (`CR #25`). | `BR-01`, `BR-02`, `NFR-02` | Sprint 1 + Lab 7 | Done (Maintained) | System (Backend) |
| **F-04** | Admin Order Status Management | List/filter all orders and perform validated lifecycle transitions with history audit & restock on cancel (`CR #25`). | `FR-03`, `BR-03`, `BR-01` | Sprint 1 + Lab 7 | Done (Maintained) | Admin |
| **F-05** | Role-Based Access Control & Auth | Login/Logout, HTTP-Only JWT cookie, `GET /api/auth/me`, role & ownership enforcement. | `NFR-01` | Sprint 1 + Lab 6/7 | Done (Maintained) | All Actors |
| **`[TODO: F-07]`** | `[TODO: e.g., Persistent Cart Management]` | `[TODO]` | `[TODO: FR-04, ...]` | Sprint 2 | `[TODO: Done]` | Customer |
| **`[TODO: F-08]`** | `[TODO: e.g., Advanced Search & Category Filter]` | `[TODO]` | `[TODO: FR-05, ...]` | Sprint 2 | `[TODO: Done]` | Guest / Customer |
| **`[TODO: F-09]`** | `[TODO: e.g., Mock Payment Gateway Integration]` | `[TODO: Replaces EX-01]` | `[TODO: FR-06, EX-01]` | Sprint 2 | `[TODO: Done]` | Customer / System |
| **F-06** | Advanced Inventory & Supplier Management | Supplier management and advanced stock replenishment (`EX-02`). | `EX-02`, `[TODO: FR-07]` | Sprint 3 | `[TODO: In Progress / Planned]` | Admin |
| **`[TODO: F-10]`** | Refund & Return Workflow (`EX-03`) | Post-payment customer refund/return request and admin resolution. | `EX-03`, `[TODO: FR-08]` | Sprint 3 | `[TODO: Planned / In Progress]` | Customer / Admin |

---

## 3. Updated System-Level Software Design Specification (System-Level SDS)

### 3.1 Architecture & Deployment Topology
- **Presentation Layer:** Next.js `15.5.6` (React `19.1.1`, Tailwind CSS `4`) standalone build serving UI on port `3000` and proxying `/api/*` to the backend.
- **Application & API Layer:** Node.js `24` + Express `4.21.2` (`server/src/app.ts`, modular route handlers in `server/src/routes/`, shared transactional domain logic in `server/src/services/orderService.ts`, auth middleware in `server/src/middleware/auth.ts`).
- **Persistence Layer:** PostgreSQL `16` accessed via Prisma ORM `6.19.3` (`server/prisma/schema.prisma`).
- **Runtime Container & Cloud Topology:** Unified production `Dockerfile` orchestrated by `server/container-entrypoint.cjs` on GCP Cloud Run (`food-ordering`, `asia-southeast1`), with Cloud SQL PostgreSQL and a dedicated Cloud Run migration/seed job (`food-ordering-migrate`).

### 3.2 Data Model Overview (Current Verified Prisma Schema)
Current implemented tables (`server/prisma/schema.prisma`):
1. `users` (`User`): `id`, `email` (unique), `passwordHash`, `name`, `role` (`CUSTOMER` | `ADMIN`), timestamps.
2. `categories` (`Category`): `id`, `name` (unique).
3. `products` (`Product`): `id`, `name`, `description`, `price` (`Decimal(10,2)`), `stockQuantity`, `isActive`, `imageUrl`, `categoryId` (indexed on `name`, `categoryId`, `isActive`).
4. `orders` (`Order`): `id`, `userId`, `totalAmount` (`Decimal(10,2)`), `status` (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`, `PAID`, `SHIPPED`).
5. `order_items` (`OrderItem`): `id`, `orderId`, `productId`, `quantity`, `unitPrice` (`Decimal(10,2)`).
6. `order_status_history` (`OrderStatusHistory`): `id`, `orderId`, `previousStatus`, `newStatus`, `changedById`, `createdAt`.
7. **`[TODO: Sprint 2/3 Schema Additions]`:** `[TODO: List new models/tables added in Sprint 2 & Sprint 3, e.g., CartItem, PaymentTransaction, Supplier, InventoryMovement, RefundRequest, and migration IDs.]`

### 3.3 Updated Access & Authorization Matrix

| Operation / Endpoint | Method | Guest (Unauth) | `CUSTOMER` | `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| Health & Readiness (`/api/health`, `/api/ready`) | `GET` | Permitted | Permitted | Permitted |
| Login / Logout (`/api/auth/login`, `/api/auth/logout`) | `POST` | Permitted | Permitted | Permitted |
| Session Introspection (`/api/auth/me`) | `GET` | `401` | Permitted (own profile) | Permitted (own profile) |
| Browse Products (`/api/products`, `/api/v1/products`) | `GET` | Permitted | Permitted | Permitted |
| Place Order (`/api/orders`) | `POST` | `401` | Permitted (own `userId`) | `403 FORBIDDEN_ROLE` |
| View Orders / Detail (`/api/orders`, `/api/orders/:id`) | `GET` | `401` | Own orders only (`403 FORBIDDEN_RESOURCE` for others) | All orders |
| Self-Cancel Pending Order (`/api/orders/:id/cancel`) | `PATCH` | `401` | Own `PENDING` order only (`403` for others, `400` if non-`PENDING`) | `403 FORBIDDEN_ROLE` |
| Admin Orders & Status (`/api/v1/admin/orders`, `.../:id/status`) | `GET` / `PATCH` | `401` | `403 FORBIDDEN_ROLE` | Permitted |
| `[TODO: Sprint 2/3 Endpoints]` | `[TODO]` | `[TODO]` | `[TODO]` | `[TODO]` |

---

## 4. Complete Requirements Traceability Matrix (RTM)

| Req ID | Feature/Responsibility | Sprint | AC/NFR | Planned Test | Actual File/Test | Result & Version |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `FR-01` | `F-01` Product Catalog Browsing | Sprint 1 | `AC-F01-01`–`03` | `STS-F01-*` | `tests/f01-product-catalog.test.ts` | PASS (`v1.0.0-sprint1` / `f84d19a`); `[TODO: Re-verify on D2 RC]` |
| `FR-02` | `F-02` Order Placement & Self-Cancel (`CR #25`) | Sprint 1 + Lab 7 | `AC-02`, `AC-02.1`–`02.6` | `STS-F02-01`–`18`; `REG-23-01`–`02` | `tests/f02-order-placement.test.ts`; `server/vitest.lab6.config.ts` | PASS (`09c173b`, `40b8632`, `f84d19a`); `[TODO: Re-verify on D2 RC]` |
| `FR-03` | `F-04` Admin Order Status Management | Sprint 1 + Lab 7 | `AC-F04-01`–`04` | `STS-F04-01`–`08` | `tests/f04-admin-order-status.test.ts` | PASS (`v1.0.0-sprint1` / `f84d19a`); `[TODO: Re-verify on D2 RC]` |
| `BR-01` | `F-03` Stock Validation & Atomic Restock (`CR #25`) | Sprint 1 + Lab 7 | `AC-04`, `AC-04.1`, `AC-02.6`, `AC-F04-04` | `STS-F03-*`, `STS-F02-13/16/17`, `STS-F04-05`–`07` | `tests/f03-stock-pricing-engine.test.ts`, `tests/f02-order-placement.test.ts`, `tests/f04-admin-order-status.test.ts` | PASS (`f84d19a`); `[TODO: Re-verify on D2 RC]` |
| `BR-02` | `F-03` Server-Authoritative Pricing | Sprint 1 | `AC-05`, `AC-05.1` | `STS-F03-*`, `UAT-04` | `tests/f03-stock-pricing-engine.test.ts`, `tests/f02-order-placement.test.ts` | PASS (`f84d19a`); `[TODO: Re-verify on D2 RC]` |
| `BR-03` | `F-04` & `F-02` Order State Machine Constraints | Sprint 1 + Lab 7 | `AC-F04-02`–`04`, `AC-02.6` | `STS-F04-02`–`08`, `STS-F02-13`–`17` | `tests/f04-admin-order-status.test.ts`, `tests/f02-order-placement.test.ts` | PASS (`f84d19a`); `[TODO: Re-verify on D2 RC]` |
| `NFR-01` | `F-05` Auth, RBAC & Ownership Isolation | Sprint 1 + Lab 6/7 | `AC-07`–`07.8` | `STS-F05-01`–`13`; `REG-24-*` | `tests/f05-auth-rbac.test.ts`, `server/vitest.lab6.config.ts` | PASS (`09c173b`, `40b8632`, `f84d19a`); `[TODO: Re-verify on D2 RC]` |
| `NFR-02` | `F-03` Transactional Integrity & Concurrency | Sprint 1 + Lab 7 | `AC-08`, `AC-08.1`, `AC-02.6`, `AC-F04-04` | `STS-F03-*`, `STS-F02-16/17`, `STS-F04-07` | `tests/f03-stock-pricing-engine.test.ts`, `tests/f02-order-placement.test.ts`, `tests/f04-admin-order-status.test.ts` | PASS (`f84d19a`); `[TODO: Re-verify on D2 RC]` |
| `[TODO: FR-04]` | `[TODO: F-07 Sprint 2 Feature]` | Sprint 2 | `[TODO: AC-...]` | `[TODO: STS-...]` | `[TODO: tests/....test.ts]` | `[TODO: PASS @ <commit>]` |
| `[TODO: FR-05]` | `[TODO: F-08 Sprint 2 Feature]` | Sprint 2 | `[TODO: AC-...]` | `[TODO: STS-...]` | `[TODO: tests/....test.ts]` | `[TODO: PASS @ <commit>]` |
| `[TODO: FR-06]` | `[TODO: F-09 Sprint 2 Feature (EX-01)]` | Sprint 2 | `[TODO: AC-...]` | `[TODO: STS-...]` | `[TODO: tests/....test.ts]` | `[TODO: PASS @ <commit>]` |
| `[TODO: FR-07]` | `F-06` Advanced Inventory & Supplier (`EX-02`) | Sprint 3 | `[TODO: AC-F06-...]` | `[TODO: STS-F06-...]` | `[TODO: tests/f06-....test.ts]` | `[TODO: Partial / Planned]` |
| `[TODO: FR-08]` | `[TODO: F-10 Refund & Return (EX-03)]` | Sprint 3 | `[TODO: AC-...]` | `[TODO: STS-...]` | `[TODO: tests/....test.ts]` | `[TODO: Planned]` |

---

## 5. Explicit Coverage Gaps & Uncovered Requirements

> Honestly disclose every planned requirement, edge case, or defect not yet fully covered in Deliverable 2, with its resolution target before `2026-12-13`.

| Gap ID | Uncovered Req / Feature / Defect | Gap Type | Impact / Disclosure | Planned Closure (Target Date) |
| :--- | :--- | :--- | :--- | :--- |
| `GAP-01` | `F-06` / `EX-02` (Advanced Inventory & Supplier Management) | Planned Sprint 3 Scope | `[TODO: Specify which ACs are remaining after Deliverable 2 Sprint 3 progress slice]` | Sprint 3 completion — before `2026-12-13` |
| `GAP-02` | `EX-03` (Post-payment Refund & Return Workflow) | Planned Sprint 3 Scope | Distinct from Lab 7 CR #25 pre-payment cancellation; full refund approval & ledger not yet completed. | Sprint 3 completion — before `2026-12-13` |
| `GAP-03` | `OBS-L6-01` (`/order` signed-in helper text) & `OBS-L6-02` (`"Release 2"` banner) | Minor UI Polish / Defect | Non-blocking UI presentation issues disclosed in Lab 6/7. | `[TODO: Resolved in Sprint 2 / Scheduled before Dec 13]` |
| `GAP-04` | `STAFF` Role Separation (`Decision-04` in `docs/srs.md`) | Explicit Baseline Scope Boundary | System implements `CUSTOMER` and `ADMIN` roles; separate `STAFF` role remains out of scope unless added. | Documented design boundary (N/A unless revised) |
| `[TODO: GAP-05]` | `[TODO: Any uncovered Sprint 2/3 edge case, E2E browser test, or load test]` | `[TODO]` | `[TODO]` | `[TODO: Target Date]` |
