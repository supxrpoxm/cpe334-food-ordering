# Final Project Delivery — Part A (Final Working Product) & Consolidated Engineering Work Log

> **Team:** `TH-048 FoodOrderingTeam` — Panuwat Boonsak (`67070501034`, `@supxrpoxm`) & Rattananan Siriponvat (`67070501038`, `@helloiamyok`)  
> **Product:** Good Table — Cloud-Native Food Ordering & Inventory Management System  
> **Repository:** `https://github.com/supxrpoxm/cpe334-food-ordering`  
> **Live Cloud Run URL:** `https://food-ordering-905668196750.asia-southeast1.run.app`  
> **Branch / Release Candidate:** `feat/s3-f11-analytics` (`v3.0.0-final-rc` -> target immutable tag `v3.0.0-final` on `main` after PR merge & deploy)  
> **Purpose of This File:** Consolidates **(1) Part A: Final Working Product (35 pts)**, **(2) Part B: Engineering Process and Team Evidence (15 pts)**, **(3) Part C: Final Requirements and Verification Traceability (20 pts)**, **(4) Part D: Final QA and Product Definition of Done (20 pts)**, and **(5) the full chronological log of all code, tests, migrations, and peer-review fixes** so no information is lost when compiling the final self-contained PDF.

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

# PART B — Engineering Process and Team Evidence (15 คะแนน)

## B.1 ห่วงโซ่กระบวนการพัฒนาตลอดทั้ง 3 Sprints (End-to-End Engineering Chain)

ทีม `TH-048 FoodOrderingTeam` รักษากระบวนการวิศวกรรมซอฟต์แวร์ต่อเนื่องครบทั้ง 3 Sprints (รวม 96+ commits บน Repository ภายใต้ Branch Protection Ruleset ของ `main`):

