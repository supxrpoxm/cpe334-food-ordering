# Part C: Sprint 3 Progress — Contracts, Working Slice Evidence & Remaining Work Plan

> **Planned Sprint 3 Scope (from `docs/sprints/plan.md` & `docs/features.md`, Target: 13 Dec 2026):**  
> *Product Hardening & Advanced Modules* — `F-06` (`EX-02`) Advanced Inventory & Supplier Management, `F-10` (`EX-03`) Post-Payment Refund & Return Workflow, and `F-11` Admin Sales Analytics Dashboard & Final Production Hardening.
>
> **Feature & Requirement ID Alignment:** Building directly on Sprint 1 (`F-01`–`F-05`, `FR-01`–`03`, `BR-01`–`03`, `NFR-01`–`02`), Lab 7 CR #25 (`v1.1-lab7-cr#25`), and Sprint 2 (`v2.0.0-sprint2`: `F-07`–`F-09`, `FR-04`–`06`, `BR-04`–`05`, `NFR-03`), Sprint 3 defines `F-06` (`FR-07`, `BR-06`), `F-10` (`FR-08`, `BR-07`), and `F-11` (`FR-09`, `NFR-03`), while enforcing `NFR-01` (RBAC/ownership) and `NFR-02` (ACID transactions) across all new workflows.

---

## 0. Versioned Contract History (Sprint 3)

| Version | Date | Scope / Affected Features | Summary of Contract Changes | Author / Reviewer | Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `v3.0.0-draft` | 2026-12-03 | `F-06` (`EX-02`), `F-10` (`EX-03`), `F-11` | Complete pre-implementation Sprint 3 contracts authored against accepted Sprint 2 baseline `v2.0.0-sprint2` (`d8bdcb9` / `00ec0df`): SDS, workflows, UI/API/Prisma schema deltas, validation/RBAC rules, numbered ACs, STS matrices, and Sprint 3 DoD committed **before** test or feature code (`bfbfd17`). | Rattananan Siriponvat (`67070501038`) / Panuwat Boonsak (`67070501034`) | Superseded by `v3.0.0-d2-progress` |
| `v3.0.0-d2-progress` | 2026-12-03 | `F-06` (`095ca3c`, `713aca9`), `F-10` (`39fd15b`), `F-11` (Planned) | Implemented and verified both `F-06` (Advanced Inventory & Supplier Management) and `F-10` (Post-Payment Refund & Return Workflow) via strict TDD RED → GREEN (`f032830` → `095ca3c` → review fix `713aca9`; `e604240` → `39fd15b`) with additive migrations and Admin/Customer UI; peer-reviewed & approved by `@supxrpoxm` on PR #33, merged onto `main` (`201d14c`), deployed to GCP Cloud Run `food-ordering-00027-xpn` (`Deploy demo` Run #29 `47041172550`); `138/138` tests GREEN; `F-11` remains cleanly planned for post-exam completion before 13 Dec. | Rattananan Siriponvat (`67070501038`) / Panuwat Boonsak (`67070501034`) | Accepted Progress on `main` (`201d14c` / `v2.1.0-d2-rc1`) |

---

## 1. Remaining Sprint 3 Feature Contracts, AC & STS

### 1.1 Feature Contract: `F-06` — Advanced Inventory & Supplier Management (`EX-02`)

- **Feature ID & Name:** `F-06` — Advanced Inventory & Supplier Management *(replaces Sprint 1 Exclusion `EX-02`)*
- **Primary Actor:** `ADMIN`
- **Linked Requirements:**
  - **Primary FR:** `FR-07` (Admin creates/lists suppliers, records atomic product stock replenishments linked to optional suppliers, views inventory movement audit logs, and monitors low-stock product alerts)
  - **Business Rules:** `BR-06` (Inventory Replenishment Integrity — restock quantity must be a positive integer `>= 1`; every replenishment atomically locks the product row, increments `Product.stockQuantity`, and persists an immutable `InventoryMovement` audit entry recording `previousStock`, `newStock`, `quantityDelta`, `supplierId`, and `performedById`; supplier names are unique case-insensitively)
  - **Non-Functional Requirements:** `NFR-01` (Strictly `ADMIN`-only across all supplier and inventory endpoints), `NFR-02` (ACID transaction with row-level lock preventing lost stock updates under concurrent restocks and rolling back on ledger write failure)
- **Dependencies:** `F-01` (`Product`), `F-03` (`Product.stockQuantity`), `F-05` (`authenticate`, `authorize(Role.ADMIN)`).

#### SDS & Workflow
- **Architecture & Service Design:**
  - Introduce dedicated service `server/src/services/inventoryService.ts` and route module `server/src/routes/adminInventoryRoutes.ts`, mounted in `server/src/app.ts` at `/api/v1/admin/suppliers` and `/api/v1/admin/inventory` behind `authenticate` + `authorize(Role.ADMIN)`.
  - **Atomic Restock Transaction (`restockProductInventory`):**
    1. Validate `productId` (valid UUID), optional `supplierId` (valid UUID if provided), integer `quantity >= 1`, and optional `reason` (`<= 255` chars).
    2. Inside `prisma.$transaction`:
       - Acquire a row-level lock on the target `products` row (`SELECT id, stock_quantity FROM products WHERE id = $1 FOR UPDATE`) so concurrent restocks compute exact sequential `previousStock` and `newStock` values without lost updates.
       - Verify product exists (`404 PRODUCT_NOT_FOUND`) and, if `supplierId` is supplied, verify active supplier exists (`404 SUPPLIER_NOT_FOUND`).
       - Update `Product.stockQuantity` with `{ increment: quantity }` and insert `InventoryMovement` (`type: RESTOCK`, `quantityDelta: quantity`, `previousStock`, `newStock`, `supplierId`, `reason`, `performedById: adminUserId`).
       - If any step fails, PostgreSQL rolls back both stock increment and movement record.
- **Workflow Steps:**
  1. `ADMIN` opens `/admin/inventory`, which fetches low-stock items (`GET /api/v1/admin/inventory/low-stock?threshold=5`), active suppliers (`GET /api/v1/admin/suppliers`), menu products (`GET /api/v1/products?limit=100`), and recent movements (`GET /api/v1/admin/inventory/movements`).
  2. `ADMIN` registers a supplier (e.g., *"Bangkok Fresh Produce"*) via `POST /api/v1/admin/suppliers`.
  3. `ADMIN` selects a low-stock/out-of-stock item (e.g., *Crispy Tofu Rice Bowl*), selects the supplier, enters a positive restock quantity and reason, and submits `POST /api/v1/admin/inventory/restock`.
  4. Server atomically updates `Product.stockQuantity` and writes the audit movement; UI displays a green confirmation banner and refreshes stock levels and the movement ledger immediately, making the product available for customer orders (`F-01`/`F-02`).

