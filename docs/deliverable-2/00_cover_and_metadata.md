# CPE 334 Project Deliverable 2 — Cover & Project Metadata

**Course:** CPE 334 Software Engineering (Semester 1/2026)  
**Deliverable:** Project Deliverable 2 (Sprint 2 Completion, Sprint 3 Progress, Traceability & GCP Release)  
**Product / Team:** Good Table — `TH-048 FoodOrderingTeam`  
**Document Prepared Date:** 2026-12-02

---

## 1. Team & Student Information

| Role | Full Name (English / Thai) | Student ID | GitHub Username | Primary Responsibilities |
| :--- | :--- | :---: | :---: | :--- |
| **Student 1** | Panuwat Boonsak (ภานุวัฒน์ บุญศักดิ์) | `67070501034` | `@supxrpoxm` | Backend order/stock engine (`orderService.ts`), API routes, order confirmation & role-aware auth fixes (`#23`, `#24`), CR #25 cancellation UI/logic, UAT coordination, and GCP Cloud Run deployment |
| **Student 2** | Rattananan Siriponvat (รัตนนันทน์ สิริพลวัฒน์) | `67070501038` | `@helloiamyok` | Cloud-ready Docker/Cloud Run & GitHub Actions CI/CD pipeline (`ci-docker.yml`, `deploy.yml`, WIF), SRS/SDS/traceability & contract specifications, Sprint 3 `F-06`/`F-10` implementation & TDD suites, RBAC test suites, and substantive PR reviews |

---

## 2. Project Theme & Domain Context

- **Project Name:** Good Table — Cloud-Native Food Ordering & Inventory Management System
- **Theme / Domain Context:** Online E-Commerce & Food Ordering System designed for a small restaurant/food shop (`TH-048 FoodOrderingTeam`). Customers browse real-time menu items and live stock, place orders with server-authoritative pricing and atomic stock transactions, view their own order confirmations/details, and self-cancel unconfirmed (`PENDING`) orders. Administrators (`ADMIN`) view all orders, filter by status, and enforce validated order lifecycle transitions with atomic stock restoration on cancellation under Role-Based Access Control (RBAC).
- **Technology Stack:** Next.js `15.5.6` (React `19.1.1`, Tailwind CSS `4`) · Node.js `24` / Express `4.21.2` · Prisma ORM `6.19.3` · PostgreSQL `16` · Unified multi-stage Docker container (`server/container-entrypoint.cjs`) · GitHub Actions CI/CD (Workload Identity Federation) · Google Cloud Run + Cloud SQL (`asia-southeast1`).

---

## 3. Repository, Release Tags & Cloud Deployment Metadata

