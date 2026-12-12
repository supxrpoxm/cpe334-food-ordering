# Good Table — Cloud-Native Food Ordering & Inventory Management System

**Course:** CPE 334 Software Engineering (Semester 1/2026)  
**Team:** `TH-048 FoodOrderingTeam`  
**Members:**
- **Panuwat Boonsak** (`67070501034`, `@supxrpoxm`)
- **Rattananan Siriponvat** (`67070501038`, `@helloiamyok`)

**Live Cloud Run URL:** `https://food-ordering-905668196750.asia-southeast1.run.app`  
**Repository:** `https://github.com/supxrpoxm/cpe334-food-ordering`

---

## 1. Product Overview & Delivered Feature Scope (Sprints 1–3 Complete)

Good Table is a full-stack, cloud-native food ordering and inventory management system built with **Next.js 15 (React 19, Tailwind CSS 4)**, **Express 4 (Node.js 24, TypeScript)**, **Prisma 6 ORM**, and **PostgreSQL 16**, packaged as a unified multi-stage Docker container and deployed to **Google Cloud Run** + **Cloud SQL** via keyless **Workload Identity Federation (WIF)** CI/CD.

| Feature ID | Feature Name | Sprint | Status |
| :--- | :--- | :---: | :---: |
| **F-01** | Product Catalog Browsing (Live Stock & Pricing) | Sprint 1 | Done |
| **F-02** | Customer Order Placement & Self-Cancellation (`CR #25`) | Sprint 1 + Lab 7 | Done |
| **F-03** | Server-Side Stock Validation, Pricing & Atomic Restock Engine | Sprint 1 + Lab 7 | Done |
| **F-04** | Admin Order Status Lifecycle Management & Audit History | Sprint 1 + Lab 7 | Done |
| **F-05** | Authentication (`HttpOnly` JWT Cookie), RBAC & Data Isolation | Sprint 1 + Lab 6/7 | Done |
| **F-07** | Persistent Shopping Cart Management & Atomic Checkout | Sprint 2 | Done |
| **F-08** | Advanced Catalog Search, Multi-Category Filter & Parallel Queries | Sprint 2 | Done |
| **F-09** | Mock Payment Gateway Integration (`EX-01`: Idempotency & Guard) | Sprint 2 | Done |
| **F-06** | Advanced Inventory & Supplier Management (`EX-02`: Row-Locked Restock & Audit Ledger) | Sprint 3 | Done |
| **F-10** | Post-Payment Refund & Return Workflow (`EX-03`: Optional Atomic Restock) | Sprint 3 | Done |
| **F-11** | Admin Sales Analytics Dashboard (Aggregated Revenue, Refunds & Top Items) | Sprint 3 | Done |

---

## 2. Architecture & Repository Layout

- **Frontend (`client/`):** Next.js `15.5.6` standalone build serving port `3000` and proxying `/api/*` to the backend via `API_ORIGIN`.
  - Public / Customer routes: `/products` (multi-category, search, `minPrice`/`maxPrice`, `inStock`, sort), `/cart`, `/order`, `/orders` (Customer My Orders history), `/orders/[id]`, `/login`
  - Admin routes: `/admin/orders` (with status filter), `/admin/inventory`, `/admin/refunds`, `/admin/analytics`
- **Backend (`server/`):** Express `4.21.2` + Prisma `6.19.3` on Node.js `24`.
  - Middleware: `server/src/middleware/auth.ts` (`authenticate`, `authorize`)
  - Routes: `authRoutes.ts`, `productRoutes.ts`, `cartRoutes.ts`, `orderRoutes.ts`, `adminOrderRoutes.ts`, `adminInventoryRoutes.ts`, `adminRefundRoutes.ts`, `adminAnalyticsRoutes.ts`
  - Transactional Services: `orderService.ts` (`requireActiveProducts: true` across cart & direct order paths), `cartService.ts`, `paymentService.ts`, `mockPaymentGateway.ts`, `inventoryService.ts`, `refundService.ts`, `analyticsService.ts`
- **Database (`server/prisma/`):** PostgreSQL `16` with 11 relational tables and 5 ordered additive SQL migrations (`20261119000000_init` through `20261203020000_add_refund_requests`).
- **Tests (`tests/`, `server/tests/`, `deploy/tests/`):**
  - 11 Vitest integration test suites (`tests/f01-*.test.ts` through `tests/f11-*.test.ts`, **137 integration tests** against real PostgreSQL 16)
  - Lab 6 regression suite (`server/tests/lab6-regressions.test.tsx`, **5 regression tests**)
  - Offline deployment script & smoke-test unit tests (`deploy/tests/`)
- **Deployment & CI/CD (`.github/workflows/`, `deploy/`, `Dockerfile`):**
  - Unified multi-stage `Dockerfile` + `server/container-entrypoint.cjs` (runs as non-root `USER node`)
  - `.github/workflows/ci-docker.yml` (`test-and-docker`, required PR check on `main`)
  - `.github/workflows/deploy.yml` (automatic Cloud Run deploy on merge to `main`, plus manual rollback by 40-char commit SHA)
- **Engineering Specifications (`docs/`):**
  - [docs/srs.md](docs/srs.md), [docs/features.md](docs/features.md), [docs/system-sds.md](docs/system-sds.md), [docs/traceability.md](docs/traceability.md), [docs/sprints/](docs/sprints/), [docs/lab7-change-contract.md](docs/lab7-change-contract.md)

---

## 3. Prerequisites & Dependencies

- **Node.js `24+`** & **npm `10+`**
- **Docker** & **Docker Compose** (for local PostgreSQL `16-alpine` or full containerized stack)
- **Python `3.11+`** (only required to run `deploy/smoke_test.py` and `deploy/tests/test_smoke.py`)

