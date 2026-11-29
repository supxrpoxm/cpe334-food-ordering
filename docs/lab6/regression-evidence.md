# Lab 6 — Focused Regression Evidence / หลักฐาน regression

These focused tests were added for Issues #23 and #24. Test fixtures use mocked Prisma calls and ephemeral runtime-only values; no database, account passwords, cookies, JWTs or cloud secrets are persisted. RED was executed against actual unpatched source in a temporary worktree at baseline commit `113a72a27dbf076f2007105cd5216a8d587c7b88`; the baseline-adapted assertions read that worktree's real source. GREEN was run against the current regression suite.

## Test inventory

| Test ID | File / test name | Assertions |
|---|---|---|
| `REG-23-01` | `server/tests/lab6-regressions.test.tsx` — `uses the created UUID, server status/total, and the order detail redirect` | API `data.id` UUID is retained; detail href is `/orders/{id}`; rendered confirmation includes full Order ID, `PENDING`, and server total `฿178.00`. |
| `REG-23-02` | Same file — `retains the documented id and legacy orderId response fallbacks` | Root `id` and `orderId` fallback values are supported. |
| `REG-24-SEED-01` | Same file — `refreshes an existing seed user hash, name, and role` | Mocked Customer B upsert `update` includes `name`, `role`, and newly generated hash. |
| `REG-24-ME-01` | Same file — `returns the authenticated user identity and role from the access_token cookie` | Valid ephemeral JWT cookie returns 200 identity/role, omits passwordHash, and requests only safe selected fields. |
| `REG-24-ME-02` | Same file — `denies a missing access_token with UNAUTHENTICATED` | Missing cookie is rejected as 401 `UNAUTHENTICATED`; no account lookup occurs. |

## RED — actual baseline source at `113a72a`

Command: `./node_modules/.bin/vitest.cmd run --config docs/lab6/_baseline.vitest.config.ts`
The harness is adapted to the baseline source shape: `REG-23-01` evaluates the ID expression extracted from baseline `client/app/order/page.tsx` against an API response containing `data.id`; `REG-24-SEED-01` imports and executes the baseline seed script with mocked Prisma/bcrypt calls; `REG-24-ME-01` inspects baseline `authRoutes` for `/me`. It is a local baseline-source regression run, not a Cloud Run test and not a claim that the current test file compiled unchanged at that older commit.

```text
RUN  v3.2.7 C:/Users/panuw/OneDrive/Desktop/cpe334-food-ordering
stdout | docs/lab6/_wt-113a72a/server/tests/baseline-regressions.test.ts > Authentic baseline 113a72a regression assertions > REG-24-SEED-01 refreshes existing Customer B passwordHash/name/role
Ensured 7 menu items and 3 account(s).

❯ docs/lab6/_wt-113a72a/server/tests/baseline-regressions.test.ts (3 tests | 3 failed)
× REG-23-01 maps server data.id to the order confirmation ID → expected undefined to be '9ccac378-f23f-473b-95dd-dc1e50c9308f'
× REG-24-SEED-01 refreshes existing Customer B passwordHash/name/role → expected {} to deeply equal { name: 'Demo Customer B', …(2) }
× REG-24-ME-01 exposes the session profile route → expected undefined to be defined

Test Files  1 failed (1)
Tests      3 failed (3)
Exit code  1
```

This RED run demonstrates that focused assertions detect the issue behaviors in the actual baseline source. It does not test a live Cloud Run service.

## GREEN — fixed implementation

Command: `npx vitest run --config server/vitest.lab6.config.ts`
Commit under test: `40b8632e558bb8a1d517049a2a8677cc5ac879da`.
Additional commands: `npm run typecheck`; `npm --prefix server run build`.

```text
RUN  v3.2.7
stdout | REG-24-SEED-01
Ensured 7 menu items and 3 account(s).
✓ server/tests/lab6-regressions.test.tsx (5 tests)
Test Files  1 passed (1)
Tests       5 passed (5)
Duration    1.60s

> npm run typecheck
> tsc --noEmit
Exit code 0

> npm --prefix server run build
> tsc -p tsconfig.json
Exit code 0
```

Client build command: `npm --prefix client run build`. Next.js compilation, type validation and static page generation succeeded, but standalone output packaging failed on Windows with `EPERM` while creating paths under `client/.next/standalone/node_modules/next/`. This is an environment/packaging limitation, so the complete client build is **not** reported as passing. The repository-wide `npm test` command was not run because its `pretest` starts Docker/PostgreSQL, unavailable in this environment. No Playwright suite result is claimed.

## Change and deployment traceability

- Fix source commit: `ab3e0cc1990d1bb4bfdd841fabbd9d3cfab84e95`.
- Verified release source commit: `09c173b6bd4b5c78af74ef83c828a81c828bb55`.
- Deployment run and tested partner retest release: `Deploy demo` run `46121352266`, revision `food-ordering-00013-7xn` at 100%, image digest `sha256:d57ebeef3852f6352b8de3cbd79ffba81d4aeaa9094a3bd2fa67977514a34e94`.
- Partner-reported independent retests: Issue #23 PASS on 28 Nov 2026, 16:40–16:55 ICT; Issue #24 PASS on 28 Nov 2026 (time not supplied); both closed by the partner team.
- CI/deployment and partner test observations were supplied as project evidence and are not represented as local executions.

