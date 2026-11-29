# Lab 7 Maintenance Contract & Impact Analysis — Change Request #25

- **Document Version:** `v1.1-lab7-cr#25`
- **Change Request:** CR #25 — Atomic Stock Restoration on Order Cancellation & Customer Self-Cancellation of Own `PENDING` Orders
- **Branch:** `feat/lab7-order-cancellation`
- **Pre-change Baseline:** `main` @ `2522e33f64f807102ac616c4ecdc3a4277d81839` (`2522e33`)
- **Accepted Sprint 1 Release (Lab 6 Sign-off):** `09c173b6bd4b5c78af74ef83c828a81c828bb55b` (`09c173b`, Cloud Run revision `food-ordering-00013-7xn`); initial Sprint 1 merge tag `v1.0.0-sprint1` (`011fa42`)
- **Change Scope:** Maintenance modification to existing Sprint 1 features (`F-02`, `F-03`, `F-04`, `F-05`). Does **not** introduce Sprint 2/3 features (`EX-01` real/mock payment gateway, `EX-02`/`F-06` supplier & advanced inventory, or `EX-03` post-payment refund/return workflow).

---

## 1. Change Summary & Rationale

In Sprint 1 (`v1.0.0-sprint1` / Lab 6 accepted release `09c173b`):
1. `PATCH /api/v1/admin/orders/:id/status` transitions orders to `CANCELLED` and writes an `OrderStatusHistory` entry, **but never restores `OrderItem.quantity` back to `Product.stockQuantity`**, permanently leaking kitchen inventory.
2. Customers cannot cancel their own unconfirmed (`PENDING`) order before kitchen confirmation.

**CR #25 (`v1.1-lab7-cr#25`) modifies existing Sprint 1 rules (`BR-01`, `BR-03`, `FR-02`, `FR-03`, `NFR-01`, `NFR-02`) as follows:**
1. **Atomic Stock Restoration on Cancellation:** Any valid transition into `CANCELLED` (whether triggered by Customer self-cancellation or Admin status update) MUST atomically transition `Order.status`, increment `Product.stockQuantity` for every `OrderItem` (sorted deterministically by `productId`), and insert one `OrderStatusHistory` record (`previousStatus`, `newStatus: CANCELLED`, `changedById`) within a single `prisma.$transaction`.
2. **Customer Self-Cancellation of Own `PENDING` Orders:** Authenticated `CUSTOMER` users may cancel their own order via `PATCH /api/orders/:id/cancel` **strictly while `Order.status === PENDING`**.
3. **Concurrent Double-Cancel / Double-Restock Prevention:** Status updates MUST use a conditional atomic update (`order.updateMany({ where: { id, status: currentStatus }, data: { status: nextStatus } })`). Only a single winning transaction transitions the order and restores stock; losing concurrent requests fail with `400 INVALID_STATUS_TRANSITION` and perform zero stock or history writes.
4. **Role & Ownership Enforcement:** `PATCH /api/orders/:id/cancel` is restricted to the owning `CUSTOMER` (`401 UNAUTHORIZED` if unauthenticated, `403 FORBIDDEN_ROLE` for `ADMIN`, `403 FORBIDDEN_RESOURCE` for another `CUSTOMER`). `PATCH /api/v1/admin/orders/:id/status` remains strictly `ADMIN`-only (`403 FORBIDDEN_ROLE` for `CUSTOMER`).

---

## 2. Compact Impact Analysis Table

