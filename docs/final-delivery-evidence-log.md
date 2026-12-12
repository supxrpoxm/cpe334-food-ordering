# Final Project Delivery — Parts A–D Consolidated Engineering & Evidence Log (`TH-048 FoodOrderingTeam`)

> **Team:** `TH-048 FoodOrderingTeam` — Panuwat Boonsak (`67070501034`, `@supxrpoxm`) & Rattananan Siriponvat (`67070501038`, `@helloiamyok`)  
> **Product:** Good Table — Cloud-Native Food Ordering & Inventory Management System  
> **Repository:** `https://github.com/supxrpoxm/cpe334-food-ordering`  
> **Live Cloud Run URL:** `https://food-ordering-905668196750.asia-southeast1.run.app`  
> **Verified Main / Live Cloud Run Revision:** `main` `8606832` · Cloud Run revision **`food-ordering-00030-htw`** (Partner UAT `TH-040 Pun&Ice` **9/9 PASS** on 9 Dec 2026)  
> **Current Hardening Branch:** `fix/final-audit-and-uat-gaps` (`bd7f960` → targeting immutable release tag **`v3.0.0-final`** on `main` after PR merge & deploy)  
> **Purpose of This File:** Consolidates **(1) Part A (35 pts)**, **(2) Part B (15 pts)**, **(3) Part C (20 pts)**, **(4) Part D (20 pts)**, **(5) Part E Video Plan (10 pts)**, and **(6) the complete chronological Work Log** so zero facts, IDs, dates, or evidence are missed when compiling the final self-contained PDF.

---

# PART A — Final Working Product (35 คะแนน)

## A.1 ตารางสรุปสถานะฟีเจอร์และข้อกำหนดทั้งหมด (Product Completion Table — Sprints 1–3 + Approved Changes)

| Feature ID | Feature Name & Scope | Req IDs | Sprint / Change | Final Status | Automated & Independent UAT Verification |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **F-01** | Product Catalog Browsing (Live Stock & Pricing) | `FR-01` | Sprint 1 | **PASS** | `tests/f01-product-catalog.test.ts` (9/9) + Partner `UAT-01` PASS |
| **F-02** | Customer Order Placement (`requireActiveProducts: true`), My Orders (`/orders`) & Self-Cancellation (`CR #25`) | `FR-02`, `BR-01`, `BR-03` | Sprint 1 + Lab 7 (`CR #25`) + Audit Fix | **PASS** | `tests/f02-order-placement.test.ts` (37/37 on `8606832`; +`STS-F02-19` `bd7f960`) + Partner `UAT-01`/`02` PASS |
| **F-03** | Server-Side Stock Validation, Pricing & Atomic Restock Engine | `BR-01`, `BR-02`, `NFR-02` | Sprint 1 + Lab 7 (`CR #25`) | **PASS** | `tests/f03-stock-pricing-engine.test.ts` (15/15) + Partner `UAT-01`/`02`/`04` PASS |
| **F-04** | Admin Order Status Lifecycle (`/admin/orders` status filter) & Audit History | `FR-03`, `BR-03`, `BR-01` | Sprint 1 + Lab 7 (`CR #25`) + Audit Fix | **PASS** | `tests/f04-admin-order-status.test.ts` (19/19) + Partner `UAT-05` PASS |
| **F-05** | Backend Auth (`HttpOnly` JWT Cookie), RBAC & Data Isolation | `NFR-01` | Sprint 1 + Lab 6/7 | **PASS** | `tests/f05-auth-rbac.test.ts` (19/19) + `lab6-regressions.test.tsx` (5/5) + Partner `UAT-03` PASS |
| **F-07** | Persistent Shopping Cart Management & Atomic Checkout | `FR-04`, `BR-04`, `NFR-01`, `NFR-02` | Sprint 2 | **PASS** | `tests/f07-cart-management.test.ts` (8/8) + Partner `UAT-06` PASS |
| **F-08** | Advanced Catalog Search, Multi-Category Filter (`minPrice`/`maxPrice`) & Parallel Queries | `FR-05`, `NFR-03` | Sprint 2 + Audit Fix | **PASS** | `tests/f08-advanced-search-filter.test.ts` (6/6) + Partner `UAT-06` PASS |
| **F-09** | Mock Payment Gateway Integration (`EX-01`: Idempotency & Guard) | `FR-06`, `BR-05`, `NFR-01`, `NFR-02` | Sprint 2 (`EX-01`) | **PASS** | `tests/f09-mock-payment.test.ts` (8/8) + Partner `UAT-06` PASS |
| **F-06** | Advanced Inventory & Supplier Management (`EX-02`: Row-Locked Restock & Audit Ledger) | `FR-07`, `BR-06`, `NFR-01`, `NFR-02` | Sprint 3 (`EX-02`) | **PASS** | `tests/f06-inventory-supplier.test.ts` (6/6) + Partner `UAT-07` PASS |
| **F-10** | Post-Payment Refund & Return Workflow (`EX-03`: Optional Atomic Restock) | `FR-08`, `BR-07`, `NFR-01`, `NFR-02` | Sprint 3 (`EX-03`) | **PASS** | `tests/f10-refund-return.test.ts` (6/6) + Partner `UAT-08` PASS |
| **F-11** | Admin Sales Analytics Dashboard (Gross/Refund/Net Revenue, Status Breakdown, Top 10, Strict ISO-8601 + `reviewedAt`) | `FR-09`, `NFR-01`, `NFR-03` | Sprint 3 | **PASS** | `tests/f11-admin-analytics.test.ts` (3/3) + Partner `UAT-09` PASS |

> **Honest Scope Disclosure:** ไม่มีฟีเจอร์ใน Baseline ที่ `FAIL`, `SKIPPED`, หรือ `INCOMPLETE` (11/11 features = **PASS**; `141/141` verified automated tests on `8606832` CI + Partner `TH-040` Independent UAT **9/9 PASS** on live Cloud Run `food-ordering-00030-htw`; final hardening commit `bd7f960` adds `STS-F02-19` bringing suite to `142` tests queued for PR CI verification). ขอบเขตที่ตัดออกตาม SRS อย่างชัดเจน (Explicit Exclusions) ได้แก่ Real bank/card settlement (ใช้ `F-09` Mock Payment Gateway แทน), Public self-registration (ใช้ seeded synthetic accounts), และแยก role `STAFF` (`Decision-04`).

---

## A.2 การสาธิต Major Workflows ข้ามทั้ง 3 Sprints (End-to-End Journeys, Transitions, Calculations & Cross-Table Effects)

### Journey 1 — Customer Discovery -> Persistent Cart -> Atomic Checkout -> Mock Payment -> Post-Payment Refund -> Admin Approval & Analytics Impact (`F-01`, `F-08`, `F-07`, `F-03`, `F-09`, `F-10`, `F-11`)
1. **Search & Multi-Filter (`F-01`, `F-08`):** Guest/Customer เปิด `/products` ค้นหา/กรองหลายหมวดหมู่และช่วงราคา (`GET /api/v1/products?search=...&categories=...&inStock=true&minPrice=...&maxPrice=...`) -> แสดงสินค้าเฉพาะ `isActive: true` พร้อมสต็อกจริงจากตาราง `products`
2. **Persistent Cart (`F-07`):** Customer (`customer@example.com`) เพิ่มสินค้าลงตะกร้า (`POST /api/cart/items`) -> บันทึกลง `cart_items`, รีโหลดหน้าแล้วยังอยู่ครบ พร้อมคำนวณราคารวมฝั่ง Server
3. **Atomic Checkout & Order Tracking (`F-07`, `F-02`, `F-03`):** Customer กด Checkout (`POST /api/cart/checkout`) -> ใน `prisma.$transaction` เดียวกัน: ล็อกแถว `products` (`FOR UPDATE`), ตรวจสอบ `isActive: true` และสต็อก, สร้าง `orders` (`status: PENDING`, `totalAmount` จากราคา DB จริง), สร้าง `order_items` (ราคา Snapshot), ลด `products.stockQuantity`, และล้าง `cart_items` ลูกค้าสามารถเปิดดูออเดอร์ย้อนหลังผ่าน `/orders` (*My orders*) ได้ตลอดหลัง Re-login
4. **Mock Payment (`F-09`):** Customer ชำระเงินที่ `/orders/[id]` (`POST /api/orders/:id/pay` ด้วย `MOCK_PROMPTPAY` + `APPROVE` + `idempotencyKey`) -> บันทึก `payments` (`SUCCEEDED`, `providerRef`), เปลี่ยน `orders.status`: **`PENDING -> PAID`**, บันทึก `order_status_history`
5. **Refund Request & Admin Resolution (`F-10`, `F-06`):** Customer ส่งคำขอคืนเงิน (`POST /api/orders/:id/refunds`) -> สร้าง `refund_requests` (`REQUESTED`, ยอดเงินอ่านจาก `orders.totalAmount` เท่านั้น); Admin (`admin@example.com`) อนุมัติพร้อมติ๊กคืนสต็อก (`PATCH /api/v1/admin/refunds/:id` ด้วย `decision: APPROVE`, `restockItems: true`) -> เปลี่ยน `refund_requests.status`: **`REQUESTED -> APPROVED`** (`reviewedAt`, `reviewedById`), คืน `products.stockQuantity` แบบอะตอมิก, และบันทึก `inventory_movements` (`ADJUSTMENT`)
6. **Sales Analytics Verification (`F-11`):** Admin เปิด `/admin/analytics` (`GET /api/v1/admin/analytics/summary?from=...&to=...`) -> แสดง `totalRevenue` (รวมเฉพาะ `PAID`/`SHIPPED`/`COMPLETED`), หัก `refundSummary.refundedAmount` (รวม `APPROVED` refunds ตาม `reviewedAt`) ได้ **`netRevenue = totalRevenue - refundedAmount`** ด้วย `Prisma.Decimal` แม่นยำ, แสดง `ordersByStatus` ครบ 8 สถานะ และอันดับ `topProducts` (ยืนยันจริงใน Partner `UAT-09`: `Gross ฿302.00 - Refund ฿45.00 = Net ฿257.00`)

