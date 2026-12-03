# Final Project Delivery — Part A (Final Working Product) & Consolidated Engineering Work Log

> **Team:** `TH-048 FoodOrderingTeam` — Panuwat Boonsak (`67070501034`, `@supxrpoxm`) & Rattananan Siriponvat (`67070501038`, `@helloiamyok`)  
> **Product:** Good Table — Cloud-Native Food Ordering & Inventory Management System  
> **Repository:** `https://github.com/supxrpoxm/cpe334-food-ordering`  
> **Live Cloud Run URL:** `https://food-ordering-905668196750.asia-southeast1.run.app`  
> **Branch / Release Candidate:** `feat/s3-f11-analytics` (`v3.0.0-final-rc` -> target immutable tag `v3.0.0-final` on `main` after PR merge & deploy)  
> **Purpose of This File:** Consolidates **(1) complete Part A: Final Working Product (35 pts)** evidence structure and **(2) the full chronological log of all code, tests, migrations, and peer-review fixes** so no information is lost when compiling the final self-contained PDF.

---

# PART A — Final Working Product (35 คะแนน)

## A.1 ตารางสรุปสถานะฟีเจอร์และข้อกำหนดทั้งหมด (Product Completion Table — Sprints 1–3 + Approved Changes)

| Feature ID | Feature Name & Scope | Req IDs | Sprint / Change | Final Status | Automated Verification (`tests/`) |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **F-01** | Product Catalog Browsing (Live Stock & Pricing) | `FR-01` | Sprint 1 | **PASS** | `tests/f01-product-catalog.test.ts` (9/9) |
| **F-02** | Customer Order Placement & Self-Cancellation (`CR #25`) | `FR-02`, `BR-01`, `BR-03` | Sprint 1 + Lab 7 (`CR #25`) | **PASS** | `tests/f02-order-placement.test.ts` (37/37) |
| **F-03** | Server-Side Stock Validation, Pricing & Atomic Restock Engine | `BR-01`, `BR-02`, `NFR-02` | Sprint 1 + Lab 7 (`CR #25`) | **PASS** | `tests/f03-stock-pricing-engine.test.ts` (15/15) |
| **F-04** | Admin Order Status Lifecycle Management & Audit History | `FR-03`, `BR-03`, `BR-01` | Sprint 1 + Lab 7 (`CR #25`) | **PASS** | `tests/f04-admin-order-status.test.ts` (19/19) |
| **F-05** | Backend Auth (`HttpOnly` JWT Cookie), RBAC & Data Isolation | `NFR-01` | Sprint 1 + Lab 6/7 | **PASS** | `tests/f05-auth-rbac.test.ts` (19/19) + `server/tests/lab6-regressions.test.tsx` (5/5) |
| **F-07** | Persistent Shopping Cart Management & Atomic Checkout | `FR-04`, `BR-04`, `NFR-01`, `NFR-02` | Sprint 2 | **PASS** | `tests/f07-cart-management.test.ts` (8/8) |
| **F-08** | Advanced Catalog Search, Multi-Category Filter & Parallel Queries | `FR-05`, `NFR-03` | Sprint 2 | **PASS** | `tests/f08-advanced-search-filter.test.ts` (6/6) |
| **F-09** | Mock Payment Gateway Integration (`EX-01`: Idempotency & Guard) | `FR-06`, `BR-05`, `NFR-01`, `NFR-02` | Sprint 2 (`EX-01`) | **PASS** | `tests/f09-mock-payment.test.ts` (8/8) |
| **F-06** | Advanced Inventory & Supplier Management (`EX-02`: Row-Locked Restock & Audit Ledger) | `FR-07`, `BR-06`, `NFR-01`, `NFR-02` | Sprint 3 (`EX-02`) | **PASS** | `tests/f06-inventory-supplier.test.ts` (6/6) |
| **F-10** | Post-Payment Refund & Return Workflow (`EX-03`: Optional Atomic Restock) | `FR-08`, `BR-07`, `NFR-01`, `NFR-02` | Sprint 3 (`EX-03`) | **PASS** | `tests/f10-refund-return.test.ts` (6/6) |
| **F-11** | Admin Sales Analytics Dashboard (Gross/Refund/Net Revenue, Status Breakdown, Top 10, Strict ISO-8601 Filter) | `FR-09`, `NFR-01`, `NFR-03` | Sprint 3 | **PASS** | `tests/f11-admin-analytics.test.ts` (3/3) |

