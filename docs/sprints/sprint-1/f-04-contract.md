# Feature Contract: F-04 Admin Order Status Management

> **Version:** `v1.1-lab7-cr#25` — Revised for Lab 7 Change Request #25 (Atomic Stock Restoration on Order Cancellation & Concurrency Guard). See [docs/lab7-change-contract.md](../../lab7-change-contract.md).

## 1. Feature Design & Business Rules

- **Linked requirements:** FR-03 (primary), BR-03 (status-transition rule), BR-01 (stock restoration on cancellation in `v1.1-lab7-cr#25`), NFR-01 (authorization), NFR-02 (transactional status, stock restoration, and history update).
- **Prisma role baseline:** Sprint 1 implements only `CUSTOMER` and `ADMIN`. `STAFF` is not a supported enum value or authorized role in this release; store staff carrying out administrative tasks use an `ADMIN` account.
- **Behavior:** An authenticated Admin lists all orders, optionally filters by status, and advances an order only through an allowed state transition. Each successful change writes an `OrderStatusHistory` record in the same database transaction. **(`v1.1-lab7-cr#25`):** When an Admin transitions an order from any cancellable state (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`) to `CANCELLED`, the transaction uses a conditional status update (`where: { id, status: currentStatus }`) and atomically restores every `OrderItem.quantity` back to `Product.stockQuantity` (ordered deterministically by `productId`) alongside creating the `OrderStatusHistory` entry. Historical orders already in `CANCELLED` prior to CR #25 remain terminal with no retroactive stock backfill.
- **Allowed transitions:** `PENDING → CONFIRMED | CANCELLED | PAID`; `CONFIRMED → PREPARING | CANCELLED`; `PREPARING → READY | CANCELLED`; `READY → COMPLETED | CANCELLED`; `PAID → SHIPPED`; `SHIPPED → COMPLETED`. `COMPLETED` and `CANCELLED` are terminal states. (`PAID` and `SHIPPED` remain non-cancellable because post-payment refunds are deferred to Sprint 3 `EX-03`.)
- **Dependencies:** F-02 Order model, F-03 shared stock/order service (`server/src/services/orderService.ts`), and F-05 authentication/authorization; Prisma and PostgreSQL.
- **Failure cases:** unauthenticated request → `401 UNAUTHORIZED`; authenticated Customer → `403 FORBIDDEN_ROLE`; unknown order → `404 ORDER_NOT_FOUND`; invalid status, disallowed/terminal transition, or losing request in a concurrent double-cancel race → `400` (`VALIDATION_ERROR` or `INVALID_STATUS_TRANSITION`); unexpected DB error → `500 INTERNAL_ERROR`. Rejected or failed transitions must not modify the order, restore stock, or create history.

## 2. Technical Specification

- **UI:** `/admin/orders` presents orders newest first, status, totals and allowed status choices; (`v1.1-lab7-cr#25`) when Admin transitions an order to `CANCELLED`, displays confirmation that reserved item stock was restored. The UI is a convenience; the API enforces Admin authorization.
- **Implemented API:**
  - `GET /api/v1/admin/orders` — Admin only; optional `?status=<OrderStatus>` filter.
  - `PATCH /api/v1/admin/orders/:id/status` — Admin only; JSON body `{ "status": "CONFIRMED" }`.
  - The unversioned `/api/admin/orders` path is not mounted by the Sprint 1 server.
- **Successful response:** `200 OK` with `success: true` and `data` containing `orderId` (UUID), `previousStatus`, `currentStatus`, and `updatedAt`; **(`v1.1-lab7-cr#25`)** when `currentStatus === "CANCELLED"`, `data` additionally includes `stockRestored: true` and `restoredItems: [{ productId, quantity }]`.
- **Persistence:** Conditionally update `Order.status`, restore `Product.stockQuantity` for each `OrderItem` (when `nextStatus === CANCELLED`), and create `OrderStatusHistory` inside one Prisma transaction. History stores old/new status, actor user ID, and timestamp. **Database schema migration: N/A** (uses existing tables/columns from `20261119000000_init`).

## 3. Acceptance Criteria

| AC ID | Observable expected outcome | Negative/boundary behavior | Role |
|---|---|---|---|
| AC-F04-01 | Admin lists all orders and may filter by a valid status. | Customer receives `403 FORBIDDEN_ROLE`; no cookie receives `401 UNAUTHORIZED`; invalid filter receives `400`. | ADMIN only |
| AC-F04-02 | Admin can make every allowed state-machine transition; response reports old/new state and history is recorded. | Skipped or otherwise disallowed transition receives `400 INVALID_STATUS_TRANSITION`; state/history remain unchanged. | ADMIN only |
| AC-F04-03 | `COMPLETED` and `CANCELLED` orders remain terminal. | Attempt to change a terminal order receives `400`; no additional history record is written. | ADMIN only |
| **AC-F04-04** *(`v1.1-lab7-cr#25`)* | Admin cancelling an active order (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`) returns `200 OK` with `stockRestored: true` and `restoredItems`, atomically increments `Product.stockQuantity` for all items, and records 1 `OrderStatusHistory` row (`changedById = admin.id`). | `PAID`, `SHIPPED`, `COMPLETED`, or already `CANCELLED` returns `400 INVALID_STATUS_TRANSITION` with zero stock/history change; concurrent double-cancel restores stock exactly once; DB failure rolls back all writes (`500 INTERNAL_ERROR`). | ADMIN only |

## 4. Software Test Specification

| Test ID | AC | Level | Action | Expected result |
|---|---|---|---|---|
| STS-F04-01 | AC-F04-01 | Authorization | Customer and unauthenticated clients call `GET /api/v1/admin/orders`. | `403 FORBIDDEN_ROLE` and `401 UNAUTHORIZED`, respectively. |
| STS-F04-02 | AC-F04-02 | Integration | Admin attempts `PENDING → COMPLETED` for UUID `a31e74a0-d5ce-40fd-9b97-5305c17cf298`. | `400 INVALID_STATUS_TRANSITION`; status and history unchanged. |
| STS-F04-03 | AC-F04-03 | Integration | Admin attempts to change `CANCELLED` or `COMPLETED`. | `400`; status remains terminal. |
| STS-F04-04 | AC-F04-01/02 | Integration | Admin lists all orders, filters `CONFIRMED`, then applies the supported `PENDING → CONFIRMED → PREPARING → READY → COMPLETED` path. | Correct list/filter results; every transition succeeds and produces one history record. |
| **STS-F04-05** *(`v1.1-lab7-cr#25`)* | AC-F04-04 | API + DB Integration | Admin calls `PATCH /api/v1/admin/orders/:id/status` with `{ status: "CANCELLED" }` on multi-item orders in `PENDING`, `CONFIRMED`, `PREPARING`, and `READY`. | `200 OK` (`stockRestored: true`, `restoredItems`); DB `Order.status = CANCELLED`; all item quantities restored to `Product.stockQuantity`; 1 `OrderStatusHistory` row per order (`changedById = admin.id`). |
| **STS-F04-06** *(`v1.1-lab7-cr#25`)* | AC-F04-04 | API + DB Integration (Boundary / Negative) | Admin calls `PATCH /api/v1/admin/orders/:id/status` with `{ status: "CANCELLED" }` on orders in `PAID`, `SHIPPED`, `COMPLETED`, and `CANCELLED`. | Every call returns `400 INVALID_STATUS_TRANSITION`; DB status, `Product.stockQuantity`, and `OrderStatusHistory` remain unchanged (zero double-restock). |
| **STS-F04-07** *(`v1.1-lab7-cr#25`)* | AC-F04-04 | Concurrency / DB Integration | Fire 2 concurrent Admin `PATCH /api/v1/admin/orders/:id/status` `{ status: "CANCELLED" }` requests against a `CONFIRMED` order (`qty = 3`, current stock `5`). | Exactly one `200 OK` and one `400 INVALID_STATUS_TRANSITION`; final DB stock is `8` (never `11`); exactly 1 `OrderStatusHistory` row written. |
| **STS-F04-08** *(`v1.1-lab7-cr#25`)* | AC-F04-04, AC-07.8 | Authorization | Customer A (own order), Customer B (other's order), and unauthenticated client call `PATCH /api/v1/admin/orders/:id/status` with `{ status: "CANCELLED" }`. | `403 FORBIDDEN_ROLE` for both Customers and `401 UNAUTHORIZED` for unauthenticated; DB status, stock, and history unchanged. |

Automated coverage: `tests/f04-admin-order-status.test.ts`.

## 5. Traceability and implementation note

FR-03 maps to F-04 and AC-F04-01–03. The Sprint 1 requirement catalog defines FR-01 through FR-03 and BR-01 through BR-03; references to FR-04, BR-04, BR-05, or role `STAFF` in earlier drafts were documentation inconsistencies and are not part of this baseline.
