# Feature Contract: F-02 Customer Order Placement

> **Version:** `v1.1-lab7-cr#25` — Revised for Lab 7 Change Request #25 (Customer Self-Cancellation of Own `PENDING` Orders & Atomic Stock Restoration). See [docs/lab7-change-contract.md](../../lab7-change-contract.md).

## 1. Feature Design & Business Rules

- **Linked Requirements:** FR-02 (primary; traceability: FR-02 → F-02 → AC-02 / TEST-02), BR-01, BR-02, NFR-02 (บังคับใช้ผ่าน F-03), NFR-01 (Authentication/Authorization boundary), Decision-01 (Next.js + Express + Prisma + PostgreSQL), Decision-02 (JWT ใน HTTP-Only Cookie), Decision-03 (Order เริ่มต้นสถานะ PENDING), Assumption-01 (Seeded Test Accounts), EX-01 (ไม่เชื่อมต่อ Real Payment Gateway ใน Sprint 1)

- **Behavior & Workflow:**
  1. Customer ต้อง Login ผ่าน F-05 ก่อนทำการสั่งซื้อ และระบบต้องอ่าน `userId` จาก JWT ใน HTTP-Only Cookie เท่านั้น
  2. Customer เลือกสินค้าจาก Catalog (F-01) และระบุ `productId` พร้อม `quantity`
  3. Client ส่ง `POST /api/orders` โดยส่งเฉพาะ `items[{ productId, quantity }]` ห้ามส่งราคา (`unitPrice`) หรือยอดรวม (`totalAmount`) จาก Client
  4. API Layer ตรวจสอบ Payload เบื้องต้น แล้วเรียก F-03 Server-side Stock & Pricing Engine ภายใต้ Database Transaction
  5. F-03 ตรวจสอบสต็อก, ตัดสต็อก, ดึงราคาจากฐานข้อมูล, คำนวณ `totalAmount` ฝั่ง Server และสร้าง `Order` + `OrderItem`
  6. ระบบบันทึก Order ด้วยสถานะเริ่มต้น `PENDING` และส่งคืน `201 Created` พร้อม Order ที่สร้างสำเร็จ
  7. Sprint 1 ไม่มีการเรียก Payment Gateway จริง; สถานะ `PAID` จะถูกเปลี่ยนโดย Admin ผ่าน F-04 ตาม Lifecycle เท่านั้น
  8. **(`v1.1-lab7-cr#25`) Customer Self-Cancellation:** Customer เจ้าของ Order สามารถส่ง `PATCH /api/orders/:id/cancel` เพื่อยกเลิก Order ของตนเองได้เฉพาะเมื่อ `Order.status === PENDING` ระบบจะอัปเดตสถานะเป็น `CANCELLED` แบบ Conditional Update, คืน `OrderItem.quantity` ทุกรายการกลับไปยัง `Product.stockQuantity` (เรียงตาม `productId` เพื่อลด Deadlock) และบันทึก `OrderStatusHistory` (`changedById = customer.id`) ภายใต้ Database Transaction เดียวกัน

- **Dependencies:**
  - F-01 Product Catalog Browsing สำหรับแสดงสินค้าและสต็อกล่าสุด
  - F-03 Server-side Stock & Pricing Engine สำหรับ Stock Validation, Price Snapshot และ Transaction
  - F-05 Role-Based Access Control & Auth สำหรับยืนยันตัวตนและระบุ `userId`/`role`
  - PostgreSQL + Prisma Schema baseline (`User`, `Product`, `Order`, `OrderItem`)
  - Seed Script (`prisma/seed.ts`) ตาม Assumption-01 สำหรับ Test Accounts และสินค้าตั้งต้น