| Req ID | Feature | Affected Spec Sections (SRS / Feature SDS / System SDS) | Acceptance Criteria | STS Test IDs | Impacted Code Modules & Tests |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FR-02** | **F-02** Customer Order Placement | `docs/srs.md` §2.1, §4.1 (`FR-02`); `docs/sprints/sprint-1/f-02-contract.md` §1–§4; `docs/system-sds.md` §2 | `AC-02.6` (new); preserves `AC-02`–`AC-02.5` | `STS-F02-13`–`STS-F02-18` (new); preserves `STS-F02-01`–`12` | `server/src/routes/orderRoutes.ts`, `server/src/services/orderService.ts`, `client/app/orders/[id]/page.tsx`, `client/app/orders/order-confirmation-summary.tsx`, `tests/f02-order-placement.test.ts` |
| **BR-01**, **NFR-02** | **F-03** Stock & Pricing Engine (called by F-02 & F-04) | `docs/srs.md` §4.2 (`BR-01`), §4.3 (`NFR-02`); `docs/sprints/sprint-1/f-02-contract.md` §1–§2; `docs/sprints/sprint-1/f-04-contract.md` §1–§2; `docs/system-sds.md` §1.2 | `AC-02.6`, `AC-F04-04`; preserves `AC-04`, `AC-04.1`, `AC-05`, `AC-05.1`, `AC-08`, `AC-08.1` | `STS-F02-13`, `STS-F02-16`, `STS-F02-17`, `STS-F04-05`–`07`; preserves `STS-F03-01`–`12` | `server/src/services/orderService.ts` (shared transactional cancellation/transition helper), `tests/f02-order-placement.test.ts`, `tests/f03-stock-pricing-engine.test.ts`, `tests/f04-admin-order-status.test.ts` |
| **FR-03**, **BR-03** | **F-04** Admin Order Status Management | `docs/srs.md` §4.1 (`FR-03`), §4.2 (`BR-03`); `docs/sprints/sprint-1/f-04-contract.md` §1–§4; `docs/system-sds.md` §1.2, §2 | `AC-F04-04` (new); preserves `AC-F04-01`–`03` | `STS-F04-05`–`STS-F04-08` (new); preserves `STS-F04-01`–`04` | `server/src/routes/adminOrderRoutes.ts`, `server/src/services/orderService.ts`, `client/app/admin/orders/page.tsx`, `tests/f04-admin-order-status.test.ts` |
| **NFR-01** | **F-05** Auth & RBAC | `docs/srs.md` §4.3 (`NFR-01`); `docs/sprints/sprint-1/f-05-contract.md` §1–§4; `docs/system-sds.md` §2 | `AC-07.8` (new); preserves `AC-07`–`AC-07.7` | `STS-F05-13` (new); preserves `STS-F05-01`–`12` | `server/src/middleware/auth.ts` (caller verification, no middleware contract break), `server/src/routes/orderRoutes.ts`, `server/src/routes/adminOrderRoutes.ts`, `tests/f05-auth-rbac.test.ts` |

---

## 3. Detailed Impact Dimensions

### 3.1 Callers & Dependencies
- **Shared Backend Service (`server/src/services/orderService.ts`):** Introduce shared transactional domain functions (e.g., `cancelOrderForCustomer({ orderId, userId })` and `transitionOrderStatusByAdmin({ orderId, adminUserId, nextStatus })`, delegating to a common atomic cancellation/stock-restoration routine) so stock restoration and concurrency guards live in one authoritative place.
- **Route Callers:**
  - `server/src/routes/orderRoutes.ts`: Adds `PATCH /:id/cancel` mounted under `/api/orders` (behind existing router-level `authenticate` and route-level `authorize(Role.CUSTOMER)`).
  - `server/src/routes/adminOrderRoutes.ts`: Delegates `PATCH /:id/status` (mounted under `/api/v1/admin/orders`, behind `authenticate` + `authorize(Role.ADMIN)`) to the shared transactional service so `-> CANCELLED` restores stock atomically and all transitions use the conditional status guard.
- **Frontend Callers:**
  - `client/app/orders/[id]/page.tsx` & `client/app/orders/order-confirmation-summary.tsx`: Checks current user role (via `/api/auth/me` or auth state) and order status; displays a **Cancel order** button only for `CUSTOMER` when `order.status === 'PENDING'`, disables it during submission, calls `PATCH /api/orders/:id/cancel` via `client/app/api.ts`, and updates the displayed status to `CANCELLED` with stock-restoration feedback.
  - `client/app/admin/orders/page.tsx`: Continues invoking `PATCH /api/v1/admin/orders/:id/status`; displays confirmation when a cancellation restores item stock.
  - `client/app/products/page.tsx` and `client/app/order/page.tsx`: No API contract change; automatically reflect restored `stockQuantity` on subsequent `GET /api/v1/products` fetches.

### 3.2 API & Validation Contract

#### Customer Self-Cancellation — `PATCH /api/orders/:id/cancel`
- **Auth:** `authenticate` (`401 UNAUTHORIZED`) + `authorize(Role.CUSTOMER)` (`403 FORBIDDEN_ROLE` for `ADMIN`).
- **Path Param:** `:id` must be a valid UUID (`404 ORDER_NOT_FOUND` if malformed or not found).
- **Request Body:** None required (optional `{}`).
- **Ownership & State Rules:**
  - `order.userId !== req.user.userId` → `403 FORBIDDEN_RESOURCE` (response must not expose target order details).
  - `order.status !== 'PENDING'` → `400 INVALID_STATUS_TRANSITION`.
