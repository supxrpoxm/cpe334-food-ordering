# Requirements to Feature Traceability Matrix

> **Version:** `v1.1-lab7-cr#25` — Updated for Lab 7 Change Request #25 (Atomic Stock Restoration on Order Cancellation & Customer Self-Cancellation of Own `PENDING` Orders). See [lab7-change-contract.md](lab7-change-contract.md).

## 1. Baseline Requirements Coverage (Sprint 1 + CR #25 Maintenance)

ตารางแสดงการครอบคลุม Requirements ทั้งหมดจาก Part A (SRS) ไปยัง Feature ID และรหัสการสอบทาน (AC / TEST):

| Requirement ID | Requirement Description (from SRS Part A) | Linked Feature ID | Sprint & Verification Method | Ref. Artifact / Target Test |
| :--- | :--- | :--- | :--- | :--- |
| **FR-01** | Product Catalog Browsing (แสดงรายการสินค้า ราคา และสต็อกจริง) | **F-01** | Sprint 1; AC-F01-01–03 | `tests/f01-product-catalog.test.ts`; `GET /api/products` และ versioned alias `/api/v1/products` |
| **FR-02** | Customer Order Creation & Self-Cancellation of Own `PENDING` Orders (`v1.1-lab7-cr#25`) | **F-02** | Sprint 1 + CR #25; AC-02, AC-02.1–02.6 | `tests/f02-order-placement.test.ts` (`STS-F02-01`–`18`); `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/cancel` |
| **FR-03** | Admin Order Status Management (รวมการคืนสต็อกเมื่อยกเลิกใน `v1.1-lab7-cr#25`) | **F-04** | Sprint 1 + CR #25; AC-F04-01–04 | `tests/f04-admin-order-status.test.ts` (`STS-F04-01`–`08`); `GET /api/v1/admin/orders`, `PATCH /api/v1/admin/orders/:id/status` |
| **BR-01** | Stock Validation & Atomic Stock Restoration on Cancellation (`v1.1-lab7-cr#25`) | **F-03** (called by F-02 & F-04) | Sprint 1 + CR #25; AC-04/04.1, AC-02.6, AC-F04-04 | `tests/f03-stock-pricing-engine.test.ts`, `tests/f02-order-placement.test.ts` (`STS-F02-13`, `16`, `17`), `tests/f04-admin-order-status.test.ts` (`STS-F04-05`–`07`) |
| **BR-02** | Server-authoritative Pricing (snapshot ราคาจากฐานข้อมูลและคำนวณยอดรวมบน Server) | **F-03** (called by F-02) | Sprint 1; F-03 pricing AC/STS (preserved in CR #25) | `tests/f03-stock-pricing-engine.test.ts`, `tests/f02-order-placement.test.ts` |
| **BR-03** | Order State Transition Constraint (state machine, terminal states, customer `PENDING -> CANCELLED` & atomic stock restoration in `v1.1-lab7-cr#25`) | **F-04** & **F-02** | Sprint 1 + CR #25; AC-F04-02–04, AC-02.6 | `tests/f04-admin-order-status.test.ts` (`STS-F04-02`–`08`), `tests/f02-order-placement.test.ts` (`STS-F02-13`–`17`) |
| **NFR-01** | Security & RBAC (ยืนยันตัวตน, role authorization, ownership isolation รวมถึง cancellation matrix ใน `v1.1-lab7-cr#25`) | **F-05** and authorization boundaries in F-02/F-04 | Sprint 1 + CR #25; AC-07–07.8 | `tests/f05-auth-rbac.test.ts` (`STS-F05-01`–`13`), `tests/f02-order-placement.test.ts` (`STS-F02-18`), `tests/f04-admin-order-status.test.ts` (`STS-F04-08`) |
| **NFR-02** | Data Integrity & Transactional Consistency (DB transaction สำหรับ order creation และ conditional cancellation + stock restoration + history ใน `v1.1-lab7-cr#25`) | **F-03** (called by F-02 & F-04) | Sprint 1 + CR #25; AC-08/08.1, AC-02.6, AC-F04-04 | `tests/f03-stock-pricing-engine.test.ts`, `tests/f02-order-placement.test.ts` (`STS-F02-16`–`17`), `tests/f04-admin-order-status.test.ts` (`STS-F04-07`) |

> **Role baseline:** Sprint 1 Prisma `Role` enum รองรับ `CUSTOMER` และ `ADMIN` เท่านั้น. เอกสารและ access matrix จึงใช้ `ADMIN` สำหรับงานผู้ดูแล; `STAFF` ยังไม่ใช่ role ที่ระบบ implement.

---

## 2. Explicit Exclusions & Future Sprints Allocation

| Exclusion ID | Description / Scope | Responsible Feature | Planned Sprint | Allocation Status |
| :--- | :--- | :--- | :--- | :--- |
| **EX-01** | Real Payment Gateway Integration | External Payment Gateway Service | Sprint 2 | Deferred (Mock Status used in Sprint 1) |
| **EX-02** | Advanced Inventory & Supplier Management | **F-06** Advanced Inventory | Sprint 3 | Planned for Sprint 3 |
| **EX-03** | Product Refund & Return Workflow | Order Refund Responsibility | Sprint 3 | Planned for Sprint 3 (distinct from CR #25 pre-payment cancellation & stock restoration) |

---

## 3. Maintenance Change Traceability (`v1.1-lab7-cr#25`)

- **CR #25 Contract & Impact Analysis:** [docs/lab7-change-contract.md](lab7-change-contract.md)
- **Modified Features:** `F-02`, `F-03` (shared order service), `F-04`, `F-05`
- **Database Schema Migration:** N/A (reuses existing `orders`, `order_items`, `products`, and `order_status_history` tables from `20261119000000_init`)
- **Added Verification IDs:** `AC-02.6`, `AC-F04-04`, `AC-07.8`; `STS-F02-13`–`18`, `STS-F04-05`–`08`, `STS-F05-13`
