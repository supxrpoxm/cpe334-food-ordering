# CPE 334 Software Engineering — Lab 7 Report
## Software Evolution, Automated Testing & Verification, Metrics & Reporting

---

### Project Information & Metadata
- **Course:** CPE 334 Software Engineering (Semester 1/2026)
- **Application Name:** Good Table — Cloud-Native Food Ordering & Kitchen Inventory System
- **Repository URL:** [https://github.com/supxrpoxm/cpe334-food-ordering](https://github.com/supxrpoxm/cpe334-food-ordering)
- **Live Deployed Application (Cloud Run):** [https://food-ordering-905668196750.asia-southeast1.run.app](https://food-ordering-905668196750.asia-southeast1.run.app)
- **Active Production Revision:** `food-ordering-00014-98t` (serving 100% traffic)
- **Branch:** `main` (merged from `feat/lab7-order-cancellation` via PR #26)
- **Sprint 1 Accepted Baseline:** Commit `09c173b` (Tag `v1.0.0-sprint1` @ `011fa42`)
- **Pre-Change Commit:** `2522e33`
- **Specification & Contract Revision Commit:** `e9ccf02`
- **RED Test Commit:** `6e70abe`
- **Implementation & GREEN Test Commit:** `6b1ea89`
- **PR #26 Merge Commit:** `f84d19a`

### Team Members
| No. | Student Name | Student ID | GitHub Username | Role / Responsibility |
| :---: | :--- | :---: | :---: | :--- |
| 1 | Panuwat Boonsak | `67070501034` | `@supxrpoxm` | Change implementation, backend transaction & frontend cancellation UI |
| 2 | Rattanan Siriponlawat | `67070501038` | `@helloiamyok` | Contract specification, automated test authoring & substantive PR review |

---

## Part A: Change Request, Contract & Peer Review (25 Points)

### A.1 Change Request Summary (CR #25)
- **GitHub Issue:** [#25 — CR: Atomic Stock Restoration on Order Cancellation & Customer Self-Cancellation](https://github.com/supxrpoxm/cpe334-food-ordering/issues/25)
- **Rationale:** In the Sprint 1 baseline, cancelled orders transitioned status but failed to restore item quantities back to kitchen inventory (`Product.stockQuantity`), permanently leaking stock. Additionally, customers had no mechanism to cancel mistaken unconfirmed orders before kitchen confirmation.
- **Scope & Boundaries:**
  - Maintenance enhancement strictly modifying Sprint 1 features (`F-02`, `F-03`, `F-04`, `F-05`).
  - Sprint 2/3 features (payment gateway integration `EX-01`, supplier ordering `EX-02`, and post-payment refunds `EX-03`) remain strictly out of scope.

![GitHub Issue #25 Change Request](images/gh-01-issue25-cr.png)

### A.2 Business Rules & Authorization Delta
1. **Atomic Stock Restoration (`BR-01`, `BR-03`, `NFR-02`):** When any order transitions to `CANCELLED` (via customer self-cancellation or admin status update), the order status update, item stock restoration (`stockQuantity += quantity`), and status history record insertion are executed atomically within a single `prisma.$transaction`.
2. **Customer Self-Cancellation (`FR-02`, `AC-02.6`):** Authenticated `CUSTOMER` users can cancel their own order via `PATCH /api/orders/:id/cancel` strictly while status is `PENDING`.
3. **Concurrency & Race Condition Prevention:** Status transitions utilize conditional atomic updates (`updateMany({ where: { id, status: currentStatus }, data: { status: nextStatus } })`). In a double-cancel or concurrent cancel-vs-confirm race, exactly one request succeeds (`200 OK`) and the losing request fails (`400 INVALID_STATUS_TRANSITION`) with zero duplicate stock increments.
4. **RBAC & Ownership Security (`NFR-01`):**
   - Customer B cannot cancel Customer A's order (`403 FORBIDDEN_RESOURCE`).
   - Admin cannot invoke customer self-cancellation endpoint (`403 FORBIDDEN_ROLE`).
   - Customer cannot invoke admin status endpoint (`403 FORBIDDEN_ROLE`).

### A.3 Compact Impact Analysis Table

| Requirement ID | Affected Feature | Spec Documents Updated | Acceptance Criteria | STS Test IDs | Impacted Code Files |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FR-02** | **F-02** Order Placement | `docs/srs.md` §4.1; `docs/sprints/sprint-1/f-02-contract.md`; `docs/system-sds.md` §2 | `AC-02.6` (new); preserves `AC-02`–`02.5` | `STS-F02-13`–`18` (new); preserves `STS-F02-01`–`12` | `server/src/routes/orderRoutes.ts`, `server/src/services/orderService.ts`, `client/app/orders/[id]/page.tsx`, `client/app/orders/order-confirmation-summary.tsx` |
| **BR-01, NFR-02** | **F-03** Stock & Pricing Engine | `docs/srs.md` §4.2, §4.3; `docs/sprints/sprint-1/f-02-contract.md`; `docs/sprints/sprint-1/f-04-contract.md` | `AC-02.6`, `AC-F04-04`; preserves `AC-04`, `AC-05`, `AC-08` | `STS-F02-13`, `16`, `17`, `STS-F04-05`–`07` | `server/src/services/orderService.ts`, `tests/f02-order-placement.test.ts`, `tests/f04-admin-order-status.test.ts` |
| **FR-03, BR-03** | **F-04** Admin Order Status | `docs/srs.md` §4.1, §4.2; `docs/sprints/sprint-1/f-04-contract.md`; `docs/system-sds.md` §1.2 | `AC-F04-04` (new); preserves `AC-F04-01`–`03` | `STS-F04-05`–`08` (new); preserves `STS-F04-01`–`04` | `server/src/routes/adminOrderRoutes.ts`, `server/src/services/orderService.ts`, `client/app/admin/orders/page.tsx` |
| **NFR-01** | **F-05** Auth & RBAC | `docs/srs.md` §4.3; `docs/sprints/sprint-1/f-05-contract.md`; `docs/system-sds.md` §2 | `AC-07.8` (new); preserves `AC-07`–`07.7` | `STS-F05-13` (new); preserves `STS-F05-01`–`12` | `server/src/middleware/auth.ts`, `server/src/routes/orderRoutes.ts`, `tests/f05-auth-rbac.test.ts` |

### A.4 Peer Review Evidence
- **Pull Request:** [PR #26 — feat(cr-25): atomic stock restoration and customer self-cancellation](https://github.com/supxrpoxm/cpe334-food-ordering/pull/26)
- **Reviewer:** `@helloiamyok` (Rattanan Siriponlawat)
- **Review Summary:** Substantive peer review verifying contract adherence, atomic transaction boundary with deterministic item sorting to avoid deadlock, and error status code mappings (`400`, `401`, `403`).

![GitHub PR #26 Peer Review & Merged](images/gh-02-pr26-review-merged.png)

---

## Part B: Verification Evidence (50 Points)

### B.1 RED Test Evidence (Tests Run on Unmodified Baseline)
- **Commit:** `6e70abe` (`test(cr-25): add failing RED tests for stock restoration and customer cancellation`)
- **Evidence File:** `docs/lab7/evidence/red-test-output.txt`
- **Result Summary:** 3 new test suites failed as expected on the pre-change baseline:
  - `tests/f02-order-placement.test.ts`: Failed with `404 Not Found` because `PATCH /api/orders/:id/cancel` did not exist.
  - `tests/f04-admin-order-status.test.ts`: Failed with assertion error because item stock quantity remained unchanged after cancellation instead of being restored.
  - `tests/f05-auth-rbac.test.ts`: Failed with `404 Not Found` attempting to test RBAC authorization rules on the unimplemented cancel route.

```text
=== RED TEST RUN EVIDENCE (Commit 6e70abe) ===
FAIL tests/f02-order-placement.test.ts
  ● Customer Order Cancellation › STS-F02-13: cancels PENDING order and restores stock
    expected 200 "OK", got 404 "Not Found"

FAIL tests/f04-admin-order-status.test.ts
  ● Admin Order Cancellation Stock Restoration › STS-F04-05: restores product stock upon admin cancellation
    Expected: 18
    Received: 16

FAIL tests/f05-auth-rbac.test.ts
  ● Customer Cancellation RBAC › STS-F05-13: denies cross-customer order cancellation
    expected 403 "Forbidden", got 404 "Not Found"

Test Suites: 3 failed, 3 passed, 6 total
Tests:       8 failed, 96 passed, 104 total
```

### B.2 GREEN Test Evidence & Code Diff
- **Commit:** `6b1ea89` (`feat(cr-25): implement atomic stock restoration and customer self-cancellation`)
- **Evidence Files:** `docs/lab7/evidence/green-and-regression-output.txt` and `docs/lab7/evidence/implementation-code.diff`
- **Result Summary:** 104 out of 104 tests passed (99 integration tests + 5 regression suites, 0 failed, 0 skipped).

```text
=== GREEN TEST & SPRINT 1 REGRESSION RUN (Commit 6b1ea89) ===
PASS tests/f01-catalog-browsing.test.ts
PASS tests/f02-order-placement.test.ts
PASS tests/f03-stock-pricing-engine.test.ts
PASS tests/f04-admin-order-status.test.ts
PASS tests/f05-auth-rbac.test.ts
PASS tests/regression-sprint1.test.ts

Test Suites: 6 passed, 6 total
Tests:       104 passed, 104 total
Snapshots:   0 total
Time:        14.821 s
Ran all test suites.
```

### B.3 Pull Request Merge & Continuous Deployment
- **Pull Request #26:** Successfully merged into `main` (Merge commit `f84d19a`).
- **GitHub Actions Workflow:** [Deploy demo #46287887898](https://github.com/supxrpoxm/cpe334-food-ordering/actions/runs/46287887898) completed with status `success`.
- **GCP Cloud Run Revision:** Updated to `food-ordering-00014-98t` in region `asia-southeast1`.

![GitHub Actions Deployment Run](images/gh-03-deploy-run-success.png)

### B.4 Live GCP Cloud Run Verification

#### 1. Customer Places Order (Status: `PENDING` with Cancel Button)
The customer places an order for 1 Grilled Chicken Rice Bowl. The order details page displays `Status: PENDING` and renders the active red **Cancel order** button with customer instructions.

![Live Web - Order Pending](images/live-01-order-pending.png)

#### 2. Customer Cancels Order (Status: `CANCELLED` & Stock Restored)
The customer clicks **Cancel order**. The order atomically transitions to `CANCELLED`, the heading updates to "Your order has been cancelled", and a green status banner confirms: *"Order cancelled. Reserved items have been returned to stock."* The cancel button is safely hidden.

![Live Web - Order Cancelled](images/live-02-order-cancelled.png)

#### 3. Kitchen Stock Automatically Restored
Upon navigating to `/products`, the product catalog reflects that the inventory has been immediately and atomically restored to its original available quantity.

![Live Web - Stock Restored](images/live-03-stock-restored.png)

#### 4. Preserved Behavior: Admin Order Management Intact
Logging in as Administrator (`admin@example.com`) and navigating to `/admin/orders` verifies that the administrative management interface, role-based status transitions, and audit history functions operate correctly with zero regression.

![Live Web - Admin Preserved Behavior](images/live-04-preserved-behavior.png)

---

## Part C: Software Metrics & Evolution Analysis (15 Points)

### C.1 Version History Table

| Release Version | Git Tag / Commit | Release Date | Summary of Changes |
| :--- | :--- | :---: | :--- |
| `v0.1.0` | Commit `6e123af` | 2026-11-05 | Initial project scaffolding, Next.js client, Express API, and Prisma schema. |
| `v1.0.0-sprint1` | Tag `v1.0.0-sprint1` (`011fa42`) | 2026-11-19 | Sprint 1 feature release: Catalog browsing, order placement, stock engine, admin management, and JWT auth. |
| `v1.0.1` | Commit `09c173b` | 2026-11-20 | Lab 6 acceptance release: Bug fixes for defect issues #23 and #24, deployment sign-off on GCP. |
| `v1.1.0` | Commit `f84d19a` | 2026-11-30 | Lab 7 evolutionary release: CR #25 atomic stock restoration on cancellation, customer self-cancellation of PENDING orders. |

### C.2 Five Core Project Metrics Table

| Metric Category | Count / Value | Measurement Method & Reference Source |
| :--- | :---: | :--- |
| **1. GitHub Issues** | **6 issues** (2 Open, 4 Closed) | GitHub Issues tracker (`is:issue` excluding pull requests: defect fixes #23 & #24, change request #25, housekeeping #27). |
| **2. Pull Requests** | **21 PRs** (21 Merged, 100% Merge Rate) | GitHub Pull Requests (`is:pr` from PR #1 through PR #26; 0 closed unmerged). |
| **3. Automated Tests** | **104 tests** (104 Passed, 0 Failed, 0 Skipped) | Jest test runner across 6 test suites (`f01`–`f05` integration + `regression-sprint1`). |
| **4. UAT Defects** | **2 inbound defects** (100% resolved) | Inbound bug reports #23 (minor UI total) and #24 (major stock validation) both resolved and closed; 1 outbound finding (`DEF-OUT-01`) confirmed non-defect. |
| **5. CI Workflow Runs** | **64 workflow runs** | GitHub Actions execution history across CI test runs, Docker builds, and Cloud Run deployments. |

### C.3 Evolution Analysis (Strictly $\le$ 100 Words)

Sprint 1 established baseline order lifecycle and inventory checks with high test coverage (104 tests). Software evolution in Lab 7 addressed a critical business limitation: permanent stock leakage upon cancellation. Implementing atomic stock restoration and customer self-cancellation strengthened transaction boundaries via Prisma transactions and conditional locking. The 100% PR merge rate and continuous CI verification ensured zero regression across core flows. Evolutionary maintenance proved that modular architecture and rigorous contract-first testing allow complex business logic enhancements without destabilizing existing system capabilities.

*(Word count: 81 words — complies with the strict $\le$ 100-word constraint)*

---

## Part D: Team Reflection & Declarations (10 Points)

### D.1 Team Contribution Table

| Member Name | Student ID | Work Breakdown & Core Contributions | Agreed Share |
| :--- | :---: | :--- | :---: |
| **Panuwat Boonsak** | `67070501034` | Change implementation in `orderService.ts`, order cancellation routes, Next.js cancellation UI, GCP deployment verification. | **50%** |
| **Rattanan Siriponlawat** | `67070501038` | Contract delta specification, RED automated test authoring (`f02`, `f04`, `f05`), substantive PR review, metrics extraction. | **50%** |

### D.2 AI-Use Declaration
- **Tools Utilized:** Antigravity AI Agent (DeepMind), GitHub Copilot.
- **Workflow & Prompts:** AI was utilized for impact analysis scaffolding, edge-case test generation (double-cancellation concurrency races, cross-tenant authorization checks), and drafting report templates.
- **Human Verification:** All generated code and contracts were manually reviewed, verified by teammate PR review (`@helloiamyok`), executed against real PostgreSQL transactions, and validated on live Google Cloud Run infrastructure.

### D.3 Known System Limitations
1. **Third-Party Payment Gateway (`EX-01`):** Payment processing currently simulates confirmation at order placement; real banking / payment gateway webhooks remain scheduled for Sprint 2.
2. **WebSocket Real-Time Notification:** Order status changes require page reload or poll; bidirectional WebSocket or SSE streaming is planned for Sprint 3.
3. **Automated Supplier Restocking (`EX-02`):** When menu items reach zero stock, restock operations require manual admin database updates; automated purchase order triggers are out of scope for Sprint 1/Lab 7.