- **Success (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "orderId": "0f9e8d7c-6b5a-4c3d-2e1f-0a9b8c7d6e5f",
      "previousStatus": "PENDING",
      "currentStatus": "CANCELLED",
      "stockRestored": true,
      "restoredItems": [
        { "productId": "c4f1c2f0-8d8a-4f4e-9f0e-2f7a6b1c9d01", "quantity": 2 }
      ],
      "updatedAt": "2026-11-29T15:00:00.000Z"
    }
  }
  ```

#### Admin Status Update — `PATCH /api/v1/admin/orders/:id/status`
- **Auth:** `authenticate` (`401 UNAUTHORIZED`) + `authorize(Role.ADMIN)` (`403 FORBIDDEN_ROLE` for `CUSTOMER`).
- **Allowed Transitions (unchanged from Sprint 1):**
  - `PENDING → CONFIRMED | CANCELLED | PAID`
  - `CONFIRMED → PREPARING | CANCELLED`
  - `PREPARING → READY | CANCELLED`
  - `READY → COMPLETED | CANCELLED`
  - `PAID → SHIPPED` (post-payment cancellation/refund remains out of scope per `EX-03`)
  - `SHIPPED → COMPLETED`
  - `COMPLETED → []`, `CANCELLED → []` (terminal)
- **Success (`200 OK`):** Retains `{ orderId, previousStatus, currentStatus, updatedAt }`; when `currentStatus === "CANCELLED"`, additionally includes `"stockRestored": true` and `"restoredItems": [{ productId, quantity }]`.

#### Error Codes Summary
| HTTP | Code | Trigger |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Invalid `status` value on Admin status update |
| `400` | `INVALID_STATUS_TRANSITION` | Customer cancels non-`PENDING` order; Admin attempts disallowed/terminal transition (`PAID`/`SHIPPED`/`COMPLETED`/`CANCELLED → CANCELLED`); losing request in concurrent double-cancel or cancel-vs-confirm race |
| `401` | `UNAUTHORIZED` | Missing, expired, malformed, or tampered `access_token` cookie |
| `403` | `FORBIDDEN_ROLE` | `ADMIN` calling `PATCH /api/orders/:id/cancel`; `CUSTOMER` calling `PATCH /api/v1/admin/orders/:id/status` |
| `403` | `FORBIDDEN_RESOURCE` | Customer B calling `PATCH /api/orders/:id/cancel` on Customer A's order |
| `404` | `ORDER_NOT_FOUND` | Non-UUID or non-existent `:id` |
| `500` | `INTERNAL_ERROR` | Unexpected DB/transaction failure (full rollback guaranteed) |

### 3.3 Roles & Ownership Authorization Matrix (Delta)
| Endpoint | Method | Customer (Owner) | Customer (Non-Owner) | Admin | Unauthenticated |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/orders/:id/cancel` | `PATCH` | Permitted (`PENDING` only) | Denied (`403 FORBIDDEN_RESOURCE`) | Denied (`403 FORBIDDEN_ROLE`) | Denied (`401 UNAUTHORIZED`) |
| `/api/v1/admin/orders/:id/status` | `PATCH` | Denied (`403 FORBIDDEN_ROLE`) | Denied (`403 FORBIDDEN_ROLE`) | Permitted (allowed transitions; restores stock on `CANCELLED`) | Denied (`401 UNAUTHORIZED`) |