| Metadata Field | Verified Project Record |
| :--- | :--- |
| **GitHub Repository URL** | <https://github.com/supxrpoxm/cpe334-food-ordering> |
| **Default Branch** | `main` (protected via branch ruleset requiring PR + `test-and-docker` status check) |
| **Sprint 1 Accepted Tag / Commit** | Tag `v1.0.0-sprint1` → `011fa42492f2cf5805a5da34f11392a6e7ed3da3` (`011fa42`, Merge PR #9: `release: integrate Sprint 1 into main`)<br>*(Lab 6 Independent UAT Accepted Sprint 1 Release by `TH-040 Pun&Ice`: `09c173b6bd4b5c78af74ef83c828a81c828bb55` / Cloud Run revision `food-ordering-00013-7xn`, Deploy run `#46121352266`)* |
| **Current Candidate Commit on `main`** | `d8bdcb9b748b3263beb4ab26cf7986dbd66af3d4` (`d8bdcb9`, tagged `v2.0.0-sprint2`; integrated Sprint 2 code merge `644555fbb659bca703499e4e6673b335b9efaca6` from PRs #30, #31, #32) |
| **Sprint 2 Release Tag / Commit** | Tag `v2.0.0-sprint2` → `d8bdcb9b748b3263beb4ab26cf7986dbd66af3d4` (`d8bdcb9`, *"Sprint 2 Accepted Release (F-07, F-08, F-09)"*; merges PR #30 `7f4962b`, PR #31 `b6bbeb0`, PR #32 `644555f`) |
| **Final Submitted Tag / Commit on `main`** | `[TODO: Final Deliverable 2 Tag & full 40-char commit SHA on main]` |
| **Deployed GCP Application URL** | <https://food-ordering-905668196750.asia-southeast1.run.app> |
| **GCP Project / Service / Region** | Project `cpe334-th-048-p4` · Cloud Run Service `food-ordering` · Migration Job `food-ordering-migrate` · Region `asia-southeast1` |
| **Deployed GCP Version (Revision & Workflow Run)** | Active verified Lab 7 revision: `food-ordering-00014-98t` (100% traffic, Deploy demo run `#46287887898`, built from PR #26 merge `f84d19a889f2054bdec02d57f64291b9f9dd3280`)<br>*(`[TODO: Update with final Deliverable 2 Cloud Run revision & image digest after Sprint 2/3 deployment]`)* |

---

## 4. Deliverable 2 Navigation Table (Parts A–E)

| Part | Section Title | Source Markdown File | PDF Page Range | Key Evidence / Artifact IDs |
| :---: | :--- | :--- | :---: | :--- |
| **Cover** | Cover Page, Team Metadata & Navigation | `docs/deliverable-2/00_cover_and_metadata.md` | `[TODO: p. 1]` | `META-01` |
| **Part A** | Sprint 1 Continuity, Change/Defect Register & Baseline Revisions | `docs/deliverable-2/01_part_a_continuity.md` | `[TODO: pp. X–Y]` | `CONT-S1-01`, `partA_s1_continuity.png`, `CHG-L5-01`–`04`, `DEF-L6-23`, `DEF-L6-24`, `CR-L7-25` |
| **Part B** | Sprint 2 Feature Contracts, TDD Evidence, Completion & Demos | `docs/deliverable-2/02_part_b_sprint2.md` | `[TODO: pp. X–Y]` | `F-S2-*`, `EVID-B-TDD-*`, `EVID-B-DEMO-*`, `EVID-B-PR-*` |
| **Part C** | Sprint 3 Contracts, Working Progress & Remaining Work Plan | `docs/deliverable-2/03_part_c_sprint3.md` | `[TODO: pp. X–Y]` | `F-06` (`EX-02`), `EX-03`, `EVID-C-01`, `EVID-C-02`, `PLAN-S3` |
| **Part D** | Updated SRS, Feature Inventory, System SDS & Traceability Matrix | `docs/deliverable-2/04_part_d_traceability.md` | `[TODO: pp. X–Y]` | `SRS`, `SDS`, `RTM-01`, `GAP-01`–`04` |
| **Part E** | Integrated Release Candidate, GCP Verification, Setup & Plan to Dec 13 | `docs/deliverable-2/05_part_e_release_gcp.md` | `[TODO: pp. X–Y]` | `EVID-E-CI-01`, `EVID-E-GCP-01`, `EVID-E-SMOKE-01`, `PLAN-DEC13` |

---

## 5. Evidence Integrity & AI Assistance Declaration

- **No Secrets Policy:** No production passwords, JWT signing secrets, database credentials, session cookies, or service account keys appear in this documentation pack, repository commits, or screenshots. Production secrets are managed via GCP Secret Manager and keyless Workload Identity Federation.
- **Version & Evidence Integrity:** All recorded commits, tags, Cloud Run revisions, test totals, and live screenshots map directly to verifiable repository commits (`011fa42`, `09c173b`, `40b8632`, `f84d19a`, `69e67ab`) and live Cloud Run URL `https://food-ordering-905668196750.asia-southeast1.run.app`.
- **AI Assistance Declaration:** AI tooling assisted with repository inspection, contract/report drafting, and test scaffolding across Labs 5–7 and Deliverable 2 documentation. Both team members (`67070501034`, `67070501038`) reviewed, executed, and verified all code, tests, deployments, and reported evidence and remain fully responsible for the delivered product.