> **Honest Scope Disclosure:** ไม่มีฟีเจอร์ใน Baseline ที่ `FAIL`, `SKIPPED`, หรือ `INCOMPLETE` (11/11 features = **PASS**, 141/141 automated tests = **PASS**, 0 failed, 0 skipped). ขอบเขตที่ตัดออกตาม SRS อย่างชัดเจน (Explicit Exclusions) ได้แก่ Real bank/card settlement (ใช้ `F-09` Mock Payment Gateway แทน), Public self-registration (ใช้ seeded synthetic accounts), และแยก role `STAFF` (`Decision-04`).

---

## A.2 การสาธิต Major Workflows ข้ามทั้ง 3 Sprints (End-to-End Journeys, Transitions, Calculations & Cross-Table Effects)

### Journey 1 — Customer Discovery -> Persistent Cart -> Atomic Checkout -> Mock Payment -> Post-Payment Refund -> Admin Approval & Analytics Impact (`F-01`, `F-08`, `F-07`, `F-03`, `F-09`, `F-10`, `F-11`)
1. **Search & Filter (`F-01`, `F-08`):** Guest/Customer เปิด `/products` ค้นหา/กรองหลายหมวดหมู่ (`GET /api/v1/products?q=...&categories=...&inStockOnly=true`) -> แสดงสินค้าพร้อมสต็อกจริงจากตาราง `products`
2. **Persistent Cart (`F-07`):** Customer (`customer@example.com`) เพิ่มสินค้าลงตะกร้า (`POST /api/cart/items`) -> บันทึกลง `cart_items`, คำนวณราคารวมฝั่ง Server
3. **Atomic Checkout (`F-07`, `F-02`, `F-03`):** Customer กด Checkout (`POST /api/cart/checkout`) -> ใน `prisma.$transaction` เดียวกัน: ล็อกแถว `products` (`FOR UPDATE`), ตรวจสอบสต็อก, สร้าง `orders` (`status: PENDING`, `totalAmount` จากราคา DB จริง), สร้าง `order_items` (ราคา Snapshot), ลด `products.stockQuantity`, และล้าง `cart_items`
4. **Mock Payment (`F-09`):** Customer ชำระเงินที่ `/orders/[id]` (`POST /api/orders/:id/pay` ด้วย `MOCK_PROMPTPAY` + `APPROVE` + `idempotencyKey`) -> บันทึก `payments` (`SUCCEEDED`, `providerRef`), เปลี่ยน `orders.status`: **`PENDING -> PAID`**, บันทึก `order_status_history`
5. **Refund Request & Admin Resolution (`F-10`, `F-06`):** Customer ส่งคำขอคืนเงิน (`POST /api/orders/:id/refunds`) -> สร้าง `refund_requests` (`REQUESTED`, ยอดเงินอ่านจาก `orders.totalAmount` เท่านั้น); Admin (`admin@example.com`) อนุมัติพร้อมติ๊กคืนสต็อก (`PATCH /api/v1/admin/refunds/:id` ด้วย `decision: APPROVE`, `restockItems: true`) -> เปลี่ยน `refund_requests.status`: **`REQUESTED -> APPROVED`** (`reviewedAt`, `reviewedById`), คืน `products.stockQuantity` แบบอะตอมิก, และบันทึก `inventory_movements` (`ADJUSTMENT`)
6. **Sales Analytics Verification (`F-11`):** Admin เปิด `/admin/analytics` (`GET /api/v1/admin/analytics/summary`) -> แสดง `totalRevenue` (รวมเฉพาะ `PAID`/`SHIPPED`/`COMPLETED`), หัก `refundSummary.refundedAmount` (รวม `APPROVED` refunds ตาม `reviewedAt`) ได้ **`netRevenue = totalRevenue - refundedAmount`** ด้วย `Prisma.Decimal` ที่แม่นยำ, แสดง `ordersByStatus` ครบ 8 สถานะ และอันดับ `topProducts`