### 3.4 Persistence, Concurrency & Atomicity
Inside a single `prisma.$transaction`:
1. Load `Order` including `items` (`productId`, `quantity`). Validate existence, ownership (for customer route), and allowed transition.
2. Execute conditional atomic transition: `tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status: nextStatus } })`. If `count !== 1`, throw `400 INVALID_STATUS_TRANSITION` (prevents concurrent double-cancel double-restock and cancel-vs-confirm anomalies).
3. If `nextStatus === OrderStatus.CANCELLED`, sort `order.items` ascending by `productId` (matching `createOrderWithStockAndPricing`'s lock order to prevent deadlocks with concurrent `POST /api/orders`) and execute `tx.product.update({ where: { id: item.productId }, data: { stockQuantity: { increment: item.quantity } } })` for every item.
4. Insert `tx.orderStatusHistory.create({ data: { orderId: order.id, previousStatus: order.status, newStatus: nextStatus, changedById: actorUserId } })`.
5. Read final `updatedAt` and commit. Any exception rolls back all three tables (`orders`, `products`, `order_status_history`).

### 3.5 Historical Data Policy
- Orders already in `CANCELLED` status created prior to deploying CR #25 remain **terminal and immutable** (`CANCELLED → *` stays rejected with `400 INVALID_STATUS_TRANSITION`).
- **No retroactive stock backfill** is performed for historical pre-CR #25 cancellations (avoids corrupting reconciled kitchen stock levels).
- Historical `OrderItem.unitPrice` and `Order.totalAmount` price snapshots (`BR-02`) are never modified on cancellation.

### 3.6 Why Database Schema Migration Is N/A
A Prisma schema or SQL migration is **not required (N/A)** because the existing Sprint 1 baseline schema (`server/prisma/schema.prisma`, migration `server/prisma/migrations/20261119000000_init/migration.sql`) already provides every required structure:
- `OrderStatus` enum already contains `PENDING`, `CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`, `PAID`, and `SHIPPED`.
- `Product.stockQuantity` (`Int`) already supports atomic `{ increment }` updates.
- `OrderItem` (`orderId`, `productId`, `quantity`) already stores exact item quantities to restore.
- `OrderStatusHistory` (`id`, `orderId`, `previousStatus`, `newStatus`, `changedById` FK → `User.id`, `createdAt`) already accepts any `User.id` (both `CUSTOMER` and `ADMIN` actors) without schema alteration.

---

## 4. Preserved Sprint 1 Behaviors & Regression Coverage

The following accepted Sprint 1 behaviors MUST remain unchanged and continue passing all existing tests:
- **F-01 Catalog (`tests/f01-product-catalog.test.ts`):** Public browsing, `isActive: true` filtering, search/category filtering, pagination, `inStock: stockQuantity > 0`, `404` on unknown/inactive product.
- **F-02 / F-03 Order Creation & Pricing (`tests/f02-order-placement.test.ts`, `tests/f03-stock-pricing-engine.test.ts`):** Server-authoritative `Decimal(10,2)` pricing, `OrderItem.unitPrice` snapshots, rejection of client-supplied prices/status (`400`), `POST /api/orders` creates `PENDING` orders only, atomic stock decrement (`quantity = stockQuantity` → `0`, `quantity > stockQuantity` → `409`), multi-item rollback, concurrent race protection.
- **F-04 Non-Cancellation Lifecycle (`tests/f04-admin-order-status.test.ts`):** Admin order listing/filtering, `PENDING → CONFIRMED → PREPARING → READY → COMPLETED`, `PENDING → PAID → SHIPPED → COMPLETED`, rejection of skipped transitions and terminal states (`COMPLETED`, `CANCELLED`), single `OrderStatusHistory` record per transition.
- **F-05 Auth & Lab 6 Fixes (`tests/f05-auth-rbac.test.ts`, `server/tests/lab6-regressions.test.tsx`):** `bcrypt` login, HttpOnly JWT cookie, idempotent logout, `GET /api/auth/me`, customer order read isolation (`GET /api/orders`, `GET /api/orders/:id`), order confirmation UUID/detail redirect (#23), and seed upsert refresh (#24).

---

## 5. Revised Acceptance Criteria (CR #25)

| AC ID | Feature | Observable Expected Outcome | Negative / Boundary Behavior | Role / Ownership Restrictions |
| :--- | :--- | :--- | :--- | :--- |
| **AC-02.6** | F-02 / F-03 | Authenticated `CUSTOMER` cancels their own `PENDING` order via `PATCH /api/orders/:id/cancel` → `200 OK`, `status = CANCELLED`, `stockRestored = true`, all `OrderItem` quantities atomically added back to `Product.stockQuantity`, and 1 `OrderStatusHistory` row recorded (`previousStatus = PENDING`, `newStatus = CANCELLED`, `changedById = customer.id`). | Non-`PENDING` order (`CONFIRMED`, `PREPARING`, `READY`, `PAID`, `SHIPPED`, `COMPLETED`, `CANCELLED`) → `400 INVALID_STATUS_TRANSITION`; unknown/non-UUID ID → `404 ORDER_NOT_FOUND`; concurrent double-cancel restores stock at most once; DB failure rolls back all writes (`500 INTERNAL_ERROR`). | Owning `CUSTOMER` only; Customer B → `403 FORBIDDEN_RESOURCE`; `ADMIN` → `403 FORBIDDEN_ROLE`; unauthenticated → `401 UNAUTHORIZED`. |
| **AC-F04-04** | F-04 / F-03 | Authenticated `ADMIN` transitions an order from `PENDING`, `CONFIRMED`, `PREPARING`, or `READY` to `CANCELLED` via `PATCH /api/v1/admin/orders/:id/status` → `200 OK`, `stockRestored = true`, all `OrderItem` quantities atomically added back to `Product.stockQuantity`, and 1 `OrderStatusHistory` row recorded (`changedById = admin.id`). | `PAID`, `SHIPPED`, `COMPLETED`, or already `CANCELLED` → `400 INVALID_STATUS_TRANSITION` with zero stock/history change; concurrent double-cancel restores stock exactly once; DB failure rolls back all writes (`500 INTERNAL_ERROR`). | `ADMIN` only; `CUSTOMER` → `403 FORBIDDEN_ROLE`; unauthenticated → `401 UNAUTHORIZED`. |
| **AC-07.8** | F-05 | Order cancellation endpoints enforce strict role separation and per-customer resource ownership with zero state or stock mutation on denied calls. | Customer B cannot cancel Customer A's order (`403 FORBIDDEN_RESOURCE`, no order data leaked); `ADMIN` cannot invoke customer cancel route (`403 FORBIDDEN_ROLE`); `CUSTOMER` cannot invoke admin status route with `CANCELLED` (`403 FORBIDDEN_ROLE`); missing/invalid JWT → `401 UNAUTHORIZED`. | Customer (own `PENDING` via `/api/orders/:id/cancel`); Admin (allowed states via `/api/v1/admin/orders/:id/status`). |

---

## 6. Revised Software Test Specification (STS — CR #25)

| Test ID | Linked AC | Test Level | Precondition / Input | Action | Expected Result (HTTP, Payload & DB Assertions) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **STS-F02-13** | `AC-02.6` | API + DB Integration | Seed Customer A; Product 1 (`stock = 5`), Product 2 (`stock = 2`). Customer A places an order (`POST /api/orders`) for Product 1 qty `2` and Product 2 qty `2` (leaving DB stock `3` and `0`, order `PENDING`). | Customer A calls `PATCH /api/orders/:id/cancel`. | `200 OK`; `data` matches `{ orderId, previousStatus: "PENDING", currentStatus: "CANCELLED", stockRestored: true }` with `restoredItems` for both products; DB `Order.status === CANCELLED`; DB stock restored to `5` and `2`; `OrderStatusHistory` has 1 row `{ previousStatus: PENDING, newStatus: CANCELLED, changedById: customerA.id }`. |
| **STS-F02-14** | `AC-02.6` | API + DB Integration (Boundary / Negative) | Seed Customer A with orders in each non-`PENDING` status: `CONFIRMED`, `PREPARING`, `READY`, `PAID`, `SHIPPED`, `COMPLETED`, `CANCELLED` (each with Product stock recorded beforehand). | Customer A calls `PATCH /api/orders/:id/cancel` for each order. | Every case returns `400 INVALID_STATUS_TRANSITION`; DB `Order.status` unchanged; DB `Product.stockQuantity` unchanged; 0 new `OrderStatusHistory` rows written. |
| **STS-F02-15** | `AC-02.6` | API Integration (Negative) | Authenticated Customer A. | Call `PATCH /api/orders/00000000-0000-4000-8000-000000000000/cancel` and `PATCH /api/orders/not-a-uuid/cancel`. | Both return `404 ORDER_NOT_FOUND`; no stock or history changes. |
| **STS-F02-16** | `AC-02.6`, `AC-F04-04` | Concurrency / DB Integration | (a) Seed Customer A, Product (`stock = 10`), Customer A places `PENDING` order qty `4` (stock `6`). (b) Repeat with Customer A + Admin racing cancel vs cancel (and cancel vs `CONFIRMED`). | (a) Fire 2 concurrent `PATCH /api/orders/:id/cancel` via `Promise.all`. (b) Fire concurrent Customer `PATCH /api/orders/:id/cancel` + Admin `PATCH /api/v1/admin/orders/:id/status` (`CANCELLED` or `CONFIRMED`). | Exactly one request returns `200 OK` and the other returns `400 INVALID_STATUS_TRANSITION`; in cancel-vs-cancel, final DB stock is `10` (never `14`) and `OrderStatusHistory` count is `1`; in cancel-vs-confirm, final state is either `(CANCELLED, stock=10)` or `(CONFIRMED, stock=6)` with exactly `1` history row. |
| **STS-F02-17** | `AC-02.6` | DB Integration (Atomicity / Rollback) | Seed Customer A, 2 products, `PENDING` order for both items; install PostgreSQL test trigger forcing failure on `order_status_history` insert (or 2nd product update). | Customer A calls `PATCH /api/orders/:id/cancel`. | `500 INTERNAL_ERROR`; transaction rolls back completely: DB `Order.status` stays `PENDING`, both products keep pre-cancel stock, 0 `OrderStatusHistory` rows created. |
| **STS-F02-18** | `AC-02.6`, `AC-07.8` | Security / API Integration (Negative) | Seed Customer A (owns `PENDING` order, qty `2`, product stock `8`), Customer B, and Admin. | Call `PATCH /api/orders/:id/cancel` as: (1) unauthenticated, (2) Customer B, (3) Admin. | (1) `401 UNAUTHORIZED`; (2) `403 FORBIDDEN_RESOURCE` (body does not contain target order ID/items); (3) `403 FORBIDDEN_ROLE`. In all 3 cases DB `Order.status === PENDING`, stock remains `8`, and 0 history rows added. |
| **STS-F04-05** | `AC-F04-04` | API + DB Integration | Seed Admin, Customer A, 2 products; create orders in each cancellable state (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`) with known stock after placement. | Admin calls `PATCH /api/v1/admin/orders/:id/status` with `{ status: "CANCELLED" }` for each order. | Each returns `200 OK` with `{ orderId, previousStatus, currentStatus: "CANCELLED", stockRestored: true, restoredItems, updatedAt }`; DB `Order.status === CANCELLED`; DB `Product.stockQuantity` incremented by exact ordered quantities for all items; 1 new `OrderStatusHistory` row per order with `changedById === admin.id`. |
| **STS-F04-06** | `AC-F04-04` | API + DB Integration (Boundary / Negative) | Seed Admin and orders in `PAID`, `SHIPPED`, `COMPLETED`, and `CANCELLED` states with known product stock. | Admin calls `PATCH /api/v1/admin/orders/:id/status` with `{ status: "CANCELLED" }` for each order. | Every case returns `400 INVALID_STATUS_TRANSITION`; DB `Order.status` unchanged; DB `Product.stockQuantity` unchanged (zero double-restock); 0 new `OrderStatusHistory` rows written. |
| **STS-F04-07** | `AC-F04-04` | Concurrency / DB Integration | Seed Admin, Customer A, Product (`stock = 5` after placing qty `3` order advanced to `CONFIRMED`). | Fire 2 concurrent Admin `PATCH /api/v1/admin/orders/:id/status` requests with `{ status: "CANCELLED" }`. | Status codes sorted equal `[200, 400]` (loser returns `INVALID_STATUS_TRANSITION`); DB `Order.status === CANCELLED`; DB stock is `8` (never `11`); exactly 1 `CONFIRMED → CANCELLED` history row written. |
| **STS-F04-08** | `AC-F04-04`, `AC-07.8` | Security / API Integration (Negative) | Seed Customer A (owns `PENDING` order, product stock `8`), Customer B, and Admin. | Customer A (own order), Customer B (other's order), and unauthenticated client call `PATCH /api/v1/admin/orders/:id/status` with `{ status: "CANCELLED" }`. | Unauthenticated → `401 UNAUTHORIZED`; Customer A and Customer B → `403 FORBIDDEN_ROLE`; DB `Order.status === PENDING`, stock stays `8`, 0 history rows added. |
| **STS-F05-13** | `AC-07.8` | Security / RBAC Matrix Integration | Seed Customer A (owns `PENDING` order), Customer B, Admin; log in all actors via `/api/auth/login`. | Exercise full cancellation access matrix across `PATCH /api/orders/:id/cancel` and `PATCH /api/v1/admin/orders/:id/status` (`CANCELLED`). | Denied actors receive exact `401`/`403 FORBIDDEN_RESOURCE`/`403 FORBIDDEN_ROLE` with zero DB mutation; only Customer A succeeds on `/api/orders/:id/cancel` (while `PENDING`) and only Admin succeeds on `/api/v1/admin/orders/:id/status`. |