- **Business Rules & Validation:**
  - **BR-02:** Server ต้องเป็นผู้กำหนด `unitPrice` และ `totalAmount` ทั้งหมด โดยดึง `Product.price` ณ เวลาที่สร้าง Order และ Snapshot ลง `OrderItem.unitPrice`
  - **BR-02:** หาก Request มีฟิลด์ราคาจาก Client (`unitPrice`, `totalAmount`, `price`, หรือฟิลด์ราคาอื่นใน Item) ระบบต้องปฏิเสธด้วย `400 CLIENT_PRICE_NOT_ALLOWED` และต้องไม่สร้าง Order
  - **BR-01 (delegated to F-03):** `quantity` ต้องเป็น Integer มากกว่า 0 และต้องไม่เกิน `Product.stockQuantity` ณ เวลาที่ทำ Transaction
  - `items` ต้องเป็น Array ที่มีอย่างน้อย 1 รายการ และต้องไม่มี `productId` ซ้ำใน Request เดียว (Contract-level validation เพื่อให้ผลลัพธ์ deterministic)
  - `productId` ต้องมีอยู่จริงในฐานข้อมูล; หากไม่พบต้องคืน `404 PRODUCT_NOT_FOUND`
  - `userId` ต้องมาจาก JWT เท่านั้น; หาก Body มี `userId` และไม่ตรงกับ JWT ต้องคืน `403 FORBIDDEN_RESOURCE`
  - Order ที่สร้างใหม่ต้องมีสถานะ `PENDING` เท่านั้น; Client ไม่สามารถกำหนด `status` เองได้; หากส่ง `status` มาใน Request ต้องปฏิเสธด้วย `400 VALIDATION_ERROR`
  - `Order.id` เป็น UUID ที่ Prisma สร้างให้อัตโนมัติ (`String @id @default(uuid())`); UUID รูปแบบ `a31e74a0-d5ce-40fd-9b97-5305c17cf298` เป็นตัวอย่าง Order ID ที่ถูกต้อง
  - ค่าเงินต้องใช้ `Decimal(10,2)` และคำนวณฝั่ง Server เท่านั้น; ห้ามใช้ Floating Point ในการคำนวณราคา

- **Failure / Boundary Cases:**
  - `items` ว่างหรือไม่ใช่ Array → `400 VALIDATION_ERROR`
  - `quantity = 0`, `quantity < 0`, หรือไม่ใช่ Integer → `400 VALIDATION_ERROR` (BR-01)
  - `productId` ซ้ำใน Request → `400 DUPLICATE_ITEM`
  - `productId` ไม่มีในฐานข้อมูล → `404 PRODUCT_NOT_FOUND`
  - `quantity > stockQuantity` → `409 INSUFFICIENT_STOCK` และต้องไม่มีการตัดสต็อกหรือสร้าง Order
  - `quantity = stockQuantity` → สำเร็จ และสต็อกเหลือ `0` (Boundary ที่ถูกต้อง)
  - Client ส่ง `unitPrice`/`totalAmount` → `400 CLIENT_PRICE_NOT_ALLOWED` (BR-02)
  - Client ส่ง `status` มาใน Request → `400 VALIDATION_ERROR`; Server ต้องกำหนด `PENDING` เท่านั้น
  - ไม่มี Cookie หรือ JWT ไม่ถูกต้อง/หมดอายุ → `401 UNAUTHORIZED`
  - Login ด้วย Role `ADMIN` แล้วเรียก `POST /api/orders` → `403 FORBIDDEN_ROLE`
  - มีการแก้ไข `userId` ใน Body เพื่อสร้าง Order แทนผู้อื่น → `403 FORBIDDEN_RESOURCE`
  - มี Request พร้อมกันจนสต็อกไม่พอ → Request ที่ชนะได้ `201`, Request ที่แพ้ได้ `409 INSUFFICIENT_STOCK` (ประสานงานกับ F-03/NFR-02)
  - Database Error ระหว่างสร้าง Order → `500 INTERNAL_ERROR`, Transaction ต้อง Rollback ทั้งหมด และไม่มี Order/Stock เปลี่ยนแปลง

  - **(`v1.1-lab7-cr#25`) Customer Self-Cancellation Rules (`BR-01`, `BR-03`, `NFR-01`, `NFR-02`):**
    - อนุญาตให้ยกเลิกผ่าน `PATCH /api/orders/:id/cancel` เฉพาะ Order ของตนเองที่อยู่ในสถานะ `PENDING` เท่านั้น; สถานะอื่นทั้งหมด (`CONFIRMED`, `PREPARING`, `READY`, `PAID`, `SHIPPED`, `COMPLETED`, `CANCELLED`) ต้องคืน `400 INVALID_STATUS_TRANSITION`
    - การเปลี่ยนสถานะเป็น `CANCELLED` ต้องใช้ Conditional Atomic Update (`where: { id, status: PENDING }`) ร่วมกับการคืนสต็อกและบันทึก `OrderStatusHistory` ใน Transaction เดียวกัน เพื่อป้องกัน Concurrent Double-Cancel / Double-Restock
    - Order ID ที่ไม่ใช่ UUID หรือไม่พบในฐานข้อมูล → `404 ORDER_NOT_FOUND`
    - Customer พยายามยกเลิก Order ของ Customer ท่านอื่น → `403 FORBIDDEN_RESOURCE` (ห้ามเปิดเผยข้อมูล Order ปลายทาง)
    - Admin เรียก `PATCH /api/orders/:id/cancel` → `403 FORBIDDEN_ROLE` (Admin ต้องใช้ `PATCH /api/v1/admin/orders/:id/status` ตาม F-04)