### Journey 2 — Customer Self-Cancellation (`CR #25`) & Admin Inventory / Supplier Replenishment (`F-02`, `F-03`, `F-04`, `F-06`)
1. **Self-Cancellation & Atomic Restock (`CR #25`):** Customer สร้างออเดอร์ `PENDING` (สต็อกลด) -> กดยกเลิก (`PATCH /api/orders/:id/cancel`) -> `orders.status`: **`PENDING -> CANCELLED`**, บันทึก `order_status_history`, และคืน `products.stockQuantity` กลับเท่าเดิมแบบอะตอมิก (กัน Race/Double-Cancel ด้วย Conditional Update)
2. **Low-Stock Alert, Supplier Registration & Atomic Restock (`F-06`):** Admin เปิด `/admin/inventory` -> ดู Low-Stock Alerts (`GET /api/v1/admin/inventory/low-stock?threshold=5`), เพิ่ม Supplier (`POST /api/v1/admin/suppliers` ป้องกันชื่อซ้ำแบบ Case-Insensitive ระดับ DB), เติมสต็อกสินค้าหมด (`POST /api/v1/admin/inventory/restock`) -> ล็อก `products`, เพิ่ม `stockQuantity`, บันทึก `inventory_movements` (`RESTOCK`, `previousStock -> newStock`), และลูกค้าสามารถสั่งสินค้าชิ้นนั้นได้ทันที

---

## A.3 การจัดการข้อผิดพลาดและปฏิเสธตามกฎ (Rule Rejection & Boundary Cases)

| Case ID | Feature / Rule | Input / Invalid Action | Expected & Verified Backend Response | Automated Test |
| :--- | :--- | :--- | :--- | :--- |
| `RJ-01` | `F-03` / `BR-02` | Client ส่ง `price`/`unitPrice` ปลอมตอนสร้างออเดอร์หรือใส่ตะกร้า | `400 CLIENT_PRICE_NOT_ALLOWED` (ไม่มี DB write) | `STS-F02-04`, `STS-F07-03` |
| `RJ-02` | `F-03` / `BR-01` | สั่งซื้อเกินสต็อกคงเหลือ หรือ 2 คนแข่งกันซื้อชิ้นสุดท้าย | `409 INSUFFICIENT_STOCK` (ชนะได้แค่ 1 ราย, สต็อกไม่ติดลบ) | `STS-F03-01`, `STS-F03-04`, `STS-F02-11` |
| `RJ-03` | `F-04` / `BR-03` | Admin ข้ามสถานะผิดกฎ (`PENDING -> COMPLETED`) หรือยกเลิกหลัง `PAID`/`SHIPPED` | `400 INVALID_STATUS_TRANSITION` (ไม่คืนสต็อก, ไม่เขียน history) | `STS-F04-02`, `STS-F04-06` |
| `RJ-04` | `F-09` / `BR-05` | ส่ง `amount` ปลอมตอนจ่ายเงิน หรือจ่ายซ้ำออเดอร์ที่ `PAID` แล้ว | `400 CLIENT_AMOUNT_NOT_ALLOWED` / `409 PAYMENT_ALREADY_PROCESSED` | `STS-F09-02`, `STS-F09-04` |
| `RJ-05` | `F-06` / `BR-06` | เพิ่ม Supplier ชื่อซ้ำต่างตัวพิมพ์เล็ก/ใหญ่ (`Acme` vs `acme`) หรือยิงพร้อมกัน | `409 DUPLICATE_SUPPLIER` (บังคับด้วย DB unique index `suppliers_name_lower_key`) | `STS-F06-01` |
| `RJ-06` | `F-10` / `BR-07` | ขอคืนเงินออเดอร์ `PENDING`/`CANCELLED` หรือขอซ้ำ / อนุมัติซ้ำพร้อมกัน | `400 REFUND_NOT_ELIGIBLE` / `409 REFUND_ALREADY_EXISTS` / `409 REFUND_ALREADY_RESOLVED` | `STS-F10-02`, `STS-F10-04` |
| `RJ-07` | `F-11` / `FR-09` | ส่งวันที่ไม่ใช่ ISO-8601 (`2026/12/01`, `Dec 1 2026`), วันที่ไม่มีจริง (`2026-02-30T10:00:00.000Z`), หรือช่วงย้อนกลับ (`from > to`) | `400 VALIDATION_ERROR` | `STS-F11-02` |

---

## A.4 การเก็บข้อมูลถาวร (Persistence Proof)

