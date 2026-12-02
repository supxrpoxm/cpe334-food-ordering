# Part E: Integrated Release Candidate, GCP Deployment Verification & Plan to Dec 13

---

## 1. Integrated Release Candidate Build, Regression & CI Logs

### 1.1 Release Candidate Identification
- **Integrated Release Tag / Commit SHA:** `[TODO: e.g., v2.1.0-deliverable2 @ <full 40-char commit SHA>]`
- **GitHub Actions CI Workflow (`ci-docker.yml`, job `test-and-docker`):** `[TODO: Run ID & URL]`
- **GitHub Actions Deploy Workflow (`deploy.yml`, `Deploy demo`):** `[TODO: Run ID & URL]`
- **Workflow Trigger & Branch:** Push / PR merge to `main` (protected by ruleset requiring PR + `test-and-docker` pass).

### 1.2 Full Automated Build & Regression Suite Summary

| Suite / Check | Command Executed | Scope | Passed / Failed / Skipped | Status |
| :--- | :--- | :--- | :---: | :---: |
| **Deploy Script Offline Checks** | `bash -n deploy/*.sh && bash deploy/tests/test_deploy_stub.sh && bash deploy/tests/test_release_stub.sh && python3 -m unittest discover -s deploy/tests -p 'test_smoke.py'` | `deploy.sh`, `release.sh`, `teardown.sh`, `smoke_test.py` | `[TODO]` | `[TODO]` |
| **TypeScript Static Typecheck** | `npm run typecheck` | Root, `server/`, `server/prisma/seed.ts`, `tests/` | `[TODO]` | `[TODO]` |
| **Core + Sprint 2/3 Integration Tests (Real PostgreSQL)** | `npx vitest run` | `tests/f01`–`f05` + `[TODO: Sprint 2/3 suites]` | `[TODO: e.g., X passed, 0 failed, 0 skipped]` | `[TODO]` |
| **Lab 6 Focused Defect Regressions** | `npx vitest run --config server/vitest.lab6.config.ts` | `REG-23-01..02`, `REG-24-SEED-01`, `REG-24-ME-01..02` | `[TODO: 5 passed, 0 failed]` | `[TODO]` |
| **Frontend Production Build** | `npm --prefix client run build` | Next.js `15.5.6` standalone build | `[TODO]` | `[TODO]` |
| **Unified Production Docker Build** | `docker build -t food-ordering:latest .` | Multi-stage Next.js + Express + Prisma image | `[TODO]` | `[TODO]` |

#### Raw CI / Regression Console Output (`EVID-E-CI-01`)
```text
[TODO: Paste concise verified output from `npx vitest run`, `npx vitest run --config server/vitest.lab6.config.ts`, and CI `test-and-docker` summary]
```
- **CI Screenshot:** `![TODO: GitHub Actions CI & Deploy Run](images/[TODO-evid-e-ci-01.png])`

### 1.3 Cross-Feature Integration Checks

| Check ID | Integrated Feature Flow | Verification Method | Expected Outcome | Actual Result |
| :--- | :--- | :--- | :--- | :--- |
| `XF-01` | `F-01` Catalog → `[Sprint 2 Cart/Search]` → `F-02`/`F-03` Checkout → `F-04` Admin Status | `[TODO: Automated test / Live run]` | Cart/search selection flows into transactional order creation with authoritative server pricing, stock deduction, and Admin visibility. | `[TODO]` |
| `XF-02` | `F-02` Order → `[Sprint 2 Payment]` → `CR #25` Cancel / `F-03` Atomic Restock | `[TODO: Automated test / Live run]` | Cancellation/payment state rules do not conflict; cancelling eligible order restores stock once without double-restock. | `[TODO]` |
| `XF-03` | `F-05` RBAC/Auth across all Sprint 1, Sprint 2 & Sprint 3 endpoints | `[TODO: Automated test / Live run]` | Unauthenticated requests return `401`; wrong role returns `403 FORBIDDEN_ROLE`; cross-customer access returns `403 FORBIDDEN_RESOURCE`. | `[TODO]` |

