# Feature Contract: F-10 Post-Payment Refund & Return Workflow (`EX-03`)

> **Sprint:** Sprint 3 (Final Release Baseline)  
> **Requirement Mapping:** `FR-08`, `BR-07`, `NFR-01`, `NFR-02`  
> **Primary Actors:** `CUSTOMER` (request/track own post-payment refunds), `ADMIN` (list/filter & approve/reject with optional atomic restock)  
> **Additive Migration:** `server/prisma/migrations/20261203020000_add_refund_requests/migration.sql`

---

## 1. Purpose & Domain Rules
Replace Sprint 1 Exclusion `EX-03` with an auditable post-payment refund and return workflow (distinct from Lab 7 `CR #25` pre-payment `PENDING` order self-cancellation).

### Business & Security Rules (`BR-07`, `NFR-01`, `NFR-02`)
- **Eligibility Guard:** Only orders in `PAID`, `SHIPPED`, or `COMPLETED` status are eligible for refund requests (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`, `CANCELLED` return `400 REFUND_NOT_ELIGIBLE`).
- **Server-Authoritative Refund Amount:** Refund amount is read strictly from `Order.totalAmount`; client-supplied `amount`/`totalAmount` returns `400 CLIENT_AMOUNT_NOT_ALLOWED`.
- **Duplicate & Single-Resolution Concurrency Guards:** At most one `REQUESTED` or `APPROVED` refund may exist per order (`409 REFUND_ALREADY_EXISTS`). Admin resolution (`PATCH /api/v1/admin/refunds/:id`) locks the target order row and executes a conditional atomic `updateMany({ where: { id, status: REQUESTED } })`, preventing double-approval or double-restock (`409 REFUND_ALREADY_RESOLVED`).
- **Optional Atomic Stock Restoration (`NFR-02`):** When `decision === 'APPROVE'` and `restockItems === true`, items are sorted by `productId ASC`, product rows are incremented inside the same `prisma.$transaction`, and `InventoryMovement` entries (`type: ADJUSTMENT`) are recorded atomically.
- **RBAC & Ownership Isolation (`NFR-01`):** Guest returns `401 UNAUTHORIZED`; `ADMIN` cannot submit customer refunds (`403 FORBIDDEN_ROLE`); `CUSTOMER` cannot access `/api/v1/admin/refunds*` (`403 FORBIDDEN_ROLE`); Customer B accessing Customer A's order refunds receives `403 FORBIDDEN_RESOURCE` with zero data leakage.

---

## 2. UI, API & Data Specification

- **UI Layer:**
  - Customer (`client/app/orders/[id]/page.tsx` & `order-confirmation-summary.tsx`): displays Request Refund/Return form on eligible `PAID`/`SHIPPED`/`COMPLETED` orders with no active/approved refund, and renders refund status/resolution notes.
  - Admin (`client/app/admin/refunds/page.tsx` & `auth-header.tsx` `Refunds` link): filters refund requests (`All`, `REQUESTED`, `APPROVED`, `REJECTED`), enters optional `resolutionNote`, optionally checks atomic restock, and clicks **Approve refund** / **Reject refund**.
- **API Endpoints:**
  - `POST /api/orders/:id/refunds` (`CUSTOMER` owner) -> `201 Created` (`status: REQUESTED`)
  - `GET /api/orders/:id/refunds` (`CUSTOMER` owner or `ADMIN`) -> `200 OK`
  - `GET /api/v1/admin/refunds?status=...` (`ADMIN`) -> `200 OK`
  - `PATCH /api/v1/admin/refunds/:id` (`ADMIN`) -> `200 OK` (`APPROVED` / `REJECTED`)
- **Data Model (`server/prisma/schema.prisma`):**
  - Enum `RefundStatus` (`REQUESTED`, `APPROVED`, `REJECTED`)
  - Table `refund_requests` (`RefundRequest`): `id`, `order_id`, `user_id`, `amount`, `reason`, `status`, `resolution_note`, `restock_items`, `reviewed_by_id`, `reviewed_at`, `created_at`, `updated_at`.

---

## 3. Acceptance Criteria (AC) & System Test Specification (`tests/f10-refund-return.test.ts`)

| AC ID | Acceptance Criterion | STS ID | Automated Verification & Status |
| :--- | :--- | :--- | :--- |
| `AC-F10-01` | Owning Customer submits refund on `PAID`/`SHIPPED`/`COMPLETED` order with server `Order.totalAmount`; Customer & Admin retrieve it | `STS-F10-01` | **PASS** |
| `AC-F10-02` | Reject ineligible status (`400 REFUND_NOT_ELIGIBLE`), client amount (`400 CLIENT_AMOUNT_NOT_ALLOWED`), invalid reason (`400`), duplicate active refund (`409`) | `STS-F10-02` | **PASS** |
| `AC-F10-03` | Admin approves with atomic stock restoration + `ADJUSTMENT` movements, or rejects without stock mutation | `STS-F10-03` | **PASS** |
| `AC-F10-04` | Concurrent Admin approvals allow only 1 `200 OK` and 1 `409 REFUND_ALREADY_RESOLVED` (stock restored once) | `STS-F10-04` | **PASS** |
| `AC-F10-05` | Roll back refund approval and stock increment when `inventory_movements` write fails | `STS-F10-05` | **PASS** |
| `AC-F10-06` | Enforce `401 UNAUTHORIZED`, `403 FORBIDDEN_ROLE`, and `403 FORBIDDEN_RESOURCE` across refund endpoints | `STS-F10-06` | **PASS** |