- **Database Engine:** PostgreSQL 16 (Cloud SQL บน GCP Cloud Run และ Docker volume `postgres_data` ในเครื่อง) ผ่าน 11 ตาราง + 5 Additive Migrations
- **จุดพิสูจน์ Persistence สำหรับการแคปหลักฐานบนเวอร์ชัน `v3.0.0-final`:**
  1. สร้าง Cart Item (`cart_items`) -> Refresh หน้า `/cart` หรือ Logout แล้ว Login ใหม่ด้วย `customer@example.com` -> รายการในตะกร้าและราคารวมยังอยู่ครบ
  2. Checkout -> ชำระเงิน -> ส่งคำขอคืนเงิน -> Admin อนุมัติคืนเงินและเติมสต็อก -> Refresh `/orders/[id]`, `/admin/inventory`, `/admin/refunds`, `/admin/analytics` -> ข้อมูล `Order`, `Payment`, `RefundRequest`, `InventoryMovement`, และยอด `Analytics` ดึงจาก PostgreSQL ตรงตามเดิม 100%
  3. **Post-Redeploy Durability:** ข้อมูลที่สร้างไว้ก่อน Redeploy Cloud Run Revision ใหม่ยังดึงกลับมาแสดงได้ครบ (Cloud SQL แยกจาก stateless Cloud Run container)

---

## A.5 ระบบยืนยันตัวตนและสิทธิ์ระดับ Backend (Auth, Roles & Ownership — API Evidence Matrix)

ระบบบังคับสิทธิ์ที่ Express Middleware (`server/src/middleware/auth.ts`: `authenticate`, `authorize`) และ Ownership Check ใน Service Layer ทุก Protected Endpoint (รวม Endpoint ที่เพิ่มหลัง Sprint 1 ทั้งหมด) ไม่ได้พึ่งแค่การซ่อนปุ่มบน UI:

