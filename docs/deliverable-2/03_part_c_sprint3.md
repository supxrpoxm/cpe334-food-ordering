# Part C: Sprint 3 Progress — Contracts, Working Slice Evidence & Remaining Work Plan

> **Planned Sprint 3 Scope (from `docs/sprints/plan.md` & `docs/features.md`, Target: 13 Dec 2026):**  
> Product Hardening & Advanced Modules — `F-06` (`EX-02`) Advanced Inventory & Supplier Management, `EX-03` Refund & Return Workflow, Analytics Dashboard, and Final Production Hardening.

---

## 1. Remaining Sprint 3 Feature Contracts, AC & STS

### 1.1 Feature Contract: `F-06` — Advanced Inventory & Supplier Management (`EX-02`)

- **Feature ID & Name:** `F-06` — Advanced Inventory & Supplier Management
- **Linked Requirements:** `EX-02` → `[TODO: New FR-XX / BR-XX / NFR-XX IDs]`
- **Primary Actor:** `ADMIN`
- **Target Completion:** Before `2026-12-13`

#### SDS, API & Data Definitions
- **Workflow & Responsibilities:** `[TODO: Supplier CRUD, stock-in / restock ledger, low-stock threshold alerts, audit trail]`
- **API Endpoints:** `[TODO: e.g., GET/POST /api/v1/admin/suppliers, POST /api/v1/admin/inventory/restock]`
- **Prisma Schema Additions:** `[TODO: Supplier, InventoryMovement models & migration plan]`
- **Validation, Errors & Permissions:** Strictly `ADMIN`-only (`401` unauthenticated, `403 FORBIDDEN_ROLE` for `CUSTOMER`); positive restock quantities (`400 VALIDATION_ERROR`); atomic transaction (`NFR-02`).

#### Numbered Acceptance Criteria (AC)
1. **AC-F06-01:** `[TODO: Admin creates/lists supplier records and links restock batches.]`
2. **AC-F06-02:** `[TODO: Admin records stock replenishment atomically updating Product.stockQuantity and audit log.]`
3. **AC-F06-03:** `[TODO: Non-admin (CUSTOMER/Guest) access rejected with 403/401; invalid quantity rejected with 400.]`

#### System Test Specification (STS)

| STS ID | Linked AC / Req | Test Type | Preconditions & Input | Expected Outcome | Target Test File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `STS-F06-01` | `AC-F06-01` | Integration / API | `[TODO]` | `[TODO]` | `tests/f06-[TODO].test.ts` |
| `STS-F06-02` | `AC-F06-02` | Integration / TX | `[TODO]` | `[TODO]` | `tests/f06-[TODO].test.ts` |
| `STS-F06-03` | `AC-F06-03` / `NFR-01` | Security / RBAC | `[TODO]` | `[TODO]` | `tests/f06-[TODO].test.ts` |

---

### 1.2 Feature Contract: `[TODO: F-XX]` — Refund & Return Workflow (`EX-03`)

