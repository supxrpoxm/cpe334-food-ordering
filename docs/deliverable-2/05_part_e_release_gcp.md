# Part E: Integrated Release Candidate, GCP Deployment Verification & Plan to Dec 13

---

## 1. Integrated Release Candidate Build, Regression & CI Logs

### 1.1 Release Candidate Identification
- **Integrated Release Tag / Deployed Code Commit SHA:** Tag `v2.1.0-d2-rc1` on `main` (deployed integrated code merge PR #33 `201d14c973eeb98f946e91f2f33b4d71a9ac36c0` / `201d14c`; preserves immutable tags `v1.0.0-sprint1` @ `011fa42` and `v2.0.0-sprint2` @ `d8bdcb9`).
- **GitHub Actions CI Workflow (`ci-docker.yml`, job `test-and-docker`):** [Run #21 (`47039945829`)](https://github.com/supxrpoxm/cpe334-food-ordering/actions/runs/47039945829) on PR #33 (`713aca9`) — **SUCCESS**; re-executed inside `Deploy demo` [Run #29 (`47041172550`)](https://github.com/supxrpoxm/cpe334-food-ordering/actions/runs/47041172550) on `main` (`201d14c`) — **SUCCESS (`2m 51s`)**.
- **GitHub Actions Deploy Workflow (`deploy.yml`, `Deploy demo`):** [Run #29 (`47041172550`)](https://github.com/supxrpoxm/cpe334-food-ordering/actions/runs/47041172550) — **SUCCESS (`5m 49s`, `2026-12-03 12:14:55 – 12:20:44 ICT`)**.
- **Workflow Trigger & Branch:** Merge of PR #33 into `main` (protected by ruleset requiring PR + `test-and-docker` pass).

### 1.2 Full Automated Build & Regression Suite Summary

| Suite / Check | Command Executed | Scope | Passed / Failed / Skipped | Status |
| :--- | :--- | :--- | :---: | :---: |
| **Deploy Script Offline Checks** | `bash -n deploy/*.sh && bash deploy/tests/test_deploy_stub.sh && bash deploy/tests/test_release_stub.sh && python3 -m unittest discover -s deploy/tests -p 'test_smoke.py'` | `deploy.sh`, `release.sh`, `teardown.sh`, `smoke_test.py` (CI Run #29 `test-and-docker`) | **All passed / 0 failed / 0 skipped** | **PASS** |
| **TypeScript Static Typecheck** | `npm run typecheck` | Root, `server/`, `server/prisma/seed.ts`, `tests/` | **0 errors** | **PASS** |
| **Backend Production Build** | `npm --prefix server run build` | Express API + Prisma services (`F-01`–`F-10`) | **0 errors** | **PASS** |
| **Core + Sprint 2 + Sprint 3 Integration Tests (Real PostgreSQL 16)** | `npx vitest run` | `tests/f01`–`f10` (10 suites: Sprint 1 + Lab 7 CR #25 + Sprint 2 `F-07`–`F-09` + Sprint 3 `F-06`, `F-10`) | **133 passed / 0 failed / 0 skipped** | **PASS** |
| **Lab 6 Focused Defect Regressions** | `npx vitest run --config server/vitest.lab6.config.ts` | `REG-23-01..02`, `REG-24-SEED-01`, `REG-24-ME-01..02` | **5 passed / 0 failed / 0 skipped** | **PASS** |
| **Frontend Production Build** | `npm --prefix client run build` | Next.js `15.5.6` standalone build (11/11 routes incl. `/cart`, `/admin/inventory`, `/admin/refunds`) | **Passed in Linux CI Run #29 (`test-and-docker`)** | **PASS** |
| **Unified Production Docker Build** | `docker build -t food-ordering:latest .` | Multi-stage Next.js + Express + Prisma image | **Passed & pushed in CI Run #29 (`47041172550`)** | **PASS** |

#### Raw CI / Regression Console Output (`EVID-E-CI-01`)
```text
RUN  v3.2.7 C:/Users/User/food/cpe334-food-ordering

 ✓ tests/f01-product-catalog.test.ts (9 tests) 1055ms
 ✓ tests/f02-order-placement.test.ts (37 tests) 10616ms
 ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 4832ms
 ✓ tests/f04-admin-order-status.test.ts (19 tests) 6910ms
 ✓ tests/f05-auth-rbac.test.ts (19 tests) 9245ms
 ✓ tests/f06-inventory-supplier.test.ts (6 tests) 2709ms   [incl. concurrent "Acme" vs "acme" race @ 713aca9]
 ✓ tests/f07-cart-management.test.ts (8 tests) 5605ms
 ✓ tests/f08-advanced-search-filter.test.ts (6 tests) 1375ms
 ✓ tests/f09-mock-payment.test.ts (8 tests) 6577ms
 ✓ tests/f10-refund-return.test.ts (6 tests) 4290ms

Test Files  10 passed (10)
     Tests  133 passed (133)

Lab 6 focused regressions (`npx vitest run --config server/vitest.lab6.config.ts`):
 ✓ server/tests/lab6-regressions.test.tsx (5 tests) 105ms
Combined Automated Tests: 11/11 files, 138/138 passed (0 failed, 0 skipped)

GitHub Actions Deploy demo Run #29 (ID 47041172550, main @ 201d14c):
  Job: test / test-and-docker -> completed (success, 2m 51s)
  Job: deploy                 -> completed (success, 2m 52s)
```

![GitHub Actions Deploy demo Run #29 Success](images/partE_ci_deploy_run29.png)

*Figure E.1 (`EVID-E-CI-01`) — GitHub Actions `Deploy demo` Run #29 (`47041172550`) triggered by PR #33 merge (`201d14c` on `main`), completing in `5m 49s` with both `test / test-and-docker` (`2m 51s`) and `deploy` (`2m 52s`) green.*

### 1.3 Cross-Feature Integration Checks

| Check ID | Integrated Feature Flow | Verification Method | Expected Outcome | Actual Result |
| :--- | :--- | :--- | :--- | :--- |
| `XF-01` | `F-01`/`F-08` Search & Multi-Category Filter → `F-07` Persistent Cart → `F-02`/`F-03` Atomic Checkout → `F-04` Admin Status | Automated (`STS-F07-04`, `STS-F08-01..06`) + Live Cloud Run Demo | Cart selection flows into transactional order creation with authoritative server pricing, stock deduction, and Admin visibility. | **PASS** (`138/138` tests; live verified in Part B Demos 1–4) |
| `XF-02` | `F-02` Order → `F-09` Mock Payment (`PAID`) → `CR #25` Cancel Blocked → `F-10` Customer Refund Request → Admin Approve + Atomic Restock → `F-06` Inventory Movement Audit | Automated (`STS-F09-05..06`, `STS-F10-01..05`) + Live Cloud Run | Paid order blocks customer cancel (`400`), allows customer refund request (`201`), and Admin approval with `restockItems: true` increments `Product.stockQuantity` and writes `ADJUSTMENT` entry in `inventory_movements`. | **PASS** (`STS-F09-06`, `STS-F10-03..05` green on `39fd15b`) |
| `XF-03` | `F-06` Admin Restocks Out-of-Stock Product (`0 → 10`) → `F-01`/`F-02`/`F-03` Customer Places Order (`10 → 8`) | Automated (`STS-F06-02`) + Live Cloud Run | Restocking an out-of-stock dish makes it immediately orderable with accurate stock deduction. | **PASS** (`STS-F06-02` green on `095ca3c` / `39fd15b`) |
| `XF-04` | `F-05` RBAC/Auth across all Sprint 1, Sprint 2 & Sprint 3 endpoints (`F-01`–`F-10`) | Automated (`STS-F05-01..13`, `STS-F06-06`, `STS-F07-07`, `STS-F09-07`, `STS-F10-06`) | Unauthenticated requests return `401`; wrong role returns `403 FORBIDDEN_ROLE`; cross-customer access returns `403 FORBIDDEN_RESOURCE`. | **PASS** (100% pass rate across all security suites) |

### 1.4 Disclosed Failed / Skipped Tests & Known Environment Limitations
- **Failed Tests:** `0` across all 11 executed automated test suites (`138/138` passing).
- **Skipped Tests:** `0` across all 11 executed automated test suites. *(Planned `F-11` Analytics tests `STS-F11-01`–`03` have not been created/executed yet and are honestly disclosed as **Planned** in Part C §1.3 and Part D §4–5.)*
- **Known Platform Note (verified in Lab 6 & Deliverable 2):** Running `npm --prefix client run build` (Next.js standalone output) directly on Windows hits a local filesystem `EPERM` symlink/mkdir error during final `.next/standalone` packaging after TypeScript compilation and all `11/11` static pages succeed; Linux CI (`ubuntu-latest`) and Docker (`docker build`) build and package cleanly without error.

---

## 2. GCP Deployment & Post-Deployment Verification

### 2.1 GCP Environment & Release Alignment

| Field | Value |
| :--- | :--- |
| **GCP Project ID** | `cpe334-th-048-p4` |
| **Region** | `asia-southeast1` |
| **Cloud Run Service** | `food-ordering` |
| **Migration / Seed Job** | `food-ordering-migrate` |
| **Live Application URL** | <https://food-ordering-905668196750.asia-southeast1.run.app> |
| **Authentication Method** | Keyless Workload Identity Federation (`github-actions` pool → `food-ordering-deployer@cpe334-th-048-p4.iam.gserviceaccount.com`) |
| **Matching Release Tag & Commit SHA** | Tag `v2.1.0-d2-rc1` (deployed code commit `201d14c973eeb98f946e91f2f33b4d71a9ac36c0` on `main`, matching Part E §1.1) |
| **Matching CI / Deploy Workflow Run** | [Deploy demo Run #29 (`47041172550`)](https://github.com/supxrpoxm/cpe334-food-ordering/actions/runs/47041172550) (`success`, `5m 49s`) |
| **Active Cloud Run Revision & Traffic** | **`food-ordering-00027-xpn` (100% traffic)**<br>*(Historical refs: Lab 6 `food-ordering-00013-7xn`, Lab 7 `food-ordering-00014-98t`, Sprint 2 `food-ordering-00026-kxk`)* |
| **Deployed Container Image Digest** | `asia-southeast1-docker.pkg.dev/cpe334-th-048-p4/food-ordering/food-ordering@sha256:b5ca133c690b121683bef2819d5766494a83afea427733f22a4903c47258c5b0` |
| **Migration & Seed Job Execution** | `food-ordering-migrate-rsl52` (`SUCCEEDED`, `2026-12-03 12:20:13 ICT`) — applied all 5 additive migrations (`20261119000000_init` through `20261203020000_add_refund_requests`) |

### 2.2 Post-Deployment Smoke & Live Verification (`EVID-E-GCP-01` / `EVID-E-SMOKE-01`)

| Check | Endpoint / Flow | Expected Result | Observed Live Result (`food-ordering-00027-xpn`) | Status |
| :--- | :--- | :--- | :--- | :---: |
| Health Check | `GET /api/health` | `200 OK` (`{"status":"ok"}`) | `HTTP 200` `{"status":"ok"}` | **PASS** |
| Readiness / Cloud SQL Check | `GET /api/ready` | `200 OK` (`{"status":"ready","db":"connected"}`) | `HTTP 200` `{"status":"ready","db":"connected"}` | **PASS** |
| Frontend HTML | `GET /` & `/products` | `200 OK`, catalog renders cleanly without interim `"Release 2"` banner | `HTTP 200`, Next.js SSR HTML + live 7-item catalog, Search, Category chips (`Drinks (2)`, `Noodles (2)`, `Rice Bowls (3)`), `Cart (1)` | **PASS** |
| Product Catalog & Categories API | `GET /api/v1/products` & `/api/v1/products/categories` | `200 OK`, seeded menu items & active category counts JSON | `HTTP 200` returning all 7 seeded dishes + 3 category counts from Cloud SQL | **PASS** |
| Automated CI Smoke Script | `python3 deploy/smoke_test.py "$SERVICE_URL"` | Exit code `0` (all assertions pass) | `Deploy demo` Run #29 Step 9 (`Smoke test public URL`) → **completed (success)** | **PASS** |
| Live Sprint 3 RBAC & Workflows | `F-06` `/admin/inventory`, `F-10` `/orders/[id]` → `/admin/refunds`, unauth `/api/v1/admin/*` | Persists in Cloud SQL; unauthorized admin calls blocked with `401` | Unauth `/api/v1/admin/suppliers`, `/inventory/low-stock`, `/refunds` all returned `HTTP 401 UNAUTHORIZED`; live `F-06` restock (`Basil Pork Rice 3→8`) & `F-10` refund (`7486F1B3`, `฿158.00`) persisted in Cloud SQL (Part C §2.4) | **PASS** |

- **Post-Deployment Smoke Verification Log (`EVID-E-SMOKE-01` — executed `2026-12-03 12:23 ICT` against `food-ordering-00027-xpn`):**
  ```text
  === LIVE POST-DEPLOYMENT SMOKE VERIFICATION ===
  GET /api/health                          -> HTTP 200 | {"status":"ok"}
  GET /api/ready                           -> HTTP 200 | {"status":"ready","db":"connected"}
  GET /                                    -> HTTP 200 | <!DOCTYPE html>...
  GET /products                            -> HTTP 200 | <!DOCTYPE html>...
  GET /api/v1/products                     -> HTTP 200 | {"success":true,"data":[{"id":"4ddaa64a-...","name":"Grilled Chicken Rice Bowl","price":"89.00",...}]}
  GET /api/v1/products/categories          -> HTTP 200 | {"success":true,"data":[{"name":"Drinks","productCount":2},{"name":"Noodles","productCount":2},{"name":"Rice Bowls","productCount":3}]}
  GET /api/v1/admin/suppliers (unauth)     -> HTTP 401 | {"success":false,"error":{"code":"UNAUTHORIZED","message":"Authentication is required"}}
  GET /api/v1/admin/inventory/low-stock    -> HTTP 401 | {"success":false,"error":{"code":"UNAUTHORIZED","message":"Authentication is required"}}
  GET /api/v1/admin/refunds (unauth)       -> HTTP 401 | {"success":false,"error":{"code":"UNAUTHORIZED","message":"Authentication is required"}}
  ```

![GCP Cloud Run Revision food-ordering-00027-xpn Serving 100% Traffic](images/partE_gcp_cloudrun_rev27.jpg)

![Live Cloud Run Deployed Menu Catalog with Sprint 2/3 Enhancements](images/partE_gcp_live_products.png)

*Figures E.2a & E.2b (`EVID-E-GCP-01`) — Top: Google Cloud Run Console (`cpe334-th-048-p4`, `asia-southeast1`) confirming active revision `food-ordering-00027-xpn` serving `100% (to latest)` traffic. Bottom: Live deployed Good Table `/products` catalog showing authenticated `Demo Customer · CUSTOMER`, `Cart (1)`, multi-category chips (`Drinks (2)`, `Noodles (2)`, `Rice Bowls (3)`), Search & Sort controls, and removal of interim `"Release 2"` banner.*

---

## 3. Reproduction & Setup Summary

### 3.1 Dependencies & Runtime Prerequisites
- **Node.js:** `24.x` (pinned in `.github/workflows/ci-docker.yml`)
- **Python:** `3.14` (for `deploy/smoke_test.py` and `deploy/tests/test_smoke.py`)
- **Database:** PostgreSQL `16` (`postgres:16-alpine` via Docker Compose)
- **Container Engine:** Docker & Docker Compose v2
- **Key Frameworks / Libraries:** Next.js `15.5.6`, React `19.1.1`, Tailwind CSS `4`, Express `4.21.2`, Prisma `6.19.3`, Vitest `3.2.7`, Supertest `7.3.2`, TypeScript `5.9.3`, `bcryptjs` `3.0.3`, `jsonwebtoken` `9.0.3`

### 3.2 Environment Variable Names (No Secret Values Included)

| Scope | Environment Variable Names | Purpose |
| :--- | :--- | :--- |
| **Backend / Seed (`server/.env`)** | `DATABASE_URL`, `PORT`, `NODE_ENV`, `JWT_SECRET`, `BCRYPT_SALT_ROUNDS`, `ADMIN_PASSWORD`, `DEMO_USER_PASSWORD`, `DEMO_USER_B_PASSWORD`, `SEED_DEMO_DATA`, `TZ` | PostgreSQL connection, API port, JWT signing key, seed credentials & demo toggle |
| **Frontend (`client/.env`)** | `API_ORIGIN`, `VITE_API_URL` | Upstream Express API base URL for Next.js proxy / local dev |
| **Docker Compose (`docker-compose.yml`)** | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Local PostgreSQL container bootstrap |
| **Automated Tests (Vitest / CI)** | `TEST_DATABASE_URL`, `DATABASE_URL`, `JWT_SECRET`, `BCRYPT_SALT_ROUNDS` | Isolated test schema (`?schema=test`) execution |
| **GitHub Actions `demo` Env (`deploy.yml`)** | `GCP_PROJECT_ID`, `GCP_REGION`, `WIF_PROVIDER`, `WIF_SERVICE_ACCOUNT`, `SMOKE_EMAIL` *(optional var)*, `SMOKE_PASSWORD` *(optional secret)* | Keyless GCP WIF auth, Artifact Registry & Cloud Run deployment, optional login smoke check |

### 3.3 Build, Run, Migrate, Seed & Test Commands

```bash
# 1. Install dependencies & generate Prisma client
npm install
npm --prefix client install
npx prisma generate --schema server/prisma/schema.prisma

# 2. Local full-stack run via Docker Compose (Postgres on 5433, API on 3001, Web on 3000)
docker compose up --build

# 3. Database migration & seed (against local PostgreSQL)
npx prisma migrate deploy --schema server/prisma/schema.prisma
npm run seed
# (Or inside server/: npm --prefix server run prisma:seed)

# 4. Run full automated test suites & static checks
npm run typecheck
npm test                                               # starts db, waits, runs `vitest run`
npx vitest run --config server/vitest.lab6.config.ts   # focused Lab 6 regressions (no DB required)

# 5. Build production frontend & unified Cloud Run Docker image
npm --prefix client run build
docker build -t food-ordering:latest .

# 6. Run live smoke test against a running deployment
python3 deploy/smoke_test.py https://food-ordering-905668196750.asia-southeast1.run.app
```

### 3.4 Synthetic Test Accounts (Seeded via `server/prisma/seed.ts`)

> All accounts below are synthetic test identities. Never store real production passwords in Git or reports; in Cloud Run, passwords are injected from GCP Secret Manager.

| Account Role | Email | Display Name | Password Source (Env Var / Secret) |
| :--- | :--- | :--- | :--- |
| `ADMIN` | `admin@example.com` | Food Ordering Administrator | `ADMIN_PASSWORD` |
| `CUSTOMER` (Customer A) | `customer@example.com` | Demo Customer | `DEMO_USER_PASSWORD` (requires `SEED_DEMO_DATA=true`) |
| `CUSTOMER` (Customer B) | `customer-b@example.com` | Demo Customer B | `DEMO_USER_B_PASSWORD` (requires `SEED_DEMO_DATA=true`) |

---

## 4. Dated Completion Plan Through Dec 13, 2026 (Planned Around Dec 1–11 Final Exams)

| Target Date | Milestone / Activity | Deliverables & Exit Criteria | Owner |
| :---: | :--- | :--- | :--- |
| **2026-12-03** | Finalize Deliverable 2 Integrated RC (`v2.1.0-d2-rc1`) | Peer-review & merge Sprint 3 `F-06` & `F-10` PR into `main`, deploy to GCP Cloud Run, capture post-deploy evidence, export & submit Deliverable 2 self-contained PDF. | Both (`67070501034`, `67070501038`) |
| **2026-12-08** | Bounded Polish for `F-06` (`EX-02`) | Add optional supplier edit/deactivation & negative stock shrinkage adjustment if needed; verify zero regression. *(Light scope during exam week.)* | Rattananan Siriponvat (`67070501038`) |
| **2026-12-09** | Bounded Polish & UAT Check for `F-10` (`EX-03`) | End-to-end verification of customer refund request & admin approve/reject flows on Cloud Run. | Rattananan Siriponvat (`67070501038`) |
| **2026-12-10** | Implement & Verify `F-11` Admin Sales Analytics Dashboard | TDD RED → GREEN for `GET /api/v1/admin/analytics/summary`, `/admin/analytics` UI, and `tests/f11-admin-analytics.test.ts` + peer-reviewed PR merge. | Panuwat Boonsak (`67070501034`) |
| **2026-12-11** | Full Cross-Feature Regression, Security Audit & Final Cloud Run Deploy | 100% Vitest (`f01`–`f11` + Lab 6) passing in CI; `Deploy demo` green; live `smoke_test.py` + UAT re-tests passed on Cloud Run. | Both (`67070501034`, `67070501038`) |
| **2026-12-12** | Final Deliverable 3 Report, Demo Video & `v3.0.0-final` Tag | Record final product demonstration video, freeze final SRS/SDS/RTM, review final PDF, tag `v3.0.0-final` on `main`. | Both (`67070501034`, `67070501038`) |
| **2026-12-13** | **Final Project Submission Deadline** | Submit final repository tag, live Cloud Run URL, demo video, and Deliverable 3 package on LEB2. | Both (`67070501034`, `67070501038`) |
