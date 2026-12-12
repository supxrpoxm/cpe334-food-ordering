# Feature Contract: F-06 Advanced Inventory & Supplier Management (`EX-02`)

> **Sprint:** Sprint 3 (Final Release Baseline)  
> **Requirement Mapping:** `FR-07`, `BR-06`, `NFR-01`, `NFR-02`  
> **Primary Actor:** `ADMIN`  
> **Additive Migration:** `server/prisma/migrations/20261203010000_add_suppliers_and_inventory_movements/migration.sql`

---

## 1. Purpose & Domain Rules
Replace Sprint 1 Exclusion `EX-02` by enabling administrators to register/list suppliers, monitor low-stock active menu items, record atomic stock replenishments under PostgreSQL row locks, and inspect the immutable `inventory_movements` audit ledger.

### Business & Security Rules
- **Case-Insensitive Database-Level Supplier Uniqueness (`BR-06` — Strengthened in PR #33 Review `713aca9`):** Supplier names are trimmed (`2..120` chars) and normalized (`normalizedName = name.trim().toLowerCase()`). PostgreSQL enforces uniqueness atomically at the DB layer via BOTH a unique index on `suppliers.normalized_name` AND a functional unique index `CREATE UNIQUE INDEX "suppliers_name_lower_key" ON "suppliers"(LOWER(BTRIM("name")));` — eliminating case-variant (`"Acme"` vs `"acme"`) and concurrent pre-check race conditions (`409 DUPLICATE_SUPPLIER` on Prisma `P2002`).
- **Atomic Row-Locked Restock (`BR-06`, `NFR-02`):** `restockProductInventory` executes inside `prisma.$transaction`, acquires `SELECT id, stock_quantity FROM products WHERE id = $1 FOR UPDATE`, increments `Product.stockQuantity` (positive integer `1..100000`), and appends an immutable `InventoryMovement` (`type: RESTOCK`, `quantityDelta`, `previousStock`, `newStock`, `supplierId`, `reason`, `performedById`). Failure in ledger persistence rolls back stock increments completely.
- **RBAC (`NFR-01`):** Protected by `authenticate` + `authorize(Role.ADMIN)`. Guest returns `401 UNAUTHORIZED`; `CUSTOMER` returns `403 FORBIDDEN_ROLE`.

---

## 2. UI, API & Data Specification

- **UI Layer (`client/app/admin/inventory/page.tsx` & `client/app/auth-header.tsx`):**
  - Renders `Inventory` link in Header exclusively for `Role.ADMIN`.
  - Displays **Low-stock alerts** (with adjustable `Threshold`, default `5`), **Atomic stock restock** form (product, optional supplier, quantity, batch note), **Register supplier** form & list (`restockCount`), and **Inventory Movement Audit Ledger** table.
- **API Endpoints (`/api/v1/admin/suppliers`, `/api/v1/admin/inventory/*`):**
  - `GET /api/v1/admin/suppliers` (`ADMIN`) -> `200 OK`
  - `POST /api/v1/admin/suppliers` (`ADMIN`) -> `201 Created` / `400 VALIDATION_ERROR` / `409 DUPLICATE_SUPPLIER`
  - `GET /api/v1/admin/inventory/low-stock?threshold=5` (`ADMIN`) -> `200 OK` / `400 VALIDATION_ERROR`
  - `POST /api/v1/admin/inventory/restock` (`ADMIN`) -> `201 Created` / `400 VALIDATION_ERROR` / `404 PRODUCT_NOT_FOUND` / `404 SUPPLIER_NOT_FOUND`
  - `GET /api/v1/admin/inventory/movements?productId=&supplierId=` (`ADMIN`) -> `200 OK`
- **Data Model (`server/prisma/schema.prisma`):**
  - Enum `InventoryMovementType` (`RESTOCK`, `ADJUSTMENT`)
  - Table `suppliers` (`Supplier`): `id`, `name`, `normalized_name` (`@unique`), functional DB index `suppliers_name_lower_key`, `contact_email`, `contact_phone`, `is_active`, `created_at`, `updated_at`.
  - Table `inventory_movements` (`InventoryMovement`): `id`, `product_id`, `supplier_id` (nullable), `type`, `quantity_delta`, `previous_stock`, `new_stock`, `reason`, `performed_by_id`, `created_at`.

---

## 3. Acceptance Criteria (AC) & System Test Specification (`tests/f06-inventory-supplier.test.ts`)

| AC ID | Acceptance Criterion | STS ID | Automated Verification & Status |
| :--- | :--- | :--- | :--- |
| `AC-F06-01` | Create & list suppliers with `restockCount`; reject blank/invalid email (`400`) and concurrent/case-variant duplicates (`409 DUPLICATE_SUPPLIER`) | `STS-F06-01` | **PASS** (includes concurrent `Promise.all` `"Acme Kitchen Supply"` vs `"acme kitchen supply"`) |
| `AC-F06-02` | Atomic restock increments `Product.stockQuantity`, records `InventoryMovement` audit entry, and enables customer checkout of previously out-of-stock item | `STS-F06-02` | **PASS** |
| `AC-F06-03` | Reject invalid quantities (`0`, `-3`, `1.5`) and unknown `productId`/`supplierId` without DB writes | `STS-F06-03` | **PASS** |
| `AC-F06-04` | `/low-stock?threshold=N` returns active items `<= N` sorted ascending and rejects negative thresholds (`400`) | `STS-F06-04` | **PASS** |
| `AC-F06-05` | Roll back stock increment on ledger failure and preserve exact sum under concurrent restocks (`FOR UPDATE`) | `STS-F06-05` | **PASS** |
| `AC-F06-06` | Enforce `401 UNAUTHORIZED` (Guest/bad token) and `403 FORBIDDEN_ROLE` (`CUSTOMER`) across all endpoints | `STS-F06-06` | **PASS** |