| Protected Endpoint (Sprint 1–3) | Unauthenticated (No/Invalid/Expired Cookie) | Forbidden Role (`CUSTOMER` vs `ADMIN`) | Cross-User Ownership (`customer-b` -> `customer`'s record) | Automated Test Proof |
| :--- | :---: | :---: | :---: | :--- |
| `GET /api/auth/me` | `401 UNAUTHORIZED` | Permitted (own profile) | Own JWT identity only | `STS-F05-08` |
| `GET/POST/PATCH/DELETE /api/cart/*` (`F-07`) | `401 UNAUTHORIZED` | `ADMIN` -> `403 FORBIDDEN_ROLE` | Forged `userId` -> `403 FORBIDDEN_RESOURCE`; isolated cart | `STS-F07-07` |
| `POST /api/orders`, `GET /api/orders/:id` (`F-02`) | `401 UNAUTHORIZED` | `ADMIN` cannot place (`403 FORBIDDEN_ROLE`) | `customer-b` reading `customer`'s order -> `403 FORBIDDEN_RESOURCE` | `STS-F05-06`, `STS-F05-12` |
| `PATCH /api/orders/:id/cancel` (`CR #25`) | `401 UNAUTHORIZED` | `ADMIN` -> `403 FORBIDDEN_ROLE` | `customer-b` cancelling `customer`'s order -> `403 FORBIDDEN_RESOURCE` | `STS-F02-18`, `STS-F05-13` |
| `POST /api/orders/:id/pay`, `GET .../payments` (`F-09`) | `401 UNAUTHORIZED` | `ADMIN` cannot pay (`403 FORBIDDEN_ROLE`) | `customer-b` paying/viewing `customer`'s order -> `403 FORBIDDEN_RESOURCE` | `STS-F09-07` |
| `POST/GET /api/orders/:id/refunds` (`F-10`) | `401 UNAUTHORIZED` | `ADMIN` cannot submit (`403 FORBIDDEN_ROLE`) | `customer-b` requesting/viewing `customer`'s refund -> `403 FORBIDDEN_RESOURCE` | `STS-F10-06` |
| `GET/PATCH /api/v1/admin/orders/*` (`F-04`) | `401 UNAUTHORIZED` | `CUSTOMER` -> `403 FORBIDDEN_ROLE` | N/A (Admin-only) | `STS-F04-01`, `STS-F04-08` |
| `GET/POST /api/v1/admin/suppliers`, `/inventory/*` (`F-06`) | `401 UNAUTHORIZED` | `CUSTOMER` -> `403 FORBIDDEN_ROLE` | N/A (Admin-only) | `STS-F06-06` |
| `GET/PATCH /api/v1/admin/refunds/*` (`F-10`) | `401 UNAUTHORIZED` | `CUSTOMER` -> `403 FORBIDDEN_ROLE` | N/A (Admin-only) | `STS-F10-06` |
| `GET /api/v1/admin/analytics/summary` (`F-11`) | `401 UNAUTHORIZED` | `CUSTOMER` -> `403 FORBIDDEN_ROLE` | N/A (Admin-only) | `STS-F11-03` |

---

## A.6 รูปแบบคำบรรยายใต้ภาพสำหรับใส่ใน Final PDF (PDF Caption Template Checklist)

ทุกภาพหน้าจอ / API Screen Dump ใน Part A ของ PDF ต้องระบุครบ 6 ช่อง:
- **Feature / AC ID:** เช่น `F-11 / AC-F11-01, AC-F11-02` หรือ `F-10 / AC-F10-06 (NFR-01)`
- **Role:** เช่น `ADMIN (admin@example.com)` / `CUSTOMER (customer@example.com)` / `Guest (Unauthenticated)`
- **Starting Conditions:** สถานะเริ่มต้นของข้อมูล/สต็อก/ออเดอร์ก่อนเริ่มทดสอบ
- **Steps:** ขั้นตอนที่กดหรือคำสั่ง API ที่ส่ง
- **Expected vs Actual Result:** ผลลัพธ์ที่คาดหวังเทียบกับผลลัพธ์จริงที่เห็นในภาพ/HTTP JSON
- **Tested Version:** `v3.0.0-final` (ระบุ Merge Commit SHA บน `main` + Cloud Run Revision หลัง Deploy)

---

# CONSOLIDATED WORK LOG — บันทึกงานที่ทำทั้งหมดไว้รวมทำ Final PDF

## 1. ประวัติ Release Tags & Milestones ที่ยืนยันแล้วใน Git
| Tag / Milestone | Target Commit | Date | Summary |
| :--- | :--- | :---: | :--- |
| `v1.0.0-sprint1` | `011fa42` | 2026-11-12 | Sprint 1 Core Vertical Slice (`F-01`–`F-05`) |
| Lab 5 CI/CD & Cloud Run | `c140c16` (PR #21) | 2026-11-19 | Unified multi-stage `Dockerfile`, `ci-docker.yml`, `deploy.yml`, WIF Cloud Run + Cloud SQL |
| Lab 6 UAT & Regression Fixes | `09c173b` | 2026-11-26 | Fixes `REG-23` (auth/order UX) & `REG-24` (idempotent seed hash/role refresh) |
| Lab 7 CR #25 | `f84d19a` (PR #26) | 2026-11-30 | Customer Self-Cancellation + Atomic Stock Restoration (`PENDING`..`READY -> CANCELLED`) |
| `v2.0.0-sprint2` | `d8bdcb9` (PRs #30, #31, #32) | 2026-12-03 | Sprint 2 Complete (`F-07` `7f4962b`, `F-08` `b6bbeb0`, `F-09` `644555f`) |
| `v2.1.0-d2-rc1` | `201d14c` (PR #33) | 2026-12-03 | Deliverable 2 RC (`F-06` + `F-10`; Cloud Run `food-ordering-00027-xpn`, Deploy Run `#29` `47041172550`) |
| `v3.0.0-final-rc` (`feat/s3-f11-analytics`) | `567a949` -> `43c7066` -> `132110b` -> *(review fix commit)* | 2026-12-03 | `F-11` Admin Sales Analytics Dashboard + Teammate Review Fixes + Updated `README.md`, `docker-compose.yml`, `.env.example`, and Final Baseline Specs |

## 2. รายการ Peer Code Reviews ที่พบและแก้ไขจริง (ใช้ใน Part B & Part D)
1. **PR #33 (`F-06` Supplier Uniqueness Race Condition — Review by `@supxrpoxm`):**
   - *Defect Found:* Unique index เดิมบน `suppliers.name` แยกตัวพิมพ์เล็ก/ใหญ่ (`Acme` vs `acme`) และการเช็กซ้ำใน Service มี Race Condition เมื่อส่งพร้อมกัน
   - *Fix (`713aca9`):* เพิ่ม `normalized_name` `@unique` + PostgreSQL functional unique index `LOWER(BTRIM("name"))` (`suppliers_name_lower_key`), แปลง Prisma `P2002` เป็น `409 DUPLICATE_SUPPLIER`, และเพิ่ม Concurrent `Promise.all` test ใน `STS-F06-01` -> Merged (`201d14c`).
2. **PR `feat/s3-f11-analytics` (`F-11` Strict ISO-8601 Parsing & `reviewedAt` Refund Attribution — Review by `@supxrpoxm`):**
   - *Defect 1 Found:* `parseOptionalIsoDate` ใช้ fallback `new Date(trimmed)` ซึ่ง JS ยอมรับสตริงที่ไม่ใช่ ISO-8601 (`2026/12/01`, `Dec 1 2026`) และ roll over วันที่ไม่มีจริง (`2026-02-30T10:00:00.000Z`)
   - *Defect 2 Found:* `refundRequest.groupBy` กรอง `APPROVED`/`REJECTED` ตาม `createdAt` แทน `reviewedAt` ทำให้คำขอคืนเงินที่ส่งเดือนก่อนแต่เพิ่งอนุมัติเดือนนี้ไม่สะท้อนช่วงเวลาอนุมัติจริง และควรทดสอบเคสมี `APPROVED` refund มากกว่า 1 รายการด้วย
   - *Fix Applied:* เพิ่ม Strict Regex `ISO_DATETIME_PATTERN` (บังคับ timezone `Z` หรือ `[+-]HH:MM`) + `isValidCalendarDate` + ตรวจช่วงเวลา/offset, แยก Query ใน `Promise.all` ให้ `REQUESTED` กรองด้วย `createdAt` ส่วน `APPROVED`/`REJECTED` กรองด้วย `reviewedAt`, อัปเดต [f-11-contract.md](sprints/sprint-3/f-11-contract.md) และขยาย `STS-F11-02` ทดสอบครบทุกเคส (รวม 2 `APPROVED` refunds = `89.00 + 45.00 = 134.00` ข้ามเดือน).

## 3. รายการไฟล์โค้ดและเอกสารที่เพิ่ม/แก้ไขในรอบ Final Delivery (`feat/s3-f11-analytics`)
- **Backend (`F-11`):** `server/src/services/analyticsService.ts`, `server/src/routes/adminAnalyticsRoutes.ts`, `server/src/app.ts`
- **Frontend (`F-11`):** `client/app/admin/analytics/page.tsx`, `client/app/api.ts`, `client/app/auth-header.tsx`
- **Automated Tests:** `tests/f11-admin-analytics.test.ts`
- **Setup & Docs:** `README.md`, `docker-compose.yml` (เพิ่ม `DEMO_USER_B_PASSWORD` + เปลี่ยนเป็น `prisma migrate deploy`), `server/.env.example`, `client/.env.example`, `docs/sprints/sprint-3/f-11-contract.md`, `docs/features.md`, `docs/srs.md`, `docs/system-sds.md`, `docs/traceability.md`, `docs/final-delivery-evidence-log.md`

## 4. ผลการรัน Build & Automated Test ล่าสุด (หลังแก้ Review Fixes แล้ว)
- `npm run typecheck`: **PASS** (0 errors)
- `npm --prefix server run build`: **PASS** (0 errors)
- `npx --prefix client tsc --noEmit`: **PASS** (0 errors)
- `npx vitest run` (PostgreSQL 16): **11/11 test files, 136/136 tests PASS** (0 failed, 0 skipped)
- `npx vitest run --config server/vitest.lab6.config.ts`: **1/1 test file, 5/5 tests PASS**
- **Total:** **141/141 PASS**

## 5. สิ่งที่ต้องเก็บเพิ่มหลัง Merge PR เข้า `main` (ก่อนปิดเล่ม PDF)
- [ ] Merge `feat/s3-f11-analytics` -> `main` (หลังเพื่อน Approve + CI `test-and-docker` เขียว)
- [ ] รอ `Deploy demo` Deploy ขึ้น Cloud Run + บันทึก Merge SHA, Cloud Run Revision ใหม่, Deploy Run URL, และผล `smoke_test.py`
- [ ] ติด Immutable Git Tag `v3.0.0-final` บน Merge Commit ของ `main`
- [ ] แคปภาพ UI + API หลักฐาน Part A (ตามรายการใน Section A.2–A.6) จากเว็บจริงบน Cloud Run (`v3.0.0-final`)
- [ ] ทำ Independent UAT Re-test + อัด Demo Video (<= 4 นาที ร่วมกัน 2 คน) + รวมทุกพาร์ทเป็น PDF ส่ง LEB2 ก่อน 13 ธ.ค. 2026