### Journey 2 — Customer Self-Cancellation (`CR #25`) & Admin Inventory / Supplier Replenishment (`F-02`, `F-03`, `F-04`, `F-06`)
1. **Self-Cancellation & Atomic Restock (`CR #25`):** Customer สร้างออเดอร์ `PENDING` (สต็อกลด; ปฏิเสธสินค้า `isActive: false`) -> กดยกเลิก (`PATCH /api/orders/:id/cancel`) -> `orders.status`: **`PENDING -> CANCELLED`**, บันทึก `order_status_history`, และคืน `products.stockQuantity` กลับเท่าเดิมแบบอะตอมิก (กัน Race/Double-Cancel ด้วย Conditional Update)
2. **Low-Stock Alert, Supplier Registration & Atomic Restock (`F-06`):** Admin เปิด `/admin/inventory` -> ดู Low-Stock Alerts (`GET /api/v1/admin/inventory/low-stock?threshold=5`), เพิ่ม Supplier (`POST /api/v1/admin/suppliers` ป้องกันชื่อซ้ำแบบ Case-Insensitive ระดับ DB), เติมสต็อกสินค้าหมด (`POST /api/v1/admin/inventory/restock`) -> ล็อก `products`, เพิ่ม `stockQuantity`, บันทึก `inventory_movements` (`RESTOCK`, `previousStock -> newStock`), และลูกค้าสั่งสินค้าชิ้นนั้นได้ทันที

---

## A.3 การจัดการข้อผิดพลาดและปฏิเสธตามกฎ (Rule Rejection & Boundary Cases)

| Case ID | Feature / Rule | Input / Invalid Action | Expected & Verified Backend Response | Automated Test & UAT Proof |
| :--- | :--- | :--- | :--- | :--- |
| `RJ-01` | `F-03` / `BR-02` | Client ส่ง `unitPrice`/`price` ปลอมตอนสร้างออเดอร์หรือใส่ตะกร้า | `400 CLIENT_PRICE_NOT_ALLOWED` (ไม่มี DB write) | `STS-F02-04`, `STS-F07-03`, Partner `UAT-04` |
| `RJ-02` | `F-03` / `BR-01` | สั่งซื้อเกินสต็อกคงเหลือ หรือสั่งสินค้าที่ปิดขาย (`isActive: false`) หรือแข่งกันซื้อชิ้นสุดท้าย | `409 INSUFFICIENT_STOCK` / `404 PRODUCT_NOT_FOUND` (ไม่ตัดสต็อกรายการอื่น) | `STS-F03-01/04`, `STS-F02-11/19`, Partner `UAT-02` |
| `RJ-03` | `F-04` / `BR-03` | Admin ข้ามสถานะผิดกฎ (`SHIPPED -> PAID`) หรือยกเลิกซ้ำหลัง `CANCELLED` | `400 INVALID_STATUS_TRANSITION` (ไม่คืนสต็อกซ้ำ, ไม่เขียน history) | `STS-F04-02/06`, `STS-F02-14/16`, Partner `UAT-01`/`05` |
| `RJ-04` | `F-09` / `BR-05` | ส่ง `amount` ปลอมตอนจ่ายเงิน (`400`) หรือ Simulate Decline (`402`) หรือจ่ายซ้ำ (`409`) | `400 CLIENT_AMOUNT_NOT_ALLOWED` / `402 PAYMENT_DECLINED` / `409 PAYMENT_ALREADY_PROCESSED` | `STS-F09-02/03/04`, Partner `UAT-06` |
| `RJ-05` | `F-06` / `BR-06` | เพิ่ม Supplier ชื่อซ้ำต่างตัวพิมพ์เล็ก/ใหญ่หรือมีเว้นวรรค (`uat-th040-supplier-1659`) | `409 DUPLICATE_SUPPLIER` (บังคับด้วย DB unique index `suppliers_name_lower_key`) | `STS-F06-01`, Partner `UAT-07` (`ภาพที่ 2`) |
| `RJ-06` | `F-10` / `BR-07` | ขอคืนเงินออเดอร์ `PENDING`/`CANCELLED` หรือขอซ้ำ / อนุมัติซ้ำพร้อมกัน | `400 REFUND_NOT_ELIGIBLE` / `409 REFUND_ALREADY_EXISTS` / `409 REFUND_ALREADY_RESOLVED` | `STS-F10-02/04`, Partner `UAT-08` |
| `RJ-07` | `F-11` / `FR-09` | ส่งวันที่ไม่ใช่ ISO-8601 (`2026/12/01`, `Dec 1 2026`), วันที่ไม่มีจริง (`2026-02-30T10:00:00.000Z`), หรือช่วงย้อนกลับ (`from > to`) | `400 VALIDATION_ERROR` | `STS-F11-02`, Partner `UAT-09` |

---

## A.4 การเก็บข้อมูลถาวร (Persistence Proof)

- **Database Engine:** Cloud SQL PostgreSQL 16 (แยกจาก stateless Cloud Run container) และ Docker volume `postgres_data` ในเครื่อง ผ่าน 11 ตาราง + 5 Additive Migrations
- **หลักฐานยืนยัน Persistence บนเว็บจริง:**
  1. Partner `TH-040` ยืนยันเมื่อ 9 ธ.ค. 2026 บน revision `food-ordering-00030-htw`: รายการ `/cart` คงอยู่หลัง reload, การเปลี่ยนสถานะ `SHIPPED` และ `APPROVED` refund พร้อมโน้ตของ Admin ยังคงอยู่เมื่อ Customer login ใหม่, และข้อมูลเดิมของทีม (`5D7097EE`, `7486F1B3`) ที่สร้างตั้งแต่ 3 ธ.ค. บน Cloud SQL ยังคงอยู่ครบในหน้า `/admin/refunds` (`uat08-admin-approved-restock.jpg`) หลัง Redeploy
  2. ผู้ใช้ Customer สามารถเปิด `/orders` (*My orders*) เพื่อดึงออเดอร์ทั้งหมดของตนเองจาก PostgreSQL (`GET /api/orders`) หลัง Logout/Re-login ได้โดยตรง

---

## A.5 ระบบยืนยันตัวตนและสิทธิ์ระดับ Backend (Auth, Roles & Ownership — API Evidence Matrix)