1. **Requirements & Pre-Implementation Contracts ก่อนเขียนโค้ด:**
   - Sprint 1: `docs/srs.md`, `docs/features.md`, `docs/system-sds.md`, `docs/sprints/plan.md`, `docs/sprints/sprint-1/f-01..05-contract.md` (PRs #1–#6, `1182b83`–`3bee2df`)
   - Lab 7 (`CR #25`): `docs/lab7-change-contract.md` (`e9ccf02`)
   - Sprint 2 (`F-07`–`F-09`): Pre-implementation contracts & STS (`cf68c8d` ผูก Issue `#27`, `#28`, `#29`)
   - Sprint 3 (`F-06`, `F-10`, `F-11`): Pre-implementation contracts & STS (`bfbfd17`, `docs/sprints/sprint-3/f-11-contract.md`)
2. **Issues & Bounded Feature/Fix Branches:** ทุกงานแตก branch แยกขอบเขตชัดเจน เช่น `feat/sprint1-implementation`, `refactor/2-cloud-ready`, `build/3-docker`, `ci/4-pr-checks`, `chore/food-ordering-cloud-resources`, `feat/lab7-order-cancellation`, `feat/f07-sprint2`, `feat/f08-sprint2`, `feat/f09-sprint2`, `feat/s3-inventory-and-refunds`, `feat/s3-f11-analytics`
3. **Meaningful Automated Tests (TDD Red → Green):** เขียน Integration Test บน PostgreSQL 16 จริงให้ล้มเหลว (**RED**) ก่อนเขียนโค้ด แล้วจึงเขียนโค้ดให้ผ่าน (**GREEN**) ทุกฟีเจอร์และทุกการแก้บั๊ก/CR จนถึง **141/141 PASS**
4. **Substantive Bidirectional Peer Code Reviews:** สลับกันเขียนและรีวิวโค้ดทั้ง 2 คน (เช่น `@helloiamyok` รีวิวและอนุมัติ PR `#26`, `#30`, `#31`, `#32` ของ `@supxrpoxm`; `@supxrpoxm` รีวิว PR `#33` และ PR `feat/s3-f11-analytics` ของ `@helloiamyok` และพบ Defect จริงที่นำไปสู่ commit แก้ไข `713aca9` และ `bd0a852`)
5. **Staging Integration, CI Gate & Protected `main` Releases:** ใช้ `staging` integration branch (`PR #9` `011fa42`, `PR #19` `bf2c67b`), บังคับ Required Check `test-and-docker` (`.github/workflows/ci-docker.yml`) ก่อน Merge เข้า `main`, ปล่อยอัตโนมัติขึ้น Cloud Run ผ่าน `.github/workflows/deploy.yml` (Keyless WIF) และติด Immutable Git Tags (`v1.0.0-sprint1`, `v2.0.0-sprint2`, `v2.1.0-d2-rc1`, เป้าหมาย `v3.0.0-final`)

---

## B.2 ตารางประวัติการพัฒนาและการปล่อยเวอร์ชัน (Release / History Table — Sprints 1–3)

| Release / Milestone | Date | Git Tag / Commit SHA | PR / Branch | Author / Reviewer | Key Scope & Verification Status |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **Baseline Specs (S1)** | 2026-11-07 – 11-10 | `1182b83` – `3bee2df` | PRs `#1`–`#6` (`docs/part-a..e`) | Both (`@supxrpoxm` & `@helloiamyok`) | SRS, System/Component SDS, 3-Sprint Plan, Feature Contracts `F-01`–`F-05` |
| **Sprint 1 Release** | 2026-11-12 | Tag `v1.0.0-sprint1` (`011fa42`) | PR `#8` → `staging` → PR `#9` | `@supxrpoxm` / `@helloiamyok` | Core Vertical Slice `F-01`–`F-05` (Auth/RBAC, Catalog, Atomic Order/Stock, Admin Status) |
| **Lab 5 Cloud & CI/CD** | 2026-11-13 – 11-19 | `b071970` → `bf2c67b` → `c140c16` | PRs `#10`, `#11`, `#14`, `#17`, `#18`, `#19` (`staging`), `#21` | `@helloiamyok` / `@supxrpoxm` | Unified Docker, `ci-docker.yml` (`test-and-docker`), `deploy.yml` (WIF), Cloud Run + Cloud SQL, migration `20261119000000_init` |
| **Lab 6 Partner UAT & Fixes** | 2026-11-27 – 11-29 | `ab3e0cc` → `09c173b` → `40b8632` | Issues `#23`, `#24` (`food-ordering-00013-7xn`) | `@supxrpoxm` / Partner `TH-040 Pun&Ice` | Fixed order redirect (`#23`), `GET /api/auth/me` & seed password upsert (`#24`); 5/5 Lab 6 regressions PASS |
| **Lab 7 Controlled CR #25** | 2026-11-29 – 11-30 | `f84d19a` (`v1.1-lab7-cr#25`) | Issue `#25` → PR `#26` (`feat/lab7-order-cancellation`) | `@supxrpoxm` / `@helloiamyok` | Customer self-cancel (`PENDING -> CANCELLED`) + Atomic stock restoration; `104/104` tests PASS; Cloud Run `food-ordering-00014-98t` |
| **Sprint 2 Release** | 2026-12-02 – 12-03 | Tag `v2.0.0-sprint2` (`d8bdcb9`) | Issues `#27`–`#29` → PRs `#30` (`7f4962b`), `#31` (`b6bbeb0`), `#32` (`644555f`) | `@supxrpoxm` / `@helloiamyok` | `F-07` Persistent Cart, `F-08` Search/Multi-Category Filter, `F-09` Mock Payment Gateway (`EX-01`); `126/126` tests PASS |
| **Deliverable 2 RC (S3 Part 1)** | 2026-12-03 | Tag `v2.1.0-d2-rc1` (`201d14c`) | PR `#33` (`feat/s3-inventory-and-refunds`) | `@helloiamyok` / `@supxrpoxm` | `F-06` Inventory/Suppliers (`EX-02` + case-insensitive DB fix `713aca9`) & `F-10` Refunds (`EX-03`); `138/138` tests PASS; Cloud Run `food-ordering-00027-xpn` (`Deploy demo` Run `#29`) |
| **Final Delivery RC (S3 Complete)** | 2026-12-03 | `bd0a852` → *Target Tag `v3.0.0-final` on `main`* | PR (`feat/s3-f11-analytics`) | `@helloiamyok` / `@supxrpoxm` | `F-11` Admin Sales Analytics Dashboard + strict ISO-8601 & `reviewedAt` review fixes + Final README/Specs; **141/141 tests PASS** |

---

## B.3 ตัวอย่าง Issue / PR Chain 2 ชุดจากคนละ Sprint (Selected Issue/PR Chains Across Different Sprints)

### Chain 1 (Sprint 2): `F-09` Mock Payment Gateway Integration (`EX-01`) — Issue `#29` → PR `#32` → `v2.0.0-sprint2`
- **Sprint / Feature:** Sprint 2 · `F-09` (`FR-06`, `BR-05`, `NFR-01`, `NFR-02`)
- **Branch:** `feat/f09-sprint2` (branched from `main` after PR `#31`)
- **Author / Reviewer:** Author: **Panuwat Boonsak (`@supxrpoxm`)** · Reviewer & Merger: **Rattananan Siriponvat (`@helloiamyok`)**
- **Chronological Chain (Real IDs & Dates):**
  1. **Issue & Pre-Implementation Contract (2026-12-02):** Created GitHub Issue [#29](https://github.com/supxrpoxm/cpe334-food-ordering/issues/29) and committed contract/AC/STS in `cf68c8d` (`docs/deliverable-2/02_part_b_sprint2.md` §1.3).
  2. **TDD RED (2026-12-03):** Commit `878648c` added `tests/f09-mock-payment.test.ts` (`STS-F09-01`–`08`); Vitest failed genuinely RED (`8 failed | 113 passed`), logged in `fe0d2b7`.
  3. **Implementation & TDD GREEN (2026-12-03):** Commit `c0c1ac2` added additive migration `20261203000000_add_payments`, `mockPaymentGateway.ts`, `paymentService.ts`, `/api/orders/:id/pay`, `/api/orders/:id/payments`, and `/orders/[id]` payment UI; all `121/121` integration + `5/5` Lab 6 tests and builds passed GREEN.
  4. **Substantive Peer Review (2026-12-03 00:21:40 ICT):** Review [#6155723588](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32#pullrequestreview-6155723588) by `@helloiamyok` (`APPROVED`) explicitly verified server-authoritative amount enforcement (`400 CLIENT_AMOUNT_NOT_ALLOWED`), idempotency replay safety (`(orderId, idempotencyKey)`), single-winner concurrency guard for double-pay & pay-vs-cancel races, DB-trigger rollback atomicity, and RBAC/ownership isolation (`401`/`403`).
  5. **Integration & Release (2026-12-03):** Required CI `test-and-docker` passed; merged into `main` at `644555f` (PR [#32](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32)), finalized and tagged **`v2.0.0-sprint2`** (`d8bdcb9`).

### Chain 2 (Sprint 3): `F-06` Inventory/Suppliers (`EX-02`) & `F-10` Refunds (`EX-03`) — PR `#33` → Review Defect Fix → `v2.1.0-d2-rc1`
- **Sprint / Feature:** Sprint 3 · `F-06` (`FR-07`, `BR-06`) & `F-10` (`FR-08`, `BR-07`, `NFR-01`, `NFR-02`)
- **Branch:** `feat/s3-inventory-and-refunds`
- **Author / Reviewer:** Author: **Rattananan Siriponvat (`@helloiamyok`)** · Reviewer & Merger: **Panuwat Boonsak (`@supxrpoxm`)**
- **Chronological Chain (Real IDs & Dates):**
  1. **Pre-Implementation Contract (2026-12-03):** Commit `bfbfd17` defined `F-06`, `F-10`, and `F-11` contracts, AC, and STS before code implementation.
  2. **TDD RED → GREEN (2026-12-03):**
     - `F-06`: RED `f032830` (6/6 failed) → GREEN `095ca3c` (additive migration `20261203010000_add_suppliers_and_inventory_movements`, `inventoryService.ts`, `adminInventoryRoutes.ts`, `/admin/inventory` UI).
     - `F-10`: RED `e604240` (6/6 failed) → GREEN `39fd15b` (additive migration `20261203020000_add_refund_requests`, `refundService.ts`, `adminRefundRoutes.ts`, `/admin/refunds` & `/orders/[id]` UI; `133/133` + `5/5` tests GREEN).
  3. **Substantive Change-Requesting Peer Review (2026-12-03):** On PR [#33](https://github.com/supxrpoxm/cpe334-food-ordering/pull/33), `@supxrpoxm` **blocked merge** after identifying a real DB concurrency defect at `server/prisma/migrations/20261203010000_add_suppliers_and_inventory_movements/migration.sql:33`: the initial unique index on `suppliers.name` was case-sensitive (`Acme` vs `acme` allowed) and the service-level pre-check had a race condition under simultaneous requests.
  4. **Defect Resolution & Re-Verification (2026-12-03):** Commit `713aca9` added `normalized_name` (`@unique`) + PostgreSQL functional unique index `CREATE UNIQUE INDEX "suppliers_name_lower_key" ON "suppliers"(LOWER(BTRIM("name")));`, mapped Prisma `P2002` to `409 DUPLICATE_SUPPLIER`, and added a concurrent `Promise.all` (`"Acme Kitchen Supply"` vs `"acme kitchen supply"`) test in `STS-F06-01` proving exactly 1 `201` and 1 `409`.
  5. **Approval, Merge & Cloud Run Release (2026-12-03):** `@supxrpoxm` re-reviewed, approved, and merged PR `#33` into `main` at `201d14c` after green `test-and-docker` CI → `Deploy demo` Run `#29` (`47041172550`) ran `food-ordering-migrate-rsl52` (SUCCEEDED), deployed Cloud Run revision `food-ordering-00027-xpn` (`100%` traffic), passed `smoke_test.py`, and tagged **`v2.1.0-d2-rc1`**.

> *(Supplementary Chain Note — Sprint 3 `F-11` Analytics PR `feat/s3-f11-analytics`: Follow-up substantive review by `@supxrpoxm` caught JS `new Date()` accepting non-ISO dates and `createdAt` vs `reviewedAt` refund date filtering → fixed in `bd0a852` with strict ISO-8601 regex/calendar parser, `reviewedAt` query split, and multi-approved refund tests. Additionally, Sprint 1/Lab 7 `Issue #25 → PR #26` (`f84d19a`) demonstrates a full CR workflow from Sprint 1 maintenance.)*

---

## B.4 หลักฐาน TDD (Red → Green) และการเปลี่ยนแปลง Contract (Contract Revisions)

### TDD Red → Green Evidence Summary
| Feature / CR | Sprint | TDD RED Commit | Observed RED Failure | TDD GREEN Commit | Post-Review Fix Commit | Verified Result |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `CR #25` Self-Cancel & Restock | S1/Lab 7 | `6e70abe` | New `STS-F02-13`..`18`, `STS-F04-05`..`08` failed (`404` / stock not restored) | `6b1ea89` (`f84d19a`) | — | 104/104 PASS (`v1.1-lab7-cr#25`) |
| `F-07` Persistent Cart | Sprint 2 | `cbac795` | 8/8 failed (`404` on `/api/cart*`) | `16d7e21` (`7f4962b`) | — | 112/112 PASS (`v2.0.0-sprint2`) |
| `F-08` Search & Filter | Sprint 2 | `bc05c80` | 6/6 failed (`404` `/categories`, unsupported filters) | `62d32c0` (`b6bbeb0`) | — | 118/118 PASS (`v2.0.0-sprint2`) |
| `F-09` Mock Payment (`EX-01`) | Sprint 2 | `878648c` | 8/8 failed (`404` on `/pay`, `/payments`) | `c0c1ac2` (`644555f`) | — | 126/126 PASS (`v2.0.0-sprint2`) |
| `F-06` Inventory/Suppliers (`EX-02`) | Sprint 3 | `f032830` | 6/6 failed (`404` on `/admin/suppliers`, `/inventory`) | `095ca3c` | `713aca9` (case-insensitive DB race fix) | 132/132 PASS (`v2.1.0-d2-rc1`) |
| `F-10` Refund/Return (`EX-03`) | Sprint 3 | `e604240` | 6/6 failed (`404` on `/orders/:id/refunds`, `/admin/refunds`) | `39fd15b` (`201d14c`) | — | 138/138 PASS (`v2.1.0-d2-rc1`) |
| `F-11` Sales Analytics | Sprint 3 | `567a949` | 3/3 failed (`expected 404 to be 200/401`) | `43c7066` | `bd0a852` (strict ISO-8601 + `reviewedAt` fix) | **141/141 PASS** (`v3.0.0-final-rc`) |

### Recorded & Justified Contract Changes
| Revision | Version / Commit | Date | Change & Engineering Justification |
| :--- | :--- | :---: | :--- |
| `REV-01` | `v1.0.0-sprint1` (`011fa42`) | 2026-11-12 | Accepted Sprint 1 baseline (`F-01`–`F-05`); recorded `Decision-04` (`CUSTOMER` + `ADMIN` only). |
| `REV-02` | Lab 5 (`c140c16`) | 2026-11-19 | Added `/api/health`, `/api/ready`, formal Prisma SQL migration baseline (`20261119000000_init`), Docker/Cloud Run WIF pipeline. |
| `REV-03` | Lab 6 (`09c173b` / `40b8632`) | 2026-11-28 | Added `GET /api/auth/me`, `/orders/[id]` route, seed password/role refresh upsert, and second UAT customer (`customer-b@example.com`) to resolve partner defects `#23`/`#24`. |
| `REV-04` | `v1.1-lab7-cr#25` (`f84d19a`) | 2026-11-30 | Jointly approved CR #25 (`docs/lab7-change-contract.md`): added customer `PENDING` self-cancel + atomic stock restoration on cancellation; zero schema migration. |
| `REV-05` | `v2.0.0-sprint2` (`d8bdcb9`) | 2026-12-03 | Added Sprint 2 contracts (`FR-04`–`06`, `BR-04`–`05`, `NFR-03`) replacing `EX-01` with `F-09` Mock Payment; added additive migrations `cart_items` & `payments`. |
| `REV-06` | `v2.1.0-d2-rc1` (`201d14c`) | 2026-12-03 | Added Sprint 3 contracts (`FR-07`–`08`, `BR-06`–`07`) replacing `EX-02`/`EX-03`; strengthened `BR-06` via PR #33 review to enforce DB-level case-insensitive supplier uniqueness (`713aca9`). |
| `REV-07` | `v3.0.0-final-rc` (`bd0a852`) | 2026-12-03 | Finalized `F-11` contract (`docs/sprints/sprint-3/f-11-contract.md`): tightened date parser to strict ISO-8601 (`YYYY-MM-DD` or explicit timezone) and aligned resolved refund attribution to `reviewedAt` per peer review. |

---

## B.5 ตารางแบ่งงานสมาชิกทั้ง 2 คน และคำประกาศการใช้ AI (Single-Source — ใส่ครั้งเดียวใน PDF แล้วอ้างอิงเลขหน้า)

### Team Contribution Table (Verified from Git History: 96 Commits Total on `feat/s3-f11-analytics`)
| Student | ID & GitHub | Git Commits | Primary Technical & Engineering Contributions Across Sprints 1–3 |
| :--- | :--- | :---: | :--- |
| **Panuwat Boonsak** (ภานุวัฒน์ บุญศักดิ์) | `67070501034` · `@supxrpoxm` | **44 commits** (46%) | • **Sprint 1:** Core transactional stock/pricing engine (`orderService.ts`), order/admin APIs & UI (`F-01`–`F-04`), Sprint 1 release merge (`PR #9`, `v1.0.0-sprint1`).<br>• **Lab 6 & Lab 7:** Resolved UAT defects `#23`/`#24` (`ab3e0cc`), added Lab 6 regression suite (`40b8632`), authored `CR #25` contract/TDD/implementation (`PR #26`).<br>• **Sprint 2:** Authored contracts, TDD RED/GREEN suites, additive migrations, APIs, and UI for **`F-07`** (PR `#30`), **`F-08`** (PR `#31`), and **`F-09`** (PR `#32`); tagged `v2.0.0-sprint2`.<br>• **Sprint 3 Reviews & Cloud Ops:** Performed substantive code reviews on **PR `#33`** (catching case-insensitive supplier DB race) and **PR `feat/s3-f11-analytics`** (catching strict ISO-8601 & `reviewedAt` refund attribution); coordinated GCP Cloud Run verification & UAT. |
| **Rattananan Siriponvat** (รัตนนันทน์ สิริพลวัฒน์) | `67070501038` · `@helloiamyok` | **52 commits** (54%) | • **Sprint 1 & Lab 5:** Auth/RBAC (`F-05`) & baseline SRS/SDS/RTM specs (PRs `#1`–`#6`), cloud-ready refactoring, unified multi-stage Docker, GitHub Actions CI/CD (`ci-docker.yml`, `deploy.yml`, WIF), Cloud Run/Cloud SQL setup (`PRs #10`–`#21`).<br>• **Lab 7 & Sprint 2 Reviews:** Substantive PR reviews & merges for Lab 7 `PR #26` and all 3 Sprint 2 PRs (`#30`, `#31`, `#32` — Reviews `#6155129969`, `#6155439681`, `#6155723588`).<br>• **Sprint 3 Implementation:** Authored contracts, TDD RED/GREEN suites, additive migrations, APIs, and UI for **`F-06`** Inventory/Suppliers, **`F-10`** Refund/Return (`PR #33`, fix `713aca9`), and **`F-11`** Admin Sales Analytics Dashboard (`feat/s3-f11-analytics`, fix `bd0a852`).<br>• **Final Handoff:** Updated `README.md`, `docker-compose.yml`, `.env.example`, baseline specs, and consolidated Final Delivery evidence pack. |

### AI-Use Declaration (Single-Source Declaration — Cross-Reference by Page Number Elsewhere in PDF)
- **Tools & Scope of Assistance:** AI coding and documentation assistants were used as productivity tools to help scaffold boilerplate Express/Next.js components, draft initial contract/report tables, suggest edge-case Vitest scenarios (such as concurrency and invalid ISO-8601 calendar tests), and format HTML/PDF deliverables.
- **Human Verification & Responsibility:** Both students (`67070501034` and `67070501038`) independently designed the architecture and domain rules, performed substantive peer code reviews that caught real defects in AI-assisted and human code (PR `#33` supplier uniqueness race and `F-11` ISO-8601/`reviewedAt` bugs), executed all automated suites (`141/141` against real PostgreSQL 16) and live Cloud Run checks themselves, and take full responsibility for every line of code, test, deployment, and statement in this delivery.

---

# PART C — Final Requirements and Verification Traceability (20 คะแนน)

## C.1 แผนผังเอกสารวิศวกรรมฉบับสมบูรณ์ในภาคผนวก (Final PDF Appendices Map & Cross-References)

เอกสารออกแบบและข้อกำหนดทั้งหมดใน Repository ได้รับการอัปเดตให้ตรงกับพฤติกรรมจริงของระบบเวอร์ชันล่าสุด (`v3.0.0-final-rc` @ `bd0a852`) ครบ 100% เพื่อนำไปบรรจุไว้ใน **ภาคผนวก (Appendices)** ท้ายเล่ม Final PDF โดยไม่ต้องเปิดไฟล์ภายนอก และอ้างอิงเลขหน้าจากเนื้อหาหลัก:

| Appendix ID | Required Engineering Document | Repository Source File (Up-to-Date) | Version / Sync Commit | Contents Included in PDF Appendix | PDF Page Ref |
| :---: | :--- | :--- | :---: | :--- | :---: |
| **App. C-1** | **Final Software Requirements Specification (SRS)** | `docs/srs.md` | `v3.0.0-final-rc` (`bd0a852`) | Stakeholder problem, 3 Actors, full Sprints 1–3 scope, Explicit Exclusions, `FR-01`–`09`, `BR-01`–`07`, `NFR-01`–`03` | *TBD on PDF build* |
| **App. C-2** | **Final Feature Inventory** | `docs/features.md` | `v3.0.0-final-rc` (`bd0a852`) | Complete 11-feature catalog (`F-01`–`F-11`) mapped to requirements, sprints, actors & verified status | *TBD on PDF build* |
| **App. C-3** | **Final System-Level SDS** | `docs/system-sds.md` | `v3.0.0-final-rc` (`bd0a852`) | 3-tier architecture (Next.js/Express/PostgreSQL), 11 relational tables, 5 additive SQL migrations, full Access & Authorization Matrix, Cloud Run/WIF topology | *TBD on PDF build* |
| **App. C-4** | **Sprint 1 & Lab 7 CR #25 Feature Contracts (AC/STS)** | `docs/sprints/sprint-1/f-01-contract.md` .. `f-05-contract.md` + `docs/lab7-change-contract.md` | `v1.1-lab7-cr#25` (`f84d19a`) | Full `F-01`–`F-05` + `CR #25` contracts, UI/API/DB definitions, AC & STS | *TBD on PDF build* |
| **App. C-5** | **Sprint 2 Feature Contracts (AC/STS)** | `docs/deliverable-2/02_part_b_sprint2.md` (§1.1–§1.3) | `v2.0.0-sprint2` (`d8bdcb9`) | Full `F-07` Cart, `F-08` Search/Filter, `F-09` Mock Payment (`EX-01`) contracts, AC & STS | *TBD on PDF build* |
| **App. C-6** | **Sprint 3 Feature Contracts (AC/STS)** | `docs/deliverable-2/03_part_c_sprint3.md` (§1.1–§1.2) + `docs/sprints/sprint-3/f-11-contract.md` | `v3.0.0-final-rc` (`bd0a852`) | Full `F-06` Inventory/Suppliers (`EX-02` + case-insensitive index), `F-10` Refunds (`EX-03`), `F-11` Analytics (strict ISO-8601 + `reviewedAt`) contracts, AC & STS | *TBD on PDF build* |

---

## C.2 ตารางตามรอยข้อกำหนดครบทุก ID (Final Requirement-to-Verification Traceability Matrix — All 19 Baseline IDs)

> Synchronized verbatim with `docs/traceability.md` (`v3.0.0-final-rc`). Every baseline requirement ID (`FR-01`–`FR-09`, `BR-01`–`BR-07`, `NFR-01`–`NFR-03`) is mapped to its feature, sprint, AC/target, planned test, actual test file/verification method, and honest execution status on commit **`bd0a852`** (**141/141 PASS: 136 Vitest integration + 5 Lab 6 regressions; 0 failed, 0 skipped**).

| Req ID | Feature / Responsibility | Sprint | AC or Measurable Target | Planned Test | Actual Verification (File / Method) | Final Result & Version |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| **`FR-01`** | `F-01` Product Catalog Browsing | Sprint 1 | `AC-F01-01`–`03` (active catalog, price, live stock, pagination) | `STS-F01-01`–`03` | `tests/f01-product-catalog.test.ts` (9 tests) | **PASS** (`v1.0.0-sprint1` → `bd0a852`) |
| **`FR-02`** | `F-02` Customer Order Placement & Self-Cancel (`CR #25`) | Sprint 1 + Lab 7 | `AC-02`, `AC-02.1`–`02.6` (create `PENDING`, view own, cancel `PENDING` + restock) | `STS-F02-01`–`18`; `REG-23-01`–`02` | `tests/f02-order-placement.test.ts` (37 tests); `server/tests/lab6-regressions.test.tsx` | **PASS** (`f84d19a` → `bd0a852`) |
| **`FR-03`** | `F-04` Admin Order Status Lifecycle (`CR #25`) | Sprint 1 + Lab 7 | `AC-F04-01`–`04` (list/filter all, validated transitions, audit history, cancel restock) | `STS-F04-01`–`08` | `tests/f04-admin-order-status.test.ts` (19 tests) | **PASS** (`f84d19a` → `bd0a852`) |
| **`FR-04`** | `F-07` Persistent Shopping Cart & Checkout | Sprint 2 | `AC-F07-01`–`06` (CRUD persistent `cart_items`, atomic checkout) | `STS-F07-01`–`08` | `tests/f07-cart-management.test.ts` (8 tests) | **PASS** (`v2.0.0-sprint2` → `bd0a852`) |
| **`FR-05`** | `F-08` Advanced Search & Multi-Category Filter | Sprint 2 | `AC-F08-01`–`05` (name/desc search, multi-category, price/stock/sort, `/categories`) | `STS-F08-01`–`06` | `tests/f08-advanced-search-filter.test.ts` (6 tests) | **PASS** (`v2.0.0-sprint2` → `bd0a852`) |
| **`FR-06`** | `F-09` Mock Payment Gateway (`EX-01`) | Sprint 2 | `AC-F09-01`–`06` (`MOCK_CARD`/`MOCK_PROMPTPAY`, `APPROVE`/`DECLINE`, history) | `STS-F09-01`–`08` | `tests/f09-mock-payment.test.ts` (8 tests) | **PASS** (`v2.0.0-sprint2` → `bd0a852`) |
| **`FR-07`** | `F-06` Advanced Inventory & Supplier Mgmt (`EX-02`) | Sprint 3 | `AC-F06-01`–`06` (suppliers, low-stock threshold, atomic restock, movement ledger) | `STS-F06-01`–`06` | `tests/f06-inventory-supplier.test.ts` (6 tests) | **PASS** (`v2.1.0-d2-rc1` → `bd0a852`) |
| **`FR-08`** | `F-10` Post-Payment Refund & Return (`EX-03`) | Sprint 3 | `AC-F10-01`–`06` (submit on `PAID`/`SHIPPED`/`COMPLETED`, Admin approve/reject + optional restock) | `STS-F10-01`–`06` | `tests/f10-refund-return.test.ts` (6 tests) | **PASS** (`v2.1.0-d2-rc1` → `bd0a852`) |
| **`FR-09`** | `F-11` Admin Sales Analytics Dashboard | Sprint 3 | `AC-F11-01`–`03` (gross/refund/net revenue, 8 statuses, Top 10, strict ISO-8601 + `reviewedAt`) | `STS-F11-01`–`03` | `tests/f11-admin-analytics.test.ts` (3 tests) | **PASS** (RED `567a949` → GREEN `43c7066` → Fix `bd0a852`) |
| **`BR-01`** | `F-03` Stock Validation & Atomic Restock | Sprint 1 + Lab 7 | Reject `qty > stock` (`409`) / `qty <= 0` (`400`); atomic non-duplicating restock on cancel | `STS-F03-*`, `STS-F02-13/16/17`, `STS-F04-05`–`07` | `tests/f03-stock-pricing-engine.test.ts` (15 tests), `f02`, `f04` | **PASS** (`bd0a852`) |
| **`BR-02`** | `F-03` Authoritative Server-Side Pricing | Sprint 1 + Sprint 2 | Reject client price (`400 CLIENT_PRICE_NOT_ALLOWED`); compute totals strictly from DB price | `STS-F03-*`, `STS-F02-04`, `STS-F07-04` | `tests/f03-stock-pricing-engine.test.ts`, `f02`, `f07` | **PASS** (`bd0a852`) |
| **`BR-03`** | `F-04`/`F-02`/`F-09` Order State Machine | Sprint 1 + Lab 7 + S2 | Enforce legal transitions only (`COMPLETED`/`CANCELLED` terminal); customer cancel `PENDING` only | `STS-F04-02`–`08`, `STS-F02-13`–`17`, `STS-F09-04/06` | `tests/f04-admin-order-status.test.ts`, `f02`, `f09` | **PASS** (`bd0a852`) |
| **`BR-04`** | `F-07` Cart Integrity & Atomic Checkout | Sprint 2 | Active in-stock items only; checkout deducts stock & clears cart in one TX; rollback keeps cart | `STS-F07-03`–`06`, `08` | `tests/f07-cart-management.test.ts` | **PASS** (`bd0a852`) |
| **`BR-05`** | `F-09` Server Payment Amount & Single Settlement | Sprint 2 | Reject client `amount` (`400`); pay `PENDING` only; `idempotencyKey` + race guard (`409`) | `STS-F09-01`–`05`, `08` | `tests/f09-mock-payment.test.ts` | **PASS** (`bd0a852`) |
| **`BR-06`** | `F-06` Supplier Uniqueness & Restock Ledger | Sprint 3 | DB-level case-insensitive unique supplier (`409 DUPLICATE_SUPPLIER`); `FOR UPDATE` restock + ledger | `STS-F06-01`–`05` | `tests/f06-inventory-supplier.test.ts` | **PASS** (`713aca9` → `bd0a852`) |
| **`BR-07`** | `F-10` Refund Eligibility & Single Resolution | Sprint 3 | Eligible paid statuses only (`400`); server `Order.totalAmount`; single active (`409`) & single resolve (`409`) | `STS-F10-01`–`05` | `tests/f10-refund-return.test.ts` | **PASS** (`bd0a852`) |
| **`NFR-01`** | `F-05` & Cross-Feature Security / RBAC / Isolation | All Sprints | `bcrypt(10)`, `HttpOnly` JWT, `/api/auth/me`, `401` unauth, `403 FORBIDDEN_ROLE`, `403 FORBIDDEN_RESOURCE` | `STS-F05-01`–`13`, `REG-24-*`, `STS-F02-18`, `F04`, `F06`, `F07`, `F09`, `F10`, `F11-03` | `tests/f05-auth-rbac.test.ts` (19 tests) + all 7 protected-feature suites + `lab6-regressions.test.tsx` | **PASS** (`bd0a852` — see §C.3) |
| **`NFR-02`** | `F-03` & Cross-Feature ACID Transactions | All Sprints | `prisma.$transaction`, `FOR UPDATE` / conditional updates, sorted `productId`, full DB rollback | Concurrency & DB-trigger rollback tests across `f02`–`f10` | `tests/f02`, `f03`, `f04`, `f06`, `f07`, `f09`, `f10` (real PostgreSQL 16) | **PASS** (`bd0a852` — see §C.3) |
| **`NFR-03`** | Query Structure, Pagination, Docker & Cloud CI/CD | Lab 5 + S2/S3 | Indexed queries, `Promise.all` parallelization, `limit <= 100`, Docker build, CI `test-and-docker`, WIF Cloud Run + `smoke_test.py` | `STS-F08-03/04`, `STS-F11-01/02`, `ci-docker.yml`, `deploy.yml`, `deploy/smoke_test.py` | `tests/f08`, `tests/f11`, GitHub Actions `test-and-docker`, `deploy/tests/*`, Cloud Run smoke test | **PASS (Automated/CI @ `bd0a852`)**; *Live `F-11` Cloud Run deploy pending PR merge (see §C.4)* |

---

## C.3 การตรวจสอบ NFR เทียบกับเป้าหมายที่กำหนดใน SRS (Actual NFR Verification — No Invented Metrics)

> ตามเกณฑ์ Final Delivery: ตรวจวัดเฉพาะเป้าหมายจริงที่ SRS กำหนด (Access Control, ACID Concurrency/Rollback, Query Structure/Pagination, CI/Cloud Pipeline) โดย **ไม่สมมติตัวเลข Performance / RPS ที่ SRS ไม่ได้ระบุ**

| NFR ID | Measurable Target Defined in `docs/srs.md` | Actual Verification Method & Observed Evidence | Target Met? |
| :--- | :--- | :--- | :---: |
| **`NFR-01` Security, Auth & RBAC** | 1. Passwords hashed with `bcrypt` cost `10` and never leaked.<br>2. Session stored in `HttpOnly` JWT cookie; `/api/auth/me` validates session.<br>3. Every protected endpoint returns `401 UNAUTHORIZED` (no/expired/bad token), `403 FORBIDDEN_ROLE` (wrong role), and `403 FORBIDDEN_RESOURCE` (cross-customer record). | • `STS-F05-01` & `STS-F05-10` verify `HttpOnly` cookie & `$2a$10$`/`$2b$10$` bcrypt hash with zero password exposure.<br>• `STS-F05-06/07/08/12/13`, `STS-F02-18`, `STS-F04-01/08`, `STS-F06-06`, `STS-F07-07`, `STS-F09-07`, `STS-F10-06`, `STS-F11-03`, and `REG-24-ME-01/02` execute actual HTTP assertions against Express + PostgreSQL 16 across **all 10 protected route groups** — 100% pass.<br>• *Disclosed boundary (`STS-F05-05`):* Stateless JWT remains valid until expiry if copied prior to logout (explicitly tested & documented as technical debt). | **PASS** |
| **`NFR-02` Data Integrity & ACID Consistency** | 1. All stock-mutating & financial transitions execute atomically under `prisma.$transaction`.<br>2. Row locks (`FOR UPDATE`) + sorted `productId` + conditional updates prevent oversells, double restocks, double settlements, and deadlocks.<br>3. DB errors trigger complete rollback with zero partial writes. | • Real PostgreSQL 16 `Promise.all` concurrency tests pass with exact invariants: `STS-F02-11` (last-item race -> 1 winner), `STS-F02-16` & `STS-F04-07` (concurrent cancel -> single restock), `STS-F03-04/10` (5 concurrent orders -> 0 lost updates), `STS-F06-01` (concurrent `Acme`/`acme` supplier -> 1 `201` + 1 `409`), `STS-F06-05` (concurrent restocks -> exact sum), `STS-F07-08` (concurrent cart checkout -> 1 order), `STS-F09-05` (double-pay & pay-vs-cancel races), `STS-F10-04` (concurrent refund approve -> single restock).<br>• Real DB-trigger rollback tests (`STS-F02-12`, `STS-F06-05`, `STS-F07-05`, `STS-F09-08`, `STS-F10-05`) confirm 0 partial writes on `500 INTERNAL_ERROR`. | **PASS** |
| **`NFR-03` Query Structure, Pagination, Container & CI/CD** | 1. Catalog & analytics queries use DB indexes + `Promise.all` parallelization; pagination clamps `limit <= 100`.<br>2. Unified multi-stage `Dockerfile` builds cleanly; CI `test-and-docker` runs real PostgreSQL 16 migrations + full Vitest suite.<br>3. Keyless WIF deploys to GCP Cloud Run (`asia-southeast1`) + `deploy/smoke_test.py` passes. | • `STS-F08-03/04` verify `limit=200` clamped to `100`, indexed filtering, and `Promise.all` catalog+count.<br>• `STS-F11-01/02` verify 5-way `Promise.all` parallel aggregations (`order.groupBy`, `order.aggregate`, `refundRequest.count`, `refundRequest.groupBy`, `orderItem.findMany`) with strict ISO-8601 & `reviewedAt` semantics.<br>• `ci-docker.yml` (`test-and-docker`) + `deploy.yml` verified live through Deploy Run `#29` (`food-ordering-00027-xpn`, `smoke_test.py` PASS); final `v3.0.0-final` deploy run will execute automatically upon merging PR `feat/s3-f11-analytics` into `main`. | **PASS** *(pre-merge CI/tests; live `F-11` deploy pending PR merge)* |

---

## C.4 การเปิดเผยข้อมูลอย่างตรงไปตรงมา (Honest Disclosure of Scope, Pending Live Checks & Limitations)

1. **Zero Silent Deletions:** ข้อกำหนด Baseline ทั้ง 19 รายการ (`FR-01`–`09`, `BR-01`–`07`, `NFR-01`–`03`) และฟีเจอร์ทั้ง 11 รายการ (`F-01`–`F-11`) ยังอยู่ครบและตรวจสอบได้ทุกข้อ (0 `FAIL`, 0 `SKIPPED`, 0 `INCOMPLETE` ในชุด Automated Tests `141/141` บน commit `bd0a852`).
2. **No Premature "PASS" on Unexecuted Post-Merge Steps:**
   - **Live Cloud Run Deployment of `F-11` (`v3.0.0-final`):** สถานะปัจจุบันคือ **PENDING PR MERGE** — บน Cloud Run จริงตอนนี้ (`food-ordering-00027-xpn`, tag `v2.1.0-d2-rc1`) Deploy ครบ `F-01`–`F-10` แล้ว ส่วน `F-11` (`/admin/analytics`, commit `bd0a852`) ผ่านการทดสอบอัตโนมัติบน PostgreSQL 16 ในเครื่องแล้วและจะ Deploy ขึ้น Cloud Run ทันทีที่เพื่อน Approve & Merge PR `feat/s3-f11-analytics` เข้า `main`
   - **Final Independent UAT Re-test on `v3.0.0-final`:** สถานะปัจจุบันคือ **PENDING** (ต้องรันจริงบน Cloud Run หลัง Merge + ติด Tag `v3.0.0-final` แล้วจึงบันทึกผล `PASS` พร้อมชื่อผู้ทดสอบและวันที่)
3. **Explicitly Approved Out-of-Scope Boundaries:** Real bank/PSP settlement (แทนด้วย `F-09` Mock Payment Gateway ตามกฎความปลอดภัยของรายวิชา), Public self-registration/password reset (ใช้ synthetic seeded accounts), และ Role `STAFF` แยกจาก `ADMIN` (`Decision-04`).

---

# PART D — Final QA and Product Definition of Done (20 คะแนน)

## D.1 ผลรัน Build และ Automated / Regression Tests ล่าสุด (Final Commit Verification)

- **Assessed Commit (Pre-Merge Final Candidate):** `bd0a852` (Code/Test Head on `feat/s3-f11-analytics`; docs-only commits `468c6fa` / `df12174` / Part D commit leave code/tests bit-for-bit identical; final `main` merge commit + CI run `test-and-docker` to be attached post-merge)
- **Database Engine Verified Against:** Real PostgreSQL `16-alpine` (`food-ordering-db`, `localhost:5433`, isolated `schema=test`)
- **Zero Skipped / Zero Weakened Tests:** ทุก required test เปิดใช้งานทั้งหมด (`0 failed`, `0 skipped`)

| Verification Check | Exact Command Executed | Passing | Failing | Skipped | Observed Outcome |
| :--- | :--- | :---: | :---: | :---: | :--- |
| Root Static Typecheck | `npm run typecheck` | PASS | 0 | 0 | Exit `0` (0 TypeScript errors) |
| Server Production Compile | `npm --prefix server run build` | PASS | 0 | 0 | Exit `0` (`tsc -p tsconfig.json`) |
| Client TypeScript Check | `npx --prefix client tsc --noEmit` | PASS | 0 | 0 | Exit `0` (0 Next.js/React TS errors) |
| **Full Integration Suite (`F-01`–`F-11`)** | `npx vitest run` | **136** | **0** | **0** | **11/11 test files PASS** (`71.02s` on PostgreSQL 16) |
| **Lab 6 UAT Regression Suite** | `npx vitest run --config server/vitest.lab6.config.ts` | **5** | **0** | **0** | **1/1 test file PASS** (`1.88s`, `REG-23-*`, `REG-24-*`) |
| **Combined Automated Total** | | **141** | **0** | **0** | **12/12 files · 141/141 PASS (100%)** |

```text
# Observed Vitest Summary on Commit bd0a852 (PostgreSQL 16)
 ✓ tests/f01-product-catalog.test.ts (9 tests) 843ms
 ✓ tests/f02-order-placement.test.ts (37 tests) 8816ms
 ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 4018ms
 ✓ tests/f04-admin-order-status.test.ts (19 tests) 6745ms
 ✓ tests/f05-auth-rbac.test.ts (19 tests) 8590ms
 ✓ tests/f06-inventory-supplier.test.ts (6 tests) 2919ms
 ✓ tests/f07-cart-management.test.ts (8 tests)
 ✓ tests/f08-advanced-search-filter.test.ts (6 tests) 1100ms
 ✓ tests/f09-mock-payment.test.ts (8 tests)
 ✓ tests/f10-refund-return.test.ts (6 tests) 3441ms
 ✓ tests/f11-admin-analytics.test.ts (3 tests) 1688ms

 Test Files  11 passed (11)
      Tests  136 passed (136)
   Duration  71.02s

# Lab 6 Regression Suite (npx vitest run --config server/vitest.lab6.config.ts)
 ✓ server/tests/lab6-regressions.test.tsx (5 tests) 106ms
 Test Files  1 passed (1)  |  Tests  5 passed (5)  |  Duration  1.88s
```

> **CI Pipeline Verification (`.github/workflows/ci-docker.yml` — `test-and-docker`):** บน GitHub Actions (`ubuntu-latest`) รันเพิ่มครบ 4 ขั้นตอน: (1) `deploy/tests/*` syntax + stub + `test_smoke.py`, (2) PostgreSQL 16 `prisma migrate deploy` + `npx vitest run`, (3) `npm --prefix client run build` (Next.js standalone), และ (4) `docker build -t food-ordering:latest .`

---

## D.2 ตัวอย่างโค้ด Automated Test จริง 2 ชุด (Real Test Excerpts: Setup, Assertions & Output)

### Excerpt 1 — Domain & Cross-Feature Business Rule: Multi-Refund `reviewedAt` Reconciliation & Strict ISO-8601 Boundary (`STS-F11-02`)
**Source:** `tests/f11-admin-analytics.test.ts` (lines 212–322) — verifies `FR-09`, `AC-F11-02`, and cross-feature `Order` + `RefundRequest` aggregation:

```ts
it('STS-F11-02 filters metrics accurately by strict ISO-8601 date range, attributes resolved refunds by reviewedAt across multiple approved refunds, and rejects non-ISO/invalid/inverted ranges with 400 VALIDATION_ERROR', async () => {
  const { admin, customer, thaiTea, adminCookie, paidOrder, shippedOrder, completedOrder, pendingOrder, cancelledOrder } =
    await seedAnalyticsFixture();

  const novDate = new Date('2026-11-10T10:00:00.000Z');
  const decDate = new Date('2026-12-01T10:00:00.000Z');

  // Order placed & refund requested in Nov, but APPROVED (reviewedAt) in Dec
  const novApprovedOrder = await createOrder({
    userId: customer.id,
    status: OrderStatus.COMPLETED,
    items: [{ productId: thaiTea.id, quantity: 1 }], // 45.00
  });
  await prisma.order.update({ where: { id: novApprovedOrder.id }, data: { createdAt: novDate } });
  await prisma.refundRequest.create({
    data: {
      orderId: novApprovedOrder.id, userId: customer.id,
      amount: new Prisma.Decimal('45.00'), reason: 'Requested in Nov, approved in Dec',
      status: RefundStatus.APPROVED, createdAt: novDate, reviewedById: admin.id, reviewedAt: decDate,
    },
  });
  // ... update Dec/Nov order & refund timestamps ...

  const decRes = await api()
    .get(`${ANALYTICS_SUMMARY_URL}?from=2026-12-01T00:00:00.000Z&to=2026-12-02T00:00:00.000Z`)
    .set('Cookie', adminCookie);

  expect(decRes.status).toBe(200);
  expect(decRes.body.data.totalOrders).toBe(3);
  expect(decRes.body.data.totalRevenue).toBe('184.00'); // 95.00 + 89.00
  expect(decRes.body.data.netRevenue).toBe('50.00');   // 184.00 - (89.00 + 45.00)
  expect(decRes.body.data.refundSummary).toEqual({
    requested: 1, approved: 2, rejected: 0, refundedAmount: '134.00',
  });

  // Strict ISO-8601 rejection (non-ISO JS strings, missing timezone, invalid calendar dates)
  for (const invalidValue of ['not-a-date', '2026/12/01', 'Dec 1 2026', '2026-12-01T10:00:00', '2026-02-30', '2026-02-30T10:00:00.000Z', '2026-99-99']) {
    const badRes = await api().get(`${ANALYTICS_SUMMARY_URL}?from=${encodeURIComponent(invalidValue)}`).set('Cookie', adminCookie);
    expect(badRes.status).toBe(400);
    expect(errorCode(badRes)).toBe('VALIDATION_ERROR');
  }
});
```
**Observed Execution Output (`bd0a852`):**
```text
✓ F-11 Admin Sales Analytics Dashboard > STS-F11-02 filters metrics accurately by strict ISO-8601 date range, attributes resolved refunds by reviewedAt across multiple approved refunds, and rejects non-ISO/invalid/inverted ranges with 400 VALIDATION_ERROR  580ms
```

### Excerpt 2 — Access Restriction: `401 UNAUTHORIZED`, `403 FORBIDDEN_ROLE` & `403 FORBIDDEN_RESOURCE` (`STS-F10-06`)
**Source:** `tests/f10-refund-return.test.ts` (lines 373–434) — verifies `NFR-01` & `AC-F10-06` across unauthenticated, cross-role, and cross-customer boundaries:

```ts
it('STS-F10-06 enforces 401 UNAUTHORIZED, 403 FORBIDDEN_ROLE, and 403 FORBIDDEN_RESOURCE across refund endpoints', async () => {
  const { paidOrder, cookieA, cookieB, adminCookie } = await seedRefundFixture();

  // 1. Unauthenticated guest denied with 401
  expect((await api().post(`${ORDERS_URL}/${paidOrder.id}/refunds`).send({ reason: 'Guest refund attempt' })).status).toBe(401);
  expect((await api().get(ADMIN_REFUNDS_URL)).status).toBe(401);

  // 2. Admin forbidden from submitting customer refund -> 403 FORBIDDEN_ROLE
  const adminPost = await api().post(`${ORDERS_URL}/${paidOrder.id}/refunds`).set('Cookie', adminCookie).send({ reason: 'Admin impersonating customer' });
  expect(adminPost.status).toBe(403);
  expect(errorCode(adminPost)).toBe('FORBIDDEN_ROLE');

  // 3. Customer B forbidden from submitting/reading Customer A's order refund -> 403 FORBIDDEN_RESOURCE (zero leak)
  const custBPost = await api().post(`${ORDERS_URL}/${paidOrder.id}/refunds`).set('Cookie', cookieB).send({ reason: 'Customer B accessing Customer A order' });
  expect(custBPost.status).toBe(403);
  expect(errorCode(custBPost)).toBe('FORBIDDEN_RESOURCE');
  expect(JSON.stringify(custBPost.body)).not.toContain(paidOrder.id);

  // 4. Customer forbidden from Admin refund list/approval -> 403 FORBIDDEN_ROLE
  const created = await api().post(`${ORDERS_URL}/${paidOrder.id}/refunds`).set('Cookie', cookieA).send({ reason: 'Owner legitimate refund request' });
  const custAdminApprove = await api().patch(`${ADMIN_REFUNDS_URL}/${created.body.data.id}`).set('Cookie', cookieA).send({ decision: 'APPROVE' });
  expect(custAdminApprove.status).toBe(403);
  expect(errorCode(custAdminApprove)).toBe('FORBIDDEN_ROLE');
});
```
**Observed Execution Output (`bd0a852`):**
```text
✓ F-10 Post-Payment Refund & Return Workflow (EX-03) > STS-F10-06 enforces 401 UNAUTHORIZED, 403 FORBIDDEN_ROLE, and 403 FORBIDDEN_RESOURCE across refund endpoints  484ms
```

---

## D.3 การทดสอบยอมรับอิสระและการทดสอบซ้ำ (Independent UAT & Cross-Tester Re-Test Matrix)

### 1. Accepted Baseline Independent Partner UAT (Lab 6 — `TH-040 Pun&Ice`)
- **Partner Testers:** กฤตเมธ นิยมธรรม (`67070501053`) & วชิรวิทย์ พจน์จำเนียร (`67070505206`)
- **Assessed Release:** `09c173b` (`food-ordering-00013-7xn`, Deploy Run `#46121352266`, 28 Nov 2026)
- **Result:** `UAT-01`–`UAT-05` **5/5 PASS** (Issues `#23` & `#24` fixed in `ab3e0cc`, independently retested & closed; recorded in `docs/lab6/part-d-signoff.md`).

### 2. Final Integrated Independent UAT Re-Test Plan & Record (`v3.0.0-final`)
> **Independence Rule:** ผู้ทดสอบต้อง **ไม่ใช่** ผู้เขียนโค้ดฟีเจอร์นั้น (`@helloiamyok` ทดสอบฟีเจอร์ที่ `@supxrpoxm` เขียน; `@supxrpoxm` ทดสอบฟีเจอร์ที่ `@helloiamyok` เขียน) โดยนำเคส Lab 6 (`UAT-01`–`UAT-05`) มาทดสอบซ้ำหลังการเปลี่ยนแปลงใน Lab 7 / Sprint 2 / Sprint 3 และเพิ่มเคส `UAT-06`–`UAT-09`

| Case ID | Reused / New Scope (Feature) | Code Author | Independent Tester (Non-Author) | Expected Outcome | Final `v3.0.0-final` Status & Actual Result |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **`UAT-01`** | Lab 6 Reuse: Public Catalog & Normal Order (`F-01`, `F-02`, `F-03`) | `@supxrpoxm` | Rattananan (`@helloiamyok`) | Guest views catalog; unauth order rejected (`401`); Customer A places order (`PENDING`, server total, stock `-qty`) | Lab 6 Partner: **PASS (`09c173b`)** · Final Re-test: **PENDING `v3.0.0-final` deploy** |
| **`UAT-02`** | Lab 6 Reuse + `CR #25`: Stock Boundary, Rollback & Self-Cancel (`F-02`, `F-03`) | `@supxrpoxm` | Rattananan (`@helloiamyok`) | Qty `> stock` returns `409 INSUFFICIENT_STOCK`; self-cancelling `PENDING` restores stock atomically | Lab 6 Partner: **PASS (`09c173b`)** · Final Re-test: **PENDING `v3.0.0-final` deploy** |
| **`UAT-03`** | Lab 6 Reuse + Sprint 2/3 RBAC: Role & Cross-Customer Isolation (`F-05`, `NFR-01`) | Both | Cross-verified (Both) | `ADMIN` cannot place/cart/pay/refund (`403`); `customer-b` denied on `customer`'s order/payment/refund (`403`); `CUSTOMER` denied on `/admin/*` (`403`) | Lab 6 Partner: **PASS (`09c173b`)** · Final Re-test: **PENDING `v3.0.0-final` deploy** |
| **`UAT-04`** | Lab 6 Reuse: Price Integrity & Invalid Quantity (`BR-01`, `BR-02`) | `@supxrpoxm` | Rattananan (`@helloiamyok`) | Forged `unitPrice` -> `400 CLIENT_PRICE_NOT_ALLOWED`; `qty <= 0` -> `400 VALIDATION_ERROR`; DB unchanged | Lab 6 Partner: **PASS (`09c173b`)** · Final Re-test: **PENDING `v3.0.0-final` deploy** |
| **`UAT-05`** | Lab 6 Reuse: Admin Order Lifecycle & Persistence (`F-04`) | `@supxrpoxm` | Rattananan (`@helloiamyok`) | Valid transitions persist across reload; illegal `SHIPPED -> PAID` returns `400 INVALID_STATUS_TRANSITION` | Lab 6 Partner: **PASS (`09c173b`)** · Final Re-test: **PENDING `v3.0.0-final` deploy** |
| **`UAT-06`** | Sprint 2 New: Persistent Cart, Search/Multi-Category & Mock Payment (`F-07`, `F-08`, `F-09`) | `@supxrpoxm` | Rattananan (`@helloiamyok`) | Multi-category filter works; cart persists across reload; `DECLINE` -> `402` keeps `PENDING`; `APPROVE` -> `PAID` + `providerRef` | **PENDING `v3.0.0-final` deploy** |
| **`UAT-07`** | Sprint 3 New: Suppliers, Low-Stock & Atomic Restock (`F-06`) | `@helloiamyok` | Panuwat (`@supxrpoxm`) | Duplicate supplier (different case) -> `409 DUPLICATE_SUPPLIER`; restock updates stock & writes audit movement | **PENDING `v3.0.0-final` deploy** |
| **`UAT-08`** | Sprint 3 New: Post-Payment Refund Request & Admin Approval w/ Restock (`F-10`) | `@helloiamyok` | Panuwat (`@supxrpoxm`) | Customer requests refund on `PAID` order; Admin approves with `restockItems: true`; stock restores & ledger records `ADJUSTMENT` | **PENDING `v3.0.0-final` deploy** |
| **`UAT-09`** | Sprint 3 New: Admin Sales Analytics & Strict ISO Date Filter (`F-11`) | `@helloiamyok` | Panuwat (`@supxrpoxm`) | `/admin/analytics` shows accurate Gross/Approved Refunds/Net Revenue & Top 10; invalid/inverted date -> `400 VALIDATION_ERROR`; Customer -> `403` | **PENDING `v3.0.0-final` deploy** |

---

## D.4 ทะเบียนข้อบกพร่อง ข้อจำกัด และหนี้ทางเทคนิค (Defect, Limitation & Technical Debt Register)

### 1. Defect Status Register (All Accepted Defects Resolved — 0 Open Code Defects)
| Defect ID | Severity | Source | Affected Behavior | Fix & Re-Test Version | Final Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `DEF-L6-23` | Minor | Lab 6 UAT (`TH-040`, Issue `#23`) | Order confirmation parsed `result.orderId` instead of `data.id`, displaying `undefined` without redirect | Fixed `ab3e0cc`; retested `09c173b` (`food-ordering-00013-7xn`); regressions `REG-23-01/02` | **CLOSED** |
| `DEF-L6-24` | Major | Lab 6 UAT (`TH-040`, Issue `#24`) | `prisma.user.upsert` used `update: {}` (stale passwords/roles) & header lacked `/api/auth/me` session identity | Fixed `ab3e0cc`; retested `09c173b`; regressions `REG-24-SEED-01`, `REG-24-ME-01/02` | **CLOSED** |
| `DEF-S1-CR25` | Major | Lab 7 CR (`Issue #25`, `PR #26`) | Cancelling an order did not return reserved `OrderItem.quantity` to `Product.stockQuantity` (inventory leakage) | Fixed `6b1ea89` / `f84d19a` (`food-ordering-00014-98t`); verified `STS-F02-13`..`18`, `STS-F04-05`..`08` | **CLOSED** |
| `OBS-L6-01` | Minor (UI) | Lab 6 UAT comment (`#23`) | Signed-in customer on `/order` still saw *"You'll need to sign in before placing your order."* | Resolved in Sprint 2 `F-07` (`16d7e21`, PR `#30` `7f4962b`) | **CLOSED** |
| `OBS-L6-02` | Minor (UI) | Lab 5/6 rollout (`3e1b192`) | Interim `"Release 2"` text banner remained on `/products` heading | Removed in Sprint 2 `F-08` (`62d32c0`, PR `#31` `b6bbeb0`) | **CLOSED** |
| `DEF-PR33-01` | Major | Sprint 3 PR `#33` Review (`@supxrpoxm`) | `suppliers.name` unique index was case-sensitive (`Acme` vs `acme`) and service pre-check had concurrent race | Fixed `713aca9` (`normalized_name` + `suppliers_name_lower_key` DB index + concurrent test); merged `201d14c` (`food-ordering-00027-xpn`) | **CLOSED** |
| `DEF-F11-01` | Medium | Sprint 3 `F-11` PR Review (`@supxrpoxm`) | `parseOptionalIsoDate` accepted non-ISO JS strings & rolled over `2026-02-30`; approved refunds filtered by `createdAt` instead of `reviewedAt` | Fixed `bd0a852` (strict ISO-8601 regex/calendar parser + `reviewedAt` query split + multi-approved refund test); verified `141/141` PASS | **CLOSED** |

### 2. Known Limitations & Technical Debt *(Strictly non-feature compromises — NOT unfinished required features)*
| ID | Category | Description & Impact | Sensible Next Action |
| :--- | :---: | :--- | :--- |
| `TD-01` | Tech Debt (Security) | **Stateless JWT Logout (`STS-F05-05`):** Clearing the `HttpOnly` cookie logs out the browser, but an externally copied JWT remains valid until expiry because there is no server-side revocation store. *Impact:* Short window of residual token validity if stolen before expiry. | Add a short-lived access + refresh token pair or Redis/PostgreSQL token denylist checked in `authenticate` middleware. |
| `TD-02` | Known Limitation (Scope) | **Mock Payment Gateway (`F-09` / `EX-01`):** Simulates `MOCK_CARD` / `MOCK_PROMPTPAY` deterministically without connecting to a real bank/PSP per course safety boundaries. *Impact:* No real money movement or external webhook retries. | Swap `mockPaymentGateway.ts` adapter behind its existing interface with Stripe/Omise SDK + HMAC webhook verification. |
| `TD-03` | Known Limitation (Scope) | **Synthetic Accounts & Merged `ADMIN` Role (`Decision-04`):** Uses seeded accounts without public self-registration and merges kitchen staff permissions into `Role.ADMIN`. *Impact:* Cannot restrict kitchen operators from financial analytics/refund approval separately. | Add email-verified self-registration flow and introduce `Role.STAFF` enum value with narrowed `/admin/orders` permissions. |
| `TD-04` | Tech Debt (DevEx) | **Windows Local Next.js Standalone Packaging (`EPERM`):** `npm --prefix client run build` compiles TypeScript/pages cleanly on Windows then hits a Windows filesystem `EPERM` copy quirk on `.next/standalone`; Linux CI (`ubuntu-latest`) & Docker builds succeed cleanly. *Impact:* Windows devs verify builds via `tsc --noEmit` + Docker/CI. | Pin/upgrade Next.js standalone tracer or build container images via Docker/WSL2 on Windows hosts. |

### 3. Remaining Unresolved Blockers (Plain Disclosure)
- **Code / Test Blockers:** **NONE (0).**
- **Operational Pre-Submission Gates (Pending before 13 Dec 2026):**
  1. Teammate approval & merge of `feat/s3-f11-analytics` into `main` -> automatic Cloud Run `Deploy demo` -> create immutable tag `v3.0.0-final`.
  2. Execute Independent UAT Re-test (`UAT-01`–`UAT-09`) & record Demonstration Video (`<= 4 min`, both students presenting together) on live `v3.0.0-final`.

---

## D.5 การ Deploy ผ่าน Pipeline และความคงทนของข้อมูล (Deployment & Data Durability)

- **Automated Delivery Pipeline:** `.github/workflows/ci-docker.yml` (`test-and-docker`) -> `.github/workflows/deploy.yml` (Keyless Workload Identity Federation -> Artifact Registry `asia-southeast1-docker.pkg.dev/cpe334-th-048-p4/food-ordering/food-ordering:<40-char-sha>` -> `deploy/release.sh` digest verification -> Cloud Run Job `food-ordering-migrate` executing `prisma migrate deploy` + idempotent seed -> Cloud Run Service `food-ordering` 100% traffic -> `python3 deploy/smoke_test.py`).
- **Rollback Safety:** `workflow_dispatch` on `main` with `image_tag=<40-char-sha>` skips build/migrations and points Cloud Run back to the prior verified digest (safe because all 5 Prisma SQL migrations are strictly additive).
- **Verified Live Cloud Run Trail:**
  - Lab 6: `food-ordering-00013-7xn` (`Deploy demo` Run `#46121352266`, `09c173b`)
  - Lab 7: `food-ordering-00014-98t` (`Deploy demo` Run `#46287887898`, `f84d19a`)
  - Deliverable 2 (`v2.1.0-d2-rc1`): `food-ordering-00027-xpn` (`Deploy demo` Run `#29` / `47041172550`, `201d14c`, `food-ordering-migrate-rsl52` SUCCEEDED, `smoke_test.py` PASS)
  - Final (`v3.0.0-final`): *Pending PR merge to `main`; record final revision, Run ID, digest, and post-redeploy persistence check immediately after deploy.*
- **Data Durability Across Restart / Redeployment Proof:** Because Cloud SQL PostgreSQL is external to the stateless Cloud Run container, records created before redeployments persist durably across revisions — verified directly on live Cloud Run where Lab 7 order `607D2C7C` (`฿174.00`, created on revision `00014-98t`) and Sprint 2 order `F5744801` (`฿79.00`) remained intact and queryable on `/admin/orders` after subsequent redeployments (captured in `docs/deliverable-2/images/partB_s2_rejection_auth.png`; to be re-confirmed after `v3.0.0-final` rollout).

---

## D.6 คู่มือติดตั้งและใช้งานซ้ำอย่างปลอดภัย (Reproducible Setup Summary — Synced with `README.md`)

- **Dependencies:** Node.js `24+`, npm `10+`, Docker & Docker Compose (PostgreSQL `16-alpine`), Python `3.11+` (for `deploy/smoke_test.py`).
- **Environment Variables (Placeholders Only — Zero Real Secrets in Git/PDF):**
  - Server (`server/.env` from `server/.env.example`): `NODE_ENV=development`, `PORT=3001`, `DATABASE_URL="postgresql://food_ordering:food_ordering@localhost:5433/food_ordering?schema=public"`, `JWT_SECRET="replace-with-local-random-secret"`, `BCRYPT_SALT_ROUNDS=10`, `SEED_DEMO_DATA="true"`, `ADMIN_PASSWORD`, `DEMO_USER_PASSWORD`, `DEMO_USER_B_PASSWORD` (all placeholders locally; GCP Secret Manager in production).
  - Client (`client/.env.local` from `client/.env.example`): `API_ORIGIN="http://localhost:3001"`.
- **Reproducible Commands (Detailed Guide Maintained in `README.md`):**
  - Full Docker stack (DB + `prisma migrate deploy` + seed + API + Next.js): `docker compose up --build`
  - Native dev DB + migrations + seed: `npm run db:up && npm run db:wait` → `npx prisma migrate deploy --schema server/prisma/schema.prisma` → `npm run seed`
  - Run app locally: `npm run dev:server` (port `3001`) and `npm run dev:client` (port `3000`)
  - Verify build & tests: `npm run typecheck`, `npm --prefix server run build`, `npx --prefix client tsc --noEmit`, `npx vitest run`, `npx vitest run --config server/vitest.lab6.config.ts`, `docker build -t food-ordering:latest .`, `python3 deploy/smoke_test.py <SERVICE_URL>`
- **Safe Synthetic Test Accounts:** `admin@example.com` (`ADMIN`), `customer@example.com` (`CUSTOMER`), `customer-b@example.com` (`CUSTOMER`) provisioned idempotently by `server/prisma/seed.ts` (7 menu items across 3 categories); Cloud Run passwords are provided solely via the private course handoff.

---

## D.7 การทบทวน Product Definition of Done (DoD Review Against Evidence)

| DoD Criterion | Concrete Evidence | Status |
| :--- | :--- | :---: |
| **1. Required Product Behavior (`F-01`–`F-11`)** | All 11 features & 19 requirements implemented end-to-end (UI + Express API + PostgreSQL 16) with zero unimplemented baseline scope | **MET** |
| **2. Automated & Regression Verification** | `136/136` integration tests (`f01`–`f11`) + `5/5` Lab 6 regressions = **141/141 PASS** (`0 failed`, `0 skipped`), typechecks & server build clean (`bd0a852`) | **MET** |
| **3. Peer Code Review & Integration** | Bidirectional substantive reviews across all 3 Sprints (`PR #26`, `#30`–`#33`, `feat/s3-f11-analytics`) catching real defects (`713aca9`, `bd0a852`); protected `main` with `test-and-docker` | **MET** *(final PR merge pending `@supxrpoxm`)* |
| **4. Independent Acceptance (UAT & Re-Test)** | Lab 6 partner `TH-040 Pun&Ice` accepted Sprint 1 (`09c173b`, 5/5 PASS, `#23`/`#24` closed); Final cross-tester UAT matrix (`UAT-01`–`UAT-09`) prepared | **PENDING** *(execute live on `v3.0.0-final` post-merge)* |
| **5. Cloud Deployment & Data Durability** | Live on GCP Cloud Run (`asia-southeast1`) + Cloud SQL through `v2.1.0-d2-rc1` (`food-ordering-00027-xpn`, Run `#29`, `smoke_test.py` PASS); cross-revision durability verified | **IN PROGRESS** *(`v3.0.0-final` auto-deploys on PR merge)* |
| **6. Engineering Documentation Sync** | `README.md`, `docs/srs.md`, `docs/features.md`, `docs/system-sds.md`, `docs/traceability.md`, `docs/sprints/sprint-3/f-11-contract.md`, and `docs/final-delivery-evidence-log.md` (Parts A–D) fully synchronized | **MET** |
| **7. Configuration & Secret Hygiene** | `docker-compose.yml` (`prisma migrate deploy` + `DEMO_USER_B_PASSWORD`), `server/.env.example`, `client/.env.example` current; **0 real secrets/passwords/tokens** in Git or docs | **MET** |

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
| `v3.0.0-final-rc` (`feat/s3-f11-analytics`) | `567a949` -> `43c7066` -> `132110b` -> `bd0a852` -> `468c6fa` -> `df12174` -> *(Part D docs commit)* | 2026-12-03 – 12-04 | `F-11` Admin Sales Analytics Dashboard + Teammate Review Fixes (`bd0a852`) + Final README/Specs + Consolidated Part A, B, C & D Evidence Log |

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
- **Setup & Docs:** `README.md`, `docker-compose.yml` (เพิ่ม `DEMO_USER_B_PASSWORD` + เปลี่ยนเป็น `prisma migrate deploy`), `server/.env.example`, `client/.env.example`, `docs/sprints/sprint-3/f-11-contract.md`, `docs/features.md`, `docs/srs.md`, `docs/system-sds.md`, `docs/traceability.md`, `docs/final-delivery-evidence-log.md` (รวมเนื้อหา **Part A + Part B + Part C + Part D** และ Work Log ครบแล้ว)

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