### 1.4 Disclosed Failed / Skipped Tests & Known Environment Limitations
- **Failed Tests:** `[TODO: 0 (or disclose every failing test ID, root cause, and mitigation)]`
- **Skipped Tests:** `[TODO: 0 (or disclose every skipped test ID and reason)]`
- **Known Platform Note (verified in Lab 6):** Running `npm --prefix client run build` (Next.js standalone output) directly on Windows can hit a local filesystem `EPERM` symlink error during standalone packaging; Linux CI (`ubuntu-latest`) and Docker (`docker build`) build and package cleanly without error. `[TODO: Confirm whether still applicable or resolved.]`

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
| **Matching Release Tag & Commit SHA** | `[TODO: Tag & exact 40-char commit SHA matching Part E §1.1]` |
| **Matching CI / Deploy Workflow Run** | `[TODO: Deploy demo run #<ID> & URL]` |
| **Active Cloud Run Revision & Traffic** | `[TODO: food-ordering-000XX-xxx (100% traffic)]`<br>*(Historical refs: Lab 6 `food-ordering-00013-7xn`, Lab 7 `food-ordering-00014-98t`)* |
| **Deployed Container Image Digest** | `[TODO: sha256:<digest> from Artifact Registry asia-southeast1-docker.pkg.dev/cpe334-th-048-p4/food-ordering/food-ordering]` |
| **Migration & Seed Job Execution** | `[TODO: food-ordering-migrate execution ID & status — e.g., Prisma migrations applied + seed succeeded]` |

### 2.2 Post-Deployment Smoke & Live Verification (`EVID-E-GCP-01` / `EVID-E-SMOKE-01`)

| Check | Endpoint / Flow | Expected Result | Observed Live Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| Health Check | `GET /api/health` | `200 OK` (`{"status":"ok"}`) | `[TODO]` | `[TODO]` |
| Readiness / Cloud SQL Check | `GET /api/ready` | `200 OK` (`{"status":"ready","db":"connected"}`) | `[TODO]` | `[TODO]` |
| Frontend HTML | `GET /` & `/products` | `200 OK`, catalog renders | `[TODO]` | `[TODO]` |
| Product Catalog API | `GET /api/v1/products` | `200 OK`, seeded menu items JSON | `[TODO]` | `[TODO]` |
| Automated Smoke Script | `python3 deploy/smoke_test.py "$SERVICE_URL"` | Exit code `0` (all assertions pass) | `[TODO]` | `[TODO]` |
| Live Sprint 2 & 3 Walkthrough | Deployed UI + API persistence & `403` security check | Persists in Cloud SQL; unauthorized calls blocked | `[TODO]` | `[TODO]` |

- **Smoke Test Log (`EVID-E-SMOKE-01`):**
  ```text
  [TODO: Paste exact output of deploy/smoke_test.py from the Deploy demo workflow run]
  ```
- **Cloud Run Revision Screenshot (`EVID-E-GCP-01`):** `![TODO: GCP Cloud Run Revision & 100% Traffic](images/[TODO-evid-e-gcp-01.png])`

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

## 4. Dated Completion Plan Through Dec 13, 2026

| Target Date | Milestone / Activity | Deliverables & Exit Criteria | Owner |
| :---: | :--- | :--- | :--- |
| **2026-12-03** | Sync `main` & Finalize Deliverable 2 Submission | Sync local `main` with `origin/main`, complete Deliverable 2 evidence, tag & deploy Sprint 2 RC, export Deliverable 2 PDF. | Both (`67070501034`, `67070501038`) |
| **2026-12-05** | Complete `F-06` (`EX-02`) Advanced Inventory & Supplier Mgmt | Contract finalized, TDD RED→GREEN tests passing, Admin UI & API merged via peer-reviewed PR. | `[TODO: Owner]` |
| **2026-12-07** | Complete `EX-03` Refund & Return Workflow | Refund request/approval API & UI, ownership/RBAC tests, atomic state integrity merged via peer-reviewed PR. | `[TODO: Owner]` |
| **2026-12-09** | Complete Analytics Dashboard & Minor UI Defect Closure (`OBS-L6-01`, `OBS-L6-02`) | Admin analytics view working; `/order` helper text & interim `"Release 2"` banner cleaned up. | `[TODO: Owner]` |
| **2026-12-10** | Full Cross-Feature Regression & Security Audit | 100% Vitest + Lab 6/7 + Sprint 2/3 suites passing; cross-role/ownership security checks re-verified. | Both |
| **2026-12-11** | Final GCP Cloud Run Release & Live UAT Verification | Merge final release to `main`, `Deploy demo` green, `smoke_test.py` + live end-to-end verification on Cloud Run. | Both |
| **2026-12-12** | Final Deliverable Report & Traceability Freeze | Complete final SRS/SDS/RTM, release notes, and final PDF review; tag `v3.0.0-final`. | Both |
| **2026-12-13** | **Final Project Submission Deadline** | Submit final repository tag, live Cloud Run URL, and final project deliverable package. | Both |