- **Permissions:**
  - **Customer:** Permitted เฉพาะการสร้าง Order ของตนเอง (`userId` จาก JWT) และการยกเลิก Order ของตนเองที่อยู่ในสถานะ `PENDING` (`PATCH /api/orders/:id/cancel`, `v1.1-lab7-cr#25`)
  - **Admin:** Denied `403 FORBIDDEN_ROLE` สำหรับ `POST /api/orders` และ `PATCH /api/orders/:id/cancel` ตาม Access Matrix ใน System SDS
  - **Unauthenticated:** Denied `401 UNAUTHORIZED`
  - **Data Isolation:** Customer ต้องไม่สามารถสร้างหรือยกเลิก Order แทน Customer ท่านอื่นได้ (`403 FORBIDDEN_RESOURCE`)

## 2. Technical Specification

- **UI Behavior:**
  - เพิ่ม Order Form ในหน้า Catalog/Product Detail หรือหน้า Checkout สำหรับ Sprint 1 (ยังไม่มี Persistent Cart ซึ่งเป็น Scope ของ Sprint 2)
  - แสดงชื่อสินค้า, ราคาต่อหน่วย, สต็อกคงเหลือ และช่องกรอก `quantity`
  - แสดงยอดรวมเป็น Preview ฝั่ง Client ได้ แต่ต้องระบุว่าเป็นเพียงการแสดงผล; ยอดจริงมาจาก Response ของ Server
  - ปุ่ม Submit ต้องถูก Disable ระหว่าง Request เพื่อป้องกัน Double Submit
  - เมื่อสำเร็จ: แสดง Confirmation พร้อม Order ID, สถานะ `PENDING` และยอดรวมจาก Server แล้ว Redirect ไปยัง Order Detail/Confirmation Page
  - เมื่อ `409 INSUFFICIENT_STOCK`: แสดงข้อความสต็อกไม่พอ, Refresh ข้อมูลสต็อกจาก F-01 และไม่ล้างรายการที่เลือกทั้งหมด
  - เมื่อ `401`: Redirect ไปหน้า Login; เมื่อ `403`: แสดงข้อความไม่มีสิทธิ์และไม่แสดงปุ่มสั่งซื้อสำหรับ Admin
  - **(`v1.1-lab7-cr#25`) Order Detail Cancellation UI (`/orders/[id]`):** แสดงปุ่ม "Cancel order" เฉพาะเมื่อผู้ใช้เป็น `CUSTOMER` เจ้าของ Order และสถานะเป็น `PENDING`; ปิดการใช้งานปุ่มระหว่างส่ง `PATCH /api/orders/:id/cancel`; เมื่อสำเร็จให้อัปเดตสถานะเป็น `CANCELLED` และแสดงข้อความยืนยันการคืนสต็อก; ซ่อนปุ่มสำหรับสถานะอื่นและสำหรับ `ADMIN`

- **API Methods & Paths:**
  - `POST /api/orders` — Protected Endpoint (Customer เท่านั้น)
  - `GET /api/orders`, `GET /api/orders/:id` — Protected Endpoints (Customer: Own only / Admin: All)
  - `PATCH /api/orders/:id/cancel` *(`v1.1-lab7-cr#25`)* — Protected Endpoint (Owning Customer เท่านั้น; ยกเลิกได้เฉพาะ `PENDING` พร้อมคืนสต็อก)
  - Dependency ที่มีอยู่แล้ว: `GET /api/products` (F-01) สำหรับดึงข้อมูลสินค้าและสต็อก

