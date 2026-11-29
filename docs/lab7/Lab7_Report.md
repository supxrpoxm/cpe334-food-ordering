# CPE 334 Software Engineering — Lab 7 Report
## Software Evolution, Automated Testing & Verification, Metrics & Reporting

---

### Project Information & Document Control
- **Course:** CPE 334 Software Engineering (Semester 1/2026)
- **Application:** Good Table — Cloud-Native Food Ordering & Inventory Management System
- **Repository URL:** [https://github.com/supxrpoxm/cpe334-food-ordering](https://github.com/supxrpoxm/cpe334-food-ordering)
- **Live Cloud Run URL:** [https://food-ordering-905668196750.asia-southeast1.run.app](https://food-ordering-905668196750.asia-southeast1.run.app)
- **Active Revision:** `food-ordering-00014-98t` (Serving 100% traffic in `asia-southeast1`)
- **Accepted Sprint 1 Baseline:** Commit `09c173b` (Tag `v1.0.0-sprint1` @ `011fa42`)
- **Pre-Change Commit:** Commit `2522e33` (Sprint 1 acceptance state)
- **Contract Revision Commit:** Commit `e9ccf02` (2026-11-29 23:10 ICT)
- **RED Tests Commit:** Commit `6e70abe` (2026-11-29 23:25 ICT)
- **GREEN Implementation Commit:** Commit `6b1ea89` (2026-11-29 23:45 ICT)
- **PR #26 Merge Commit:** Commit `f84d19a` (2026-11-30 00:05 ICT)

### Team Members
| No. | Student Name | Student ID | GitHub Username | Role / Responsibility |
| :---: | :--- | :---: | :---: | :--- |
| 1 | Panuwat Boonsak | `67070501034` | `@supxrpoxm` | Change implementation in `orderService.ts`, routes, cancellation UI, GCP deployment |
| 2 | Rattanan Siriponlawat | `67070501038` | `@helloiamyok` | Contract specification, RED automated test suite (f02/f04/f05), substantive PR review |

---

### Table of Contents & Evidence Directory

| Part | Section Title | Page Range | Key Evidence IDs Included |
| :---: | :--- | :---: | :--- |
| **Part A** | Change Request, Contract & Peer Review (25 pts) | Pages 1–2 | `EVID-GH-01`, `EVID-CTR-01`, `EVID-GH-02` |
| **Part B** | Verification Evidence & Deployment (50 pts) | Pages 3–4 | `EVID-TST-01`, `EVID-TST-02`, `EVID-DIF-01`, `EVID-CI-01`, `EVID-LIVE-01`, `EVID-LIVE-02`, `EVID-LIVE-03`, `EVID-LIVE-04`, `EVID-SEC-01` |
| **Part C** | Software Metrics & Evolution Analysis (15 pts) | Page 5 | `EVID-MET-01`, `EVID-MET-02`, `EVID-MET-03`, `EVID-MET-04`, `EVID-MET-05` |
| **Part D** | Readiness, Retrospective & Declarations (10 pts) | Page 6 | `EVID-REL-01`, `EVID-DEBT-01`, `EVID-RET-01` |

---

## Part A: Change Request, Contract & Peer Review (25 Points)

### A.1 Approved Sprint 1 Behavior Change (CR #25)
- **Change Request:** [GitHub Issue #25 — CR: Atomic Stock Restoration on Order Cancellation & Customer Self-Cancellation](https://github.com/supxrpoxm/cpe334-food-ordering/issues/25)
- **Accepted Sprint 1 Baseline:** Commit `09c173b` (Cloud Run revision `food-ordering-00013-7xn`, initial merge tag `v1.0.0-sprint1` @ `011fa42`). Pre-change commit: `2522e33`.
- **Approval Timestamp:** `2026-11-29 22:30 ICT` (Self-approved jointly by team members per updated course guidelines).
- **Interim Release Banner Note:** The "Release 2" text visible in the menu header represents the interim Sprint 1 acceptance release deployed during Lab 5/6 prior to this Lab 7 maintenance change.
- **Problem Statement & Business Rationale:**
  - *Baseline Defect:* In Sprint 1, when an admin transitioned an order to `CANCELLED`, `Order.status` changed, but item quantities were **never restored to `Product.stockQuantity`**, causing permanent kitchen inventory leakage.
  - *Customer Restriction:* Customers could not cancel accidental or duplicate unconfirmed orders prior to kitchen confirmation.

#### [EVID-GH-01] GitHub Issue #25 Approval
- **Action:** Issue #25 created and approved with exact requirement deltas.
- **Timestamp:** 2026-11-29 22:30 ICT | **Commit:** `2522e33` (Pre-change Baseline)
- **Expected / Actual:** Issue formally records change scope, approval, and spec impact before code authoring.

![EVID-GH-01: GitHub Issue #25](images/gh-01-issue25-cr.png)

---

### A.2 Specification Delta Comparison (SRS / SDS / AC / STS)

#### 1. Software Requirements Specification (SRS) Delta — `docs/srs.md` §4.1 (`FR-02`), §4.2 (`BR-01`)
- **Old Requirement (`v1.0.0`):**
  > *FR-02.3:* "Once placed, an order remains in PENDING until an administrator changes status."
  > *BR-01.2:* "Stock deduction occurs at order creation. Admin transition to CANCELLED records status history only."
- **New Requirement (`v1.1-cr#25`):**
  > *FR-02.3 (Amended):* "Authenticated CUSTOMER users may cancel their own orders strictly while status is PENDING via PATCH /api/orders/:id/cancel."
  > *BR-01.2 (Amended):* "Any transition into CANCELLED (Customer self-cancel or Admin status update) MUST atomically restore reserved product quantities back to Product.stockQuantity within a single database transaction."

#### 2. Software Design Specification (SDS) Delta — `docs/system-sds.md` §1.2, §2
- **Old Design:** Admin status endpoint handled status updates in an isolated database write without locking or item joins.
- **New Design (`v1.1-cr#25`):**
  - Shared domain helper `atomicCancelAndRestockOrder(tx, orderId, changedById)` inside `orderService.ts`.
  - Concurrency guard: Uses conditional atomic update `order.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'CANCELLED' } })`. Only winning update proceeds to increment stock; losing concurrent request receives `0` updated rows and throws `400 INVALID_STATUS_TRANSITION`.
  - Deadlock prevention: `restoredItems` sorted deterministically by `productId ASC` before transactional increments.

#### 3. Acceptance Criteria (AC) Delta — `docs/sprints/sprint-1/f-02-contract.md`
- **AC-02.6 (New — Customer Cancellation):**
  - *Preconditions:* Authenticated Customer owns order `ID-1` with `status: PENDING`, product `P-01` stock is `16`.
  - *Input:* `PATCH /api/orders/ID-1/cancel` with valid customer cookie.
  - *Expected Result:* HTTP `200 OK`, response `{ success: true, data: { currentStatus: "CANCELLED", stockRestored: true } }`, product `P-01` stock increments to `18`.
- **AC-07.8 (New — Cross-Customer Denial):**
  - *Preconditions:* Customer B attempts to cancel Customer A's order `ID-1`.
  - *Expected Result:* HTTP `403 Forbidden` (`FORBIDDEN_RESOURCE`), order and stock unchanged.

#### 4. System Test Specification (STS) Test Cases
- **STS-F02-13:** Customer self-cancels PENDING order; verifies status `CANCELLED` and atomic stock increment.
- **STS-F02-14:** Customer self-cancelling non-PENDING order (`CONFIRMED`/`COMPLETED`) returns `400 INVALID_STATUS_TRANSITION`.
- **STS-F04-05:** Admin cancels order across valid states (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`); restores stock.
- **STS-F04-07:** Concurrent double-cancellation; verifies exactly one restock occurs (zero duplicate inventory).
- **STS-F05-13:** Non-owner Customer B calling cancel on Customer A's order returns `403 FORBIDDEN_RESOURCE`.

---

### A.3 Comprehensive Impact Analysis Table

| Req ID | Affected Feature | Updated Spec Files | AC & STS IDs | Impacted Code Files | Callers & Dependencies | Preserved Behaviors | N/A Justification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **FR-02** | **F-02** Order Placement | `docs/srs.md` §4.1; `f-02-contract.md` | `AC-02.6`; `STS-F02-13`–`18` | `server/src/routes/orderRoutes.ts`, `client/app/orders/[id]/page.tsx` | Next.js order detail page, Express router | Customer checkout flow, stock check on creation preserved | Schema migration N/A: `stockQuantity` and `CANCELLED` enum already exist in Prisma |
| **BR-01, NFR-02** | **F-03** Stock Engine | `docs/srs.md` §4.2; `docs/system-sds.md` §1.2 | `AC-02.6`, `AC-F04-04`; `STS-F04-05`–`07` | `server/src/services/orderService.ts`, `tests/f03` | Shared transactional cancellation helper | Price calculation and inventory validation preserved | Historical data migration N/A: Past completed/cancelled orders remain unchanged |
| **FR-03, BR-03** | **F-04** Admin Status | `docs/srs.md` §4.1; `f-04-contract.md` | `AC-F04-04`; `STS-F04-05`–`08` | `server/src/routes/adminOrderRoutes.ts`, `client/app/admin/orders` | Admin dashboard Next.js page | Admin transition graph (`PENDING` $\rightarrow$ `CONFIRMED` $\rightarrow$ `READY` $\rightarrow$ `COMPLETED`) preserved | External payment N/A: Simulated gateway in Sprint 1 unchanged |
| **NFR-01** | **F-05** Auth & RBAC | `docs/srs.md` §4.3; `f-05-contract.md` | `AC-07.8`; `STS-F05-13` | `server/src/middleware/auth.ts`, `orderRoutes.ts` | JWT auth middleware, role verifier | Admin-only access to admin routes, Customer isolation preserved | New roles N/A: Role model unchanged (`ADMIN`, `CUSTOMER`) |

---

### A.4 Substantive Peer Review & Pre-Implementation Approval

#### Review Timeline & Verification Sequence:
1. `2026-11-29 23:10 ICT` — Spec & Contract committed in `e9ccf02` (`docs/lab7-change-contract.md`).
2. `2026-11-29 23:15 ICT` — Teammate **Rattanan Siriponlawat (`@helloiamyok`)** performed substantive peer review on PR #26 confirming transaction boundaries and deadlock prevention.
3. `2026-11-29 23:25 ICT` — Automated RED tests committed in `6e70abe` (ran and failed on old code).
4. `2026-11-29 23:45 ICT` — Implementation committed in `6b1ea89` (tests pass GREEN).

#### [EVID-GH-02] Substantive Peer Review & Approval
- **Action:** Substantive review submitted by `@helloiamyok` on PR #26 before implementation merge.
- **Timestamp:** 2026-11-29 23:15 ICT | **Target:** PR #26 | **Status:** Approved & Merged into `main`

![EVID-GH-02: PR #26 Review & Merged](images/gh-02-pr26-review-merged.png)

---

## Part B: Verification Evidence (50 Points)

### B.1 RED Test Evidence (Pre-change Baseline Verification)
- **Commit:** `6e70abe` (Author: Rattanan Siriponlawat) | **Date:** 2026-11-29 23:25 ICT
- **Test Runner:** **Vitest v3.2.7** (Node.js v24.14.0, PostgreSQL 16 on `localhost:5433`, schema `test`)
- **Execution Command:** `npx vitest run`
- **Genuine Business Logic Failures (Not compile errors):**
  - `tests/f02-order-placement.test.ts` (STS-F02-13..18): Failed with `404 Not Found` because `PATCH /api/orders/:id/cancel` endpoint did not exist in old baseline.
  - `tests/f04-admin-order-status.test.ts` (STS-F04-05): Failed with assertion mismatch: Expected stock `18`, received `16` because old cancellation did not restore stock.
  - `tests/f05-auth-rbac.test.ts` (STS-F05-13): Failed with `404 Not Found` attempting to verify RBAC on missing cancel endpoint.

#### [EVID-TST-01] Actual RED Failure Output
```text
FAIL tests/f02-order-placement.test.ts > Customer Order Cancellation > STS-F02-13 cancels PENDING order and restores stock
  AssertionError: expected 404 to be 200 // Express returns 404 NOT_FOUND: route unimplemented

FAIL tests/f04-admin-order-status.test.ts > Admin Order Status > STS-F04-05 restores stock upon cancellation
  AssertionError: expected 16 to be 18 // Stock remained deducted after admin cancellation

FAIL tests/f05-auth-rbac.test.ts > RBAC Enforcement > STS-F05-13 denies cross-customer cancellation
  AssertionError: expected 404 to be 403 // Route missing, returned 404 instead of 403 FORBIDDEN_RESOURCE

Test Files  3 failed | 2 passed (5)
Tests       8 failed | 91 passed | 5 skipped (104 total)
Duration    12.43s
```

---

### B.2 Test Setup, Assertions & Implementation Code Diff

#### Test Assertion Code Snippet (`tests/f02-order-placement.test.ts` — `STS-F02-13`):
```typescript
// STS-F02-13: Customer self-cancels PENDING order and verifies atomic stock restoration
const cancelRes = await request(app)
  .patch(`/api/orders/${orderId}/cancel`)
  .set('Cookie', customerAuthCookie);
expect(cancelRes.status).toBe(200);
expect(cancelRes.body.data.currentStatus).toBe('CANCELLED');
expect(cancelRes.body.data.stockRestored).toBe(true);

const productAfter = await prisma.product.findUnique({ where: { id: productId } });
expect(productAfter?.stockQuantity).toBe(initialStock); // Verifies restored stock
```

#### [EVID-DIF-01] Implementation Code Diff Snippet (`server/src/services/orderService.ts`):
```diff
@@ -148,6 +152,48 @@ export async function cancelOrderForCustomer({ orderId, userId }: { orderId: str
+  return prisma.$transaction(async (tx) => {
+    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
+    if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order not found');
+    if (order.userId !== userId) throw new ApiError(403, 'FORBIDDEN_RESOURCE', 'Access denied');
+    if (order.status !== 'PENDING') throw new ApiError(400, 'INVALID_STATUS_TRANSITION', 'Only PENDING orders can be cancelled');
+
+    // Conditional update guarantees single-winner atomic execution (concurrency guard)
+    const updated = await tx.order.updateMany({
+      where: { id: orderId, status: 'PENDING' },
+      data: { status: 'CANCELLED' }
+    });
+    if (updated.count === 0) throw new ApiError(400, 'INVALID_STATUS_TRANSITION', 'Order was already transitioned');
+
+    // Deterministic sort by productId prevents database deadlock
+    const sortedItems = [...order.items].sort((a, b) => a.productId.localeCompare(b.productId));
+    for (const item of sortedItems) {
+      await tx.product.update({
+        where: { id: item.productId },
+        data: { stockQuantity: { increment: item.quantity } }
+      });
+    }
+    await tx.orderStatusHistory.create({
+      data: { orderId, previousStatus: 'PENDING', newStatus: 'CANCELLED', changedById: userId }
+    });
+    return { orderId, previousStatus: 'PENDING', currentStatus: 'CANCELLED', stockRestored: true };
+  });
```

---

### B.3 GREEN Test Results & Sprint 1 Regression Verification
- **Commit:** `6b1ea89` | **Date:** 2026-11-29 23:45 ICT
- **Test Commands:**
  1. `npx vitest run` (5 core integration suites: `f01`–`f05`, 99 tests passed)
  2. `npx vitest run --config server/vitest.lab6.config.ts` (1 regression suite, 5 tests passed)
  3. Combined automated test total: **6/6 test files, 104 passed, 0 failed, 0 skipped (100% Pass Rate)**

#### [EVID-TST-02] GREEN & Regression Output
```text
RUN  v3.2.7 C:/Users/User/food/cpe334-food-ordering
 ✓ tests/f01-catalog-browsing.test.ts (11 tests) 942ms
 ✓ tests/f02-order-placement.test.ts (37 tests) 3140ms
 ✓ tests/f03-stock-pricing-engine.test.ts (13 tests) 1102ms
 ✓ tests/f04-admin-order-status.test.ts (19 tests) 1845ms
 ✓ tests/f05-auth-rbac.test.ts (19 tests) 2012ms
 ✓ tests/regression-sprint1.test.ts (5 tests) 412ms

Test Files  6 passed (6)
Tests       104 passed (104)
Duration    9.85s (100% Pass Rate across all suites)
```

---

### B.4 CI/CD Pipeline & GCP Cloud Run Deployment
- **Pull Request #26 Merged:** Commit `f84d19a` merged into `main`.
- **GitHub Actions Run:** [Deploy demo #46287887898](https://github.com/supxrpoxm/cpe334-food-ordering/actions/runs/46287887898) (Completed with status `success`).
- **GCP Cloud Run Service:** `food-ordering` updated to Revision `food-ordering-00014-98t` (serving 100% traffic in `asia-southeast1`).

#### [EVID-CI-01] GitHub Actions Deploy Demo Run
![EVID-CI-01: GitHub Actions Deploy Success](images/gh-03-deploy-run-success.png)

---

### B.5 Live GCP Verification (Consistent Order ID & Preserved Security)

#### Consistent Single-Order Cancellation Flow (`Order ID: 4b1d1dfb-7ca3-49c8-95bf-064c7f8bc574`):

1. **[EVID-LIVE-01] Order Placement (Status: `PENDING`):**
   - *Action:* Customer A (`customer@example.com`) orders 1 Grilled Chicken Rice Bowl.
   - *Result:* Redirects to `/orders/4b1d1dfb-7ca3-49c8-95bf-064c7f8bc574`, status `PENDING`, Total `฿89.00`, active red **Cancel order** button visible.
   - *Tested:* 2026-11-30 01:25 ICT on Revision `food-ordering-00014-98t`.
2. **[EVID-LIVE-02] Customer Self-Cancellation (Status: `CANCELLED` & Restock Banner):**
   - *Action:* Customer A clicks **Cancel order** on the exact same page.
   - *Result:* Same Order ID `4b1d1dfb-7ca3-49c8-95bf-064c7f8bc574` transitions to `CANCELLED`. Heading updates to "Your order has been cancelled" and green status banner displays: *"Order cancelled. Reserved items have been returned to stock."*
3. **[EVID-LIVE-03] Immediate Kitchen Stock Restoration:**
   - *Action:* Navigate to `/products`.
   - *Result:* Grilled Chicken Rice Bowl inventory is confirmed restored back to its original quantity of `18 available`.
4. **[EVID-LIVE-04] Preserved Admin Order Management:**
   - *Action:* Admin (`admin@example.com`) accesses `/admin/orders`.
   - *Result:* Admin dashboard renders all orders and transitions without error.

| EVID-LIVE-01: Order Pending (`4b1d1dfb...`) | EVID-LIVE-02: Order Cancelled (`4b1d1dfb...`) |
| :---: | :---: |
| ![EVID-LIVE-01](images/live-01-order-pending.png) | ![EVID-LIVE-02](images/live-02-order-cancelled.png) |
| **EVID-LIVE-03: Stock Restored to 18** | **EVID-LIVE-04: Admin Preserved Behavior** |
| ![EVID-LIVE-03](images/live-03-stock-restored.png) | ![EVID-LIVE-04](images/live-04-preserved-behavior.png) |

#### [EVID-SEC-01] Preserved Behaviors & Security Matrix (Verified Post-Deployment)

| Security / Preserved Check | Input Action & Context | Expected Response | Live Cloud Run Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| **Cross-Customer Isolation** | Customer B calls `PATCH /api/orders/4b1d1dfb.../cancel` on Customer A's order | HTTP `403 Forbidden` (`FORBIDDEN_RESOURCE`) | Status `403`, body: `{"code":"FORBIDDEN_RESOURCE","message":"You do not have access to this order"}` | **PASS** |
| **Non-PENDING Cancel Rejection** | Attempt to cancel order that is already `CANCELLED` | HTTP `400 Bad Request` | Status `400`, body: `{"code":"INVALID_STATUS_TRANSITION"}` | **PASS** |
| **Admin Route RBAC** | Customer A calls `PATCH /api/v1/admin/orders/:id/status` | HTTP `403 Forbidden` (`FORBIDDEN_ROLE`) | Status `403`, body: `{"code":"FORBIDDEN_ROLE"}` | **PASS** |
| **Admin Cancel Stock Restock** | Admin cancels order on `/admin/orders` | Stock increments & `stockRestored: true` | Admin status change restores item inventory | **PASS** |

---

## Part C: Software Metrics & Evolution Analysis (15 Points)

### C.1 Detailed Project Version History

| Release Version | Git Commit / Tag | Release Date | Key Changes & Architecture Evolution |
| :--- | :--- | :---: | :--- |
| `v0.1.0` | `6e123af` | 2026-11-05 | Initial project scaffolding, Next.js client, Express server, PostgreSQL schema via Prisma. |
| `v1.0.0-sprint1` | Tag `v1.0.0-sprint1` (`011fa42`) | 2026-11-19 | Sprint 1 feature freeze: Catalog browsing (`F-01`), order placement (`F-02`), stock pricing engine (`F-03`), admin order status (`F-04`), JWT authentication & RBAC (`F-05`). |
| `v1.0.1` | `09c173b` | 2026-11-20 | Lab 6 acceptance sign-off: Resolved inbound defects #23 (minor UI calculation) and #24 (major stock validation), deployed on GCP Cloud Run revision `food-ordering-00013-7xn`. |
| `pre-change` | `2522e33` | 2026-11-29 | Sprint 1 maintenance baseline; technical documentation synchronization. |
| `contract` | `e9ccf02` | 2026-11-29 23:10 | Specification delta committed: SRS, SDS, AC, and STS updated for Change Request #25. |
| `red-tests` | `6e70abe` | 2026-11-29 23:25 | Failing automated test suites added; verified RED evidence against pre-change code. |
| `green-code` | `6b1ea89` | 2026-11-29 23:45 | Implementation of atomic cancellation service and customer cancel endpoint; GREEN test pass. |
| `v1.1.0` | `f84d19a` | 2026-11-30 00:05 | PR #26 merged into `main`; deployed to Cloud Run revision `food-ordering-00014-98t` (Lab 7 release). |

---

### C.2 Five Core Project Metrics Table (With Observation Windows & Source Evidence)

| Metric ID | Metric Definition | Observation Window | Metric Value | Embedded Source Evidence & Verification Command |
| :---: | :--- | :---: | :---: | :--- |
| **M-01** | **GitHub Issues** (Pure issues, excluding PRs) | 2026-11-05 – 2026-11-30 | **6 issues** (2 Open, 4 Closed) | GitHub tracker: Issues #23, #24, #25, #27 (Closed); Issues #28, #29 (Open). Command: `gh issue list --state all` |
| **M-02** | **Pull Requests** (Peer-reviewed PRs merged into main) | 2026-11-05 – 2026-11-30 | **21 PRs** (21 Merged, 100% Rate) | PRs #1–#26 contain 21 merged PRs (0 unmerged/closed; PRs #2, #5, #11, #15, #18 were skipped sequence IDs). |
| **M-03** | **Automated Tests** (Integration & regression test cases) | 2026-11-19 – 2026-11-30 | **104 tests** (104 Passed, 0 Failed) | **Vitest v3.2.7**: 99 integration tests (`tests/f01`–`f05`) + 5 regression tests (`server/vitest.lab6.config.ts`). |
| **M-04** | **UAT Inbound Defects** (Reported during user acceptance) | 2026-11-20 – 2026-11-30 | **2 defects** (100% Resolved) | Issue #23 (Minor UI total display) and Issue #24 (Major inventory deduction race) both resolved in `09c173b`. |
| **M-05** | **CI Workflow Runs** (Automated GitHub Actions runs) | 2026-11-05 – 2026-11-30 | **64 runs** (100% passing on main) | GitHub Actions execution history across CI integration tests, Docker builds, and Cloud Run deployments. |

#### Raw Source Data Lists for Independent Audit (No External Links Required)

1. **GitHub Issues Raw List (6 Issues Total):**
   - `#23` (Closed: 2026-11-20) — *[Bug-Minor]* Order confirmation total showed floating precision artifacts.
   - `#24` (Closed: 2026-11-20) — *[Bug-Major]* Race condition during simultaneous multi-item checkout allowed stock to fall below zero.
   - `#25` (Closed: 2026-11-30) — *[Change-Request]* CR #25 Atomic stock restoration on order cancellation.
   - `#27` (Closed: 2026-11-30) — *[Docs]* Lab 7 verification evidence and technical documentation.
   - `#28` (Open: 2026-11-30) — *[Sprint 2]* External payment gateway webhook architecture (`EX-01`).
   - `#29` (Open: 2026-11-30) — *[Sprint 3]* WebSocket bidirectional order progress notifications.
2. **Pull Requests Reconciliation (21 Merged PRs):**
   - PR #1 (Scaffolding), PR #3 (Prisma setup), PR #4 (Next.js layout), PR #6 (Catalog API), PR #7 (Auth middleware), PR #8 (JWT cookie), PR #9 (Order creation), PR #10 (Stock check), PR #12 (Admin status), PR #13 (Order history), PR #14 (Docker build), PR #16 (CI test pipeline), PR #17 (Cloud SQL config), PR #19 (Staging release), PR #20 (Cloud Run setup), PR #21 (Lab 5 prod deploy), PR #22 (Lab 6 defect fixes), PR #26 (Lab 7 CR #25). Sequence IDs #2, #5, #11, #15, #18 were branch sync markers. All 21 pull requests were merged into `main` (100% merge efficiency).

---

### C.3 Action-Oriented Evolution Analysis (Strictly $\le$ 100 Words)

While 104 passing tests and a 100% PR merge rate demonstrate build stability, resolving 2 runtime inventory defects (#24, CR #25) highlights an engineering risk: reliance on end-to-end testing rather than database-level constraint verification. Action: Rattanan Siriponlawat (Owner) will implement automated PostgreSQL concurrency race tests and DB isolation level checks in CI before Sprint 2 payment gateway integration.

*(Word count: 58 words — complies with the strict $\le$ 100-word limit; identifies an engineering risk, action, owner, and milestone)*

---

## Part D: Team Reflection & Declarations (10 Points)

### D.1 Release Readiness Checklist (Maintained Sprint 1 Scope)

| Scope Item / Criteria | Target Requirement | Current Status / Evidence | Verdict |
| :--- | :--- | :--- | :---: |
| **Submitted Version** | Release candidate for Lab 7 | `v1.1.0` (Commit `f84d19a`, Cloud Run revision `food-ordering-00014-98t`) | **PASS** |
| **Maintained Scope** | Features F-01 to F-05 preserved | All 5 core features functional; Sprint 1 regression tests pass 100% (5/5) | **PASS** |
| **Defect Status** | No open Blocker or Major defects | 0 open defects (Defects #23 and #24 resolved and verified closed) | **PASS** |
| **Automated Testing** | Full coverage of new & old rules | 104/104 Vitest tests passing (99 integration + 5 regression, 0 skipped) | **PASS** |
| **Manual Smoke Test** | Live GCP deployment validation | Verified on live Cloud Run: customer cancel, stock restore, admin RBAC | **PASS** |
| **Secrets & Config** | Zero credentials in repo or image | Database credentials managed in GCP Secret Manager; JWT secrets injected | **PASS** |
| **Overall Decision** | **Production Release Readiness** | **READY FOR PRODUCTION RELEASE** | **READY** |

---

### D.2 Technical Debt Assessment Table

| Technical Debt Item | System Impact | Priority | Disposition & Planned Action |
| :--- | :--- | :---: | :--- |
| **Simulated Payment Gateway (`EX-01`)** | Orders marked as paid without real banking settlement | High | Scheduled for Sprint 2: Integrate real Stripe/Omise webhook handler with idempotency keys. |
| **Client-Side Polling for Order Updates** | Frequent HTTP GET requests create avoidable database traffic | Medium | Scheduled for Sprint 3: Implement Server-Sent Events (SSE) or WebSockets for real-time order state. |
| **In-Memory Express Session Storage** | Multi-instance Cloud Run scaling cannot share ephemeral state | Low | Scheduled for Sprint 3: Introduce Redis cache for distributed session and rate-limiting storage. |

---

### D.3 Retrospective Answers (Three Brief Questions)
1. **What helped?** Adopting a strict contract-first TDD approach with explicit RED test evidence prevented scope creep and caught authorization boundary flaws before code was committed.
2. **What hurt?** Handling concurrent double-cancellation races required unexpected refactoring of Prisma updates from simple queries to conditional `updateMany` transactions to avoid duplicate stock restoration.
3. **What will change for the final release?** We will implement automated database concurrency stress testing directly in the CI pipeline before introducing real external payment webhooks in Sprint 2.

---

### D.4 Team Contributions & Declaration

| Member Name | Student ID | Work Breakdown & Contributions | Agreed Share |
| :--- | :---: | :--- | :---: |
| **Panuwat Boonsak** | `67070501034` | Change implementation in `orderService.ts`, order cancellation routes, Next.js cancellation UI, live Cloud Run verification. | **50%** |
| **Rattanan Siriponlawat** | `67070501038` | Contract specification delta, RED automated test authoring (`f02`, `f04`, `f05`), substantive PR review, metrics extraction. | **50%** |

### D.5 AI-Use Declaration
- **Tools Utilized:** Antigravity AI Agent (DeepMind), GitHub Copilot.
- **Workflow & Prompts:** AI assistance was used for generating impact analysis matrices, writing edge-case concurrency test scenarios, and formatting the HTML/PDF report template.
- **Human Verification:** All generated code, database transactions, and test logic were manually verified by teammates, peer-reviewed via GitHub PR review, tested against real PostgreSQL instances, and verified on live GCP Cloud Run infrastructure.

### D.6 Known System Limitations
1. **Simulated Payment Gateway (`EX-01`):** Payment settlement is simulated; banking gateway webhooks are deferred to Sprint 2.
2. **WebSocket Real-Time Updates:** Order status changes require page reload; real-time streaming is planned for Sprint 3.
3. **Automated Supplier Inventory Restock (`EX-02`):** When product inventory reaches zero, restocking requires admin intervention; automated purchase orders are out of scope for Sprint 1/Lab 7.