- **Feature ID & Name:** `[TODO: F-XX]` — Refund & Return Workflow *(distinct from Lab 7 CR #25 pre-payment `PENDING` cancellation & stock restoration)*
- **Linked Requirements:** `EX-03` → `[TODO: New FR-XX / BR-XX / NFR-XX IDs]`
- **Primary Actors:** `CUSTOMER` (submit refund request on eligible completed/paid order), `ADMIN` (approve/reject refund)
- **SDS, UI/API/Data Definitions:** `[TODO]`
- **Validation, Errors & Permissions:** `[TODO: Ownership check for Customer; Admin-only approval; idempotent/single-refund state constraint]`
- **Numbered Acceptance Criteria (AC):**
  1. **AC-`[XX]`-01:** `[TODO]`
  2. **AC-`[XX]`-02:** `[TODO]`
- **STS Table:**

| STS ID | Linked AC / Req | Test Type | Preconditions & Input | Expected Outcome | Target Test File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `STS-F[XX]-01` | `AC-[XX]-01` | `[TODO]` | `[TODO]` | `[TODO]` | `tests/[TODO].test.ts` |
| `STS-F[XX]-02` | `AC-[XX]-02` | `[TODO]` | `[TODO]` | `[TODO]` | `tests/[TODO].test.ts` |

---

### 1.3 Feature Contract: `[TODO: F-YY]` — Sales Analytics Dashboard & Hardening *(if retained in Sprint 3)*

- **Feature ID & Name:** `[TODO: F-YY — Sales Analytics Dashboard]`
- **Linked Requirements:** `[TODO: FR-YY / NFR-YY]`
- **Primary Actor:** `ADMIN`
- **API / UI / AC / STS Summary:** `[TODO]`

---

## 2. Implemented Sprint 3 Progress & Test Evidence (At Least 1 Working Workflow / Rule)

> Demonstrate at least one working Sprint 3 workflow or business rule already implemented and verified by automated tests on the submitted release.

- **Implemented Sprint 3 Slice:** `[TODO: Feature ID & Workflow/Rule Name]`
- **Implemented AC / STS IDs:** `[TODO: e.g., AC-F06-01, STS-F06-01]`
- **Branch / PR / Commit SHA:** `[TODO: commit SHA & PR #]`
- **Code Files Changed:** `[TODO: server/src/..., server/prisma/..., client/app/..., tests/...]`
- **Automated Test Command:** `[TODO: e.g., npx vitest run tests/f06-....test.ts]`
- **Executed Test Output (`EVID-C-01`):**
  ```text
  [TODO: Paste actual passing Vitest output for the implemented Sprint 3 workflow/rule]
  ```
- **Live / API Persistence Proof (`EVID-C-02`):**
  ```text
  [TODO: Paste sanitized API request/response or UI screenshot reference proving working Sprint 3 behavior]
  ```
- **Screenshot:** `![TODO: Sprint 3 Working Slice Screenshot](images/[TODO-evid-c-02.png])`

---

## 3. Sprint 3 Revision Log

> Document any scope adjustments, reprioritizations, schema refinements, or contract revisions to Sprint 3 made during Deliverable 2.

| Rev ID | Date | Affected Feature / Doc | Change Description | Rationale & Approval |
| :--- | :---: | :--- | :--- | :--- |
| `S3-REV-01` | 2026-11-30 | `EX-03` / `docs/traceability.md` | Clarified boundary between Lab 7 CR #25 (pre-payment order cancellation & stock restoration) and Sprint 3 `EX-03` (post-payment refund/return workflow). | Prevented scope ambiguity during Lab 7 maintenance (`e9ccf02` / PR #26). |
| `[TODO: S3-REV-02]` | `[TODO: YYYY-MM-DD]` | `[TODO: Feature / Contract]` | `[TODO: Describe adjustment]` | `[TODO: Technical or schedule rationale]` |

---

## 4. Remaining Work Plan Table (Through Dec 13, 2026)

| Feature/Defect ID | Current Status (achieved AC & tested commit) | Remaining Action | Owner & Target Date (before Dec 13) |
| :--- | :--- | :--- | :--- |
| `F-06` (`EX-02` Advanced Inventory & Supplier Mgmt) | `[TODO: e.g., Contract drafted / AC-F06-01 achieved @ <commit SHA>]` | `[TODO: Complete remaining ACs, UI integration, STS tests & PR review]` | `[TODO: Panuwat (67070501034) / Rattananan (67070501038) — Target: YYYY-MM-DD]` |
| `[TODO: F-XX]` (`EX-03` Refund & Return Workflow) | `[TODO: Contract drafted / Not started]` | `[TODO: Implement refund request/approval API & UI, TDD tests, PR review]` | `[TODO: Owner — Target: YYYY-MM-DD]` |
| `[TODO: F-YY]` (Analytics Dashboard / Hardening) | `[TODO: Contract drafted / Not started]` | `[TODO: Implement Admin sales/order metrics endpoint & UI, verify accuracy]` | `[TODO: Owner — Target: YYYY-MM-DD]` |
| `OBS-L6-01` (`/order` signed-in helper text) | Open minor UI limitation from Lab 6 (`09c173b`) | Hide `"You'll need to sign in before placing your order."` when `GET /api/auth/me` indicates authenticated user; add UI check. | `[TODO: Owner — Target: YYYY-MM-DD]` |
| `OBS-L6-02` (`/products` interim `"Release 2"` banner) | Open interim deployment banner (`3e1b192`) | Remove temporary Lab 5/6 `"Release 2"` banner or replace with clean product header. | `[TODO: Owner — Target: YYYY-MM-DD]` |
| `[TODO: Final Release Hardening]` | `[TODO: Pending Sprint 3 completion]` | Run full regression suite, security checks, GCP Cloud Run deploy + smoke test, and finalize Deliverable 3 submission. | Both (`67070501034` & `67070501038`) — Target: `2026-12-12` (before `2026-12-13`) |