| Protected Endpoint (Sprint 1–3) | Unauthenticated (No/Invalid/Expired Cookie) | Forbidden Role (`CUSTOMER` vs `ADMIN`) | Cross-User Ownership (`customer-b` -> `customer`'s record) | Automated Test & UAT Proof |
| :--- | :---: | :---: | :---: | :--- |
| `GET /api/auth/me` | `401 UNAUTHENTICATED` | Permitted (own profile) | Own JWT identity only | `REG-24-ME-01`, `REG-24-ME-02` (`lab6-regressions.test.tsx`) |
| `GET/POST/PATCH/DELETE /api/cart/*` (`F-07`) | `401 UNAUTHORIZED` | `ADMIN` -> `403 FORBIDDEN_ROLE` | Forged `userId` -> `403 FORBIDDEN_RESOURCE`; isolated cart | `STS-F07-07` |
| `POST /api/orders`, `GET /api/orders/:id` (`F-02`) | `401 UNAUTHORIZED` | `ADMIN` cannot place (`403 FORBIDDEN_ROLE`) | `customer-b` reading `customer`'s order -> `403 FORBIDDEN_RESOURCE` | `STS-F05-06/12`, Partner `UAT-03` (`ภาพที่ 5`) |
| `PATCH /api/orders/:id/cancel` (`CR #25`) | `401 UNAUTHORIZED` | `ADMIN` -> `403 FORBIDDEN_ROLE` | `customer-b` cancelling `customer`'s order -> `403 FORBIDDEN_RESOURCE` | `STS-F02-18`, `STS-F05-13`, Partner `UAT-03` |
| `POST /api/orders/:id/pay`, `GET .../payments` (`F-09`) | `401 UNAUTHORIZED` | `ADMIN` cannot pay (`403 FORBIDDEN_ROLE`) | `customer-b` paying/viewing `customer`'s order -> `403 FORBIDDEN_RESOURCE` | `STS-F09-07`, Partner `UAT-03` |
| `POST/GET /api/orders/:id/refunds` (`F-10`) | `401 UNAUTHORIZED` | `ADMIN` cannot submit (`403 FORBIDDEN_ROLE`) | `customer-b` requesting/viewing `customer`'s refund -> `403 FORBIDDEN_RESOURCE` | `STS-F10-06`, Partner `UAT-03` |
| `GET/PATCH /api/v1/admin/orders/*` (`F-04`) | `401 UNAUTHORIZED` | `CUSTOMER` -> `403 FORBIDDEN_ROLE` | N/A (Admin-only) | `STS-F04-01/08`, Partner `UAT-03` |
| `GET/POST /api/v1/admin/suppliers`, `/inventory/*` (`F-06`) | `401 UNAUTHORIZED` | `CUSTOMER` -> `403 FORBIDDEN_ROLE` | N/A (Admin-only) | `STS-F06-06` |
| `GET/PATCH /api/v1/admin/refunds/*` (`F-10`) | `401 UNAUTHORIZED` | `CUSTOMER` -> `403 FORBIDDEN_ROLE` | N/A (Admin-only) | `STS-F10-06` |
| `GET /api/v1/admin/analytics/summary` (`F-11`) | `401 UNAUTHORIZED` | `CUSTOMER` -> `403 FORBIDDEN_ROLE` | N/A (Admin-only) | `STS-F11-03`, Partner `UAT-09` |

---

## A.6 รูปแบบคำบรรยายใต้ภาพสำหรับใส่ใน Final PDF (PDF Caption Template & Final Capture List)

ทุกภาพหน้าจอ / API Screen Dump ใน Part A ต้องระบุครบ 6 ช่อง:
`Feature/AC ID` · `Role` · `Starting Conditions` · `Steps` · `Expected vs Actual Result` · `Tested Version (v3.0.0-final + Merge SHA + Cloud Run Revision)`

**ชุดภาพหลักฐาน Final Part A ที่เตรียมประกอบเล่ม (ใช้ร่วมกับ 5 ภาพจาก Partner UAT + แคปเพิ่มบน `v3.0.0-final`):**
1. **End-to-End Customer & Refund/Analytics Flow:** `uat06-pay-approved-paid.jpg`, `uat08-admin-approved-restock.jpg`, `uat09-admin-analytics-filtered.jpg` (+ ภาพ `/orders` My orders หน้าใหม่)
2. **Persistence After Refresh / Re-login:** `/cart` หรือ `/orders/[id]` หลัง refresh พร้อม DevTools Network `200 OK`
3. **Rule Rejection + JSON Body:** `uat07-duplicate-supplier-rejected.jpg` + DevTools `400 VALIDATION_ERROR` (`F-11` invalid date) + `409 INSUFFICIENT_STOCK`
4. **Backend Access Control (ครบทั้ง 3 แบบ):** DevTools / `curl` แสดง `401 UNAUTHORIZED` (Guest), `403 FORBIDDEN_ROLE` (`CUSTOMER -> /api/v1/admin/analytics/summary`), และ `403 FORBIDDEN_RESOURCE` (`customer-b -> /api/orders/<A-id>` + `uat03-customerB-order-of-A-denied.jpg`)

---

# PART B — Engineering Process and Team Evidence (15 คะแนน)

## B.1 ห่วงโซ่กระบวนการพัฒนาตลอดทั้ง 3 Sprints (End-to-End Engineering Chain)

ทีม `TH-048 FoodOrderingTeam` รักษากระบวนการวิศวกรรมซอฟต์แวร์ต่อเนื่องครบทั้ง 3 Sprints (รวม 105 commits บน `fix/final-audit-and-uat-gaps` ภายใต้ Branch Protection Ruleset ของ `main`):

1. **Requirements & Pre-Implementation Contracts ก่อนเขียนโค้ด:**
   - Sprint 1: `docs/srs.md`, `docs/features.md`, `docs/system-sds.md`, `docs/sprints/plan.md`, `docs/sprints/sprint-1/f-01..05-contract.md` (PRs `#1`–`#6`, `1182b83`–`3bee2df`)
   - Lab 7 (`CR #25`): `docs/lab7-change-contract.md` (`e9ccf02`)
   - Sprint 2 (`F-07`–`F-09`): Pre-implementation contracts & STS (`cf68c8d` ผูก Issues `#27`, `#28`, `#29`)
   - Sprint 3 (`F-06`, `F-10`, `F-11`): Pre-implementation contracts & STS (`bfbfd17`, `docs/sprints/sprint-3/f-06-contract.md`, `f-10-contract.md`, `f-11-contract.md`)
2. **Issues & Bounded Feature/Fix Branches:** ทุกงานแตก branch แยกขอบเขตชัดเจน เช่น `feat/sprint1-implementation`, `refactor/2-cloud-ready`, `build/3-docker`, `ci/4-pr-checks`, `chore/food-ordering-cloud-resources`, `feat/lab7-order-cancellation`, `feat/f07-sprint2`, `feat/f08-sprint2`, `feat/f09-sprint2`, `feat/s3-inventory-and-refunds`, `feat/s3-f11-analytics`, `fix/final-audit-and-uat-gaps`
3. **Meaningful Automated Tests (TDD Red → Green):** เขียน Integration Test บน PostgreSQL 16 จริงให้ล้มเหลว (**RED**) ก่อนเขียนโค้ด แล้วจึงเขียนโค้ดให้ผ่าน (**GREEN**) ทุกฟีเจอร์และทุก Defect (`141/141` PASS บน `8606832` + `STS-F02-19` RED `c09935f` → fix `bd7f960`)
4. **Substantive Bidirectional Peer Code Reviews:** สลับกันเขียนและรีวิวโค้ดทั้ง 2 คน (`@helloiamyok` รีวิวและอนุมัติ PR `#26`, `#30`, `#31`, `#32` ของ `@supxrpoxm`; `@supxrpoxm` รีวิว PR `#33` และ PR `#34`–`#36` ของ `@helloiamyok` และพบ Defect จริงที่นำไปสู่ commit แก้ไข `713aca9`, `bd0a852`, และ audit fixes `bd7f960`)
5. **Staging Integration, CI Gate & Protected `main` Releases:**
   - ใน **Sprint 1 (`PR #8` → `staging` → `PR #9` `011fa42`)** และ **Lab 5 (`PR #19` `bf2c67b` → `main`)** ทีมรวมโค้ดผ่าน `staging` branch ก่อนขึ้น `main`
   - ตั้งแต่ **Lab 6, Lab 7 (`PR #26`), Sprint 2 (`PR #30`–`#32`), และ Sprint 3 (`PR #33`–`#36`)** เพื่อหลีกเลี่ยง branch drift และใช้งาน GitHub Branch Protection + `Deploy demo` บน `main` ตาม `deploy.yml` ทีมจึงเปลี่ยนมาใช้รูปแบบ Feature Branch → Required Peer Review + Green `test-and-docker` CI → Protected `main` → Auto-Deploy ขึ้น Cloud Run และติด Immutable Git Tags (`v1.0.0-sprint1`, `v2.0.0-sprint2`, `v2.1.0-d2-rc1`, เป้าหมาย `v3.0.0-final`)

---

## B.2 ตารางประวัติการพัฒนาและการปล่อยเวอร์ชัน (Release / History Table — Sprints 1–3)

| Release / Milestone | Date (ICT) | Git Tag / Commit SHA | PR / Branch | Author / Reviewer | Key Scope & Verification Status |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **Baseline Specs (S1)** | 2026-11-07 – 11-10 | `1182b83` – `3bee2df` | PRs `#1`–`#6` (`docs/part-a..e`) | Both (`@supxrpoxm` & `@helloiamyok`) | SRS, System/Component SDS, 3-Sprint Plan, Feature Contracts `F-01`–`F-05` |
| **Sprint 1 Release** | 2026-11-12 | Tag `v1.0.0-sprint1` (`011fa42`) | PR `#8` → `staging` → PR `#9` | `@supxrpoxm` / `@helloiamyok` | Core Vertical Slice `F-01`–`F-05` |
| **Lab 5 Cloud & CI/CD** | 2026-11-13 – 11-19 | `b071970` → `bf2c67b` → `c140c16` | PRs `#10`, `#11`, `#14`, `#17`–`#21` (`staging` → `main`) | `@helloiamyok` / `@supxrpoxm` | Unified Docker, `ci-docker.yml`, `deploy.yml` (WIF), Cloud Run + Cloud SQL |
| **Lab 6 Partner UAT & Fixes** | 2026-11-27 – 11-29 | `ab3e0cc` → `09c173b` → `40b8632` | Issues `#23`, `#24` (`food-ordering-00013-7xn`) | `@supxrpoxm` / Partner `TH-040 Pun&Ice` | Fixed order redirect (`#23`), `/api/auth/me` & seed upsert (`#24`); 5/5 Lab 6 regressions PASS |
| **Lab 7 Controlled CR #25** | 2026-11-29 – 11-30 | `f84d19a` (`v1.1-lab7-cr#25`) | Issue `#25` → PR `#26` (`feat/lab7-order-cancellation`) | `@supxrpoxm` / `@helloiamyok` | Customer self-cancel (`PENDING -> CANCELLED`) + Atomic restock; Cloud Run `food-ordering-00014-98t` |
| **Sprint 2 Release** | 2026-12-02 – 12-03 | Tag `v2.0.0-sprint2` (`d8bdcb9`) | Issues `#27`–`#29` → PRs `#30` (`7f4962b`), `#31` (`b6bbeb0`), `#32` (`644555f`) | `@supxrpoxm` / `@helloiamyok` | `F-07` Cart, `F-08` Search/Filter, `F-09` Mock Payment Gateway; `126/126` PASS |
| **Deliverable 2 RC (S3 Part 1)** | 2026-12-03 | Tag `v2.1.0-d2-rc1` (`201d14c`) | PR `#33` (`feat/s3-inventory-and-refunds`) | `@helloiamyok` / `@supxrpoxm` | `F-06` Inventory/Suppliers (`713aca9`) & `F-10` Refunds (`39fd15b`); Cloud Run `food-ordering-00027-xpn` (`Deploy demo` `#29`) |
| **`F-11` Analytics & Parts A–D** | 2026-12-03 – 12-12 | `44d8e4a` → `73666f7` → `8606832` → `5b81592` | PRs `#34`, `#35`, `#36`, `#37` (`feat/s3-f11-analytics`) | `@helloiamyok` / `@supxrpoxm` | `F-11` Analytics (`bd0a852`) + Parts A–D (`3f70955`); **`141/141` PASS**; Cloud Run **`food-ordering-00030-htw`**; Partner UAT **9/9 PASS** (9 Dec) |
| **Final Audit & UAT Hardening** | 2026-12-12 | `c09935f` → `bd7f960` → *(Target Tag `v3.0.0-final`)* | `fix/final-audit-and-uat-gaps` → Final PR | `@helloiamyok` / `@supxrpoxm` | Active-product guard on `POST /api/orders` (`STS-F02-19`), Customer `/orders` page, UI status/price filters, status-aware headings, CI 142 checks & Part D/E docs |

---

## B.3 ตัวอย่าง Issue / PR Chain 2 ชุดจากคนละ Sprint (Selected Issue/PR Chains Across Different Sprints)

> **Chain Selection Note:** เลือก 2 สายงานจากคนละ Sprint ที่สลับ Author/Reviewer ทั้ง 2 คน และมีเลข Issue/PR/Commit/Review ID ครบถ้วน พร้อมหลักฐาน Sprint 3 PR `#33`/`#34` ที่พบ Defect จริงจาก Peer Review:

### Chain 1 (Sprint 1 Maintenance / Lab 7): `CR #25` Order Cancellation & Atomic Stock Restoration — `Issue #25` → `PR #26`
- **Sprint / Feature:** Sprint 1 Maintenance (`Lab 7`) · `F-02` / `F-03` / `F-04` (`FR-02`, `FR-03`, `BR-01`, `BR-03`, `NFR-01`, `NFR-02`)
- **Branch:** `feat/lab7-order-cancellation`
- **Author / Reviewer:** Author: **Panuwat Boonsak (`@supxrpoxm`)** · Reviewer & Merger: **Rattananan Siriponvat (`@helloiamyok`)**
- **Chronological Chain (Real IDs & Dates):**
  1. **GitHub Issue & Contract Change (2026-11-29):** Issue `#25` & Contract revision `e9ccf02` (`docs/lab7-change-contract.md`).
  2. **TDD RED (2026-11-29):** `6e70abe` (`test(cr-25): add failing RED tests for stock restoration and customer cancellation`) failed against pre-CR service.
  3. **Implementation & GREEN (2026-11-29):** `6b1ea89` implemented atomic `Product.stockQuantity` restoration on cancellation and `PATCH /api/orders/:id/cancel`, passing `STS-F02-13`..`18` and `STS-F04-05`..`08` (`104/104` total).
  4. **Peer Review, CI Gate & Cloud Run Release (2026-11-30):** Merged via [PR #26](https://github.com/supxrpoxm/cpe334-food-ordering/pull/26) into protected `main` (`f84d19a`, `test-and-docker` CI green) → `Deploy demo` `#46287887898` → Cloud Run `food-ordering-00014-98t`.

### Chain 2 (Sprint 2): `F-09` Mock Payment Gateway Integration (`EX-01`) — `Issue #29` → `PR #32` → `v2.0.0-sprint2`
- **Sprint / Feature:** Sprint 2 · `F-09` (`FR-06`, `BR-05`, `NFR-01`, `NFR-02`)
- **Branch:** `feat/f09-sprint2`
- **Author / Reviewer:** Author: **Panuwat Boonsak (`@supxrpoxm`)** · Reviewer & Merger: **Rattananan Siriponvat (`@helloiamyok`)**
- **Chronological Chain (Real IDs & Dates):**
  1. **GitHub Issue & Pre-Impl Contract (2026-12-02):** Issue [#29](https://github.com/supxrpoxm/cpe334-food-ordering/issues/29) & contract `cf68c8d`.
  2. **TDD RED (2026-12-03):** `878648c` added `tests/f09-mock-payment.test.ts` (`8 failed | 113 passed`), log recorded in `fe0d2b7`.
  3. **Implementation & TDD GREEN (2026-12-03):** `c0c1ac2` added migration `20261203000000_add_payments`, `mockPaymentGateway.ts`, `paymentService.ts`, `/orders/[id]` payment UI (`121/121` + `5/5` GREEN).
  4. **Substantive Peer Review (2026-12-03 00:21:40 ICT):** Review [#6155723588](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32#pullrequestreview-6155723588) (`APPROVED`) verified server amount enforcement, idempotency replay safety, single-winner concurrency guard, DB rollback, and RBAC/ownership isolation.
  5. **CI Check & Tag Release (2026-12-03 00:21:48 ICT):** Merged [PR #32](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32) (`644555f`) and tagged **`v2.0.0-sprint2`** (`d8bdcb9`).

### Supplementary Sprint 3 Substantive Review Evidence (`PR #33` & `PR #34`)
- **PR `#33` (`feat/s3-inventory-and-refunds` — Author `@helloiamyok` / Reviewer `@supxrpoxm`, merged `2026-12-03 12:14:51 +0700` @ `201d14c`):** Opened directly against Sprint 3 pre-impl contract commit `bfbfd17` *(without a separate GitHub Issue number)*. `@supxrpoxm` **blocked merge** after catching a case-sensitive unique index + concurrent race in `20261203010000_add_suppliers_and_inventory_movements/migration.sql:33`; fixed in commit `713aca9` (`2026-12-03 12:04:45 +0700`) with `normalized_name` + `suppliers_name_lower_key` + concurrent `Promise.all` test, then approved and deployed to Cloud Run `food-ordering-00027-xpn` (`v2.1.0-d2-rc1`).
- **PR `#34` (`feat/s3-f11-analytics` — Author `@helloiamyok` / Reviewer `@supxrpoxm`, merged `2026-12-03 19:50:33 +0700` @ `44d8e4a`):** `@supxrpoxm` caught JS `new Date()` accepting non-ISO dates and `createdAt` vs `reviewedAt` refund date filtering -> fixed in `bd0a852` (`2026-12-03 19:06:05 +0700`), then approved & deployed via PRs `#34`–`#36` (`8606832`) to Cloud Run `food-ordering-00030-htw`.

---

## B.4 หลักฐาน TDD (Red → Green) และการเปลี่ยนแปลง Contract (Contract Revisions)

### 1. TDD Red → Green Summary Across All Sprints
| Feature / CR | Sprint | TDD RED Commit | Observed RED Failure | TDD GREEN Commit | Post-Review / Audit Fix | Verified Result |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `CR #25` Self-Cancel & Restock | S1/Lab 7 | `6e70abe` | `STS-F02-13`..`18`, `STS-F04-05`..`08` failed | `6b1ea89` (`f84d19a`) | — | 104/104 PASS (`v1.1-lab7-cr#25`) |
| `F-07` Persistent Cart | Sprint 2 | `cbac795` | 8/8 failed (`404` on `/api/cart*`) | `16d7e21` (`7f4962b`) | — | 112/112 PASS (`v2.0.0-sprint2`) |
| `F-08` Search & Filter | Sprint 2 | `bc05c80` | 6/6 failed (`404` `/categories`) | `62d32c0` (`b6bbeb0`) | `bd7f960` (`minPrice`/`maxPrice` UI) | 118/118 PASS (`v2.0.0-sprint2`) |
| `F-09` Mock Payment (`EX-01`) | Sprint 2 | `878648c` | 8/8 failed (`404` on `/pay`, `/payments`) | `c0c1ac2` (`644555f`) | — | 126/126 PASS (`v2.0.0-sprint2`) |
| `F-06` Inventory/Suppliers (`EX-02`) | Sprint 3 | `f032830` | 6/6 failed (`404` on `/admin/suppliers`, `/inventory`) | `095ca3c` | `713aca9` (case-insensitive DB race fix) | 132/132 PASS (`v2.1.0-d2-rc1`) |
| `F-10` Refund/Return (`EX-03`) | Sprint 3 | `e604240` | 6/6 failed (`404` on `/refunds`) | `39fd15b` (`201d14c`) | — | 138/138 PASS (`v2.1.0-d2-rc1`) |
| `F-11` Sales Analytics | Sprint 3 | `567a949` | 3/3 failed (`expected 404 to be 200/401`) | `43c7066` | `bd0a852` (strict ISO-8601 + `reviewedAt` fix) | **141/141 PASS** (`8606832`) |
| `STS-F02-19` Active Product Order Guard | Final Audit | `c09935f` | `POST /api/orders` allowed `isActive: false` | `bd7f960` (`requireActiveProducts: true`) | — | CI `test-and-docker` verifying `142/142` |

### 2. Observed `F-11` TDD RED → GREEN Console Output
- **RED (`567a949`, `npx vitest run tests/f11-admin-analytics.test.ts` on PostgreSQL 16 — 2026-12-03):**
  - `× STS-F11-01 ... -> expected 404 to be 200`
  - `× STS-F11-02 ... -> expected 404 to be 200`
  - `× STS-F11-03 ... -> expected 404 to be 401`
  - Summary: `Test Files  1 failed (1) | Tests  3 failed (3)` *(genuine RED before route existed)*
- **GREEN (`bd0a852`, `npx vitest run` on PostgreSQL 16 — 2026-12-03):**
  ```text
   ✓ tests/f11-admin-analytics.test.ts (3 tests) 1688ms
     ✓ F-11 Admin Sales Analytics Dashboard > STS-F11-01 computes accurate aggregated revenue, net revenue, status breakdown, refund summary, and top products excluding cancelled/unpaid orders  713ms
     ✓ F-11 Admin Sales Analytics Dashboard > STS-F11-02 filters metrics accurately by strict ISO-8601 date range, attributes resolved refunds by reviewedAt across multiple approved refunds, and rejects non-ISO/invalid/inverted ranges with 400 VALIDATION_ERROR  580ms
     ✓ F-11 Admin Sales Analytics Dashboard > STS-F11-03 enforces 401 UNAUTHORIZED for unauthenticated/invalid tokens and 403 FORBIDDEN_ROLE for Customers  393ms
   Test Files  11 passed (11) | Tests  136 passed (136) (+ 5/5 Lab 6 = 141/141 PASS)
  ```

### 3. Recorded & Justified Contract Changes (`REV-01`–`REV-08`)
| Revision | Version / Commit | Date | Change & Engineering Justification |
| :--- | :--- | :---: | :--- |
| `REV-01` | `v1.0.0-sprint1` (`011fa42`) | 2026-11-12 | Accepted Sprint 1 baseline (`F-01`–`F-05`); recorded `Decision-04` (`CUSTOMER` + `ADMIN` only). |
| `REV-02` | Lab 5 (`c140c16`) | 2026-11-19 | Added `/api/health`, `/api/ready`, formal Prisma SQL migration `20261119000000_init`, Docker/Cloud Run WIF pipeline. |
| `REV-03` | Lab 6 (`09c173b` / `40b8632`) | 2026-11-28 | Added `/api/auth/me`, `/orders/[id]`, seed password/role refresh, and `customer-b@example.com` (`#23`/`#24`). |
| `REV-04` | `v1.1-lab7-cr#25` (`f84d19a`) | 2026-11-30 | Jointly approved CR #25: customer `PENDING` self-cancel + atomic restock; zero schema migration. |
| `REV-05` | `v2.0.0-sprint2` (`d8bdcb9`) | 2026-12-03 | Added Sprint 2 contracts (`FR-04`–`06`, `BR-04`–`05`, `NFR-03`) replacing `EX-01` (`F-09`); added `cart_items` & `payments`. |
| `REV-06` | `v2.1.0-d2-rc1` (`201d14c`) | 2026-12-03 | Added Sprint 3 `F-06`/`F-10` contracts replacing `EX-02`/`EX-03`; strengthened `BR-06` (`713aca9` case-insensitive DB guard). |
| `REV-07` | `8606832` (`bd0a852` / PR `#34`) | 2026-12-03 – 12-04 | Finalized `F-11` contract (`f-11-contract.md`): strict ISO-8601 parser & `reviewedAt` refund attribution per PR review. |
| `REV-08` | `fix/final-audit-and-uat-gaps` (`bd7f960`) | 2026-12-12 | Added active-product enforcement (`requireActiveProducts: true`) on `POST /api/orders` (`STS-F02-19`), Customer `/orders` My Orders page, UI filters, status-aware headings, and clean Sprint 1/3 contracts. |

---

## B.5 ตารางแบ่งงานสมาชิกทั้ง 2 คน และคำประกาศการใช้ AI (Single-Source — ใส่ครั้งเดียวใน PDF แล้วอ้างอิงเลขหน้า)

### Team Contribution Table (Verified from `git shortlog -sn HEAD` on `fix/final-audit-and-uat-gaps`: 106 Commits Pre-Final-Merge)
| Student | ID & GitHub | Git Commits | Primary Technical & Engineering Contributions Across Sprints 1–3 |
| :--- | :--- | :---: | :--- |
| **Panuwat Boonsak** (ภานุวัฒน์ บุญศักดิ์) | `67070501034` · `@supxrpoxm` | **48 commits** (45.3%) | • **Sprint 1:** Core transactional stock/pricing engine (`orderService.ts`), order/admin APIs & UI (`F-01`–`F-04`), Sprint 1 release (`PR #9`, `v1.0.0-sprint1`).<br>• **Lab 6 & Lab 7:** Resolved UAT defects `#23`/`#24` (`ab3e0cc`), added Lab 6 regressions (`40b8632`), authored `CR #25` (`PR #26`).<br>• **Sprint 2:** Authored contracts, TDD RED/GREEN suites, migrations, APIs, and UI for **`F-07`** (PR `#30`), **`F-08`** (PR `#31`), **`F-09`** (PR `#32`); tagged `v2.0.0-sprint2`.<br>• **Sprint 3 Reviews & Audit:** Substantive peer reviews on **PR `#33`**, **PRs `#34`–`#37`**, and comprehensive pre-submission technical audit; coordinated GCP Cloud Run & Partner `TH-040` UAT. |
| **Rattananan Siriponvat** (รัตนนันทน์ สิริพลวัฒน์) | `67070501038` · `@helloiamyok` | **58 commits** (54.7%) | • **Sprint 1 & Lab 5:** Auth/RBAC (`F-05`), baseline SRS/SDS/RTM specs (PRs `#1`–`#6`), cloud-ready refactoring, Docker, GitHub Actions CI/CD (`ci-docker.yml`, `deploy.yml`, WIF), Cloud Run/Cloud SQL setup (`PRs #10`–`#21`).<br>• **Lab 7 & Sprint 2 Reviews:** Substantive PR reviews & merges for Lab 7 `PR #26` and Sprint 2 PRs (`#30`, `#31`, `#32`).<br>• **Sprint 3 & Final Hardening:** Authored contracts, TDD RED/GREEN suites, migrations, APIs, and UI for **`F-06`**, **`F-10`** (`PR #33`, fix `713aca9`), **`F-11`** Analytics (`PRs #34`–`#36`, fix `bd0a852`), and Final Audit Fixes (`bd7f960`: active-product order guard, Customer `/orders` page, UI filters, CI expansion, README & contract sync). |

### AI-Use Declaration (Single-Source Declaration — Cross-Reference by Page Number Elsewhere in PDF)
- **Tools & Scope of Assistance:** AI coding and documentation assistants helped scaffold Express/Next.js components, draft specification/contract tables, suggest Vitest edge cases (concurrency & strict ISO-8601 tests), and format HTML/PDF reports. During Partner UAT (`TH-040`, 9 Dec 2026), the partner tester typed credentials and controlled tests manually while using Claude Chromium assistance only to issue API negative checks and record logs as instructed.
- **Human Verification & Responsibility:** Both students (`67070501034`, `67070501038`) designed all business rules and architecture, caught real implementation bugs during bidirectional code reviews (`713aca9`, `bd0a852`, `bd7f960`), executed automated tests and cloud deployments themselves, and accept full responsibility for all code, evidence, and claims in this report.

---

# PART C — Final Requirements and Verification Traceability (20 คะแนน)

## C.1 แผนผังเอกสารวิศวกรรมฉบับสมบูรณ์ในภาคผนวก (Final PDF Appendices Map & Cross-References)

| Appendix ID | Required Engineering Document | Repository Source File (Up-to-Date & Aligned) | Version / Sync Commit | Contents Included in PDF Appendix | PDF Page Ref |
| :---: | :--- | :--- | :---: | :--- | :---: |
| **App. C-1** | **Final Software Requirements Specification (SRS)** | `docs/srs.md` | `v3.0.0-final-rc` (`bd7f960`) | Stakeholder brief, 3 Actors, Sprints 1–3 scope, Explicit Exclusions, `FR-01`–`09`, `BR-01`–`07`, `NFR-01`–`03` | *TBD on PDF build* |
| **App. C-2** | **Final Feature Inventory** | `docs/features.md` | `v3.0.0-final-rc` (`bd7f960`) | Complete 11-feature inventory (`F-01`–`F-11`) mapped to requirements, sprints, actors & status | *TBD on PDF build* |
| **App. C-3** | **Final System-Level SDS** | `docs/system-sds.md` | `v3.0.0-final-rc` (`bd7f960`) | 3-tier architecture (incl. `/orders` page & analytics routes), 11 tables, 5 migrations, complete Access Matrix, Cloud Run topology | *TBD on PDF build* |
| **App. C-4** | **Sprint 1 & Lab 7 CR #25 Feature Contracts (AC/STS)** | `docs/sprints/sprint-1/f-01-contract.md` .. `f-05-contract.md` + `docs/lab7-change-contract.md` | Updated (`PR #8/#9` links, JSON types, Sprint 2/3 cross-refs, `STS-F02-19`) | Full `F-01`–`F-05` + `CR #25` contracts, UI/API/DB, AC & STS | *TBD on PDF build* |
| **App. C-5** | **Sprint 2 Feature Contracts (AC/STS)** | `docs/deliverable-2/02_part_b_sprint2.md` (§1.1–§1.3) | `v2.0.0-sprint2` (`d8bdcb9`) | Full `F-07` Cart, `F-08` Search/Filter, `F-09` Mock Payment (`EX-01`) contracts, AC & STS | *TBD on PDF build* |
| **App. C-6** | **Sprint 3 Feature Contracts (AC/STS)** | `docs/sprints/sprint-3/f-06-contract.md`, `f-10-contract.md`, `f-11-contract.md` | Final Clean (`713aca9`, `bd0a852`, `/admin/analytics` UI) | Clean Final `F-06` (`normalizedName` + `suppliers_name_lower_key`), `F-10`, and `F-11` (with UI spec) contracts, AC & STS | *TBD on PDF build* |

> **Note:** Exclude frozen Deliverable 2 snapshot `docs/deliverable-2/04_part_d_traceability.md` (which marked `F-11` as Planned) from Final PDF; use `docs/traceability.md` and `docs/sprints/sprint-3/*`.

---

## C.2 ตารางตามรอยข้อกำหนดครบทุก ID (Final Requirement-to-Verification Traceability Matrix — All 19 Baseline IDs)

> Synchronized verbatim with `docs/traceability.md` (`v3.0.0-final-rc`). All 19 baseline IDs (`FR-01`–`FR-09`, `BR-01`–`BR-07`, `NFR-01`–`NFR-03`) are mapped below. Observed automated pass count on `8606832`: **141/141 PASS** (`136` integration + `5` Lab 6) + **Partner UAT 9/9 PASS** (`food-ordering-00030-htw`). Post-edit `bd7f960` adds `STS-F02-19` (`137 + 5 = 142` tests, verified locally by `typecheck` + `build` + `5/5 Lab 6`; full Postgres run queued in `test-and-docker` CI on PR).

| Req ID | Feature / Responsibility | Sprint | AC or Measurable Target | Planned Test | Actual Verification (File / Method) | Final Result & Version |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| **`FR-01`** | `F-01` Product Catalog Browsing | Sprint 1 | `AC-F01-01`–`03` | `STS-F01-01`–`03` | `tests/f01-product-catalog.test.ts` (9) + Partner `UAT-01` | **PASS** (`8606832` + UAT `9/9`) |
| **`FR-02`** | `F-02` Order Placement, `/orders`, Self-Cancel (`CR #25`) | Sprint 1 + Lab 7 | `AC-02`, `AC-02.1`–`02.6` | `STS-F02-01`–`19`; `REG-23-*` | `tests/f02-order-placement.test.ts` (37 on `8606832`; +`STS-F02-19` `bd7f960`) + `lab6-regressions` + `UAT-01/02` | **PASS** (`8606832` + UAT `9/9`; `STS-F02-19` pending CI) |
| **`FR-03`** | `F-04` Admin Order Lifecycle & Status Filter (`CR #25`) | Sprint 1 + Lab 7 | `AC-F04-01`–`04` | `STS-F04-01`–`08` | `tests/f04-admin-order-status.test.ts` (19) + Partner `UAT-05` | **PASS** (`8606832` + UAT `9/9`) |
| **`FR-04`** | `F-07` Persistent Shopping Cart & Checkout | Sprint 2 | `AC-F07-01`–`06` | `STS-F07-01`–`08` | `tests/f07-cart-management.test.ts` (8) + Partner `UAT-06` | **PASS** (`8606832` + UAT `9/9`) |
| **`FR-05`** | `F-08` Advanced Search & Multi-Category / Price Filter | Sprint 2 | `AC-F08-01`–`05` | `STS-F08-01`–`06` | `tests/f08-advanced-search-filter.test.ts` (6) + Partner `UAT-06` | **PASS** (`8606832` + UAT `9/9`) |
| **`FR-06`** | `F-09` Mock Payment Gateway (`EX-01`) | Sprint 2 | `AC-F09-01`–`06` | `STS-F09-01`–`08` | `tests/f09-mock-payment.test.ts` (8) + Partner `UAT-06` | **PASS** (`8606832` + UAT `9/9`) |
| **`FR-07`** | `F-06` Advanced Inventory & Supplier Mgmt (`EX-02`) | Sprint 3 | `AC-F06-01`–`06` | `STS-F06-01`–`06` | `tests/f06-inventory-supplier.test.ts` (6) + Partner `UAT-07` | **PASS** (`8606832` + UAT `9/9`) |
| **`FR-08`** | `F-10` Post-Payment Refund & Return (`EX-03`) | Sprint 3 | `AC-F10-01`–`06` | `STS-F10-01`–`06` | `tests/f10-refund-return.test.ts` (6) + Partner `UAT-08` | **PASS** (`8606832` + UAT `9/9`) |
| **`FR-09`** | `F-11` Admin Sales Analytics Dashboard | Sprint 3 | `AC-F11-01`–`03` | `STS-F11-01`–`03` | `tests/f11-admin-analytics.test.ts` (3) + Partner `UAT-09` | **PASS** (`8606832` / `00030-htw` + UAT `9/9`) |
| **`BR-01`** | `F-03` Stock Validation & Atomic Restock | Sprint 1 + Lab 7 | `AC-04`, `AC-04.1`, `AC-02.6`, `AC-F04-04` | `STS-F03-*`, `f02`, `f04` | `tests/f03-stock-pricing-engine.test.ts` (15), `f02`, `f04`, `UAT-01/02` | **PASS** (`8606832` + UAT `9/9`) |
| **`BR-02`** | `F-03` Authoritative Server-Side Pricing | Sprint 1 + S2 | `AC-05`, `AC-05.1`, `AC-F07-04` | `STS-F03-*`, `STS-F02-04`, `F07-04` | `tests/f03`, `f02`, `f07`, Partner `UAT-04` | **PASS** (`8606832` + UAT `9/9`) |
| **`BR-03`** | `F-04`/`F-02`/`F-09` Order State Machine | Sprint 1–2 | `AC-F04-02`–`04`, `AC-02.6`, `F09-04/05` | `STS-F04-*`, `f02`, `f09` | `tests/f04`, `f02`, `f09`, Partner `UAT-05` | **PASS** (`8606832` + UAT `9/9`) |
| **`BR-04`** | `F-07` Cart Integrity & Atomic Checkout | Sprint 2 | `AC-F07-03`–`05` | `STS-F07-03`–`06`, `08` | `tests/f07-cart-management.test.ts`, Partner `UAT-06` | **PASS** (`8606832` + UAT `9/9`) |
| **`BR-05`** | `F-09` Server Payment Amount & Single Settlement | Sprint 2 | `AC-F09-01`–`04` | `STS-F09-01`–`05`, `08` | `tests/f09-mock-payment.test.ts`, Partner `UAT-06` | **PASS** (`8606832` + UAT `9/9`) |
| **`BR-06`** | `F-06` Case-Insensitive Supplier Guard & Restock Ledger | Sprint 3 | `AC-F06-01`–`05` | `STS-F06-01`–`05` | `tests/f06-inventory-supplier.test.ts`, Partner `UAT-07` | **PASS** (`8606832` + UAT `9/9`) |
| **`BR-07`** | `F-10` Refund Eligibility & Single Resolution Guard | Sprint 3 | `AC-F10-01`–`05` | `STS-F10-01`–`05` | `tests/f10-refund-return.test.ts`, Partner `UAT-08` | **PASS** (`8606832` + UAT `9/9`) |
| **`NFR-01`** | `F-05` & Cross-Feature Security / RBAC / Isolation | All Sprints | `bcrypt(10)`, `HttpOnly` JWT, `401`, `403` Role/Resource | `STS-F05-*`, `REG-24-*`, `f02`–`f11` | `tests/f05` + 7 suites + `lab6-regressions` + `UAT-03/09` | **PASS** (`8606832` + UAT `9/9`) |
| **`NFR-02`** | `F-03` & Cross-Feature ACID Transactions | All Sprints | `prisma.$transaction`, `FOR UPDATE`, rollback | Concurrency & DB triggers `f02`–`f10` | Real PostgreSQL 16 concurrency & rollback suites | **PASS** (`8606832`) |
| **`NFR-03`** | Query Structure, Pagination, Docker & Cloud CI/CD | Lab 5 + S2/S3 | Indexed/Parallel queries, `limit<=100`, CI/WIF Cloud Run | `STS-F08-03/04`, `F11-01/02`, `ci-docker.yml`, `deploy.yml` | `f08`, `f11`, GitHub Actions `test-and-docker`, Cloud Run `00030-htw`, `smoke_test.py` | **PASS** (`8606832` / `00030-htw`; `bd7f960` CI pending PR) |

## C.3 การตรวจสอบ NFR เทียบกับเป้าหมายใน SRS (Actual NFR Verification — Zero Invented Numbers)
- **`NFR-01` Security/RBAC:** `STS-F05-01/10`, `REG-24-ME-01/02`, และ tests ในทุก route กลุ่มหลัง Sprint 1 (`f02`–`f11`) ยืนยัน `bcrypt(10)`, `HttpOnly` JWT cookie, `401` (`UNAUTHENTICATED` / `UNAUTHORIZED`), `403 FORBIDDEN_ROLE`, และ `403 FORBIDDEN_RESOURCE` จริง พร้อม Partner `UAT-03` & `UAT-09` PASS บน Cloud Run (ไม่เมคตัวเลข performance)
- **`NFR-02` ACID Transactions:** ทดสอบจริงด้วย `Promise.all` race และ DB failure triggers บน PostgreSQL 16 (`f02`, `f03`, `f04`, `f06`, `f07`, `f09`, `f10`) ยืนยันไม่มี oversell, lost update, หรือ partial write
- **`NFR-03` Query/Cloud Pipeline:** ทดสอบ `limit=200` -> clamped `100`, parallel `Promise.all` ใน `productRoutes.ts` & `analyticsService.ts`, และการ Deploy จริงขึ้น Cloud Run (`food-ordering-00030-htw` บน `asia-southeast1`) พร้อม `/api/health` + `/api/ready` (`db: connected`)

## C.4 การเปิดเผยข้อมูลอย่างตรงไปตรงมา (Honest Disclosure)
- คงไว้ครบทั้ง 19 requirements และ 11 features ไม่มีการลบเงียบ
- ระบุสถานะจริงตรงไปตรงมา: `8606832` (`F-01`–`F-11`) ผ่าน `141/141` automated tests + Deploy `food-ordering-00030-htw` + Partner UAT **9/9 PASS** แล้ว ส่วนรอบแก้ไขล่าสุด `bd7f960` (active-product order guard `STS-F02-19`, Customer `/orders` page, UI filters, expanded CI) รอ PR CI + final Cloud Run deploy เพื่อติด tag **`v3.0.0-final`**

---

# PART D — Final QA and Product Definition of Done (20 คะแนน)

## D.1 ผลรัน Build และ Automated / Regression Tests

### Baseline Verified on `main` (`8606832`, CI `test-and-docker` + PostgreSQL 16)
- `npx vitest run`: **11/11 files, 136/136 tests PASS** (`0 failed`, `0 skipped`, `71.02s`)
- `npx vitest run --config server/vitest.lab6.config.ts`: **1/1 file, 5/5 tests PASS** (`1.88s`)
- **Total on `main` (`8606832`):** **141/141 PASS**

### Post-Edit Local Verification on `fix/final-audit-and-uat-gaps` (`bd7f960`)
| Verification Check | Exact Command Executed | Passing | Failing | Skipped | Observed Outcome |
| :--- | :--- | :---: | :---: | :---: | :--- |
| Root Static Typecheck | `npm run typecheck` | PASS | 0 | 0 | Exit `0` (observed after `bd7f960` edits) |
| Server Production Compile | `npm --prefix server run build` | PASS | 0 | 0 | Exit `0` (observed after `bd7f960` edits) |
| Client TypeScript Check | `npx --prefix client tsc --noEmit` | PASS | 0 | 0 | Exit `0` (incl. new `/orders/page.tsx` & updated filters) |
| Lab 6 UAT Regression Suite | `npx vitest run --config server/vitest.lab6.config.ts` | **5** | **0** | **0** | **1/1 PASS** (`104ms`, `REG-23-*`, `REG-24-*`) |
| Integration Suite (`F-01`–`F-11`, `137` tests incl. `STS-F02-19`) | `npx vitest run` | *(Pending CI)* | — | — | Local Docker daemon stopped during `bd7f960` session; runs in GitHub Actions `test-and-docker` on PR before merge (`142/142` combined once CI finishes) |

> **CI Pipeline Improvement (`.github/workflows/ci-docker.yml` in `bd7f960`):** เพิ่ม `npm run typecheck` และ `npx vitest run --config server/vitest.lab6.config.ts` ใน workflow แล้ว เพื่อบังคับให้ทุก PR รันครบทั้ง `137` integration tests + `5` Lab 6 regressions (`142/142`) + builds + Docker image ก่อนอนุญาตให้ Merge

---

## D.2 ตัวอย่างโค้ด Automated Test จริง 2 ชุด (Setup, Assertions & Output)

### Excerpt 1 — Domain & Cross-Feature Rule: Multi-Refund `reviewedAt` Reconciliation & Strict ISO-8601 (`STS-F11-02`)
Source: `tests/f11-admin-analytics.test.ts` (`lines 212–322`):
```ts
it('STS-F11-02 filters metrics accurately by strict ISO-8601 date range, attributes resolved refunds by reviewedAt across multiple approved refunds, and rejects non-ISO/invalid/inverted ranges with 400 VALIDATION_ERROR', async () => {
  const { admin, customer, thaiTea, adminCookie, paidOrder, shippedOrder, completedOrder, pendingOrder, cancelledOrder } =
    await seedAnalyticsFixture();

  const novDate = new Date('2026-11-10T10:00:00.000Z');
  const decDate = new Date('2026-12-01T10:00:00.000Z');
  const novApprovedOrder = await createOrder({
    userId: customer.id, status: OrderStatus.COMPLETED, items: [{ productId: thaiTea.id, quantity: 1 }],
  });
  await prisma.order.update({ where: { id: novApprovedOrder.id }, data: { createdAt: novDate } });
  await prisma.refundRequest.create({
    data: {
      orderId: novApprovedOrder.id, userId: customer.id, amount: new Prisma.Decimal('45.00'),
      reason: 'Requested in Nov, approved in Dec', status: RefundStatus.APPROVED,
      createdAt: novDate, reviewedById: admin.id, reviewedAt: decDate,
    },
  });
  // ... decRes queries Dec 01..Dec 02 ...
  expect(decRes.status).toBe(200);
  expect(decRes.body.data.totalRevenue).toBe('184.00');
  expect(decRes.body.data.netRevenue).toBe('50.00'); // 184.00 - (89.00 + 45.00)
  expect(decRes.body.data.refundSummary).toEqual({ requested: 1, approved: 2, rejected: 0, refundedAmount: '134.00' });

  for (const invalidValue of ['not-a-date', '2026/12/01', 'Dec 1 2026', '2026-12-01T10:00:00', '2026-02-30', '2026-02-30T10:00:00.000Z', '2026-99-99']) {
    const badRes = await api().get(`${ANALYTICS_SUMMARY_URL}?from=${encodeURIComponent(invalidValue)}`).set('Cookie', adminCookie);
    expect(badRes.status).toBe(400);
    expect(errorCode(badRes)).toBe('VALIDATION_ERROR');
  }
});
```
Observed Output (`bd0a852` / `8606832`): `✓ STS-F11-02 ... 580ms`

### Excerpt 2 — Access Restriction: `401 UNAUTHORIZED`, `403 FORBIDDEN_ROLE` & `403 FORBIDDEN_RESOURCE` (`STS-F10-06`)
Source: `tests/f10-refund-return.test.ts` (`lines 373–434`):
```ts
it('STS-F10-06 enforces 401 UNAUTHORIZED, 403 FORBIDDEN_ROLE, and 403 FORBIDDEN_RESOURCE across refund endpoints', async () => {
  const { paidOrder, cookieA, cookieB, adminCookie } = await seedRefundFixture();
  expect((await api().post(`${ORDERS_URL}/${paidOrder.id}/refunds`).send({ reason: 'Guest refund attempt' })).status).toBe(401);
  expect((await api().get(ADMIN_REFUNDS_URL)).status).toBe(401);

  const adminPost = await api().post(`${ORDERS_URL}/${paidOrder.id}/refunds`).set('Cookie', adminCookie).send({ reason: 'Admin impersonating customer' });
  expect(adminPost.status).toBe(403);
  expect(errorCode(adminPost)).toBe('FORBIDDEN_ROLE');

  const custBPost = await api().post(`${ORDERS_URL}/${paidOrder.id}/refunds`).set('Cookie', cookieB).send({ reason: 'Customer B accessing Customer A order' });
  expect(custBPost.status).toBe(403);
  expect(errorCode(custBPost)).toBe('FORBIDDEN_RESOURCE');
  expect(JSON.stringify(custBPost.body)).not.toContain(paidOrder.id);

  const created = await api().post(`${ORDERS_URL}/${paidOrder.id}/refunds`).set('Cookie', cookieA).send({ reason: 'Owner legitimate refund request' });
  const custAdminApprove = await api().patch(`${ADMIN_REFUNDS_URL}/${created.body.data.id}`).set('Cookie', cookieA).send({ decision: 'APPROVE' });
  expect(custAdminApprove.status).toBe(403);
  expect(errorCode(custAdminApprove)).toBe('FORBIDDEN_ROLE');
});
```
Observed Output (`bd0a852` / `8606832`): `✓ STS-F10-06 ... 484ms`

---

## D.3 การทดสอบยอมรับอิสระและการทดสอบซ้ำ (Independent Partner UAT Results — Verified 9/9 PASS!)

### 1. Lab 6 Accepted Partner Baseline (`TH-040 Pun&Ice`)
- Testers: กฤตเมธ นิยมธรรม (`67070501053`) & วชิรวิทย์ พจน์จำเนียร (`67070505206`) on `09c173b` (`food-ordering-00013-7xn`, 28 Nov 2026) → **`UAT-01`–`UAT-05` 5/5 PASS**.

### 2. Final Independent Partner UAT Re-Test (`TH-040 Pun&Ice` on Live `main` `8606832` / `food-ordering-00030-htw`)
- **Partner Tester:** นายกฤตเมธ นิยมธรรม (`67070501053`, Team `TH-040 Pun&Ice`, Section 131) *(นายวชิรวิทย์ พจน์จำเนียร `67070505206` ไม่ได้ร่วมรันในรอบนี้และยังไม่ได้ตรวจทานรายงาน)*
- **Method:** Manual sign-in and UI actions by partner tester in Chromium browser; AI assistant assisted only with API negative checks and recording as directed; zero passwords/cookies/tokens recorded.
- **Execution Time (ICT):** Round 1: **9 Dec 2026, 16:52–17:07** (`Customer A`, `Admin`, back to `Customer A`) · Round 2: **9 Dec 2026, 22:18–22:20** (`Customer B` in `UAT-03`)
- **Target Verified:** `main` commit **`8606832`**, Cloud Run revision **`food-ordering-00030-htw`**, `https://food-ordering-905668196750.asia-southeast1.run.app` (`/api/health` = `ok`, `/api/ready` = `ready, db connected`).
- **Overall Partner UAT Result:** **`PASS 9 / FAIL 0 / BLOCKED 0`**

| Case ID | Scope Tested (Lab 6 Reused + S2/S3) | Observed Actual Result by Partner (`TH-040`, 9 Dec 2026) | Status |
| :--- | :--- | :--- | :---: |
| **`UAT-01`** | Catalog (`F-01`), Auth Guard, Order (`F-02`), Cancel (`CR #25`) | Guest views menu (`Out of stock` visible); guest order → `401 UNAUTHORIZED` & Sign-in redirect; Customer A orders Grilled Chicken ×2 (`PENDING`, `฿178.00`, stock `11→9`); cancel `PENDING → CANCELLED` restores stock (`24→25`); double-cancel → `400 INVALID_STATUS_TRANSITION`, no double restock. | **PASS** |
| **`UAT-02`** | Stock Boundary & Multi-Item Rollback (`F-03`) | UI max (`4`) prevents over-entry; direct API qty `5` → `409 INSUFFICIENT_STOCK (requested 5, available 4)`; multi-item order with 1 over-stock item → `409`, other items untouched, 0 new orders. | **PASS** |
| **`UAT-03`** | RBAC & Cross-Customer Isolation (`F-05`, `NFR-01`) | Admin placing order → `403 FORBIDDEN_ROLE`; Customer B view/cancel/refund/pay Customer A's order → `403 FORBIDDEN_RESOURCE` every time; Admin API by customer → `403 FORBIDDEN_ROLE`; UI shows `"Order unavailable"` with zero data leak. | **PASS** |
| **`UAT-04`** | Price Integrity & Invalid Quantity (`BR-01`, `BR-02`) | Client `unitPrice: "0.01"` → `400 CLIENT_PRICE_NOT_ALLOWED`; `quantity: 0` → `400 VALIDATION_ERROR`; DB unchanged. | **PASS** |
| **`UAT-05`** | Admin Order Lifecycle & Persistence (`F-04`) | Admin transitions `51966aa9` `PENDING→PAID→SHIPPED` persist on reload; invalid `SHIPPED→PAID`/`PENDING` → `400 INVALID_STATUS_TRANSITION`; Customer A re-login sees `SHIPPED`. | **PASS** |
| **`UAT-06`** | Search/Multi-Category (`F-08`), Cart (`F-07`), Mock Pay (`F-09`) | Filter `Drinks + Noodles + In stock only` → 3 items; search `"tea"` → Thai Iced Tea; `/cart` persists across reload; checkout `33ba930b` (`PENDING ฿45.00`, cart cleared, stock `-1`); `DECLINE` → `PENDING` + `FAILED` log; `APPROVE` → `PAID`; re-pay → `409`; forged amount → `400 CLIENT_AMOUNT_NOT_ALLOWED`. *(Screenshot `uat06-pay-approved-paid.jpg`)* | **PASS** |
| **`UAT-07`** | Suppliers & Atomic Restock (`F-06`) | Add supplier `UAT-TH040-Supplier-1659` → `201`; case/whitespace duplicate → `409 DUPLICATE_SUPPLIER`; Basil Pork `+3` → `4→7` with ledger audit + supplier + note; `0`/negative qty → `400 VALIDATION_ERROR`. *(Screenshot `uat07-duplicate-supplier-rejected.jpg`)* | **PASS** |
| **`UAT-08`** | Post-Payment Refund & Optional Restock (`F-10`) | Request refund on `PAID` `33ba930b` → `REQUESTED ฿45.00`; duplicate → `409 REFUND_ALREADY_EXISTS`; `PENDING` order → `400 REFUND_NOT_ELIGIBLE`; Admin approves w/ restock → `APPROVED`, stock `24→25`; repeat → `409 REFUND_ALREADY_RESOLVED`; Customer re-login sees `APPROVED` + note. *(Screenshot `uat08-admin-approved-restock.jpg`)* | **PASS** |
| **`UAT-09`** | Admin Analytics & Strict ISO Filter (`F-11`) | Filter `9–9 Dec`: before refund `Gross ฿124 / Net ฿124`, after refund `Gross ฿302 / Refund ฿45 / Net ฿257 (= 302 - 45)` matching created orders; inverted/bad date → `400 VALIDATION_ERROR`; Customer A & B API → `403 FORBIDDEN_ROLE`. *(Screenshot `uat09-admin-analytics-filtered.jpg`)* | **PASS** |

---

## D.4 ทะเบียนข้อบกพร่อง ข้อจำกัด และหนี้ทางเทคนิค (Defect, Limitation & Technical Debt Register)

### 1. Defect & UAT Observation Register
| Defect / Obs ID | Severity | Source | Affected Behavior | Resolution / Disposition | Final Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `DEF-L6-23` | Minor | Lab 6 UAT (`#23`) | Order confirmation parsed `result.orderId` | Fixed `ab3e0cc`; closed on `09c173b` (`REG-23-*`) | **CLOSED** |
| `DEF-L6-24` | Major | Lab 6 UAT (`#24`) | Stale seed upsert + missing `/api/auth/me` header | Fixed `ab3e0cc`; closed on `09c173b` (`REG-24-*`) | **CLOSED** |
| `DEF-S1-CR25` | Major | Lab 7 CR (`#25`, `PR #26`) | Cancel didn't restore stock | Fixed `6b1ea89` / `f84d19a` (`00014-98t`) | **CLOSED** |
| `OBS-L6-01/02` | Minor | Lab 5/6 UI | Helper text on `/order` & `"Release 2"` banner | Fixed in `16d7e21` (`#30`) & `62d32c0` (`#31`) | **CLOSED** |
| `DEF-PR33-01` | Major | PR `#33` Review (`@supxrpoxm`) | Case-sensitive supplier unique index + race | Fixed `713aca9` (`suppliers_name_lower_key`); merged `201d14c` | **CLOSED** |
| `DEF-F11-01` | Medium | PR `#34` Review (`@supxrpoxm`) | JS `Date` non-ISO leniency & `createdAt` vs `reviewedAt` refund filter | Fixed `bd0a852` (strict ISO-8601 + `reviewedAt` split); merged `8606832` | **CLOSED** |
| `DEF-AUDIT-01` | Medium | Pre-Submission Audit (`@supxrpoxm`) | Direct `POST /api/orders` allowed `isActive: false` products (`requireActiveProducts` defaulted `false`); missing Customer `/orders` My Orders page & `/admin/orders` / `/products` price filters | Fixed in `fix/final-audit-and-uat-gaps` (`bd7f960` + `STS-F02-19`) | **FIXED ON PR** *(merging to `main`)* |
| `OBS-UAT-04` | Low | Partner `TH-040` UAT Obs #4 | `/orders/[id]` heading showed `"ORDER CONFIRMED"` even when status was `SHIPPED` | Fixed in `bd7f960` (`ORDER_HEADING` map in `order-confirmation-summary.tsx`) | **FIXED ON PR** *(merging to `main`)* |
| `OBS-UAT-01/02/03` | Low | Partner `TH-040` UAT Obs #1–3 | (1) Guest on `/order` redirects directly to `/login` (`401`); (2) Customer opening `/admin/*` sees heading before API `403` alert (no data leak); (3) Order keeps `status = PAID` alongside `RefundRequest.status = APPROVED` (intentional audit design) | Documented as Low accepted UX behaviors; zero security or correctness impact | **ACCEPTED (LOW)** |

### 2. Known Limitations & Technical Debt (`TD-01`–`TD-04`)
1. `TD-01` (Security): Stateless JWT logout clears client cookie, but copied tokens remain valid until expiry (`STS-F05-05`) -> *Next:* short-lived access + refresh tokens or DB/Redis denylist.
2. `TD-02` (Scope): Mock Payment Gateway (`EX-01`/`F-09`) simulates payments deterministically without real PSP/webhook settlement -> *Next:* swap adapter in `mockPaymentGateway.ts` for Stripe/Omise SDK.
3. `TD-03` (Scope): Synthetic seeded accounts only (no public self-registration) and merged `Role.ADMIN` (`Decision-04`) -> *Next:* add registration flow and `Role.STAFF`.
4. `TD-04` (DevEx): `npm --prefix client run build` hits Windows-only `.next/standalone` `EPERM` copy quirk locally while Linux CI (`ubuntu-latest`) & Docker multi-stage builds pass cleanly -> *Next:* build container images in Docker/WSL2 on Windows hosts.

### 3. Remaining Pre-Submission Gates (Explicit Disclosure)
- **Code/Test Blockers:** **NONE (0).**
- **Pending Final Tasks (Before 13 Dec 2026 23:59):**
  1. Merge `fix/final-audit-and-uat-gaps` PR (`bd7f960` + updated docs) -> confirm green `test-and-docker` CI (`142/142`) & `Deploy demo` -> create immutable tag **`v3.0.0-final`** on `main`.
  2. Capture final live screenshots from `v3.0.0-final` (`/orders`, `401`/`403` DevTools, updated `/orders/[id]` heading) + GitHub PR review screenshots.
  3. Record **Part E Demonstration Video (`<= 4 min`)** together (Panuwat + Rattananan), upload to YouTube (*Anyone with the link*), and compile self-contained **Final Delivery PDF** with page navigation table.

---

## D.5 การ Deploy ผ่าน Pipeline และความคงทนของข้อมูล (Deployment & Data Durability)
- **Pipeline:** `.github/workflows/ci-docker.yml` (`test-and-docker`) -> `.github/workflows/deploy.yml` (Keyless WIF -> Artifact Registry -> `deploy/release.sh` -> `food-ordering-migrate` Cloud Run Job [`prisma migrate deploy` + seed] -> `food-ordering` Cloud Run Service -> `deploy/smoke_test.py`). Rollback supported via `workflow_dispatch` `image_tag=<40-char-sha>` (additive migrations).
- **Verified Live Deployments & Cross-Revision Durability Proof:**
  - `09c173b` (`food-ordering-00013-7xn`, Run `#46121352266`) -> `f84d19a` (`food-ordering-00014-98t`, Run `#46287887898`) -> `201d14c` (`food-ordering-00027-xpn`, Run `#29` / `47041172550`) -> `8606832` (**`food-ordering-00030-htw`**, deployed 3 Dec 2026).
  - **Durability Proof:** Prior orders (`5D7097EE`, `7486F1B3`) created earlier on Cloud Run remained intact in Cloud SQL and queryable in `/admin/refunds` during Partner `TH-040`'s live test on 9 Dec (`uat08-admin-approved-restock.jpg`), and Partner UAT orders (`51966aa9`, `33ba930b`) persisted across logout/reload rounds.

---

## D.6 คู่มือติดตั้งและใช้งานซ้ำ (Reproducible Setup Summary — Synced with `README.md`)
- **Prerequisites:** Node.js `24+`, npm `10+`, Docker & Docker Compose (`postgres:16-alpine`), Python `3.11+` (`smoke_test.py`).
- **Env Placeholders (`server/.env.example`, `client/.env.example`):** `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET`, `PORT=3001`, `API_ORIGIN=http://localhost:3001`, `BCRYPT_SALT_ROUNDS=10`, `SEED_DEMO_DATA`, `ADMIN_PASSWORD`, `DEMO_USER_PASSWORD`, `DEMO_USER_B_PASSWORD` (no real secrets in Git/PDF).
- **Commands:** `docker compose up --build` · `npm run db:up && npm run db:wait` · `npx prisma migrate deploy --schema server/prisma/schema.prisma` · `npm run seed` · `npm run dev:server` / `npm run dev:client` · `npm run typecheck` · `npm --prefix server run build` · `npx --prefix client tsc --noEmit` · `npx vitest run` · `npx vitest run --config server/vitest.lab6.config.ts` · `docker build -t food-ordering:latest .` · `python3 deploy/smoke_test.py <SERVICE_URL>`.
- **Safe Synthetic Accounts:** `admin@example.com`, `customer@example.com`, `customer-b@example.com` (real Cloud Run passwords in GCP Secret Manager only).

---

## D.7 การทบทวน Product Definition of Done (DoD Review)

| DoD Criterion | Evidence | Status |
| :--- | :--- | :---: |
| **1. Required Behavior (`F-01`–`F-11`)** | All 11 features & 19 requirements complete + `bd7f960` active-product order & UX fixes | **MET** |
| **2. Automated & Regression Tests** | `141/141 PASS` on `8606832`; `5/5 Lab 6` + typecheck/builds clean on `bd7f960`; CI verifies all `142` tests on PR | **MET** *(142 CI run on PR)* |
| **3. Peer Review & Integration** | Bidirectional reviews (`#26`, `#30`–`#36`) + `fix/final-audit-and-uat-gaps` review | **MET** *(final PR merge pending)* |
| **4. Independent Acceptance (UAT)** | Lab 6 `TH-040` (`5/5 PASS`) + Final Partner `TH-040` (`UAT-01`–`09` **9/9 PASS**, 9 Dec on `8606832`/`00030-htw`) | **MET** |
| **5. Cloud Deployment & Durability** | Deployed to `food-ordering-00030-htw` (`asia-southeast1`), durable across revisions; final PR updates to `v3.0.0-final` | **MET / FINAL DEPLOY PENDING PR** |
| **6. Engineering Docs Sync** | `README.md`, `srs.md`, `features.md`, `system-sds.md`, `traceability.md`, clean Sprint 1 & 3 contracts | **MET** |
| **7. Config & Secret Hygiene** | `docker-compose.yml` (`prisma migrate deploy`), `.env.example`, zero real passwords/tokens in Git/docs | **MET** |

---

# PART E — Demonstration Video Plan (10 คะแนน | Maximum 4 Minutes)

- **Format:** Single continuous demo recording of live Cloud Run `https://food-ordering-905668196750.asia-southeast1.run.app` (`v3.0.0-final`) with **both students (`Panuwat 67070501034` & `Rattananan 67070501038`) presenting together** (not separate clips).
- **Suggested 4-Minute Runbook:**
  1. `00:00–00:35` **Introduction:** Team `TH-048`, Good Table theme, deployed Cloud Run URL + tag `v3.0.0-final` (`/api/health` + `/api/ready`).
  2. `00:35–02:15` **Customer Journey & Rule Rejection (`F-01`, `F-08`, `F-07`, `F-02`, `F-09`, `F-10`):** Filter catalog (multi-category/price/in-stock) -> Add to Cart -> Reload `/cart` (persistence) -> Checkout (`PENDING`) -> Self-cancel restock or Mock Payment (`DECLINE` retry -> `APPROVE` `PAID`) -> Submit Refund request (`F-10`) + show backend `403 FORBIDDEN_ROLE`/`RESOURCE` or `409`/`400` rejection.
  3. `02:15–03:30` **Admin Journey (`F-06`, `F-10`, `F-11`, `F-04`):** `/admin/inventory` (show case-insensitive `409 DUPLICATE_SUPPLIER` rejection + atomic restock & audit ledger) -> `/admin/refunds` (Approve refund + atomic restock) -> `/admin/analytics` (show Gross Revenue, Approved Refunds, Net Revenue & Top Products update live + date filter).
  4. `03:30–03:55` **Closing:** Summarize 11 features / 142 tests / 9/9 Partner UAT PASS and known limitations (`TD-01`–`TD-03`).
- **YouTube Checklist:** Set visibility to **Unlisted (Anyone with the link can view)** and add Video Title, URL, Version, and exact Timestamp Index in PDF Part E.

---

# CONSOLIDATED WORK LOG — บันทึกงานที่ทำทั้งหมดไว้รวมทำ Final PDF

## 1. ประวัติ Git Tags & Milestones ที่ยืนยันแล้ว
| Tag / Milestone | Target Commit | Actual Git Date (ICT) | Summary |
| :--- | :--- | :---: | :--- |
| `v1.0.0-sprint1` | `011fa42` (PR `#8` → `staging` → PR `#9`) | 2026-11-12 | Sprint 1 Core Vertical Slice (`F-01`–`F-05`) |
| Lab 5 CI/CD & Cloud Run | `c140c16` (PR `#19` `staging`, `#21`) | 2026-11-19 | Unified `Dockerfile`, `ci-docker.yml`, `deploy.yml` (WIF), Cloud Run + Cloud SQL |
| Lab 6 Partner UAT & Fixes | `ab3e0cc` → `09c173b` → `40b8632` | 2026-11-28 | Fixes `#23`/`#24` + 5/5 Lab 6 regressions; `food-ordering-00013-7xn` |
| Lab 7 CR #25 (`v1.1-lab7-cr#25`) | `f84d19a` (Issue `#25` → PR `#26`) | 2026-11-30 | Customer Self-Cancellation + Atomic Stock Restoration (`food-ordering-00014-98t`) |
| `v2.0.0-sprint2` | `d8bdcb9` (PRs `#30`–`#32`) | 2026-12-03 | Sprint 2 Complete (`F-07` `7f4962b`, `F-08` `b6bbeb0`, `F-09` `644555f`) |
| `v2.1.0-d2-rc1` | `201d14c` (PR `#33`, fix `713aca9`) | 2026-12-03 | Deliverable 2 RC (`F-06` + `F-10`; Cloud Run `food-ordering-00027-xpn`, Run `#29`) |
| `F-11` Analytics & Parts A–D | `44d8e4a` (#34) → `73666f7` (#35) → `8606832` (#36) → `5b81592` (#37) | 2026-12-03 – 12-12 | `F-11` (`bd0a852`) + Parts A–D (`3f70955`); **141/141 PASS**; Cloud Run **`food-ordering-00030-htw`**; Partner UAT **9/9 PASS** (9 Dec) |
| Final Audit & UAT Hardening | `c09935f` → `bd7f960` → *(docs sync commit)* | 2026-12-12 | `STS-F02-19` active-product order guard, Customer `/orders` page, UI filters, status headings, expanded CI (`142`), clean Sprint 1/3 contracts & Partner UAT recorded |

## 2. รายการไฟล์ทั้งหมดใน Final Delivery Round (`fix/final-audit-and-uat-gaps`)
- **Backend & Tests:** `server/src/services/orderService.ts` (`requireActiveProducts: true`), `tests/f02-order-placement.test.ts` (`STS-F02-19`)
- **Frontend UI:** `client/app/orders/page.tsx` (new My Orders page), `client/app/auth-header.tsx` (`My orders` link), `client/app/orders/order-confirmation-summary.tsx` (status-aware heading map fixing `OBS-UAT-04`), `client/app/admin/orders/page.tsx` (status filter dropdown), `client/app/products/page.tsx` (`Min ฿` / `Max ฿` filters)
- **CI/CD & Config:** `.github/workflows/ci-docker.yml` (added `npm run typecheck` & `server/vitest.lab6.config.ts` after client install), `README.md`, `docker-compose.yml`, `server/.env.example`, `client/.env.example`
- **Cleaned Contracts & Baseline Docs:** `docs/sprints/sprint-1/f-01/02/03/05-contract.md`, `docs/sprints/sprint-3/f-06-contract.md`, `f-10-contract.md`, `f-11-contract.md`, `docs/srs.md`, `docs/features.md`, `docs/system-sds.md`, `docs/traceability.md`, `docs/final-delivery-evidence-log.md`
