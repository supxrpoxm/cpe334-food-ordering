# CPE334 Lab 6 Part D — Final Report & Sign-off

**รายงานสรุปและลงนาม / Final summary and sign-off**
**Course:** CPE334 · **Product:** Good Table (Food Ordering System) · **Report date:** 29 Nov 2026

## Executive decision / สรุปผล

**Independent partner UAT decision: ACCEPTED** for the Good Table Sprint 1 release tested by TH-040 Pun&Ice. The partner reported all five planned cases passing; Issues #23 and #24 were retested and closed. This acceptance is based on the exact corrected release identified below. Do not interpret the separate Part B acceptance as acceptance of Good Table: Part B is TH-048 testing TH-040's event-registration product.

## Contents and evidence index / สารบัญและหลักฐาน

| Section | Contents | Evidence |
|---|---|---|
| Part A | Product handoff, version/environment, five executable cases | `lab-6-uat-pack.md` |
| Part B | TH-048 independent UAT of TH-040 (five cases, clean-URL retest) | EVID-B-00–05, EVID-B-03-api, EVID-B-04-api, EVID-B-04-retest |
| Part C | Outbound #48 and inbound #23/#24 triage | Issue records and retest notes |
| Part D | Regression RED/GREEN, code/release traceability, contributions and sign-off | `regression-evidence.md`; Technical Appendix §§1–5 |
| Appendix A | Focused regression inventory and GREEN outputs | `regression-evidence.md` |
| Appendix B | Baseline RED, full test source, focused fix diff, deployment and smoke-check records | `technical-appendix.md` |
| UAT evidence | TH-048 screenshots and partner retest/acceptance screenshots | `docs/evidence/part-b/` including EVID-C-02/03 |

The final PDF's four-column contents page contains recalculated page ranges for each major section and evidence group.

## 1. Part A — Product and release handoff / ผลิตภัณฑ์และรุ่น

