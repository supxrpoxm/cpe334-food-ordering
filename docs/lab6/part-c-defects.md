# CPE334 Lab 6 Part C — Defect Reporting & Triage

**รายงานข้อบกพร่องและผลคัดแยก / Defect reporting and triage**
**Product Team:** `TH-048 FoodOrderingTeam` · **UAT Partner:** `TH-040 Pun&Ice`

> No passwords, cookies, session tokens, or secret values are included. Partner comments and deployment observations below are recorded from the supplied UAT/retest information; they are not presented as direct quotations unless quotation marks are used.

## 1. Outbound finding to TH-040 Pun&Ice

### `DEF-OUT-01` — Partner Issue #48

- **Issue:** [event-registration-attendance #48](https://github.com/Davidice23/event-registration-attendance/issues/48)
- **Linked case / criteria:** `UAT-04` Step 5 (`NFR-01`; `AC-01`, `AC-03`, `AC-07`, `AC-11`)
- **Tested commit:** `b56826459da848342028a5b93e885f9cceaa3dcd`
- **Initial observed result:** Unauthenticated `/api/my/registrations` request returned `{"error":{"code":"NOT_FOUND","message":"Route not found."}}` (`EVID-B-04-api.png`).
- **Partner triage response:** TH-040 Pun&Ice reviewed the screenshot/address bar and identified that Markdown link suffix `](https://...)` had accidentally been appended to the URL, so the browser requested a malformed path. The partner classified this as **not-defect**; no application code change was required.
- **Partner retest / acceptance:** At `27 Nov 2026, 22:00 GMT+7`, a fresh Incognito session opened the clean URL `https://sbdec8d5b-4d7hbszvwq-as.a.run.app/api/my/registrations`. It returned `{"error":{"code":"UNAUTHENTICATED","message":"Authentication required."}}` as specified (`EVID-B-04-retest.png`). TH-040 closed Issue #48; `UAT-04` became **PASS**.
- **Evidence:** [initial request](../evidence/part-b/EVID-B-04-api.png), [clean URL retest](../evidence/part-b/EVID-B-04-retest.png).

## 2. Inbound findings from TH-040 about Good Table

### Triage Findings Table / ตารางคัดแยกข้อค้นพบ

| Issue ID | Linked Case / AC | Reporter / Owner | Reproduction Steps | Severity & User Impact | Disposition | Fix Status & Resolution |
|---|---|---|---|---|---|---|
| #23 | UAT-01 Step 4; F-02 | Reporter: TH-040 Pun&Ice; Owner: TH-048 FoodOrderingTeam — ภานุวัฒน์ บุญศักดิ์ | 1. Sign in as Customer. 2. Place an order. 3. Observe confirmation ID and navigation. | Minor — customer saw “Order number undefined” and lacked a direct confirmation redirect. | Accepted defect | Closed — fixed in `ab3e0cc`; partner PASS on `09c173b` / `food-ordering-00013-7xn`. |
| #24 | UAT-03 Steps 1–4, UAT-05 Steps 1–5; F-05 | Reporter: TH-040 Pun&Ice; Owner: TH-048 FoodOrderingTeam — ภานุวัฒน์ บุญศักดิ์ | 1. Re-run seed for existing users. 2. Sign in and check identity/role header. 3. Check session and role-protected routes. | Major — stale seeded credentials and missing live identity state blocked authentication and UAT-03/UAT-05 checks. | Accepted defect | Closed — seed upsert and auth/header fixes in `ab3e0cc`; partner PASS on `09c173b` / `food-ordering-00013-7xn`. |
| `/order` helper text | Partner UAT observation; F-02 UI | Reporter: TH-040 Pun&Ice; Owner: TH-048 FoodOrderingTeam | Sign in as Customer and open `/order`. | Non-blocking — signed-in customer still sees “You'll need to sign in before placing your order.” Checkout itself succeeded. | Accepted minor UI limitation | Open/documented limitation; no release-blocking effect in partner acceptance. |

The issue bodies and comments at GitHub could not be fetched from this execution environment. The quotations below are verbatim transcriptions of the readable partner comments in supplied screenshots `EVID-C-02.png` and `EVID-C-03.png`; they are not represented as complete issue threads. No missing issue body or response is reconstructed from memory.

### Issue #23 — Order confirmation ID and redirect (**Minor defect**)

- **Issue:** [cpe334-food-ordering #23](https://github.com/supxrpoxm/cpe334-food-ordering/issues/23)
- **Linked case / contract:** `UAT-01` Step 4; F-02 order confirmation and redirect.
- **Tested release:** baseline `113a72a`; fix commit `ab3e0cc1990d1bb4bfdd841fabbd9d3cfab84e95`.
- **Finding and cause:** `POST /api/orders` returned the created order identifier in `data.id`, while the client read `result.orderId`. The page displayed “Order number undefined” and did not show the required confirmation details or redirect.
- **Correction:** Confirmation now reads `result.data?.id ?? result.id ?? result.orderId`, then navigates to `/orders/[id]`. The customer detail page shows the full UUID, `PENDING` status, and server-calculated total; the backend enforces order ownership.
- **Partner retest response:** กฤตเมธ นิยมธรรม (`TH-040`) retested on `28 Nov 2026, 16:40–16:55 GMT+7`, corrected commit `09c173b6bd4b5c78af74ef83c828a81c828bb55`, Cloud Run revision `food-ordering-00013-7xn`. Order `9ccac378-f23f-473b-95dd-dc1e50c9308f` displayed the real Order ID, `PENDING`, and total `฿178`; stock changed from `9` to `7`. Partner result: **PASS; Issue #23 closed**.
- **Relevant contract clause:** confirmation must show the created Order ID, pending status, server total and a detail/confirmation view; a customer may view only their own order.

### Issue #24 — Demo seed refresh and role-aware authentication (**Major defect**)

- **Issue:** [cpe334-food-ordering #24](https://github.com/supxrpoxm/cpe334-food-ordering/issues/24)
- **Linked cases / contract:** `UAT-03` Steps 1–4 and `UAT-05` Steps 1–5; F-05 authentication and role-based access.
- **Tested release:** baseline `113a72a`; fix commit `ab3e0cc1990d1bb4bfdd841fabbd9d3cfab84e95`.
- **Finding and cause:** `prisma.user.upsert` used `update: {}`, leaving stale `passwordHash`, `name`, and `role` values on already-seeded accounts. The navigation also did not reflect the current authenticated identity and role.
- **Correction and provision evidence:** the upsert now refreshes those fields; `GET /api/auth/me`, trusted proxy configuration, and role-aware header/logout behavior are implemented. The Product Team reported Secret Manager mappings synchronized and the `food-ordering-migrate` seed job completed, with `Ensured 7 menu items and 3 account(s)`; Customer B sign-in was verified. No credential value is included.
- **Partner retest response:** TH-040 reported UAT-03/UAT-05 account, session, ownership, role/navigation and access-control checks passed against commit `09c173b6bd4b5c78af74ef83c828a81c828bb55`, revision `food-ordering-00013-7xn`. Partner result: **PASS; Issue #24 closed** on `28 Nov 2026` (exact time not supplied).
- **Relevant contract clause:** existing seeded users must receive refreshed credential/profile/role data on upsert; authenticated identity is exposed through the protected session-profile API; role and resource authorization must be enforced server-side.

## 3. Triage summary / สรุปผลคัดแยก

- Outbound: one finding, #48, **not-defect**, clean-URL retest PASS, closed by TH-040.
- Inbound: #23 **Minor** and #24 **Major** defects fixed in `ab3e0cc1990d1bb4bfdd841fabbd9d3cfab84e95`, deployed in the corrected release, independently retested PASS and closed.
- The partner accepted the tested release with the documented non-blocking helper-text limitation recorded in Part D.

## 4. Partner issue records and acceptance comments / บันทึกข้อความจากภาพหลักฐาน

### Issue #23 — partner retest comment (verbatim transcription)

Source: supplied screenshot `EVID-C-02.png` (GitHub comment by `Khawpun124`). The screenshot shows:

> ทีม UAT (TH-040 Pun&Ice) retest UAT-01 ครบทุกขั้นแล้ว ผลคือ PASS ครับ
>
> - เวอร์ชันที่ทดสอบ: `main` — `09c173b` / Cloud Run revision `food-ordering-00013-7xn` (deploy run `46121352266`) commit นี้ต่างจาก fix `ab3e0cc` แค่ไฟล์ docs/** จึงเป็นโค้ดชุดเดียวกันกับที่แก้ ในคอมเมนต์ด้านล่างของ revision ยังเป็น placeholder อยู่ ทีมเราจึงอ่านชื่อ revision จาก log ของ deploy run เอง
> - เวลา / ผู้ทดสอบ: 28 Nov 2026 ประมาณ 16:40–16:55 (GMT+7) / กฤตเมธ (Edge InPrivate)
> - ขั้น 1–2: Guest เปิด `/products` ได้ Grilled Chicken ฿89.00 In stock, Crispy Tofu Out of stock / Unavailable
> - ขั้น 3: กดสั่งตอนยังไม่ login แล้ว redirect ไปหน้า login ไม่มีออเดอร์เกิดขึ้น
> - ขั้น 4: `customer-b@example.com` สั่ง Grilled Chicken × 2 แล้ว redirect ไป `/orders/9ccac378-f23f-473b-95dd-dc1e50c9308f` แสดง Order ID, PENDING, ฿178.00
> - ขั้น 5: สต็อก Grilled Chicken 9 → 7
>
> ข้อสังเกตเล็กน้อย (ไม่ถือเป็น defect): หน้า `/order` ยังแสดง “You'll need to sign in before placing your order.” ทั้งที่ login อยู่แล้ว
>
> ปิด Issue นี้ครับ

![EVID-C-02 — TH-040 UAT-01 retest comment](../evidence/part-b/EVID-C-02.png)

### Issue #24 — partner acceptance comment (verbatim transcription)

Source: supplied screenshot `EVID-C-03.png` (GitHub comment by `Khawpun124`). The screenshot shows:

> คำตัดสิน UAT Sprint 1: Accepted
>
> - Product Team: TH-048 FoodOrderingTeam (Good Table)
> - Release ที่ตรวจรับ: main `09c173b` / Cloud Run `food-ordering-00013-7xn` (โค้ดเดียวกับ fix `ab3e0cc`); `/api/health` ไม่บอก commit จึงอ้างอิงจาก deploy run `46121352266`)
> - ผู้ทดสอบอิสระ: กฤตเมธ นิยมธรรม (67070501053), วชิรวิทย์ พจน์จำเนียร (67070505206) — TH-040 Pun&Ice
> - วันที่: 27–28 Nov 2026
>
> | Case | ผล | หมายเหตุ |
> | UAT-01 | PASS | รอบแรก (`113a72a`) FAIL จาก #23 (Minor); retest บน `09c173b` ผ่าน |
> | UAT-02 | PASS | ทดสอบบน `113a72a`; ระหว่าง `113a72a → 09c173b` ไม่มีการแก้ route หรือ service ฝั่ง server ที่เกี่ยวกับออเดอร์และสต็อก แต่ `client/app/order/page.tsx` ถูกแก้ จึงตรวจซ้ำ UI บน `09c173b` (28 Nov): ใส่ Grilled Chicken 8 ตอนเหลือ 7 แล้วเบราว์เซอร์บล็อกด้วย “Value must be less than or equal to 7.” และไม่ส่งออเดอร์ |
> | UAT-03 | PASS | รอบแรก BLOCKED จาก #24 (Major); retest บน `09c173b` ผ่าน |
> | UAT-04 | PASS | ทดสอบบน `113a72a`; การตรวจราคาและจำนวนอยู่ที่ฝั่ง server ซึ่งไม่ถูกแก้ระหว่างสอง release |
> | UAT-05 | PASS | รอบแรก BLOCKED จาก #24; ทดสอบบน `09c173b` ผ่าน |
>
> Finding ที่รายงาน: #23 (Minor) และ #24 (Major) แก้แล้ว ทีมเรา retest และปิดเองแล้ว ไม่มี defect ค้าง และไม่มีเคส BLOCKED

![EVID-C-03 — TH-040 UAT Sprint 1 acceptance](../evidence/part-b/EVID-C-03.png)

The readable body/response text for Issue #48 and the original report/fix comments for #23/#24 are not present in the supplied screenshots and GitHub API access was unavailable. Their dated disposition, technical details, and links above are retained as sourced case records; no fabricated verbatim quotation is supplied for those missing messages.