- **Request, Response & Error Shapes:** (JSON)

  **Request — `POST /api/orders`**
  ```json
  {
    "items": [
      { "productId": "c4f1c2f0-8d8a-4f4e-9f0e-2f7a6b1c9d01", "quantity": 2 },
      { "productId": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d", "quantity": 1 }
    ]
  }
  ```

  **Response — `201 Created`**
  ```json
  {
    "data": {
      "id": "0f9e8d7c-6b5a-4c3d-2e1f-0a9b8c7d6e5f",
      "userId": "7d6c5b4a-3e2f-4a1b-9c8d-7e6f5a4b3c2d",
      "status": "PENDING",
      "totalAmount": "350.00",
      "items": [
        {
          "productId": "c4f1c2f0-8d8a-4f4e-9f0e-2f7a6b1c9d01",
          "quantity": 2,
          "unitPrice": "125.00"
        },
        {
          "productId": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
          "quantity": 1,
          "unitPrice": "100.00"
        }
      ],
      "createdAt": "2026-11-09T10:00:00.000Z"
    }
  }
  ```

  **Error Shape**
  ```json
  {
    "error": {
      "code": "INSUFFICIENT_STOCK",
      "message": "Insufficient stock for product c4f1c2f0-8d8a-4f4e-9f0e-2f7a6b1c9d01",
      "details": [
        {
          "productId": "c4f1c2f0-8d8a-4f4e-9f0e-2f7a6b1c9d01",
          "requested": 5,
          "available": 3
        }
      ]
    }
  }
  ```

  **Response — `200 OK` (`PATCH /api/orders/:id/cancel`, `v1.1-lab7-cr#25`)**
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

  **Error Codes ที่กำหนด**
  | HTTP Status | Error Code | Condition |
  | :--- | :--- | :--- |
  | 400 | `VALIDATION_ERROR` | Payload ไม่ถูกต้อง, `items` ว่าง, `quantity` ไม่ถูกต้อง |
  | 400 | `DUPLICATE_ITEM` | มี `productId` ซ้ำใน Request |
  | 400 | `CLIENT_PRICE_NOT_ALLOWED` | Client ส่งฟิลด์ราคาหรือยอดรวมมา |
  | 400 | `INVALID_STATUS_TRANSITION` | *(`v1.1-lab7-cr#25`)* ยกเลิก Order ที่ไม่ใช่ `PENDING` หรือแพ้ Race ในการยกเลิกพร้อมกัน |
  | 401 | `UNAUTHORIZED` | ไม่มี JWT หรือ JWT ไม่ถูกต้อง/หมดอายุ |
  | 403 | `FORBIDDEN_ROLE` | Role ไม่ใช่ Customer |
  | 403 | `FORBIDDEN_RESOURCE` | พยายามสร้างหรือยกเลิก Order แทน `userId` อื่น |
  | 404 | `PRODUCT_NOT_FOUND` | `productId` ไม่มีในฐานข้อมูล |
  | 404 | `ORDER_NOT_FOUND` | *(`v1.1-lab7-cr#25`)* `orderId` ไม่ใช่ UUID หรือไม่มีในฐานข้อมูล |
  | 409 | `INSUFFICIENT_STOCK` | `quantity` มากกว่าสต็อก ณ เวลา Transaction |
  | 500 | `INTERNAL_ERROR` | Database/Transaction Error ที่ไม่คาดคิด (Rollback ทั้งหมด) |

  หมายเหตุ: `Decimal` ถูก Serialize เป็น String เพื่อรักษาความแม่นยำของราคา