| Metadata | Verified/supplied record |
|---|---|
| Product Team | `TH-048 FoodOrderingTeam` — Good Table |
| Members | ภานุวัฒน์ บุญศักดิ์ (`67070501034`); รัตนนันทร์ สิริพลวัฒน์ (`67070501038`) |
| UAT partner | `TH-040 Pun&Ice` |
| Partner testers | กฤตเมธ นิยมธรรม (`67070501053`); วชิรวิทย์ พจน์จำเนียร (`67070505206`) |
| Repository / branch | [supxrpoxm/cpe334-food-ordering](https://github.com/supxrpoxm/cpe334-food-ordering) / `main` |
| Tested production commit | `09c173b6bd4b5c78af74ef83c828a81c828bb55` |
| Fix commit | `ab3e0cc1990d1bb4bfdd841fabbd9d3cfab84e95` |
| Regression-evidence commit | `40b8632e558bb8a1d517049a2a8677cc5ac879da` |
| Cloud Run service / project / region | `food-ordering` / `cpe334-th-048-p4` / `asia-southeast1` |
| Corrected revision / traffic | `food-ordering-00013-7xn` / 100% |
| Corrected image digest | `sha256:d57ebeef3852f6352b8de3cbd79ffba81d4aeaa9094a3bd2fa67977514a34e94` |
| Deploy workflow | `Deploy demo`, run `46121352266` |
| Application URL | <https://food-ordering-905668196750.asia-southeast1.run.app> |
| Seed execution | `food-ordering-migrate` reported “Ensured 7 menu items and 3 account(s)”; Customer B login verified. No credentials included. |

### Version chain

| Milestone | Commit / revision | Significance and evidence scope |
|---|---|---|
| Sprint 1 baseline | `113a72a27dbf076f2007105cd5216a8d587c7b88` / `food-ordering-00011-w6r` | Pre-fix source; baseline regression harness produced RED failures (Technical Appendix §1). |
| Fixes #23 and #24 | `ab3e0cc1990d1bb4bfdd841fabbd9d3cfab84e95` | Order confirmation ID/detail flow, auth identity/header, and seed upsert fixes. |
| Corrected release | `09c173b6bd4b5c78af74ef83c828a81c828bb55` / `food-ordering-00013-7xn` | Deployed `main`; reported 100% traffic; Deploy run `46121352266`; partner acceptance and retests refer to this release. |
| Regression-evidence commit | `40b8632e558bb8a1d517049a2a8677cc5ac879da` | Adds focused regression tests and refactors client confirmation into helper/component code. This commit follows the accepted release; TH-040 retest evidence does not establish that this later commit was deployed or independently retested. |

The release identity and partner acceptance remain scoped to `09c173b` / `food-ordering-00013-7xn`; the later test commit is not represented as part of that deployed revision.

## 2. Part B — Independent UAT of partner product / ทดสอบผลิตภัณฑ์ทีมคู่

TH-048 (ภานุวัฒน์) executed UAT-01, UAT-02, UAT-04 and the UAT-04 clean-URL retest; รัตนนันทร์ executed UAT-03 and UAT-05, including role/ownership verification. All used partner commit `b56826459da848342028a5b93e885f9cceaa3dcd`, revision `sbdec8d5b-00007-ld2`.

| Result | Count |
|---|---:|
| Cases executed | 5 |
| PASS | 5 |
| FAIL | 0 |
| BLOCKED | 0 |
| Decision recorded by TH-048 | **Accepted · 27 Nov 2026, 22:05 GMT+7** |

UAT-04 initially recorded `NOT_FOUND` at 16:38 because Markdown link text was pasted after the URL (Issue #48). Fresh Incognito retest of the clean URL at 22:00 returned `UNAUTHENTICATED` as required. The partner closed #48 as not-defect. Full case results and evidence links are in `part-b-execution.md`.

### Partner UAT of Good Table / ผล UAT ผลิตภัณฑ์ของ TH-048

TH-040 Pun&Ice reported UAT-01–UAT-05 all PASS against corrected commit `09c173b6bd4b5c78af74ef83c828a81c828bb55`, revision `food-ordering-00013-7xn`. In the UAT-02 stock-boundary check, available stock was `7`; requesting quantity `8` was blocked with the observed validation text `Value must be less than or equal to 7.` The partner also retested the #23 confirmation flow and #24 account/session/RBAC behavior; see Part C. This partner result is the basis for Good Table's acceptance decision and is separate from TH-048's Part B execution.

## 3. Part C — Defects and disposition / ข้อบกพร่องและการปิดงาน

| Direction | Issue | Classification | Resolution and final state |
|---|---|---|---|
| Outbound to TH-040 | #48 | `not-defect` | Malformed address-bar URL; clean-URL retest passed. Closed. |
| Inbound from TH-040 | #23 | Minor defect | Confirmation ID parsing/detail redirect fixed in `ab3e0cc…`; partner verified UUID, PENDING, ฿178 and stock 9→7 on 28 Nov 16:40–16:55; PASS, closed. |
| Inbound from TH-040 | #24 | Major defect | Seed upsert refresh and role-aware `/api/auth/me` header fixed in `ab3e0cc…`; seed job confirmed three accounts; partner reported account, auth/session, ownership retest PASS on 28 Nov; closed. Exact time not supplied. |

Accepted minor UI limitation: the order-form helper text “You'll need to sign in before placing your order.” remains visible when a customer is signed in. The reported checkout flow succeeds; this presentation issue is documented and does not block the partner's recorded acceptance. See `part-c-defects.md` for the complete triage trail.

## 4. RED/GREEN regression evidence / หลักฐานทดสอบก่อนและหลังแก้

Added focused Vitest regression coverage for the two reported defects. Tests mock Prisma and use ephemeral runtime values; they do not require Docker/PostgreSQL and do not place credentials in repository files or output. The test names, assertions, commands, and exact RED/GREEN console output are transcribed in `regression-evidence.md`.

| Defect | Regression coverage | RED meaning | GREEN result |
|---|---|---|---|
| #23 | `REG-23-01`, `REG-23-02` — ID extraction, status, total, detail redirect | Actual baseline source at `113a72a` evaluated the `result.orderId` expression to `undefined` for an API response containing `data.id`. | Both current regression tests pass: UUID, `PENDING`, server total, and `/orders/{id}` are verified. |
| #24 | `REG-24-SEED-01`, `REG-24-ME-01`, `REG-24-ME-02` — upsert updates existing fields and authenticated/unauthenticated `/me` | Actual baseline seed upsert had `update: {}` and `/me` route was absent; baseline assertions failed. | All three current tests pass: seed update fields, cookie-authenticated identity/role, and 401 `UNAUTHENTICATED`. |

**GREEN command:** `npx vitest run --config server/vitest.lab6.config.ts` — 1 file passed, 5 tests passed. `npm run typecheck` and `npm --prefix server run build` passed. Client Next build compiled and passed type validation; Windows standalone packaging encountered an `EPERM` filesystem error. Full root Vitest suite was not claimed as run because its pretest needs Docker/PostgreSQL. See [Technical Appendix §4 — Supplied deployment record](technical-appendix.md#4-deployment-and-smoke-check-record) and [§5 — Local live-smoke attempt](technical-appendix.md#5-live-smoke-attempt-from-this-workspace) for the deployment record and exact smoke-check output.

## 5. Contributions, AI use, limitations / การมีส่วนร่วมและข้อจำกัด

| Contributor | Contribution |
|---|---|
| ภานุวัฒน์ บุญศักดิ์ (`67070501034`) | Order confirmation fix, role-aware auth/header and seed changes, UAT execution/report coordination, regression test and report review. |
| รัตนนันทร์ สิริพลวัฒน์ (`67070501038`) | Requirements/traceability and UAT pack review, RBAC and ownership test design/review, documentation and release evidence review. |
| กฤตเมธ นิยมธรรม (`67070501053`, TH-040) | Independent partner execution/retest; Issue #23 evidence and result. |
| วชิรวิทย์ พจน์จำเนียร (`67070505206`, TH-040) | Independent partner execution and role/ownership/session checks for #24. |

**AI use:** AI assistance was used to inspect the repository, draft/refine test and bilingual documentation, and assemble the PDF. The team reviewed the changes and remains responsible for all reported observations and sign-off. Test output and partner-provided cloud/UAT observations are labelled by source; no cloud command or partner observation is represented as independently executed where it was not.

**Scope limitations:** no real payment gateway; payment states are administrative simulation. Supplier and advanced inventory features are outside Sprint 1. The order helper text noted above remains visible while signed in. The full repository test suite requires a local PostgreSQL service; the Lab 6 focused regressions run without it. No passwords, tokens, cookies, or secret values are in the report.

## 6. Final sign-off / การลงนาม

| Decision field | Record |
|---|---|
| Independent partner decision | **Accepted** — TH-040 reported UAT-01–UAT-05 PASS and closed Issues #23/#24 after retest. |
| Accepted release | Commit `09c173b6bd4b5c78af74ef83c828a81c828bb55`, revision `food-ordering-00013-7xn`, image digest recorded in §1. |
| Critical/Major defects open | `0` reported after partner retest. |
| Product-team approver | TH-048 FoodOrderingTeam — นายภานุวัฒน์ บุญศักดิ์ (67070501034) / นายรัตนนันทร์ สิริพลวัฒน์ (67070501038) · Date: 28 Nov 2026 |
| Independent UAT partner approver | TH-040 Pun&Ice — นายกฤตเมธ นิยมธรรม (67070501053) / นายวชิรวิทย์ พจน์จำเนียร (67070505206) (Recorded via GitHub Issues #23 & #24) · Date: 28 Nov 2026 |

**Release readiness conclusion:** The supplied partner retest record supports acceptance of the identified Sprint 1 release with the minor UI limitation disclosed above. Keep this approval tied to the release identity in §1; any later deployed revision requires its own smoke/retest evidence.
