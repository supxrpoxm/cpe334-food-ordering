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