- **Data Fields, Constraints & Migrations:**
  - **Schema/Migration: No change needed for this layer.** ใช้ Schema baseline จาก System SDS; ไม่มีการเพิ่มตารางหรือคอลัมน์ใหม่สำหรับ F-02
  - `Order`: `id` (UUID v4 format generated by Prisma), `userId` (FK → `User.id`), `totalAmount` (`Decimal(10,2)`), `status` (`OrderStatus`, default `PENDING`), `createdAt`, `updatedAt`. ตัวอย่าง `a31e74a0-d5ce-40fd-9b97-5305c17cf298` มีรูปแบบ UUID v4 ที่ถูกต้องและ satisfy ข้อกำหนด Order ID
  - `OrderItem`: `id` (UUID), `orderId` (FK → `Order.id`, `onDelete: Cascade`), `productId` (FK → `Product.id`), `quantity` (`Int`), `unitPrice` (`Decimal(10,2)`)
  - Constraint: `quantity` ต้องเป็น Integer > 0 (Application-level validation ร่วมกับ F-03)
  - Constraint: `unitPrice` ต้องเป็น Snapshot จาก `Product.price` ณ เวลาสร้าง Order และต้องไม่ถูกแก้ไขย้อนหลังเมื่อราคาสินค้าเปลี่ยน
  - Constraint: `totalAmount = SUM(OrderItem.quantity × OrderItem.unitPrice)` และคำนวณฝั่ง Server เท่านั้น
  - **Baseline Note (Sprints 2–3 Evolution):** ใน Sprint 1 ยังไม่มีตาราง `cart_items` แต่ถูกเพิ่มภายหลังใน **Sprint 2 `F-07`** (`20261202000000_add_cart_items`), และใน Final Hardening เพิ่มการตรวจสอบ `requireActiveProducts: true` บน `POST /api/orders` (`STS-F02-19`, `bd7f960`) รวมถึงหน้า `/orders` (`client/app/orders/page.tsx`) สำหรับดูประวัติออเดอร์ของลูกค้า

## 3. Acceptance Criteria (AC)

| AC ID | Observable Expected Outcome | Relevant Negative / Boundary Behavior | Role Restrictions |
| :--- | :--- | :--- | :--- |
| **AC-02** | Customer ที่ Login แล้วส่ง Order ที่ถูกต้องได้รับ `201 Created`, Order มีสถานะ `PENDING`, `totalAmount` คำนวณจากราคาในฐานข้อมูล, `OrderItem.unitPrice` เป็น Snapshot และสต็อกลดลงตามจำนวน | `items` ว่าง → `400`; `quantity > stock` → `409`; ไม่มี Token → `401`; Admin → `403` | Customer เท่านั้น; Admin และ Unauthenticated ถูกปฏิเสธ |
| **AC-02.1** | Payload ที่ถูกต้องผ่าน Validation และสร้าง Order ได้เมื่อ `productId` มีอยู่จริง (`isActive: true`) และ `quantity` เป็น Integer > 0 | `quantity = 0`, ติดลบ, ทศนิยม, `productId` ซ้ำ, `items` ไม่ใช่ Array → `400`; `productId` ไม่มีหรือ `isActive: false` (`STS-F02-19`) → `404 PRODUCT_NOT_FOUND`; ต้องไม่มีการเขียนฐานข้อมูลเมื่อ Validation ล้มเหลว | Customer เท่านั้น |
| **AC-02.2** | ระบบใช้ราคาจากฐานข้อมูลและไม่ยอมรับราคาจาก Client | Client ส่ง `unitPrice` หรือ `totalAmount` → `400 CLIENT_PRICE_NOT_ALLOWED`; ต้องไม่มี Order ถูกสร้าง | Customer เท่านั้น |
| **AC-02.3** | ระบบระบุตัวตนจาก JWT Cookie และผูก Order กับ `userId` ของผู้ใช้ที่ Login | Body `userId` ไม่ตรงกับ JWT → `403 FORBIDDEN_RESOURCE`; ไม่มี/หมดอายุ/แก้ไข Token → `401`; Admin → `403` | Customer เท่านั้น; ห้ามสร้างแทนผู้อื่น |
| **AC-02.4** | Boundary ของสต็อกทำงานถูกต้อง: `quantity = stockQuantity` สั่งซื้อสำเร็จและสต็อกเหลือ `0`; Multiple Items ถูกตัดสต็อกแบบ All-or-Nothing | `quantity = stockQuantity + 1` → `409`; Multiple Items ที่มีรายการหนึ่งสต็อกไม่พอ → ทั้ง Request ถูก Rollback | Customer เท่านั้น |
| **AC-02.5** | Sprint 1 สร้าง Order สถานะ `PENDING` โดยไม่เรียก Real Payment Gateway และไม่มีฟิลด์ Payment ใน Response *(ภายหลังใน Sprint 2 `F-09` เพิ่ม `POST /api/orders/:id/pay` ให้ลูกค้าชำระเงินผ่าน Mock Payment Gateway เพื่อเปลี่ยน `PENDING → PAID` และใน Sprint 3 `F-10` เพิ่มคำขอคืนเงินหลังชำระเงิน)* | Client กำหนด `status` → `400 VALIDATION_ERROR`; Client ส่ง `totalAmount` → `400 CLIENT_PRICE_NOT_ALLOWED` | Customer เท่านั้น (`POST /api/orders/:id/pay` ของ `F-09` และ Admin update ใน `F-04`) |
| **AC-02.6** *(`v1.1-lab7-cr#25`)* | Customer เจ้าของ Order ยกเลิก `PENDING` order ผ่าน `PATCH /api/orders/:id/cancel` ได้ `200 OK`, สถานะเปลี่ยนเป็น `CANCELLED`, `stockRestored = true`, คืน `Product.stockQuantity` ครบทุกรายการแบบ Atomic และบันทึก `OrderStatusHistory` (`changedById = customer.id`) | สถานะไม่ใช่ `PENDING` (`CONFIRMED`, `PREPARING`, `READY`, `PAID`, `SHIPPED`, `COMPLETED`, `CANCELLED`) → `400 INVALID_STATUS_TRANSITION`; Order ID ไม่พบ/ไม่ใช่ UUID → `404 ORDER_NOT_FOUND`; Concurrent double-cancel คืนสต็อกได้ครั้งเดียว; DB error → `500` Rollback ทั้งหมด | Owning `CUSTOMER` เท่านั้น; Customer B → `403 FORBIDDEN_RESOURCE`; `ADMIN` → `403 FORBIDDEN_ROLE`; Unauthenticated → `401` |