#### UI / API / Data Definitions
- **UI Layer Changes:**
  - Add `/admin/inventory` page (`client/app/admin/inventory/page.tsx`) with Low-Stock Alerts section, Create Supplier form & supplier list, Atomic Restock form, and Inventory Movement Audit Ledger table.
  - Update `client/app/auth-header.tsx` to render an **Inventory** navigation link for `ADMIN` users only.
- **API Layer Definitions:**

| Method | Path | Auth / Role | Request / Query | Success Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/suppliers` | `ADMIN` | None | `200 OK`: `{ success: true, data: [{ id, name, contactEmail, contactPhone, isActive, restockCount, createdAt }] }` |
| `POST` | `/api/v1/admin/suppliers` | `ADMIN` | `{ "name": "...", "contactEmail"?: "...", "contactPhone"?: "..." }` | `201 Created`: `{ success: true, data: { id, name, contactEmail, contactPhone, isActive, restockCount: 0, createdAt } }` |
| `GET` | `/api/v1/admin/inventory/low-stock` | `ADMIN` | `?threshold=5` *(optional non-negative integer, default `5`)* | `200 OK`: `{ success: true, data: [{ id, name, price, stockQuantity, category }], meta: { threshold, count } }` |
| `POST` | `/api/v1/admin/inventory/restock` | `ADMIN` | `{ "productId": "<uuid>", "supplierId"?: "<uuid>", "quantity": 10, "reason"?: "..." }` | `201 Created`: `{ success: true, data: { movementId, productId, productName, supplierId, supplierName, type: "RESTOCK", quantityDelta, previousStock, newStock, reason, performedById, createdAt } }` |
| `GET` | `/api/v1/admin/inventory/movements` | `ADMIN` | `?productId=<uuid>&supplierId=<uuid>` *(optional filters)* | `200 OK`: `{ success: true, data: [{ id, productId, productName, supplierId, supplierName, type, quantityDelta, previousStock, newStock, reason, performedById, performedByName, createdAt }] }` |

- **Data Layer / Prisma Schema Changes (Additive Migration Required):**
  - Additive migration `server/prisma/migrations/20261203010000_add_suppliers_and_inventory_movements/migration.sql`:
    - Enum `InventoryMovementType` (`RESTOCK`, `ADJUSTMENT`).
    - Model `Supplier` (`@@map("suppliers")`): `id`, `name` (`@unique`), `contactEmail`, `contactPhone`, `isActive` (`@default(true)`), `createdAt`, `updatedAt`.
    - Model `InventoryMovement` (`@@map("inventory_movements")`): `id`, `productId` (FK → `Product`), `supplierId` (nullable FK → `Supplier`), `type`, `quantityDelta`, `previousStock`, `newStock`, `reason`, `performedById` (FK → `User`), `createdAt`, indexed on `productId` and `supplierId`.
  - **Existing Tables:** Zero breaking column modifications (only Prisma relation fields added on `Product` and `User`).

#### Validation, Errors, Boundaries & Permissions
- **Validation & Boundary Rules:**
  - Supplier `name` must be trimmed non-empty (`2..120` chars); invalid `contactEmail` format returns `400 VALIDATION_ERROR`; duplicate supplier name (case-insensitive) returns `409 DUPLICATE_SUPPLIER`.
  - Restock `quantity` must be a safe positive integer (`>= 1`, `<= 100000`); `0`, negative, float, or missing returns `400 VALIDATION_ERROR`.
  - Non-UUID or unknown `productId` → `404 PRODUCT_NOT_FOUND`; non-UUID or unknown/inactive `supplierId` → `404 SUPPLIER_NOT_FOUND`.
  - Negative or non-integer `threshold` query on `/low-stock` → `400 VALIDATION_ERROR`.
- **Permissions (`NFR-01`):**
  - Unauthenticated requests → `401 UNAUTHORIZED`.
  - `CUSTOMER` requests → `403 FORBIDDEN_ROLE` with zero DB mutation.

#### Numbered Acceptance Criteria (AC — `F-06`)
1. **AC-F06-01 (Supplier Creation & Listing):** `ADMIN` creates suppliers (`POST /api/v1/admin/suppliers`) and lists them (`GET /api/v1/admin/suppliers`) with accurate `restockCount`; duplicate names return `409 DUPLICATE_SUPPLIER` and invalid inputs return `400 VALIDATION_ERROR`.
2. **AC-F06-02 (Atomic Stock Replenishment & Audit Ledger):** `ADMIN` restocks a product via `POST /api/v1/admin/inventory/restock` (with optional supplier and reason); `Product.stockQuantity` increments atomically, an `InventoryMovement` row (`previousStock`, `newStock`, `quantityDelta`, `performedById`) persists in PostgreSQL, `GET /api/v1/admin/inventory/movements` returns the audit entry, and newly restocked products become immediately orderable by customers (`F-02`/`F-03`).
3. **AC-F06-03 (Validation & Boundary Guards):** Non-positive/non-integer quantities (`400 VALIDATION_ERROR`) and unknown `productId`/`supplierId` (`404`) are rejected with zero mutations to `products` or `inventory_movements`.
4. **AC-F06-04 (Low-Stock Threshold Monitoring):** `GET /api/v1/admin/inventory/low-stock?threshold=N` returns active products where `stockQuantity <= N` ordered ascending by stock, excludes inactive products, and rejects invalid thresholds (`400 VALIDATION_ERROR`).
5. **AC-F06-05 (ACID Rollback & Concurrency Safety):** Database failure during movement logging rolls back the `Product.stockQuantity` update (`500 INTERNAL_ERROR`); concurrent restock requests preserve exact cumulative stock additions with zero lost updates.
6. **AC-F06-06 (RBAC Security Boundary):** Guest requests return `401 UNAUTHORIZED`; `CUSTOMER` requests return `403 FORBIDDEN_ROLE` across all supplier and inventory endpoints.

#### System Test Specification (STS — `F-06`)

| STS ID | Linked AC / Req | Test Level | Preconditions & Input | Expected Outcome | Target Test File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `STS-F06-01` | `AC-F06-01` / `FR-07`, `BR-06` | API + DB Integration | Seed Admin. POST valid supplier, duplicate supplier (different case), blank name, and invalid email; GET suppliers. | `201 Created`, `409 DUPLICATE_SUPPLIER`, `400 VALIDATION_ERROR`; `GET /suppliers` returns persisted supplier. | `tests/f06-inventory-supplier.test.ts` |
| `STS-F06-02` | `AC-F06-02` / `FR-07`, `BR-06`, `NFR-02` | Cross-Feature API + DB Integration | Seed Admin, Customer, Supplier, out-of-stock Product (`stock = 0`). Admin restocks `+10`; query movements; Customer orders `2`. | `201 Created` (`previousStock: 0`, `newStock: 10`); movement persisted; Customer order succeeds (`201`) leaving stock `8`. | `tests/f06-inventory-supplier.test.ts` |
| `STS-F06-03` | `AC-F06-03` / `BR-06` | API Integration (Negative/Boundary) | Seed Admin & Product (`stock = 5`). Send qty `0`, `-3`, `1.5`, unknown `productId`, unknown `supplierId`. | `400 VALIDATION_ERROR`, `404 PRODUCT_NOT_FOUND`, `404 SUPPLIER_NOT_FOUND`; stock remains `5` and 0 movements created. | `tests/f06-inventory-supplier.test.ts` |
| `STS-F06-04` | `AC-F06-04` / `FR-07` | API + DB Integration | Seed products with stock `0`, `5`, `12`, plus inactive product with stock `1`. Call `/low-stock?threshold=5` and `?threshold=-1`. | Returns only the 2 active items (`stock 0, 5`) sorted ascending; `-1` returns `400 VALIDATION_ERROR`. | `tests/f06-inventory-supplier.test.ts` |
| `STS-F06-05` | `AC-F06-05` / `NFR-02` | DB Rollback & Concurrency | (a) Trigger failing `inventory_movements` insert on restock. (b) Two concurrent `+4` & `+6` restocks via `Promise.all` on `stock = 2`. | (a) `500 INTERNAL_ERROR` with stock unchanged. (b) Both `201 Created`; final DB stock is `12` (`2 + 4 + 6`) with 2 valid ledger entries. | `tests/f06-inventory-supplier.test.ts` |
| `STS-F06-06` | `AC-F06-06` / `NFR-01` | Security / RBAC | Seed Customer & Admin. Call all `/api/v1/admin/suppliers` and `/api/v1/admin/inventory/*` endpoints as Guest and as Customer. | Guest → `401 UNAUTHORIZED`; Customer → `403 FORBIDDEN_ROLE`; zero DB mutations. | `tests/f06-inventory-supplier.test.ts` |

---

### 1.2 Feature Contract: `F-10` — Post-Payment Refund & Return Workflow (`EX-03`)

- **Feature ID & Name:** `F-10` — Post-Payment Refund & Return Workflow *(replaces Sprint 1 Exclusion `EX-03`; distinct from Lab 7 CR #25 pre-payment `PENDING` cancellation)*
- **Primary Actors:** `CUSTOMER` (submits refund/return request on eligible own paid order & tracks status), `ADMIN` (reviews, approves, or rejects refund requests with optional atomic stock restoration)
- **Linked Requirements:**
  - **Primary FR:** `FR-08` (Customer submits a refund/return request for an eligible own post-payment order and views request status; Admin lists all refund requests, filters by status, and resolves requests via approve/reject decisions)
  - **Business Rules:** `BR-07` (Refund Eligibility, Server-Authoritative Amount & Single-Resolution Guard — only orders in `PAID`, `SHIPPED`, or `COMPLETED` status are eligible for refund requests; `PENDING`/`CONFIRMED`/`PREPARING`/`READY`/`CANCELLED` orders are rejected with `400 REFUND_NOT_ELIGIBLE`; refund amount is strictly read from `Order.totalAmount` and client-supplied amounts are rejected with `400 CLIENT_AMOUNT_NOT_ALLOWED`; at most one `REQUESTED` or `APPROVED` refund may exist per order (`409 REFUND_ALREADY_EXISTS`); Admin resolution uses a conditional `REQUESTED`-only atomic update preventing double-approval or double-restock (`409 REFUND_ALREADY_RESOLVED`))
  - **Non-Functional Requirements:** `NFR-01` (RBAC & strict per-customer ownership isolation), `NFR-02` (ACID transaction for approval + optional stock restoration + `InventoryMovement` audit entry)
- **Dependencies:** `F-02` (`Order`), `F-09` (`Payment` / `PAID` status), `F-06` (`InventoryMovement` audit log), `F-05` (`authenticate`, `authorize`).

#### SDS & Workflow
- **Architecture & Service Design:**
  - Introduce `server/src/services/refundService.ts`, add customer endpoints to `server/src/routes/orderRoutes.ts` (`POST /api/orders/:id/refunds`, `GET /api/orders/:id/refunds`), and introduce `server/src/routes/adminRefundRoutes.ts` mounted at `/api/v1/admin/refunds` (`GET /`, `PATCH /:id`) behind `authenticate` + `authorize(Role.ADMIN)`.
  - **Customer Refund Submission (`createRefundRequestForCustomer`):**
    1. Reject client-supplied `amount`/`totalAmount`/`status` (`400 CLIENT_AMOUNT_NOT_ALLOWED` / `400 VALIDATION_ERROR`); validate trimmed `reason` length (`5..500` chars).
    2. Inside `prisma.$transaction`: lock target `orders` row (`SELECT id FROM orders WHERE id = $1 FOR UPDATE`), verify existence (`404 ORDER_NOT_FOUND`), verify ownership (`order.userId === userId` else `403 FORBIDDEN_RESOURCE`), verify `order.status` is in `[PAID, SHIPPED, COMPLETED]` (else `400 REFUND_NOT_ELIGIBLE`), verify no existing `REQUESTED` or `APPROVED` refund exists for `orderId` (else `409 REFUND_ALREADY_EXISTS`), and insert `RefundRequest` with `amount = order.totalAmount`, `status = REQUESTED`.
  - **Admin Refund Resolution (`resolveRefundRequestByAdmin`):**
    1. Validate `decision` (`"APPROVE"` | `"REJECT"`), optional `resolutionNote` (`<= 500` chars), and optional boolean `restockItems` (default `false`; only applied when `decision === "APPROVE"`).
    2. Inside `prisma.$transaction`: load `RefundRequest` with `order.items` (`404 REFUND_NOT_FOUND`), verify `status === REQUESTED` (else `409 REFUND_ALREADY_RESOLVED`), execute conditional atomic update `tx.refundRequest.updateMany({ where: { id, status: RefundStatus.REQUESTED }, data: { status: nextStatus, resolutionNote, restockItems: shouldRestock, reviewedById: adminUserId, reviewedAt: new Date() } })`. If `count !== 1`, throw `409 REFUND_ALREADY_RESOLVED`.
    3. If `decision === "APPROVE"` and `restockItems === true`: sort `order.items` deterministically by `productId ASC`, lock each product row, increment `Product.stockQuantity`, and insert an `InventoryMovement` (`type: ADJUSTMENT`, `quantityDelta: item.quantity`, `reason: "Refund approved for order <orderId>"`, `performedById: adminUserId`) inside the **same** transaction.
- **Workflow Steps:**
  1. Customer views an eligible `PAID`, `SHIPPED`, or `COMPLETED` order on `/orders/[id]`, enters a return/refund reason, and clicks **Request refund** (`POST /api/orders/:id/refunds`).
  2. Server validates ownership/eligibility and creates a `REQUESTED` refund with server-authoritative `Order.totalAmount`; UI displays the refund badge (`REQUESTED`) and hides duplicate submission controls.
  3. Admin opens `/admin/refunds`, reviews pending requests (`GET /api/v1/admin/refunds`), enters a resolution note, optionally checks **Return items to stock**, and clicks **Approve** or **Reject** (`PATCH /api/v1/admin/refunds/:id`).
  4. Customer refreshes `/orders/[id]` and sees the updated `APPROVED` or `REJECTED` decision with the admin's resolution note.

#### UI / API / Data Definitions
- **UI Layer Changes:**
  - Update `client/app/orders/[id]/page.tsx` and `client/app/orders/order-confirmation-summary.tsx` to display refund request history (`GET /api/orders/:id/refunds`) and a **Request Refund / Return** panel when an owning `CUSTOMER` views a `PAID`/`SHIPPED`/`COMPLETED` order with no active/approved refund.
  - Add `/admin/refunds` page (`client/app/admin/refunds/page.tsx`) for `ADMIN` to filter and approve/reject refund requests with optional restock toggle, and add a **Refunds** link in `client/app/auth-header.tsx` for `ADMIN`.
- **API Layer Definitions:**

| Method | Path | Auth / Role | Request Body / Query | Success Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/orders/:id/refunds` | `CUSTOMER` (owner only) | `{ "reason": "Item arrived cold / wrong dish" }` | `201 Created`: `{ success: true, data: { id, orderId, userId, amount, reason, status: "REQUESTED", restockItems: false, resolutionNote: null, createdAt } }` |
| `GET` | `/api/orders/:id/refunds` | `CUSTOMER` (owner) or `ADMIN` | None | `200 OK`: `{ success: true, data: [RefundRequest] }` |
| `GET` | `/api/v1/admin/refunds` | `ADMIN` | `?status=REQUESTED\|APPROVED\|REJECTED` *(optional)* | `200 OK`: `{ success: true, data: [{ id, orderId, orderStatus, customerEmail, customerName, amount, reason, status, resolutionNote, restockItems, reviewedById, reviewedAt, createdAt }] }` |
| `PATCH` | `/api/v1/admin/refunds/:id` | `ADMIN` | `{ "decision": "APPROVE" \| "REJECT", "resolutionNote"?: "...", "restockItems"?: true }` | `200 OK`: `{ success: true, data: { id, orderId, status, amount, resolutionNote, restockItems, stockRestored, restoredItems?, reviewedById, reviewedAt } }` |

- **Data Layer / Prisma Schema Changes (Additive Migration Required):**
  - Additive migration `server/prisma/migrations/20261203020000_add_refund_requests/migration.sql`:
    - Enum `RefundStatus` (`REQUESTED`, `APPROVED`, `REJECTED`).
    - Model `RefundRequest` (`@@map("refund_requests")`): `id`, `orderId` (FK → `Order` cascade), `userId` (FK → `User`), `amount` (`Decimal(10,2)`), `reason`, `status` (`@default(REQUESTED)`), `resolutionNote`, `restockItems` (`@default(false)`), `reviewedById` (nullable FK → `User`), `reviewedAt`, `createdAt`, `updatedAt`, indexed on `orderId`, `userId`, and `status`.

#### Validation, Errors, Boundaries & Permissions
- **Validation & Boundary Rules:**
  - Client sends `amount`/`totalAmount` → `400 CLIENT_AMOUNT_NOT_ALLOWED`.
  - Blank or `< 5` chars / `> 500` chars `reason` → `400 VALIDATION_ERROR`.
  - Order not in `PAID`/`SHIPPED`/`COMPLETED` → `400 REFUND_NOT_ELIGIBLE`.
  - Order already has a `REQUESTED` or `APPROVED` refund → `409 REFUND_ALREADY_EXISTS`.
  - Invalid `decision` or non-boolean `restockItems` → `400 VALIDATION_ERROR`.
  - Resolving an already `APPROVED`/`REJECTED` refund (or losing a concurrent race) → `409 REFUND_ALREADY_RESOLVED`.
- **Permissions (`NFR-01`):**
  - Unauthenticated requests → `401 UNAUTHORIZED`.
  - `ADMIN` calling customer `POST /api/orders/:id/refunds` → `403 FORBIDDEN_ROLE`.
  - `CUSTOMER` calling `/api/v1/admin/refunds*` → `403 FORBIDDEN_ROLE`.
  - Customer B accessing Customer A's `/api/orders/:id/refunds` (POST or GET) → `403 FORBIDDEN_RESOURCE` (zero order/refund data leaked).

#### Numbered Acceptance Criteria (AC — `F-10`)
1. **AC-F10-01 (Customer Refund Submission & Tracking):** Owning `CUSTOMER` submits a refund request on a `PAID`, `SHIPPED`, or `COMPLETED` order via `POST /api/orders/:id/refunds`; server persists `RefundRequest` (`status: REQUESTED`, `amount === Order.totalAmount`), and both owning Customer (`GET /api/orders/:id/refunds`) and Admin (`GET /api/v1/admin/refunds`) can retrieve it.
2. **AC-F10-02 (Eligibility, Server Amount & Duplicate Guards):** Non-eligible orders (`PENDING`, `CANCELLED`, etc.) return `400 REFUND_NOT_ELIGIBLE`; forged client `amount` returns `400 CLIENT_AMOUNT_NOT_ALLOWED`; invalid `reason` returns `400 VALIDATION_ERROR`; duplicate active/approved requests return `409 REFUND_ALREADY_EXISTS`.
3. **AC-F10-03 (Admin Approval, Rejection & Optional Atomic Restock):** `ADMIN` approves (`decision: "APPROVE"`) or rejects (`decision: "REJECT"`) a `REQUESTED` refund with `resolutionNote`; when approved with `restockItems: true`, every `OrderItem.quantity` is atomically restored to `Product.stockQuantity` with `InventoryMovement` audit entries (`type: ADJUSTMENT`).
4. **AC-F10-04 (Single-Resolution Concurrency Guard):** Concurrent `PATCH /api/v1/admin/refunds/:id` resolutions yield at most one `200 OK` winner and one `409 REFUND_ALREADY_RESOLVED` loser, ensuring stock is restored at most once; resolving an already-resolved refund returns `409 REFUND_ALREADY_RESOLVED`.
5. **AC-F10-05 (ACID Rollback):** If an error occurs while writing `InventoryMovement` during an approved restock refund, the entire transaction rolls back so `RefundRequest.status` remains `REQUESTED` and `Product.stockQuantity` is unchanged.
6. **AC-F10-06 (RBAC & Ownership Isolation):** Guest receives `401 UNAUTHORIZED`; Customer B receives `403 FORBIDDEN_RESOURCE` on Customer A's refund endpoints; `ADMIN` receives `403 FORBIDDEN_ROLE` on customer submission; `CUSTOMER` receives `403 FORBIDDEN_ROLE` on `/api/v1/admin/refunds*`.

#### System Test Specification (STS — `F-10`)

| STS ID | Linked AC / Req | Test Level | Preconditions & Input | Expected Outcome | Target Test File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `STS-F10-01` | `AC-F10-01` / `FR-08`, `BR-07` | API + DB Integration | Seed Customer A with `PAID` order (`totalAmount = "178.00"`) and Admin. Submit refund request; fetch customer & admin endpoints. | `201 Created` (`status: REQUESTED`, `amount: "178.00"`); persisted in `refund_requests` and visible to Customer A and Admin. | `tests/f10-refund-return.test.ts` |
| `STS-F10-02` | `AC-F10-02` / `BR-07` | API Integration (Negative/Boundary) | Orders in `PENDING`, `CANCELLED`, and `PAID`. Submit on `PENDING`/`CANCELLED`, send `amount: "1.00"`, short reason `"no"`, and duplicate request on `PAID`. | `400 REFUND_NOT_ELIGIBLE`, `400 CLIENT_AMOUNT_NOT_ALLOWED`, `400 VALIDATION_ERROR`, `409 REFUND_ALREADY_EXISTS`. | `tests/f10-refund-return.test.ts` |
| `STS-F10-03` | `AC-F10-03` / `FR-08`, `BR-07`, `NFR-02` | Cross-Feature API + DB Integration | Two `REQUESTED` refunds (`r1` with 2-item order, `r2`). Admin approves `r1` with `restockItems: true` and rejects `r2` with note. | `r1` → `200 OK` (`APPROVED`, `stockRestored: true`), product stocks increment & `ADJUSTMENT` movements logged; `r2` → `200 OK` (`REJECTED`), stock unchanged. | `tests/f10-refund-return.test.ts` |
| `STS-F10-04` | `AC-F10-04` / `BR-07`, `NFR-02` | Concurrency / DB Integration | Single `REQUESTED` refund on 1-item order (`qty 3`, `stock 5`). Fire two concurrent `APPROVE` (`restockItems: true`) calls via `Promise.all`. | Exactly one `200 OK` and one `409 REFUND_ALREADY_RESOLVED`; final stock is `8` (restored once, never `11`). | `tests/f10-refund-return.test.ts` |
| `STS-F10-05` | `AC-F10-05` / `NFR-02` | DB Integration (Rollback) | Install test DB trigger failing `inventory_movements` insert; Admin approves refund with `restockItems: true`. | `500 INTERNAL_ERROR`; `RefundRequest.status` remains `REQUESTED` and `Product.stockQuantity` unchanged. | `tests/f10-refund-return.test.ts` |
| `STS-F10-06` | `AC-F10-06` / `NFR-01` | Security / RBAC | Seed Customer A (`PAID` order + refund), Customer B, Admin. Call customer & admin refund endpoints across invalid roles/owners. | Guest → `401`; Customer B on Customer A order → `403 FORBIDDEN_RESOURCE`; Admin on `POST /orders/:id/refunds` & Customer on `/admin/refunds` → `403 FORBIDDEN_ROLE`. | `tests/f10-refund-return.test.ts` |

---

### 1.3 Feature Contract: `F-11` — Admin Sales Analytics Dashboard & Production Hardening *(Planned — Remaining Sprint 3 Scope)*

- **Feature ID & Name:** `F-11` — Admin Sales Analytics Dashboard & Production Hardening
- **Linked Requirements:** `FR-09` (Admin sales/order KPI summary, order status breakdown, top-selling menu items, and refund/cancellation rate visibility), `NFR-01` (`ADMIN`-only access), `NFR-03` (Aggregated DB queries without N+1 scans)
- **Primary Actor:** `ADMIN`
- **Current Lifecycle Status:** **Planned** *(contract defined for Deliverable 2; scheduled for implementation before 13 Dec 2026)*
- **SDS, UI/API/Data Definitions:**
  - **API Endpoint:** `GET /api/v1/admin/analytics/summary?from=<ISO>&to=<ISO>` (`ADMIN` only) → returns `{ totalRevenue, totalOrders, ordersByStatus, refundSummary: { requested, approved, rejected, refundedAmount }, topProducts: [{ productId, name, unitsSold, revenue }] }` computed via Prisma `groupBy`/`aggregate` queries.
  - **UI Layer:** Add `/admin/analytics` (`client/app/admin/analytics/page.tsx`) with date-range filter, KPI summary cards, order status distribution table, and top-selling items list.
  - **Data Layer:** **No schema migration required (N/A)** — reads aggregated metrics from existing `orders`, `order_items`, `payments`, and `refund_requests` tables.
- **Validation, Errors & Permissions:** Invalid ISO date range or `from > to` → `400 VALIDATION_ERROR`; Guest → `401 UNAUTHORIZED`; `CUSTOMER` → `403 FORBIDDEN_ROLE`.
- **Numbered Acceptance Criteria (AC — `F-11`):**
  1. **AC-F11-01 (Accurate Aggregated KPIs):** `GET /api/v1/admin/analytics/summary` computes exact revenue (paid/shipped/completed orders excluding cancelled), status counts, top products, and refund totals directly from PostgreSQL.
  2. **AC-F11-02 (Date Range Filtering & Validation):** Optional `from`/`to` parameters filter metrics accurately; malformed timestamps or `from > to` return `400 VALIDATION_ERROR`.
  3. **AC-F11-03 (Admin-Only Security):** Unauthenticated calls return `401 UNAUTHORIZED`; `CUSTOMER` calls return `403 FORBIDDEN_ROLE`.
- **System Test Specification (STS — `F-11` — Planned):**

| STS ID | Linked AC / Req | Test Level | Preconditions & Input | Expected Outcome | Target Test File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `STS-F11-01` | `AC-F11-01` / `FR-09`, `NFR-03` | API + DB Integration | Seed orders across `PENDING`, `PAID`, `COMPLETED`, `CANCELLED` + approved refund. Call `GET /api/v1/admin/analytics/summary`. | `200 OK`; revenue excludes `CANCELLED`, status breakdown & top-selling product quantities match DB exactly. | `tests/f11-admin-analytics.test.ts` *(Planned)* |
| `STS-F11-02` | `AC-F11-02` / `FR-09` | API Integration (Boundary/Negative) | Seed orders across two dates; query with valid `from`/`to`, invalid date string, and `from > to`. | Valid range filters accurately (`200 OK`); invalid dates return `400 VALIDATION_ERROR`. | `tests/f11-admin-analytics.test.ts` *(Planned)* |
| `STS-F11-03` | `AC-F11-03` / `NFR-01` | Security / RBAC | Call `/api/v1/admin/analytics/summary` as Guest and as Customer. | Guest → `401 UNAUTHORIZED`; Customer → `403 FORBIDDEN_ROLE`. | `tests/f11-admin-analytics.test.ts` *(Planned)* |

---

### 1.4 Sprint 3 Definition of Done (DoD)

A Sprint 3 feature (`F-06`, `F-10`, `F-11`) is marked **Done / Accepted** only when:
1. Pre-implementation contract (SDS, UI/API/Data, AC, STS) is versioned in Git prior to test and implementation commits.
2. TDD RED → GREEN evidence exists on the feature branch with 100% passing PostgreSQL integration tests (`0 failed`, `0 skipped`).
3. Additive Prisma migrations (`prisma migrate deploy`) apply cleanly with zero regressions across Sprint 1 (`f01`–`f05`), Lab 6 (`vitest.lab6.config.ts`), Lab 7 (`CR #25`), and Sprint 2 (`f07`–`f09`).
4. `npm run typecheck`, `npm --prefix client run build`, and unified `docker build` pass inside CI (`test-and-docker`).
5. Substantive cross-member PR review (`@supxrpoxm` ↔ `@helloiamyok`) is approved before merging into `main`, followed by live Cloud Run deployment and post-deployment verification.

---

## 2. Implemented Sprint 3 Progress & Test Evidence (Working Slices: `F-06` & `F-10`)

> **Two meaningful Sprint 3 domain workflows implemented end-to-end (DB migration → transactional service → RBAC-guarded REST API → interactive Next.js UI → real PostgreSQL TDD tests)** on branch `feat/s3-inventory-and-refunds` (exceeding the minimum 1-workflow checkpoint requirement).

### 2.1 Implemented Sprint 3 Summary & Version Traceability

| Feature | Lifecycle Status | Pre-Impl Contract Commit | TDD RED Commit | TDD GREEN Commit | Additive SQL Migration | Executed Tests |
| :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **`F-06`** Advanced Inventory & Supplier Mgmt (`EX-02`) | **Implemented, Tested & Deployed** (`main` `201d14c`, Cloud Run `food-ordering-00027-xpn`) | `bfbfd17` (`bfbfd1772aada34732adfa39b9016ae7c0aceca1`) | `f032830` (`f032830c4d1ef785a5e6c581d5ef8c474b35a79e`) — `6/6` RED (`404`) | `095ca3c` + review fix `713aca9` → merged PR #33 `201d14c` | `20261203010000_add_suppliers_and_inventory_movements` | `tests/f06-inventory-supplier.test.ts` (**6/6 PASS**) |
| **`F-10`** Post-Payment Refund & Return Workflow (`EX-03`) | **Implemented, Tested & Deployed** (`main` `201d14c`, Cloud Run `food-ordering-00027-xpn`) | `bfbfd17` (`bfbfd1772aada34732adfa39b9016ae7c0aceca1`) | `e604240` (`e604240bd17a859f1398c5fe41435a0f77beb4e2`) — `6/6` RED (`404`) | `39fd15b` → merged PR #33 `201d14c` | `20261203020000_add_refund_requests` | `tests/f10-refund-return.test.ts` (**6/6 PASS**) |
| **`F-11`** Admin Sales Analytics Dashboard | **Planned** *(Not yet implemented/executed)* | `bfbfd17` | N/A *(Planned)* | N/A *(Planned)* | N/A (read-only aggregate queries) | `tests/f11-admin-analytics.test.ts` *(Planned)* |

- **Branch & Code Files Changed:** Branch `feat/s3-inventory-and-refunds`
  - **Backend & Migrations:** `server/prisma/schema.prisma`, `server/prisma/migrations/20261203010000_add_suppliers_and_inventory_movements/migration.sql`, `server/prisma/migrations/20261203020000_add_refund_requests/migration.sql`, `server/src/services/inventoryService.ts`, `server/src/routes/adminInventoryRoutes.ts`, `server/src/services/refundService.ts`, `server/src/routes/adminRefundRoutes.ts`, `server/src/routes/orderRoutes.ts`, `server/src/app.ts`
  - **Frontend UI:** `client/app/api.ts`, `client/app/auth-header.tsx`, `client/app/admin/inventory/page.tsx`, `client/app/admin/refunds/page.tsx`, `client/app/orders/[id]/page.tsx`, `client/app/orders/order-confirmation-summary.tsx`
  - **Automated Tests:** `tests/f06-inventory-supplier.test.ts`, `tests/f10-refund-return.test.ts`, `tests/support/db.ts`

### 2.2 TDD RED → GREEN Execution Logs (`EVID-C-01`)

#### `F-06` TDD RED (`f032830`) — `npx vitest run tests/f06-inventory-supplier.test.ts`
```text
RUN  v3.2.7 C:/Users/User/food/cpe334-food-ordering

 ❯ tests/f06-inventory-supplier.test.ts (6 tests | 6 failed) 2605ms
   × STS-F06-01 creates and lists suppliers while rejecting duplicates and invalid inputs -> expected 404 to be 201
   × STS-F06-02 atomically restocks an out-of-stock product, records audit ledger, and enables customer ordering -> expected 404 to be 201
   × STS-F06-03 rejects invalid quantities and unknown product or supplier IDs without DB mutations -> expected 404 to be 400
   × STS-F06-04 returns active low-stock products sorted ascending and rejects invalid thresholds -> expected 404 to be 200
   × STS-F06-05 rolls back stock on ledger failure and preserves exact totals under concurrent restocks -> expected 404 to be 201
   × STS-F06-06 enforces 401 for unauthenticated/invalid tokens and 403 FORBIDDEN_ROLE for Customers -> expected 404 to be 401

Test Files  1 failed (1) | Tests  6 failed (6) | Duration  18.04s
```

#### `F-10` TDD RED (`e604240`) — `npx vitest run tests/f10-refund-return.test.ts`
```text
RUN  v3.2.7 C:/Users/User/food/cpe334-food-ordering

 ❯ tests/f10-refund-return.test.ts (6 tests | 6 failed) 3501ms
   × STS-F10-01 lets owning Customer submit a refund request on a PAID order -> expected 404 to be 201
   × STS-F10-02 rejects ineligible order statuses, client-supplied amounts, invalid reasons -> expected 404 to be 400
   × STS-F10-03 allows Admin to approve with atomic restock + audit movement or reject -> expected 404 to be 201
   × STS-F10-04 prevents double-approval and duplicate stock restoration on concurrent Admin resolutions -> expected 404 to be 201
   × STS-F10-05 rolls back RefundRequest approval and stock increment when inventory ledger write fails -> expected 404 to be 201
   × STS-F10-06 enforces 401 UNAUTHORIZED, 403 FORBIDDEN_ROLE, and 403 FORBIDDEN_RESOURCE -> expected 404 to be 401

Test Files  1 failed (1) | Tests  6 failed (6) | Duration  13.45s
```

#### Integrated Sprint 1 + Sprint 2 + Sprint 3 TDD GREEN (`39fd15b`) — `npx vitest run` & `server/vitest.lab6.config.ts`
```text
RUN  v3.2.7 C:/Users/User/food/cpe334-food-ordering

 ✓ tests/f01-product-catalog.test.ts (9 tests) 1055ms
 ✓ tests/f02-order-placement.test.ts (37 tests) 10616ms
 ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 4832ms
 ✓ tests/f04-admin-order-status.test.ts (19 tests) 6910ms
 ✓ tests/f05-auth-rbac.test.ts (19 tests) 9245ms
 ✓ tests/f06-inventory-supplier.test.ts (6 tests) 3104ms
 ✓ tests/f07-cart-management.test.ts (8 tests) 5605ms
 ✓ tests/f08-advanced-search-filter.test.ts (6 tests) 1375ms
 ✓ tests/f09-mock-payment.test.ts (8 tests) 6577ms
 ✓ tests/f10-refund-return.test.ts (6 tests) 4290ms

Test Files  10 passed (10)
     Tests  133 passed (133)
  Duration  73.40s

Lab 6 focused regressions (`npx vitest run --config server/vitest.lab6.config.ts`):
 ✓ server/tests/lab6-regressions.test.tsx (5 tests) 105ms
Combined Automated Tests: 11/11 files, 138/138 passed (0 failed, 0 skipped)
```

### 2.3 Sprint 3 Peer Review Chain ([PR #33](https://github.com/supxrpoxm/cpe334-food-ordering/pull/33)) (`EVID-C-PR-33`)

| Stage | Artifact / Link | Author / Reviewer | Date & Commit SHA | Substantive Summary |
| :--- | :--- | :--- | :--- | :--- |
| **1. Pre-Impl Contract** | `feat/s3-inventory-and-refunds` | Rattananan (`@helloiamyok`) | 2026-12-03 · `bfbfd17` | Committed complete contracts, AC, and STS for `F-06`, `F-10`, and `F-11` prior to test/feature code. |
| **2. TDD RED → GREEN** | `feat/s3-inventory-and-refunds` | Rattananan (`@helloiamyok`) | 2026-12-03 · `f032830`→`095ca3c` (`F-06`); `e604240`→`39fd15b` (`F-10`) | Both Sprint 3 features failed RED (`6/6` each) then passed GREEN (`133/133` + `5/5` Lab 6 = `138/138`). |
| **3. Substantive Peer Review (Change Requested)** | [Review #6163348903](https://github.com/supxrpoxm/cpe334-food-ordering/pull/33#pullrequestreview-6163348903) (`COMMENTED`) | Panuwat (`@supxrpoxm`) | 2026-12-03 10:44:09 ICT | Flagged case-sensitive unique index on `suppliers.name` (`Acme` vs `acme`) and concurrent race condition in service pre-check; requested DB-enforced case-insensitive unique constraint + concurrent duplicate test before merge. |
| **4. Review Fix & Re-Test** | `fix(f06)` commit `713aca9` | Rattananan (`@helloiamyok`) | 2026-12-03 12:04 ICT · `713aca9` | Added `normalized_name` unique index (`suppliers_normalized_name_key`) + `LOWER(BTRIM(name))` expression unique index, removed racy pre-check, added concurrent `Promise.all` `"Acme Kitchen Supply"` vs `"acme kitchen supply"` test in `STS-F06-01`; `CI & Docker Build` Run #21 (`47039945829`) passed. |
| **5. Final Approval & Merge** | [Review #6164069937](https://github.com/supxrpoxm/cpe334-food-ordering/pull/33#pullrequestreview-6164069937) (`APPROVED`) → Merged | Panuwat (`@supxrpoxm`) | 2026-12-03 12:14:51 ICT · `201d14c973eeb98f946e91f2f33b4d71a9ac36c0` | Verified green CI, DB-level case-insensitive uniqueness, both Admin Inventory & Refund pages, `138/138` tests, and honest `F-11` Planned status; merged PR #33 into `main` triggering `Deploy demo` Run #29 (`47041172550`) -> Cloud Run `food-ordering-00027-xpn`. |

![PR #33 Substantive Review, Fix & Merge Chain](images/partC_pr33_review.png)

*Figure C.1 (`EVID-C-PR-33`) — PR #33 substantive review lifecycle showing `@supxrpoxm` identifying the case-insensitive supplier uniqueness race, `@helloiamyok` resolving it in commit `713aca9` with green CI, and `@supxrpoxm` approving and merging into `main` (`201d14c`).*

### 2.4 Live Cloud Run Sprint 3 Program Demonstrations (`EVID-C-02` & `EVID-C-03`)

#### Demo C.1 — `F-06` Atomic Stock Replenishment & Live Low-Stock Alert Update (`EVID-C-02`)
- **Feature & AC IDs:** `F-06` (`AC-F06-02`, `AC-F06-04`, `BR-06`, `NFR-02`)
- **User Role & Live URL:** `ADMIN` (`admin@example.com`) on `https://food-ordering-905668196750.asia-southeast1.run.app/admin/inventory` (Cloud Run revision `food-ordering-00027-xpn`, commit `201d14c`)
- **Starting Conditions:** Low-stock alert panel (`threshold <= 5`) displays 3 items from Cloud SQL: *Crispy Tofu Rice Bowl* (`0`), *Vegetable Noodle Soup* (`0`), and *Basil Pork Rice* (`3 remaining`).
- **Action & Expected vs. Actual Result:** Admin selects *Basil Pork Rice (Current stock: 3)*, enters quantity `5`, and clicks **Record restock** (`POST /api/v1/admin/inventory/restock`). **Actual (PASS):** Green confirmation banner renders `Restocked Basil Pork Rice: +5 (3 → 8 in stock).`, *Basil Pork Rice* immediately clears from the Low-stock alerts panel (`<= 5`), and the live product dropdown updates to `Basil Pork Rice (Current stock: 8)` persisted in Cloud SQL. Unauthenticated calls to `/api/v1/admin/suppliers` and `/api/v1/admin/inventory/low-stock` on `food-ordering-00027-xpn` return `HTTP 401 {"success":false,"error":{"code":"UNAUTHORIZED"}}`.

![F-06 Before Atomic Restock on Live Cloud Run](images/partC_s3_f06_before_restock.jpg)

![F-06 After Atomic Restock on Live Cloud Run](images/partC_s3_f06_after_restock.jpg)

*Figures C.2a & C.2b (`EVID-C-02`) — Live Cloud Run `F-06` verification on `/admin/inventory` (`food-ordering-00027-xpn`): Top: Before restock showing `Basil Pork Rice (3 remaining)` inside Low-stock alerts (`≤ 5`). Bottom: Immediately after atomic restock (`+5`), green notice confirms `Restocked Basil Pork Rice: +5 (3 → 8 in stock)`, item clears from low-stock alerts, and live stock updates to `8`.*

#### Demo C.2 — `F-10` Customer Post-Payment Refund Submission & Admin Review Queue (`EVID-C-03`)
- **Feature & AC IDs:** `F-10` (`AC-F10-01`, `AC-F10-03`, `BR-07`, `NFR-01`) + Cross-Feature `F-09` (`MOCK_PROMPTPAY` settlement)
- **User Roles & Live URLs:** `CUSTOMER` (`customer@example.com`) on `/orders/7486f1b3-18bc-40dc-9293-7b721c213399` → `ADMIN` (`admin@example.com`) on `/admin/refunds` (Cloud Run revision `food-ordering-00027-xpn`)
- **Action & Expected vs. Actual Result:** Customer completes mock payment (`MOCK-PAY-5E2F15F2294C`, `MOCK_PROMPTPAY`, `฿158.00`, `SUCCEEDED`), transitioning order `7486F1B3` to `PAID`, then submits a refund request via **Request Refund / Return** (`POST /api/orders/7486f1b3-.../refunds`). Admin opens `/admin/refunds` (`GET /api/v1/admin/refunds`). **Actual (PASS):** Order `7486F1B3 · PAID · Demo Customer (customer@example.com)` (`฿158.00`, `Requested 12/3/2026, 12:33:51 PM`, badge `REQUESTED`) persists in Cloud SQL and renders in Admin's review queue with resolution note field, *"Atomically restore order items to inventory stock upon approval"* toggle, and **Approve refund** / **Reject refund** controls.

![F-10 Customer Paid Order & Refund Request Form on Live Cloud Run](images/partC_s3_f10_customer_refund.png)

![F-10 Admin Refund & Return Management Queue on Live Cloud Run](images/partC_s3_f10_admin_refunds.png)

*Figures C.3a & C.3b (`EVID-C-03`) — Live Cloud Run `F-10` verification (`food-ordering-00027-xpn`): Top: Customer view on `/orders/7486f1b3-18bc-40dc-9293-7b721c213399` after approved `MOCK-PAY-5E2F15F2294C` (`฿158.00`, `PAID`) displaying server-enforced refund submission form. Bottom: Admin view on `/admin/refunds` displaying persisted refund request `7486F1B3` (`REQUESTED`, `฿158.00`) with atomic restock option and Approve/Reject actions.*

---

## 3. Sprint 3 Revision Log

| Rev ID | Date | Affected Feature / Doc | Change Description | Rationale & Approval |
| :--- | :---: | :--- | :--- | :--- |
| `S3-REV-01` | 2026-11-30 | `EX-03` / `docs/traceability.md` | Clarified boundary between Lab 7 CR #25 (pre-payment order cancellation & stock restoration) and Sprint 3 `EX-03` (post-payment refund/return workflow). | Prevented scope ambiguity during Lab 7 maintenance (`e9ccf02` / PR #26). |
| `S3-REV-02` | 2026-12-03 | `F-06`, `F-10`, `F-11` / `docs/deliverable-2/03_part_c_sprint3.md` | Formalized Sprint 3 Feature IDs (`F-06` = `EX-02`, `F-10` = `EX-03`, `F-11` = Analytics & Hardening) and prioritized implementing **both** core domain workflows (`F-06` & `F-10`) for Deliverable 2 while keeping `F-11` bounded for post-exam completion before 13 Dec. | Maximizes domain completeness before the 1–11 Dec final exam period so only bounded analytics, UAT re-tests, and final video remain for 12–13 Dec. |
| `S3-REV-03` | 2026-12-03 | `F-06` (`suppliers` schema, migration & `inventoryService.ts`) | Replaced service-level pre-check + case-sensitive unique index with DB-enforced case-insensitive uniqueness (`normalized_name` unique index + `LOWER(BTRIM(name))` expression unique index) and added concurrent case-insensitive race test (`"Acme"` vs `"acme"`) in `STS-F06-01`. | Addressed substantive PR review comment by Panuwat Boonsak (`@supxrpoxm`) eliminating concurrent case-insensitive duplicate-supplier race condition before merge. |

---

## 4. Remaining Work Plan Table (Through Dec 13, 2026 — Planned Around Dec 1–11 Final Exams)

| Feature / Defect ID | Current Status (achieved AC & tested commit) | Remaining Action | Owner & Target Date (before Dec 13) |
| :--- | :--- | :--- | :--- |
| `F-06` (`EX-02` Advanced Inventory & Supplier Mgmt) | **Implemented, Tested & Deployed** (`AC-F06-01`–`06` passing `6/6` on `095ca3c` / `713aca9` / `201d14c`, Cloud Run `food-ordering-00027-xpn`) | Complete optional supplier edit/deactivation & negative stock shrinkage adjustment polish; run final UAT check. | Rattananan Siriponvat (`67070501038`) — Target: `2026-12-08` |
| `F-10` (`EX-03` Refund & Return Workflow) | **Implemented, Tested & Deployed** (`AC-F10-01`–`06` passing `6/6` on `39fd15b` / `201d14c`, Cloud Run `food-ordering-00027-xpn`) | Run final partner/team UAT re-test of full Customer → Admin refund approval & restock audit flow. | Rattananan Siriponvat (`67070501038`) — Target: `2026-12-09` |
| `F-11` (Admin Sales Analytics Dashboard) | **Planned** — Contract (`AC-F11-01`–`03`, `STS-F11-01`–`03`) finalized in Deliverable 2; not yet implemented or tested | Implement `GET /api/v1/admin/analytics/summary`, `/admin/analytics` UI, and `tests/f11-admin-analytics.test.ts` (TDD RED → GREEN) + PR review. | Panuwat Boonsak (`67070501034`) — Target: `2026-12-10` |
| `OBS-L6-01` (`/order` signed-in helper text) | **Resolved in Sprint 2** (`F-07` commit `16d7e21` / PR #30 `7f4962b`, `v2.0.0-sprint2`) | Closed — re-verify no regression on final candidate. | Verified by Both (`67070501034`, `67070501038`) |
| `OBS-L6-02` (`/products` interim `"Release 2"` banner) | **Resolved in Sprint 2** (`F-08` commit `62d32c0` / PR #31 `b6bbeb0`, `v2.0.0-sprint2`) | Closed — re-verify no regression on final candidate. | Verified by Both (`67070501034`, `67070501038`) |
| Final Release Hardening, UAT Re-test, Demo Video & `v3.0.0-final` | Pending `F-11` completion (scheduled right after Dec 1–11 exams) | Run full regression + security audit (`f01`–`f11` + Lab 6), deploy `v3.0.0-final` to GCP Cloud Run, run live `smoke_test.py` + UAT re-test, record final product demo video, and submit Deliverable 3. | Both (`67070501034` & `67070501038`) — Target: `2026-12-12` (before `2026-12-13`) |
