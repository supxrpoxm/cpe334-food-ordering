# Software Requirements Specification (SRS) and Product Scope

> **Version:** `v3.0.0-final-rc` (Complete 3-Sprint Final Baseline: Sprint 1 `v1.0.0-sprint1` + Lab 6 UAT `09c173b` + Lab 7 CR #25 `v1.1-lab7-cr#25` + Sprint 2 `v2.0.0-sprint2` (`F-07`–`F-09`) + Sprint 3 Complete (`F-06`, `F-10`, `F-11` on `main` `5b81592` / Cloud Run `food-ordering-00030-htw`) + Final Audit & UAT Hardening `bd7f960`).

## 1. Stakeholder Problem & Context
ร้านค้าอาหารขนาดเล็ก (`Good Table — TH-048 FoodOrderingTeam`) ต้องการระบบรับรายการสั่งซื้อและบริหารจัดการสินค้าออนไลน์ (Cloud-Native Food Ordering & Inventory Management System) เพื่อรองรับการเลือกดูเมนูและสต็อกจริง การจัดการตะกร้าสินค้า การคำนวณราคาและตัดสต็อกฝั่ง Server การชำระเงินจำลอง การจัดการคำสั่งซื้อ การบริหารซัพพลายเออร์/เติมสต็อก และกระบวนการคืนเงินหลังชำระเงินอย่างปลอดภัยและตรวจสอบย้อนหลังได้

---

## 2. Actors & Responsibilities

### 2.1 Guest (Unauthenticated)
- เรียกดูรายการเมนูสินค้า ค้นหา กรองหลายหมวดหมู่ กรองตามช่วงราคา/สต็อก (`F-01`, `F-08`) และเข้าสู่ระบบผ่าน `/login`

### 2.2 Customer (`Role.CUSTOMER`)
- เข้าสู่ระบบด้วยบัญชีลูกค้า (`F-05`)
- ค้นหา กรอง และดูรายการเมนูพร้อมสต็อกจริง (`F-01`, `F-08`)
- จัดการตะกร้าสินค้าแบบ Persistent (`F-07`: เพิ่ม แก้ไข ลบ ล้างตะกร้า และ Checkout เป็นคำสั่งซื้อ)
- สร้างคำสั่งซื้อและตรวจสอบรายละเอียดคำสั่งซื้อของตนเอง (`F-02`, Data Isolation)
- ยกเลิกคำสั่งซื้อของตนเองได้เฉพาะเมื่อสถานะยังเป็น `PENDING` (`CR #25`) โดยคืนสต็อกอัตโนมัติ
- ชำระเงินคำสั่งซื้อ `PENDING` ผ่าน Mock Payment Gateway (`F-09`: `MOCK_CARD`/`MOCK_PROMPTPAY`, ดูประวัติการชำระเงิน)
- ส่งคำขอคืนเงิน/คืนสินค้าสำหรับคำสั่งซื้อหลังชำระเงิน (`PAID`/`SHIPPED`/`COMPLETED`) และติดตามผลการพิจารณา (`F-10`)

### 2.3 Admin (`Role.ADMIN`)
- เข้าสู่ระบบด้วยบัญชีผู้ดูแลระบบ (`F-05`)
- เรียกดูและกรองคำสั่งซื้อทั้งหมด และเปลี่ยนสถานะตาม State Machine พร้อมคืนสต็อกอัตโนมัติเมื่อยกเลิก (`F-04`, `CR #25`) รวมถึงตรวจสอบประวัติการชำระเงิน (`F-09`)
- บริหารซัพพลายเออร์ ตรวจสอบสินค้าใกล้หมด เติมสต็อกแบบอะตอมิก และตรวจสอบ Inventory Movement Audit Ledger (`F-06`)
- พิจารณาอนุมัติหรือปฏิเสธคำขอคืนเงิน/คืนสินค้าของลูกค้า พร้อมตัวเลือกคืนสต็อกแบบอะตอมิก (`F-10`)
- ดูรายงานสรุปยอดขาย ยอดคืนเงินที่อนุมัติ ยอดขายสุทธิ สถานะคำสั่งซื้อ และสินค้าขายดี Top 10 ตามช่วงวันที่ (`F-11`)

> **Role implementation note (`Decision-04`):** ระบบใช้ Prisma `Role` enum เพียง `CUSTOMER` และ `ADMIN`; ยังไม่แยก role `STAFF` โดยผู้ใช้ฝ่ายปฏิบัติการร้านค้าใช้ role `ADMIN`

---

## 3. Product Scope & Current Exclusions

### 3.1 Delivered Scope (Complete Across Sprints 1–3)
- **Sprint 1 + Labs 5–7 (`F-01`–`F-05`, `CR #25`):** Auth/RBAC (`HttpOnly` JWT cookie + `GET /api/auth/me`), Catalog, Transactional Ordering, Admin Lifecycle, Atomic Stock Restoration & Customer Self-Cancellation, Cloud Run Deployment & CI/CD.
- **Sprint 2 (`v2.0.0-sprint2`: `F-07`, `F-08`, `F-09`):** Persistent Cart & Atomic Cart Checkout (`cart_items`), Advanced Search/Multi-Category Filter/Sort & Parallel Query Optimization, Mock Payment Gateway Integration (`payments`, replacing `EX-01`).
- **Sprint 3 Complete (`F-06`, `F-10`, `F-11`):** Supplier Management (with case-insensitive DB unique index), Atomic Restock, Low-Stock Alerts & Audit Ledger (`suppliers`, `inventory_movements`, replacing `EX-02`); Post-Payment Refund & Return Workflow (`refund_requests`, replacing `EX-03`); Admin Sales Analytics Dashboard (`GET /api/v1/admin/analytics/summary`, `/admin/analytics`).

### 3.2 Explicit Out-of-Scope Boundaries
- **Explicit Exclusions:** Real banking/external card settlement (simulated via `F-09` Mock Payment Gateway), public self-registration/password reset (seeded synthetic test accounts used per course rules), and separate `STAFF` role (`Decision-04`).

---

## 4. Requirements Breakdown

### 4.1 Functional Requirements (FR)
- **FR-01 (Product Catalog Browsing):** แสดงรายการสินค้า ชื่อ คำอธิบาย หมวดหมู่ ราคา และจำนวนสต็อกคงเหลือจริงแก่ผู้ใช้ทุกบทบาท
- **FR-02 (Order Creation & Customer Self-Cancellation — revised `v1.1-lab7-cr#25`):** ลูกค้าสร้างคำสั่งซื้อ ดูรายละเอียด/ประวัติของตนเอง และยกเลิกคำสั่งซื้อของตนเองเฉพาะสถานะ `PENDING` ผ่าน `PATCH /api/orders/:id/cancel`
- **FR-03 (Admin Order Status Management — revised `v1.1-lab7-cr#25`):** Admin ดูและกรองคำสั่งซื้อทั้งหมด และเปลี่ยนสถานะตาม State Machine พร้อมคืนสต็อกเมื่อเปลี่ยนเป็น `CANCELLED`
- **FR-04 (Persistent Shopping Cart & Checkout — Sprint 2 `F-07`):** ลูกค้าสามารถเพิ่ม แก้ไขจำนวน ลบ ล้าง และโหลดตะกร้าสินค้าข้าม Session จาก `cart_items` รวมถึง Checkout ตะกร้าเป็นคำสั่งซื้อ `PENDING` แบบอะตอมิก
- **FR-05 (Advanced Search & Multi-Category Filtering — Sprint 2 `F-08`):** ผู้ใช้สามารถค้นหาสินค้าจากทั้งชื่อและคำอธิบาย กรองหลายหมวดหมู่พร้อมกัน กรองสินค้ามีสต็อก ช่วงราคา เรียงลำดับ และดึงรายชื่อหมวดหมู่พร้อมจำนวนสินค้าที่เปิดขาย
- **FR-06 (Mock Payment Gateway Integration — Sprint 2 `F-09` / `EX-01`):** ลูกค้าเจ้าของคำสั่งซื้อ `PENDING` สามารถชำระเงินผ่าน Mock Payment Gateway (`MOCK_CARD`/`MOCK_PROMPTPAY`) รองรับผลลัพธ์ `APPROVE`/`DECLINE` บันทึก `Payment` และดูประวัติการชำระเงินได้ (Admin ดูเพื่อ Audit ได้)
- **FR-07 (Advanced Inventory & Supplier Management — Sprint 3 `F-06` / `EX-02`):** Admin สามารถเพิ่ม/ดูซัพพลายเออร์ ดูรายการสินค้าใกล้หมดตาม Threshold เติมสต็อกสินค้าแบบอะตอมิก และตรวจสอบประวัติการเคลื่อนไหวสต็อก (`inventory_movements`)
- **FR-08 (Post-Payment Refund & Return Workflow — Sprint 3 `F-10` / `EX-03`):** ลูกค้าเจ้าของคำสั่งซื้อสถานะ `PAID`/`SHIPPED`/`COMPLETED` สามารถส่งคำขอคืนเงิน/คืนสินค้า และ Admin สามารถเรียกดู กรอง และอนุมัติหรือปฏิเสธคำขอพร้อมตัวเลือกคืนสต็อกแบบอะตอมิก
- **FR-09 (Admin Sales Analytics Dashboard — Sprint 3 `F-11`):** Admin สามารถเรียกดูสรุปยอดขายขั้นต้น ยอดคืนเงินที่อนุมัติ ยอดขายสุทธิ จำนวนออเดอร์แยกตามสถานะ ภาพรวมการคืนเงิน และสินค้าขายดี Top 10 ตามช่วงวันที่ผ่าน `GET /api/v1/admin/analytics/summary` และหน้า `/admin/analytics`

### 4.2 Business Rules (BR)
- **BR-01 (Stock Validation & Atomic Stock Restoration):** ปฏิเสธการสั่งซื้อเมื่อ `quantity > stockQuantity` (`409 INSUFFICIENT_STOCK`) หรือ `quantity <= 0` (`400 VALIDATION_ERROR`); การยกเลิกที่ถูกต้อง (`-> CANCELLED`) ต้องคืนสต็อกสินค้าทุกรายการแบบอะตอมิกโดยไม่คืนซ้ำ
- **BR-02 (Authoritative Server-Side Pricing):** ปฏิเสธราคาจาก Client (`400 CLIENT_PRICE_NOT_ALLOWED`); บันทึกราคา Snapshot จากฐานข้อมูลและคำนวณยอดรวมที่ฝั่ง Server เท่านั้น
- **BR-03 (Order State Transition Constraint):** อนุญาตเฉพาะ Transition ตาม State Machine (`COMPLETED` และ `CANCELLED` เป็น Terminal States); ลูกค้ายกเลิกได้เฉพาะ `PENDING -> CANCELLED`
- **BR-04 (Cart Integrity & Stock Boundary — `F-07`):** อนุญาตเฉพาะสินค้าที่ `isActive: true` และจำนวน `1 <= quantity <= stockQuantity`; การ Checkout ตัดสต็อกด้วยราคาจริงจาก DB และล้างตะกร้าใน Transaction เดียวกัน หากไม่สำเร็จต้อง Rollback โดยเก็บตะกร้าเดิมไว้
- **BR-05 (Server-Authoritative Payment & Single-Settlement Guard — `F-09`):** ยอดชำระต้องอ่านจาก `Order.totalAmount` เท่านั้น (ปฏิเสธ `amount` จาก Client ด้วย `400 CLIENT_AMOUNT_NOT_ALLOWED`); ชำระได้เฉพาะสถานะ `PENDING`; รองรับ `idempotencyKey` และป้องกันการตัดเงินซ้ำหรือแข่งกับการยกเลิก (`409 PAYMENT_ALREADY_PROCESSED`)
- **BR-06 (Inventory Replenishment Integrity — `F-06`):** ชื่อซัพพลายเออร์ต้องไม่ซ้ำ (`409 DUPLICATE_SUPPLIER`); จำนวนเติมสต็อกต้องเป็นจำนวนเต็มบวก `>= 1`; การเติมสต็อกต้องล็อกแถวสินค้า (`FOR UPDATE`) เพิ่มสต็อก และบันทึก `InventoryMovement` (`previousStock`, `newStock`) ใน Transaction เดียวกัน
- **BR-07 (Refund Eligibility, Server Amount & Single-Resolution Guard — `F-10`):** ขอคืนเงินได้เฉพาะคำสั่งซื้อสถานะ `PAID`/`SHIPPED`/`COMPLETED` (`400 REFUND_NOT_ELIGIBLE` สำหรับสถานะอื่น); ยอดคืนเงินอ่านจาก `Order.totalAmount` เท่านั้น; ห้ามมีคำขอ `REQUESTED`/`APPROVED` ซ้ำต่อออเดอร์ (`409 REFUND_ALREADY_EXISTS`); Admin อนุมัติ/ปฏิเสธได้ครั้งเดียวด้วย Conditional Atomic Update (`409 REFUND_ALREADY_RESOLVED`)

### 4.3 Non-Functional Requirements (NFR)
- **NFR-01 (Security, Auth & RBAC):** รหัสผ่านเข้ารหัสด้วย `bcrypt` (10 rounds); JWT เก็บใน HTTP-Only Cookie; ตรวจสอบ Session ผ่าน `GET /api/auth/me`; ปฏิเสธผู้ไม่ยืนยันตัวตนด้วย `401 UNAUTHORIZED`, ข้ามบทบาทด้วย `403 FORBIDDEN_ROLE` และเข้าถึงข้อมูลลูกค้าอื่นด้วย `403 FORBIDDEN_RESOURCE`
- **NFR-02 (Data Integrity & ACID Transactional Consistency):** การสร้างออเดอร์ การ Checkout ตะกร้า การยกเลิกและคืนสต็อก การชำระเงิน การเติมสต็อก และการอนุมัติคืนเงินพร้อมคืนสต็อก ต้องทำงานภายใต้ `prisma.$transaction` พร้อม Row Lock / Conditional Update และการเรียงลำดับ `productId` เพื่อป้องกัน Race Condition และ Deadlock
- **NFR-03 (Query Performance, Cloud Deployability & CI Verification):** Query สินค้าและรายงานใช้ Index และ `Promise.all` พร้อมจำกัด `limit <= 100`; ระบบ Build ด้วย Unified Multi-Stage Docker, ผ่าน GitHub Actions `test-and-docker` บน PostgreSQL 16 จริง และ Deploy ขึ้น GCP Cloud Run ผ่าน Workload Identity Federation พร้อม `deploy/smoke_test.py`