## 4. Software Test Specification (STS)

| Test ID | Linked AC | Test Level | Precondition / Input | Action | Expected Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **STS-F02-01** | AC-02 | API Integration | Seed Customer, Product A ราคา `125.00` สต็อก `10`; Login แล้ว | ส่ง `POST /api/orders` ด้วย Product A จำนวน `2` | `201 Created`; `status = PENDING`; `totalAmount = "250.00"`; `OrderItem.unitPrice = "125.00"`; สต็อก Product A เหลือ `8`; Order ผูกกับ `userId` จาก JWT |
| **STS-F02-02** | AC-02, AC-02.1 | API Integration (Negative) | Seed Customer และ Product; Login แล้ว | ส่ง `items: []`, `quantity: 0`, `quantity: -1`, `quantity: 1.5`, `items` ไม่ใช่ Array, และ `productId` ซ้ำ ตามลำดับ | ทุกกรณีได้ `400` (`VALIDATION_ERROR` หรือ `DUPLICATE_ITEM`); ไม่มี Order/OrderItem ใหม่; สต็อกไม่เปลี่ยน |
| **STS-F02-03** | AC-02.1 | API Integration (Negative) | Seed Customer; Login แล้ว | ส่ง `POST /api/orders` ด้วย `productId` ที่ไม่มีในฐานข้อมูล | `404 PRODUCT_NOT_FOUND`; ไม่มี Order ถูกสร้าง; สต็อกไม่เปลี่ยน |
| **STS-F02-04** | AC-02.2, AC-02.5 | API Integration (Negative) | Seed Customer, Product ราคา `125.00`; Login แล้ว | ส่ง Request ที่มี `unitPrice: "1.00"` หรือ `totalAmount: "1.00"` ใน Item/Body; และอีกกรณีส่ง `status: "PAID"` | ราคา → `400 CLIENT_PRICE_NOT_ALLOWED`; `status` → `400 VALIDATION_ERROR`; ไม่มี Order ถูกสร้าง; ราคาในฐานข้อมูลไม่ถูกแก้ไข |
| **STS-F02-05** | AC-02.3 | Security / API Integration (Negative) | ไม่มี Cookie; และอีกกรณี Login เป็น Admin; และอีกกรณี Customer ส่ง `userId` ของผู้อื่น | เรียก `POST /api/orders` | ไม่มี Cookie → `401 UNAUTHORIZED`; Admin → `403 FORBIDDEN_ROLE`; `userId` ไม่ตรง JWT → `403 FORBIDDEN_RESOURCE`; ไม่มี Order ถูกสร้างในทุกกรณี |
| **STS-F02-06** | AC-02.3 | Security / API Integration (Negative) | Customer มี JWT ที่หมดอายุ, JWT ที่ถูกแก้ไข Signature, และ JWT ที่ไม่มีอยู่ใน Cookie | เรียก `POST /api/orders` | ทุกกรณีได้ `401 UNAUTHORIZED`; ไม่มี Order ถูกสร้าง |
| **STS-F02-07** | AC-02.4 | DB Integration / Boundary | Seed Product B สต็อก `5`; Login เป็น Customer | ส่ง Order Product B จำนวน `5` | `201 Created`; สต็อกเหลือ `0`; `totalAmount` ถูกต้อง; OrderItem ถูกสร้างครบ |
| **STS-F02-08** | AC-02.4 | DB Integration (Negative) | Seed Product B สต็อก `5`; Login เป็น Customer | ส่ง Order Product B จำนวน `6` | `409 INSUFFICIENT_STOCK`; ไม่มี Order; สต็อกยังเป็น `5` |
| **STS-F02-09** | AC-02.4 | DB Integration (Negative / Atomicity) | Seed Product C สต็อก `10`, Product D สต็อก `1`; Login เป็น Customer | ส่ง Order ที่มี Product C จำนวน `2` และ Product D จำนวน `2` | `409 INSUFFICIENT_STOCK`; ไม่มี Order/OrderItem ใหม่; สต็อก Product C และ D ไม่เปลี่ยน (All-or-Nothing) |
| **STS-F02-10** | AC-02.5 | API Integration / E2E | Seed Customer, Product; Login แล้ว; ตั้ง Spy/Mock ยืนยันว่าไม่มีการเรียก External Payment Gateway | ส่ง Order ที่ถูกต้อง | `201 Created`; `status = PENDING`; Response ไม่มีฟิลด์ Payment; ไม่มี External Payment Call; ไม่มีการเปลี่ยนสถานะเป็น `PAID` |
| **STS-F02-11** | AC-02, AC-02.4 | Concurrency / DB Integration | Seed Product E สต็อก `1`; Login เป็น Customer 2 คน | ยิง `POST /api/orders` พร้อมกันสำหรับ Product E จำนวน `1` ทั้งสอง Request | มีเพียง 1 Request ที่ได้ `201`; อีก Request ได้ `409 INSUFFICIENT_STOCK`; สต็อกสุดท้ายเป็น `0`; มี Order เพียง 1 รายการ (ประสานงาน F-03/NFR-02) |
| **STS-F02-12** | AC-02 | API Integration (Negative / Rollback) | Seed Customer, Product; Login แล้ว; จำลอง Database Error ระหว่างสร้าง `OrderItem` | ส่ง Order ที่ผ่าน Validation | ได้ `500 INTERNAL_ERROR`; Transaction Rollback; ไม่มี Order/OrderItem ค้าง; สต็อกไม่ถูกตัด |
| **STS-F02-13** *(`v1.1-lab7-cr#25`)* | AC-02.6 | API + DB Integration | Seed Customer A, Product 1 (`stock = 5`), Product 2 (`stock = 2`); Customer A สร้าง `PENDING` Order (Product 1 qty `2`, Product 2 qty `2` → สต็อกเหลือ `3`, `0`) | Customer A เรียก `PATCH /api/orders/:id/cancel` | `200 OK`, `previousStatus = PENDING`, `currentStatus = CANCELLED`, `stockRestored = true`, `restoredItems` ครบ 2 รายการ; DB `Order.status = CANCELLED`, สต็อกกลับเป็น `5` และ `2`, มี `OrderStatusHistory` 1 รายการ (`changedById = customerA.id`) |
| **STS-F02-14** *(`v1.1-lab7-cr#25`)* | AC-02.6 | API + DB Integration (Boundary / Negative) | Seed Customer A ที่มี Order ในแต่ละสถานะที่ไม่ใช่ `PENDING` (`CONFIRMED`, `PREPARING`, `READY`, `PAID`, `SHIPPED`, `COMPLETED`, `CANCELLED`) | Customer A เรียก `PATCH /api/orders/:id/cancel` | ทุกกรณีได้ `400 INVALID_STATUS_TRANSITION`; DB status, `Product.stockQuantity` และ `OrderStatusHistory` ไม่เปลี่ยนแปลง |
| **STS-F02-15** *(`v1.1-lab7-cr#25`)* | AC-02.6 | API Integration (Negative) | Customer A Login แล้ว | เรียก `PATCH /api/orders/<unknown-uuid>/cancel` และ `PATCH /api/orders/not-a-uuid/cancel` | ทั้งสองกรณีได้ `404 ORDER_NOT_FOUND`; ไม่มีการแก้ไขฐานข้อมูล |
| **STS-F02-16** *(`v1.1-lab7-cr#25`)* | AC-02.6 | Concurrency / DB Integration | Seed Customer A, Admin, Product (`stock = 10`), Customer A สร้าง `PENDING` Order qty `4` (สต็อกเหลือ `6`) | ยิง `PATCH /api/orders/:id/cancel` พร้อมกัน 2 ครั้ง และทดสอบยิง Customer cancel แข่งกับ Admin `CANCELLED`/`CONFIRMED` | มีเพียง 1 Request ได้ `200 OK` อีก Request ได้ `400 INVALID_STATUS_TRANSITION`; ใน cancel-vs-cancel สต็อกสุดท้ายเป็น `10` (ไม่เป็น `14`) และมี `OrderStatusHistory` เพียง `1` รายการ |
| **STS-F02-17** *(`v1.1-lab7-cr#25`)* | AC-02.6 | DB Integration (Rollback) | Seed Customer A, 2 Products, `PENDING` Order; ติดตั้ง DB Trigger จำลอง Error ระหว่างบันทึก `OrderStatusHistory` | Customer A เรียก `PATCH /api/orders/:id/cancel` | ได้ `500 INTERNAL_ERROR`; Transaction Rollback; DB `Order.status` ยังเป็น `PENDING`, สต็อกทั้ง 2 สินค้าไม่เปลี่ยน, ไม่มี History เพิ่ม |
| **STS-F02-18** *(`v1.1-lab7-cr#25`)* | AC-02.6, AC-07.8 | Security / API Integration (Negative) | Seed Customer A (เจ้าของ `PENDING` Order, qty `2`, stock `8`), Customer B, Admin | เรียก `PATCH /api/orders/:id/cancel` แบบ (1) ไม่มี Cookie, (2) Customer B, (3) Admin | (1) `401 UNAUTHORIZED`, (2) `403 FORBIDDEN_RESOURCE` (ไม่รั่วไหลข้อมูล Order), (3) `403 FORBIDDEN_ROLE`; ทุกกรณี Order ยังเป็น `PENDING`, สต็อกยังเป็น `8`, ไม่มี History เพิ่ม |
| **STS-F02-19** *(Final Audit Fix)* | AC-02.1 | API Integration (Boundary/Negative) | Seed Customer และ Inactive Product (`isActive: false`, `stockQuantity: 10`) | เรียก `POST /api/orders` ด้วย `productId` ที่ถูกปิดการขาย (`requireActiveProducts: true`) | `404 PRODUCT_NOT_FOUND`; ไม่มี Order ถูกสร้าง; สต็อกยังคงเป็น `10` |

## 5. Completion Evidence
- **TDD Evidence:**
  - Red Phase (Failing Tests): https://github.com/supxrpoxm/cpe334-food-ordering/commit/a3f67a7
  - Green Phase (Passing Implementation): https://github.com/supxrpoxm/cpe334-food-ordering/commit/72e50da
  - Final Active-Product Fix: RED `c09935f` (`STS-F02-19`) → GREEN `bd7f960`
- **Merged PRs:** PR #8 (`feat/sprint1-implementation` → `staging`) → PR #9 (`staging` → `main` commit `011fa42`, `v1.0.0-sprint1`) · CR #25 PR #26 (`f84d19a`)