---

## 4. Environment Variables (Placeholders Only — Never Commit Real Secrets)

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env.local` for local development.

| Variable | Component | Description / Example |
| :--- | :--- | :--- |
| `DATABASE_URL` | Server / Prisma | PostgreSQL connection string (`postgresql://food_ordering:food_ordering@localhost:5433/food_ordering?schema=public`) |
| `TEST_DATABASE_URL` | Vitest | Isolated test schema URL (`postgresql://food_ordering:food_ordering@localhost:5433/food_ordering?schema=test`) |
| `JWT_SECRET` | Server | Signing secret for `HttpOnly` JWT session cookies (Secret Manager in GCP; random local value in dev) |
| `PORT` | Server | Express API listen port (`3001` locally; `3001` internal behind Next.js in Cloud Run container) |
| `API_ORIGIN` | Client (Next.js) | Backend API origin for `/api/*` rewrites (`http://localhost:3001` locally; `http://127.0.0.1:3001` in unified container) |
| `BCRYPT_SALT_ROUNDS` | Server | Password hashing cost factor (`10`) |
| `SEED_DEMO_DATA` | Prisma Seed | Set `true` to seed synthetic demo customer accounts alongside the administrator account |
| `ADMIN_PASSWORD` | Prisma Seed | Password for `admin@example.com` (required when `NODE_ENV=production`; injected via Secret Manager in GCP) |
| `DEMO_USER_PASSWORD` | Prisma Seed | Password for `customer@example.com` (required in production when `SEED_DEMO_DATA=true`) |
| `DEMO_USER_B_PASSWORD` | Prisma Seed | Password for `customer-b@example.com` (required in production when `SEED_DEMO_DATA=true`) |

### Synthetic Seed Accounts
Running `server/prisma/seed.ts` idempotently provisions 7 menu items across 3 categories (`Rice Bowls`, `Noodles`, `Drinks`) and 3 synthetic accounts (`admin@example.com` [`ADMIN`], `customer@example.com` [`CUSTOMER`], `customer-b@example.com` [`CUSTOMER`]). Production/Cloud Run passwords are stored exclusively in GCP Secret Manager and provided to graders only through the private course handoff.

---

## 5. Local Setup, Migration, Seed & Run Commands

### Option A: Full Local Stack via Docker Compose
```bash
docker compose up --build
```
- Starts PostgreSQL 16 (`localhost:5433`), applies all 5 Prisma SQL migrations (`prisma migrate deploy`), runs the idempotent seed, starts Express API (`http://localhost:3001`), and serves Next.js UI (`http://localhost:3000`).

### Option B: Local Native Development (with Docker PostgreSQL)
```bash
# 1. Install dependencies (root, server, client)
npm install
npm --prefix server install
npm --prefix client install

# 2. Start PostgreSQL 16 container and wait until healthy
npm run db:up
npm run db:wait

# 3. Generate Prisma Client, apply migrations, and seed synthetic data
npx prisma generate --schema server/prisma/schema.prisma
DATABASE_URL="postgresql://food_ordering:food_ordering@localhost:5433/food_ordering?schema=public" \
  npx prisma migrate deploy --schema server/prisma/schema.prisma
npm run seed

# 4. Run Backend API (port 3001) and Frontend UI (port 3000) in two terminals
npm run dev:server
npm run dev:client
```

---

## 6. Build, Verification & Test Commands

```bash
# TypeScript static typechecking (root + server + client)
npm run typecheck
npm --prefix server run build
npx --prefix client tsc --noEmit

# Full Vitest integration suite against PostgreSQL 16 (11 files, 137 tests: F-01 through F-11)
npx vitest run

# Lab 6 UAT regression suite (5 tests)
npx vitest run --config server/vitest.lab6.config.ts

# Deploy script syntax & offline unit tests
bash -n deploy/deploy.sh deploy/teardown.sh deploy/release.sh
bash deploy/tests/test_deploy_stub.sh
bash deploy/tests/test_release_stub.sh
python3 -m unittest discover -s deploy/tests -p 'test_smoke.py'

# Production unified container build verification
docker build -t food-ordering:latest .

# Post-deployment live smoke test (read-only health/ready/HTML/catalog checks)
python3 deploy/smoke_test.py https://food-ordering-905668196750.asia-southeast1.run.app
```

---

## 7. CI/CD, Cloud Run Deployment & Rollback

1. **Pull Request Gate (`.github/workflows/ci-docker.yml`):** Protected `main` branch requires PR review + green `test-and-docker` check (deploy script tests → `npm run typecheck` + PostgreSQL 16 `prisma migrate deploy` + `npx vitest run` → Next.js production build → `server/vitest.lab6.config.ts` → Docker image build).
2. **Automatic Deployment (`.github/workflows/deploy.yml`):** Every merge into `main` re-runs CI, authenticates to GCP (`cpe334-th-048-p4`, `asia-southeast1`) via keyless Workload Identity Federation (`environment: demo`), builds & pushes the commit-SHA-tagged image to Artifact Registry, runs `deploy/release.sh` (digest verification → `food-ordering-migrate` Cloud Run Job → `food-ordering` Cloud Run Service update), and executes `deploy/smoke_test.py`.
3. **Rollback:** Go to **Actions → Deploy demo → Run workflow** on `main` and supply `image_tag` = the full 40-character commit SHA of a prior verified image. Tests, build, and migrations are skipped (all migrations are strictly additive), Cloud Run shifts 100% traffic to the target digest, and smoke tests verify recovery.
4. **Teardown:** Run `deploy/teardown.sh` after the grading window closes to stop Cloud SQL billing.
