# Part B: Sprint 2 Delivery — Feature Contracts, TDD Evidence, Completion & Demos

> **Sprint 2 Objective (from `docs/sprints/plan.md`):** *Core Expansion & Gateway Integration* — expand the accepted Sprint 1 + Lab 7 CR #25 baseline (`F-01`–`F-05` @ `69e67ab` / `f84d19a`) with Persistent Shopping Cart Management (`F-07`), Advanced Catalog Search, Multi-Category Filtering & Query Optimization (`F-08`), and Mock Payment Gateway Integration (`F-09`, delivering planned `EX-01`).
>
> **Feature & Requirement ID Alignment:** Sprint 1 occupies `F-01`–`F-05` (`FR-01`–`03`, `BR-01`–`03`, `NFR-01`–`02`), and Sprint 3 reserves `F-06` (`EX-02` Advanced Inventory & Supplier Management) and `EX-03` (Refund & Return Workflow). Sprint 2 therefore assigns `F-07`, `F-08`, and `F-09` with `FR-04`–`06`, `BR-04`–`05`, and `NFR-03` (reusing `NFR-01` and `NFR-02`).

---

## 0. Versioned Contract History

| Version | Date | Scope / Affected Features | Summary of Contract Changes | Author / Reviewer | Status |
| :--- | :---: | :--- | :--- | :--- | :---: |
| `v2.0.0-draft` | 2026-12-02 | `F-07` (#27), `F-08` (#28), `F-09` (#29) | Initial complete pre-implementation Sprint 2 contracts drafted against Sprint 1 + Lab 7 CR #25 baseline (`69e67ab`) and linked to GitHub Issues #27, #28, and #29; defines SDS workflows, UI/API/Data deltas, validation/error/RBAC boundaries, numbered ACs, STS matrices, and Sprint 2 DoD. | Panuwat (`67070501034`) / Rattananan (`67070501038`) | Superseded by `v2.0.0-sprint2` |
| `v2.0.0-sprint2` | 2026-12-03 | `F-07` (PR #30), `F-08` (PR #31), `F-09` (PR #32) | All three Sprint 2 contracts implemented via TDD RED → GREEN, peer-reviewed and approved by `@helloiamyok`, merged onto `main` (`7f4962b`, `b6bbeb0`, `644555f`), verified integrated (`121/121` integration + `5/5` Lab 6 tests, builds green), and tagged `v2.0.0-sprint2` (`d8bdcb9b748b3263beb4ab26cf7986dbd66af3d4`). | Panuwat (`67070501034`) / Rattananan (`67070501038`) | Accepted Release (`v2.0.0-sprint2` @ `d8bdcb9`) |

---

## 1. Sprint 2 Feature Contracts (Pre-Implementation)

### 1.1 Feature Contract: `F-07` — Persistent Shopping Cart Management & Cart Checkout

- **Feature ID & Name:** `F-07` — Persistent Shopping Cart Management
- **Linked GitHub Issue:** [#27](https://github.com/supxrpoxm/cpe334-food-ordering/issues/27)
- **Primary Actor:** `CUSTOMER`
- **Linked Requirements:**
  - **Primary FR:** `FR-04` (Persistent Shopping Cart — add, update quantity, remove item, clear cart, reload across sessions, and checkout cart into a `PENDING` order)
  - **Linked Sprint 1 FR:** `FR-02` (Customer Order Placement)
  - **Business Rules:** `BR-04` (Cart Integrity & Stock Boundary — only active products with integer `1 <= quantity <= stockQuantity` may be stored; checkout delegates authoritative pricing & atomic stock deduction to `F-03` and clears the cart atomically), `BR-01` (Stock Validation), `BR-02` (Server-Authoritative Pricing)
  - **Non-Functional Requirements:** `NFR-01` (Security, RBAC & per-customer ownership isolation), `NFR-02` (ACID transactional consistency for cart checkout)
- **Dependencies:** `F-01` (`Product`), `F-02`/`F-03` (`createOrderWithStockAndPricing` in `server/src/services/orderService.ts`), `F-05` (`authenticate`, `authorize(Role.CUSTOMER)`).

#### SDS & Workflow
- **Architecture & Service Design:**
  - Introduce dedicated route module `server/src/routes/cartRoutes.ts` mounted at `/api/cart` (and versioned alias `/api/v1/cart`) behind `authenticate` + `authorize(Role.CUSTOMER)`.
  - Introduce `server/src/services/cartService.ts` encapsulating cart reads, item upserts/updates/deletes, live subtotal calculation from DB `Product.price` (`Decimal(10,2)`), and transactional cart checkout.
  - **Cart Checkout Transaction:** `checkoutCartForCustomer(userId)` runs inside a single `prisma.$transaction`:
    1. Loads all `CartItem` rows for `userId` ordered deterministically by `productId ASC`. If empty, throws `400 EMPTY_CART`.
    2. Delegates stock locking/validation, `Order` + `OrderItem` creation, and stock decrement to the shared `F-03` transactional logic (passing `tx`, never trusting client prices or quantities outside DB cart).
    3. Deletes all `CartItem` rows for `userId` inside the **same** transaction so a stock failure (`409 INSUFFICIENT_STOCK`) or DB error rolls back both order creation and cart clearing (customer keeps their cart intact to adjust quantities).
- **Workflow Steps:**
  1. Authenticated `CUSTOMER` adds a product from `/products` or updates/removes items on `/cart`.
  2. Server validates `productId`, `isActive === true`, integer `quantity >= 1`, and `quantity <= product.stockQuantity`, upserting `(userId, productId)` in `cart_items`.
  3. On page reload or re-login, `GET /api/cart` returns persisted items joined with fresh `Product` price, stock, and server-computed `estimatedTotal`.
  4. Customer clicks **Checkout cart** (`POST /api/cart/checkout`); server atomically creates the `PENDING` order, decrements stock, clears `cart_items` for that customer, and returns `201 Created` so UI redirects to `/orders/[id]`.

#### UI / API / Data Definitions
- **UI Layer Changes:**
  - Add `/cart` page (`client/app/cart/page.tsx`) showing persisted cart items, live stock badge, `+`/`-` quantity controls, remove item button, clear cart button, server-computed subtotal, and **Checkout cart** button redirecting to `/orders/[id]`.
  - Update `client/app/products/page.tsx` with **Add to cart** action for in-stock items and update `client/app/auth-header.tsx` to display a **Cart** navigation link with item count badge for `CUSTOMER` (hidden for `ADMIN` and unauthenticated users).
  - Clean up `OBS-L6-01` in `client/app/order/page.tsx` by hiding *"You'll need to sign in before placing your order."* when `GET /api/auth/me` returns an authenticated user.
- **API Layer Definitions:**

| Method | Path | Auth / Role | Request Body | Success Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/cart` (alias `/api/v1/cart`) | `CUSTOMER` | None | `200 OK`: `{ success: true, data: { items: [{ id, productId, name, unitPrice, stockQuantity, quantity, lineTotal, inStock }], itemCount, totalAmount } }` |
| `POST` | `/api/cart/items` | `CUSTOMER` | `{ "productId": "<uuid>", "quantity": 2 }` *(adds/increments existing item)* | `200 OK` / `201 Created`: updated cart object |
| `PATCH` | `/api/cart/items/:productId` | `CUSTOMER` | `{ "quantity": 3 }` | `200 OK`: updated cart object |
| `DELETE` | `/api/cart/items/:productId` | `CUSTOMER` | None | `200 OK`: updated cart object |
| `DELETE` | `/api/cart` | `CUSTOMER` | None | `200 OK`: empty cart `{ items: [], itemCount: 0, totalAmount: "0.00" }` |
| `POST` | `/api/cart/checkout` | `CUSTOMER` | None *(rejects client-supplied `unitPrice`/`totalAmount`/`status`)* | `201 Created`: same order payload as `POST /api/orders` (`{ success: true, data: { id, userId, status: "PENDING", totalAmount, items, createdAt } }`) |

- **Data Layer / Prisma Schema Changes (Additive Migration Required):**
  - Add `CartItem` model (`@@map("cart_items")`) in `server/prisma/schema.prisma` with additive migration `server/prisma/migrations/<timestamp>_add_cart_items/migration.sql`:
    - `id String @id @default(uuid())`
    - `userId String @map("user_id")` → FK `User.id` (`onDelete: Cascade`)
    - `productId String @map("product_id")` → FK `Product.id` (`onDelete: Cascade`)
    - `quantity Int`
    - `createdAt DateTime @default(now()) @map("created_at")`
    - `updatedAt DateTime @updatedAt @map("updated_at")`
    - Unique constraint `@@unique([userId, productId])` and index `@@index([userId])`.
  - **Existing Tables (`users`, `products`, `orders`, `order_items`, `order_status_history`):** No breaking column modifications required (only Prisma relation fields `cartItems CartItem[]` on `User` and `Product`).

#### Validation, Errors, Boundaries & Permissions
- **Validation & Boundary Rules:**
  - `productId` must be a valid UUID referencing an existing active (`isActive: true`) product; otherwise `404 PRODUCT_NOT_FOUND`.
  - `quantity` must be a safe positive integer (`>= 1`); `0`, negative, float, or non-numeric returns `400 VALIDATION_ERROR`.
  - Requested quantity (or cumulative `existing.quantity + added.quantity`) exceeding `product.stockQuantity` (including out-of-stock `0`) returns `409 INSUFFICIENT_STOCK`.
  - Client-supplied `unitPrice`, `price`, `totalAmount`, or `status` in cart/checkout requests returns `400 CLIENT_PRICE_NOT_ALLOWED` or `400 VALIDATION_ERROR`.
  - Calling `POST /api/cart/checkout` on an empty cart returns `400 EMPTY_CART`.
  - Updating/deleting a `productId` not in the caller's cart returns `404 CART_ITEM_NOT_FOUND`.
- **Permissions / RBAC Boundary (`NFR-01`):**
  - Unauthenticated requests to any `/api/cart*` route → `401 UNAUTHORIZED`.
  - `ADMIN` requests to any `/api/cart*` route → `403 FORBIDDEN_ROLE`.
  - Cart scope is derived strictly from `req.user.userId` (JWT cookie); passing another user's `userId` in payload returns `403 FORBIDDEN_RESOURCE`; Customer B can never read, modify, or checkout Customer A's cart.

#### Numbered Acceptance Criteria (AC)
1. **AC-F07-01 (Add & Persist Cart Item):** Authenticated `CUSTOMER` adds an active in-stock product (`quantity >= 1`, `<= stockQuantity`) via `POST /api/cart/items`; DB `cart_items` persists the row, adding the same product again increments `quantity`, and `GET /api/cart` returns server-computed line totals and `totalAmount` across reloads/new sessions.
2. **AC-F07-02 (Update, Remove & Clear Cart):** Authenticated `CUSTOMER` updates item quantity (`PATCH /api/cart/items/:productId`), removes a single item (`DELETE /api/cart/items/:productId`), or clears the entire cart (`DELETE /api/cart`), with immediate DB persistence and recalculated totals.
3. **AC-F07-03 (Validation & Stock Boundaries):** Invalid `quantity` (`<= 0`, non-integer), unknown/inactive `productId` (`404`), forged client price fields (`400`), or quantity exceeding live `stockQuantity` (`409 INSUFFICIENT_STOCK`) are rejected without mutating `cart_items`.
4. **AC-F07-04 (Atomic Cart-to-Order Checkout):** `POST /api/cart/checkout` atomically creates a `PENDING` order using DB prices (`BR-02`), decrements product stock (`BR-01`), and clears the customer's cart in a single DB transaction, returning `201 Created` with the order UUID.
5. **AC-F07-05 (Checkout Rollback & Empty Cart Guard):** If the cart is empty (`400 EMPTY_CART`) or if any item's stock became insufficient before checkout (`409 INSUFFICIENT_STOCK`), checkout fails atomically—zero orders are created, zero stock is decremented, and the customer's cart items remain intact.
6. **AC-F07-06 (RBAC & Per-Customer Isolation):** Unauthenticated requests return `401 UNAUTHORIZED`; `ADMIN` requests return `403 FORBIDDEN_ROLE`; Customer B's cart operations are strictly isolated from Customer A's cart, and passing another `userId` returns `403 FORBIDDEN_RESOURCE`.

#### System Test Specification (STS — `F-07`)

| STS ID | Linked AC / Req | Test Level | Precondition / Input | Action | Expected Outcome | Target Test File |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `STS-F07-01` | `AC-F07-01` / `FR-04` | API + DB Integration | Seed Customer A; Product 1 (`฿89.00`, stock `10`). | `POST /api/cart/items` qty `2`, then again qty `1`; call `GET /api/cart`. | `200`/`201`; cart has 1 row with `quantity = 3`, `lineTotal = "267.00"`, `totalAmount = "267.00"`; persisted in `cart_items`. | `tests/f07-cart-management.test.ts` |
| `STS-F07-02` | `AC-F07-02` / `FR-04` | API + DB Integration | Customer A has 2 products in cart. | `PATCH /api/cart/items/:p1` qty `4`; `DELETE /api/cart/items/:p2`; then `DELETE /api/cart`. | Each operation returns `200 OK` with updated totals; `cart_items` matches DB state; final cart is empty (`"0.00"`). | `tests/f07-cart-management.test.ts` |
| `STS-F07-03` | `AC-F07-03` / `BR-04` | API Integration (Boundary/Negative) | Product 1 (`stock = 5`), Inactive Product (`isActive = false`), Out-of-stock Product (`stock = 0`). | Send qty `0`, `-1`, `1.5`, `6`, out-of-stock qty `1`, inactive product, and forged `unitPrice: "0.01"`. | `400 VALIDATION_ERROR`, `409 INSUFFICIENT_STOCK`, `404 PRODUCT_NOT_FOUND`, `400 CLIENT_PRICE_NOT_ALLOWED`; `cart_items` unchanged. | `tests/f07-cart-management.test.ts` |
| `STS-F07-04` | `AC-F07-04` / `FR-04`, `BR-01`, `BR-02`, `NFR-02` | API + DB Integration | Customer A has Product 1 (`฿89.00`, stock `10`, qty `2`) & Product 2 (`฿45.00`, stock `5`, qty `1`). | `POST /api/cart/checkout`. | `201 Created`; `Order.status === PENDING`, `totalAmount === "223.00"`, DB stock becomes `8` & `4`, and Customer A `cart_items` count is `0`. | `tests/f07-cart-management.test.ts` |
| `STS-F07-05` | `AC-F07-05` / `BR-04`, `NFR-02` | DB Integration (Rollback) | Customer A has 2 cart items; stock of item 2 drops below cart qty before checkout. | `POST /api/cart/checkout`. | `409 INSUFFICIENT_STOCK`; item 1 stock unchanged, 0 orders created, and both `cart_items` remain intact. | `tests/f07-cart-management.test.ts` |
| `STS-F07-06` | `AC-F07-05` / `BR-04` | API Integration (Negative) | Customer A has empty cart. | `POST /api/cart/checkout`. | `400 EMPTY_CART`; 0 orders created. | `tests/f07-cart-management.test.ts` |
| `STS-F07-07` | `AC-F07-06` / `NFR-01` | Security / RBAC | Seed Customer A (with cart item), Customer B, and Admin. | Call `/api/cart*` as Guest, as Admin, and as Customer B (including forged `userId: customerA.id`). | Guest → `401 UNAUTHORIZED`; Admin → `403 FORBIDDEN_ROLE`; Customer B sees own empty cart only and forged `userId` returns `403 FORBIDDEN_RESOURCE`; Customer A's cart untouched. | `tests/f07-cart-management.test.ts` |
| `STS-F07-08` | `AC-F07-04` / `NFR-02` | Concurrency / DB Integration | Customer A has cart item qty `2` (stock `5`). | Fire 2 concurrent `POST /api/cart/checkout` requests via `Promise.all`. | Exactly one `201 Created` and one `400 EMPTY_CART`; exactly 1 order created; stock decremented once (`5 → 3`). | `tests/f07-cart-management.test.ts` |

---

### 1.2 Feature Contract: `F-08` — Advanced Catalog Search, Multi-Category Filter & Query Optimization

- **Feature ID & Name:** `F-08` — Advanced Catalog Search, Multi-Category Filter & Query Optimization *(extends `F-01`)*
- **Linked GitHub Issue:** [#28](https://github.com/supxrpoxm/cpe334-food-ordering/issues/28)
- **Primary Actors:** Guest (Unauthenticated), `CUSTOMER`, `ADMIN`
- **Linked Requirements:**
  - **Primary FR:** `FR-05` (Multi-category filtering, full keyword search across product name & description, in-stock filter, price range filter, sorting, dynamic category listing, and interactive catalog UI controls)
  - **Linked Sprint 1 FR:** `FR-01` (Product Catalog Browsing — backwards compatibility preserved for existing `GET /api/v1/products` & `/api/products` callers)
  - **Non-Functional Requirements:** `NFR-03` (Indexed PostgreSQL queries, parallelized count/page fetches, bounded pagination `limit <= 100`, zero N+1 queries), `NFR-01` (Public read-only access; inactive products `isActive: false` never exposed)
- **Dependencies:** `F-01` (`server/src/routes/productRoutes.ts`, `client/app/products/page.tsx`), Prisma `Product` & `Category` models.

#### SDS & Workflow
- **Architecture & Query Optimization:**
  - Extend `server/src/routes/productRoutes.ts` while remaining **100% backwards-compatible** with all Sprint 1 `STS-F01-01`–`03` queries (`?search=...`, single `?category=...`, `?page=...`, `?limit=...`).
  - Support multi-category selection via comma-separated `?categories=Rice Bowls,Noodles` or repeated `?category=Rice Bowls&category=Noodles` (case-insensitive matching via `in` / `OR` filters).
  - Expand `?search=<term>` to match case-insensitively across **both** `Product.name` AND `Product.description`.
  - Add optional `?inStock=true` (`stockQuantity: { gt: 0 }`), `?minPrice=<num>`, `?maxPrice=<num>`, and `?sort=name_asc|name_desc|price_asc|price_desc|newest` (default `createdAt asc` to preserve Sprint 1 order).
  - Execute `prisma.product.count({ where })` and `prisma.product.findMany({ where, include: { category: true }, ... })` concurrently via `Promise.all` to cut query latency, and expose `GET /api/v1/products/categories` (alias `/api/products/categories`) returning active categories with active-product counts in a single Prisma query (`_count`).
- **Workflow Steps:**
  1. User opens `/products`; UI loads available categories from `GET /api/v1/products/categories` and initial products from `GET /api/v1/products`.
  2. User types a search query, toggles one or more category chips (e.g., `Rice Bowls` + `Drinks`), optionally enables **In stock only** or chooses a sort order (e.g., **Price: Low to High**).
  3. UI requests `GET /api/v1/products?search=...&categories=...&inStock=...&sort=...&page=1&limit=12`, updates grid and pagination metadata, or shows an accessible empty state with a **Clear filters** button when `totalItems === 0`.

#### UI / API / Data Definitions
- **UI Layer Changes (`client/app/products/page.tsx`):**
  - Remove interim Lab 5/6 `(Release 2)` banner (`OBS-L6-02`) from the `/products` page heading.
  - Add responsive Search input, multi-select Category filter chips/checkboxes, **In stock only** toggle, Sort dropdown (`Default`, `Price: Low to High`, `Price: High to Low`, `Name: A–Z`), pagination controls, and empty-state reset button.
- **API Layer Definitions:**

| Method | Path | Auth / Role | Query Parameters | Success Response (`200 OK`) |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/products` (alias `/api/products`) | Public | `search`, `category` (single or repeated), `categories` (comma-separated), `inStock` (`true`/`false`), `minPrice`, `maxPrice`, `sort` (`price_asc`, `price_desc`, `name_asc`, `name_desc`, `newest`), `page` (default `1`), `limit` (default `10`, max `100`) | `{ success: true, data: Product[], pagination: { page, limit, totalItems, totalPages }, filters: { search, categories, inStock, minPrice, maxPrice, sort } }` |
| `GET` | `/api/v1/products/categories` (alias `/api/products/categories`) | Public | None | `{ success: true, data: [{ id, name, productCount }] }` *(counts active products only)* |
| `GET` | `/api/v1/products/:id` | Public | None *(unchanged from Sprint 1)* | `200 OK` product detail or `404 PRODUCT_NOT_FOUND` |

- **Data Layer / Prisma Schema Changes:**
  - **No schema or SQL migration required (N/A):** `server/prisma/schema.prisma` (`20261119000000_init`) already defines `Category`, `Product.categoryId`, `Product.isActive`, `Product.price`, `Product.stockQuantity`, and B-tree indexes `@@index([name])`, `@@index([categoryId])`, and `@@index([isActive])`. *(If query profiling shows a need for a composite index `@@index([isActive, categoryId, price])`, it can be added as an optional non-breaking migration in a minor revision.)*

#### Validation, Errors, Boundaries & Permissions
- **Validation & Boundary Rules:**
  - Invalid `sort` value → `400 VALIDATION_ERROR`.
  - Non-numeric or negative `minPrice` / `maxPrice`, or `minPrice > maxPrice` → `400 VALIDATION_ERROR`.
  - Invalid `inStock` value (anything other than `"true"` or `"false"` when supplied) → `400 VALIDATION_ERROR`.
  - Out-of-range `page > totalPages` → `200 OK` with `data: []` and accurate `pagination` (preserving Sprint 1 contract).
  - `limit > 100` clamped to `100`; `page <= 0` or invalid defaults to `1` (preserving Sprint 1 `parsePositiveInt`).
  - Route ordering: `/categories` MUST be registered **before** `/:id` in `productRoutes.ts` so `GET /api/v1/products/categories` is never captured as an invalid UUID `:id`.
- **Permissions (`NFR-01`):** Public read-only (`Guest`, `CUSTOMER`, `ADMIN`); `isActive: false` products are strictly excluded from both list results and category counts.

#### Numbered Acceptance Criteria (AC)
1. **AC-F08-01 (Multi-Category Filtering):** `GET /api/v1/products?categories=Rice Bowls,Drinks` (or repeated `?category=Rice Bowls&category=Drinks`) returns only active products belonging to any selected category, matched case-insensitively.
2. **AC-F08-02 (Expanded Keyword Search & Combined Filters):** `?search=<term>` matches case-insensitively on both `name` and `description` and composes accurately with multi-category, `inStock=true`, and `minPrice`/`maxPrice` filters.
3. **AC-F08-03 (Deterministic Sorting & Bounded Pagination):** Supported `sort` modes (`price_asc`, `price_desc`, `name_asc`, `name_desc`, `newest`) return deterministically ordered pages with exact `totalItems`/`totalPages` and `limit` capped at `100`.
4. **AC-F08-04 (Dynamic Categories Metadata):** `GET /api/v1/products/categories` returns `200 OK` with all categories and accurate active-product counts (excluding `isActive: false` items), without colliding with `GET /api/v1/products/:id`.
5. **AC-F08-05 (Validation & Backwards Compatibility):** Invalid `sort`, negative prices, or `minPrice > maxPrice` return `400 VALIDATION_ERROR`; all existing Sprint 1 `F-01` behaviors (`STS-F01-01`–`03`) remain 100% passing.

#### System Test Specification (STS — `F-08`)

| STS ID | Linked AC / Req | Test Level | Precondition / Input | Action | Expected Outcome | Target Test File |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `STS-F08-01` | `AC-F08-01` / `FR-05` | API + DB Integration | Seed products across `Rice Bowls`, `Noodles`, `Drinks` (plus 1 inactive product in `Drinks`). | Call `GET /api/v1/products?categories=rice bowls,drinks` and repeated `?category=Rice Bowls&category=Drinks`. | `200 OK`; returns only active products from `Rice Bowls` and `Drinks`; excludes `Noodles` and inactive items. | `tests/f08-advanced-search-filter.test.ts` |
| `STS-F08-02` | `AC-F08-02` / `FR-05` | API + DB Integration | Seed `Basil Pork Rice` (desc: `"Thai basil stir-fry"`, stock `12`, `฿79.00`) & `Crispy Tofu` (stock `0`, `฿75.00`). | Call `GET /api/v1/products?search=stir-fry&inStock=true&minPrice=50&maxPrice=90`. | `200 OK`; matches `Basil Pork Rice` via `description`, excludes out-of-stock `Crispy Tofu`, accurate `pagination.totalItems`. | `tests/f08-advanced-search-filter.test.ts` |
| `STS-F08-03` | `AC-F08-03` / `FR-05`, `NFR-03` | API + DB Integration | Seed 5 active products with distinct prices & names. | Call `GET /api/v1/products?sort=price_asc&page=1&limit=2` and `?sort=price_desc&limit=200`. | Page 1 returns 2 lowest-priced items in ascending order (`totalPages = 3`); `limit=200` clamps `pagination.limit` to `100` in descending price order. | `tests/f08-advanced-search-filter.test.ts` |
| `STS-F08-04` | `AC-F08-04` / `FR-05`, `NFR-03` | API + DB Integration | Seed 3 categories including 1 inactive product under `Rice Bowls`. | Call `GET /api/v1/products/categories`. | `200 OK`; returns categories with active-only `productCount` (does not return `404 PRODUCT_NOT_FOUND`). | `tests/f08-advanced-search-filter.test.ts` |
| `STS-F08-05` | `AC-F08-05` / `FR-05` | API Integration (Negative) | Active catalog seeded. | Call with `?sort=invalid`, `?minPrice=-5`, `?minPrice=100&maxPrice=50`, and `?inStock=maybe`. | Every invalid query returns `400 VALIDATION_ERROR`. | `tests/f08-advanced-search-filter.test.ts` |
| `STS-F08-06` | `AC-F08-05` / `FR-01` | Regression / API | Seeded catalog with active & inactive items. | Call baseline `GET /api/v1/products?search=nonexistent` and `GET /api/v1/products/:validId`. | Preserves Sprint 1 empty-state `200 OK` (`data: []`) and detail lookup; inactive items never returned. | `tests/f08-advanced-search-filter.test.ts` |

---

### 1.3 Feature Contract: `F-09` — Mock Payment Gateway Integration (`EX-01`)

- **Feature ID & Name:** `F-09` — Mock Payment Gateway Integration *(replaces Sprint 1 Exclusion `EX-01`)*
- **Linked GitHub Issue:** [#29](https://github.com/supxrpoxm/cpe334-food-ordering/issues/29)
- **Primary Actors:** `CUSTOMER` (initiates mock payment & views own payment records), `ADMIN` (reads payment status/audit on orders; cannot pay on behalf of a customer)
- **Linked Requirements:**
  - **Primary FR:** `FR-06` (Customer initiates simulated payment for an own `PENDING` order through a mock payment gateway adapter, receives deterministic success/failure result with provider reference, and views payment status on `/orders/[id]`)
  - **Linked Sprint 1 FR:** `FR-02`, `FR-03`
  - **Business Rules:** `BR-05` (Server-Authoritative Payment Amount & Single-Settlement Guard — amount strictly read from `Order.totalAmount`; client-supplied amounts rejected; only `PENDING` orders may be paid; successful settlement atomically transitions `Order.status` `PENDING → PAID` with conditional `updateMany` + `OrderStatusHistory` + `Payment` record; failed mock payment logs `FAILED` attempt without mutating `Order.status` or stock), `BR-02`, `BR-03`
  - **Non-Functional Requirements:** `NFR-01` (RBAC & ownership isolation), `NFR-02` (ACID transaction + concurrency/idempotency guard against double-charge)
- **Dependencies:** `F-02`/`F-03` (`Order`, `OrderStatus.PAID`, `OrderStatusHistory`), `F-04` (`PAID → SHIPPED → COMPLETED` admin lifecycle), `F-05` (`authenticate`, `authorize`).

#### SDS & Workflow
- **Architecture & Service Design:**
  - Introduce mock gateway adapter `server/src/services/mockPaymentGateway.ts` (isolated interface `MockPaymentGatewayAdapter`) accepting `{ orderId, amount, method, scenario }` and returning a deterministic gateway result `{ status: 'SUCCEEDED' | 'FAILED', providerRef: 'MOCK-PAY-<uuid>', failureReason? }` without any external network dependency or real card processing.
  - Introduce `server/src/services/paymentService.ts` and route handlers under `server/src/routes/orderRoutes.ts` (or `server/src/routes/paymentRoutes.ts` mounted at `/api/orders`):
    - `POST /api/orders/:id/pay` (`CUSTOMER` owner only)
    - `GET /api/orders/:id/payments` (`CUSTOMER` owner or `ADMIN`)
  - **Atomic Settlement Transaction (`payOrderWithMockGateway`):**
    1. Reject any request containing client-supplied `amount` or `totalAmount` (`400 CLIENT_AMOUNT_NOT_ALLOWED`). Validate `method` (`MOCK_CARD` | `MOCK_PROMPTPAY`) and optional `scenario` (`APPROVE` default | `DECLINE`).
    2. Load `Order` by `:id`; validate UUID/existence (`404 ORDER_NOT_FOUND`), ownership (`order.userId === user.userId` else `403 FORBIDDEN_RESOURCE`), and state (`order.status === PENDING` else `400 INVALID_STATUS_TRANSITION`, or `409 PAYMENT_ALREADY_PROCESSED` if already `PAID`).
    3. If `idempotencyKey` was supplied and a matching `(orderId, idempotencyKey)` `Payment` record already exists, return the existing payment result idempotently (`200 OK`) without re-charging.
    4. Invoke `mockPaymentGateway.charge({ orderId, amount: order.totalAmount, method, scenario })`.
    5. Inside a single `prisma.$transaction`:
       - If gateway returns `DECLINED` (`FAILED`): insert `Payment` row (`status: FAILED`, `amount: order.totalAmount`, `providerRef`, `failureReason`), keep `Order.status === PENDING` and stock unchanged, and return `402 PAYMENT_DECLINED` with the recorded payment reference.
       - If gateway returns `SUCCEEDED`: execute conditional update `tx.order.updateMany({ where: { id: order.id, status: OrderStatus.PENDING }, data: { status: OrderStatus.PAID } })`. If `count !== 1` (lost concurrent race against another payment or cancellation), throw `409 PAYMENT_ALREADY_PROCESSED` / `400 INVALID_STATUS_TRANSITION` so the transaction rolls back cleanly. Otherwise insert `Payment` (`status: SUCCEEDED`) and `OrderStatusHistory` (`previousStatus: PENDING`, `newStatus: PAID`, `changedById: user.userId`) and commit.
- **Workflow Steps:**
  1. Customer places an order (or checks out from cart), landing on `/orders/[id]` with status `PENDING`.
  2. Customer chooses a mock payment method (`Mock Card` or `Mock PromptPay`) and optional test mode (`Approve` / `Simulate Decline`) and clicks **Pay now**.
  3. On `Approve`, server transitions order `PENDING → PAID`, records `Payment` + `OrderStatusHistory`, hides the CR #25 **Cancel order** button (since `PAID` orders cannot be self-cancelled; refunds belong to Sprint 3 `EX-03`), and shows payment confirmation (`PAID` + `providerRef`). Admin immediately sees the order as `PAID` on `/admin/orders` ready for `PAID → SHIPPED → COMPLETED`.
  4. On `Simulate Decline`, server records a `FAILED` payment attempt, returns `402 PAYMENT_DECLINED`, keeps order `PENDING` so customer can retry payment or cancel.

#### UI / API / Data Definitions
- **UI Layer Changes:**
  - Update `client/app/orders/[id]/page.tsx` and `client/app/orders/order-confirmation-summary.tsx`: when `CUSTOMER` owns a `PENDING` order, render a **Mock Payment** section (method selector `Mock Card` / `Mock PromptPay`, test outcome selector `Approve (Mock)` / `Decline (Mock)`, **Pay now** button calling `POST /api/orders/:id/pay`). When `PAID` (or payment history exists), display payment status, method, server amount, and `providerRef`.
  - Update `client/app/admin/orders/page.tsx`: **No major redesign required** — already displays `PAID` status and supports `PAID → SHIPPED → COMPLETED`; optionally show latest `providerRef` badge if present.
- **API Layer Definitions:**

| Method | Path | Auth / Role | Request Body | Success / Decline Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/orders/:id/pay` | `CUSTOMER` (owner only) | `{ "method": "MOCK_CARD" \| "MOCK_PROMPTPAY", "scenario"?: "APPROVE" \| "DECLINE", "idempotencyKey"?: "<string>" }` | `200 OK` (approved): `{ success: true, data: { paymentId, orderId, providerRef, method, amount, paymentStatus: "SUCCEEDED", orderStatus: "PAID", createdAt } }`<br>`402 PAYMENT_DECLINED` (declined): `{ success: false, error: { code: "PAYMENT_DECLINED", message, details: { paymentId, providerRef, paymentStatus: "FAILED", orderStatus: "PENDING" } } }` |
| `GET` | `/api/orders/:id/payments` | `CUSTOMER` (owner) or `ADMIN` | None | `200 OK`: `{ success: true, data: [{ id, orderId, providerRef, method, amount, status, failureReason, createdAt }] }` |

- **Data Layer / Prisma Schema Changes (Additive Migration Required):**
  - Add `PaymentStatus` enum (`SUCCEEDED`, `FAILED`) and `PaymentMethod` enum (`MOCK_CARD`, `MOCK_PROMPTPAY`) plus `Payment` model (`@@map("payments")`) in `server/prisma/schema.prisma` with additive migration `server/prisma/migrations/<timestamp>_add_payments/migration.sql`:
    - `id String @id @default(uuid())`
    - `orderId String @map("order_id")` → FK `Order.id` (`onDelete: Cascade`)
    - `userId String @map("user_id")` → FK `User.id`
    - `method PaymentMethod`
    - `status PaymentStatus`
    - `amount Decimal @db.Decimal(10, 2)`
    - `providerRef String @unique @map("provider_ref")`
    - `idempotencyKey String? @map("idempotency_key")`
    - `failureReason String? @map("failure_reason")`
    - `createdAt DateTime @default(now()) @map("created_at")`
    - Unique constraint `@@unique([orderId, idempotencyKey])` and index `@@index([orderId])`.
  - **Existing `OrderStatus` Enum:** **No enum change required** — `PAID` already exists in `20261119000000_init/migration.sql`.

#### Validation, Errors, Boundaries & Permissions
- **Validation & Boundary Rules:**
  - Client sends `amount`, `totalAmount`, or `status` → `400 CLIENT_AMOUNT_NOT_ALLOWED` / `400 VALIDATION_ERROR`.
  - Unsupported `method` or `scenario` → `400 VALIDATION_ERROR`.
  - Non-UUID or missing `:id` → `404 ORDER_NOT_FOUND`.
  - Order already `PAID` → `409 PAYMENT_ALREADY_PROCESSED` (unless replaying same `idempotencyKey`, which returns the original `200 OK` receipt).
  - Order in non-`PENDING` status (`CANCELLED`, `CONFIRMED`, `PREPARING`, `READY`, `SHIPPED`, `COMPLETED`) → `400 INVALID_STATUS_TRANSITION`.
  - Concurrent double-pay OR concurrent pay-vs-cancel race → only one transaction succeeds; losing request receives `409 PAYMENT_ALREADY_PROCESSED` or `400 INVALID_STATUS_TRANSITION` with zero duplicate `Payment` or `OrderStatusHistory` rows.
- **Permissions / RBAC Boundary (`NFR-01`):**
  - Unauthenticated calls to `POST /api/orders/:id/pay` or `GET /api/orders/:id/payments` → `401 UNAUTHORIZED`.
  - `ADMIN` calling `POST /api/orders/:id/pay` → `403 FORBIDDEN_ROLE` (`ADMIN` may read `GET /api/orders/:id/payments` for order auditing).
  - Customer B calling `POST /api/orders/:id/pay` or `GET /api/orders/:id/payments` on Customer A's order → `403 FORBIDDEN_RESOURCE` (zero order/payment details leaked).

#### Numbered Acceptance Criteria (AC)
1. **AC-F09-01 (Approved Mock Payment Settlement):** Owning `CUSTOMER` pays a `PENDING` order via `POST /api/orders/:id/pay` (`method: "MOCK_CARD" | "MOCK_PROMPTPAY"`, `scenario: "APPROVE"`); server charges exact `Order.totalAmount`, atomically sets `Order.status = PAID`, inserts 1 `Payment` (`SUCCEEDED`, unique `providerRef`) and 1 `OrderStatusHistory` (`PENDING → PAID`, `changedById = customer.id`), and returns `200 OK`.
2. **AC-F09-02 (Declined Mock Payment Handling):** Paying with `scenario: "DECLINE"` returns `402 PAYMENT_DECLINED`, logs 1 `Payment` (`FAILED`, `failureReason`), leaves `Order.status === PENDING` and stock unchanged, and allows a subsequent retry to succeed.
3. **AC-F09-03 (Server-Authoritative Amount & Validation):** Client-supplied `amount`/`totalAmount` (`400 CLIENT_AMOUNT_NOT_ALLOWED`), invalid `method`/`scenario` (`400 VALIDATION_ERROR`), or unknown order ID (`404 ORDER_NOT_FOUND`) are rejected with zero DB writes.
4. **AC-F09-04 (State Guard, Idempotency & Concurrency):** Paying an already-`PAID` order returns `409 PAYMENT_ALREADY_PROCESSED`; paying a `CANCELLED`/non-`PENDING` order returns `400 INVALID_STATUS_TRANSITION`; replaying the same `idempotencyKey` returns the original receipt without duplicate writes; concurrent double-pay or pay-vs-cancel allows at most one winner.
5. **AC-F09-05 (Payment History Retrieval & Post-Payment Lifecycle Continuity):** `GET /api/orders/:id/payments` returns chronological payment attempts for the owning `CUSTOMER` or `ADMIN`; after `PENDING → PAID`, Admin can advance `PAID → SHIPPED → COMPLETED` while Customer self-cancel (`PATCH /api/orders/:id/cancel`) is rejected with `400 INVALID_STATUS_TRANSITION`.
6. **AC-F09-06 (RBAC & Ownership Enforcement):** Unauthenticated calls return `401 UNAUTHORIZED`; `ADMIN` calling `POST /api/orders/:id/pay` returns `403 FORBIDDEN_ROLE`; Customer B accessing Customer A's payment endpoints returns `403 FORBIDDEN_RESOURCE`.

#### System Test Specification (STS — `F-09`)

| STS ID | Linked AC / Req | Test Level | Precondition / Input | Action | Expected Outcome | Target Test File |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `STS-F09-01` | `AC-F09-01` / `FR-06`, `BR-05`, `NFR-02` | API + DB Integration | Seed Customer A with `PENDING` order (`totalAmount = "178.00"`). | `POST /api/orders/:id/pay` with `{ method: "MOCK_PROMPTPAY", scenario: "APPROVE" }`. | `200 OK` with `providerRef`, `amount: "178.00"`, `paymentStatus: "SUCCEEDED"`, `orderStatus: "PAID"`; DB has `Order.status = PAID`, 1 `Payment` row, 1 `OrderStatusHistory` (`PENDING → PAID`). | `tests/f09-mock-payment.test.ts` |
| `STS-F09-02` | `AC-F09-02` / `FR-06`, `BR-05` | API + DB Integration | Seed Customer A with `PENDING` order (`stock` recorded). | `POST /api/orders/:id/pay` with `{ method: "MOCK_CARD", scenario: "DECLINE" }`, then retry with `APPROVE`. | First call returns `402 PAYMENT_DECLINED`, writes 1 `FAILED` payment, keeps `Order.status = PENDING` & stock unchanged; retry returns `200 OK` and sets `PAID`. | `tests/f09-mock-payment.test.ts` |
| `STS-F09-03` | `AC-F09-03` / `BR-05`, `BR-02` | API Integration (Negative) | Seed Customer A with `PENDING` order (`"178.00"`). | Send `{ method: "MOCK_CARD", amount: "0.01" }`, invalid `method: "CRYPTO"`, and unknown order UUID. | `400 CLIENT_AMOUNT_NOT_ALLOWED`, `400 VALIDATION_ERROR`, `404 ORDER_NOT_FOUND`; 0 `Payment` rows created; order remains `PENDING`. | `tests/f09-mock-payment.test.ts` |
| `STS-F09-04` | `AC-F09-04` / `BR-05`, `BR-03` | API + DB Integration (Boundary/Negative) | Orders in `PAID`, `CANCELLED`, `CONFIRMED`, and `COMPLETED`. | Call `POST /api/orders/:id/pay` on each order. | `PAID` → `409 PAYMENT_ALREADY_PROCESSED`; `CANCELLED`/`CONFIRMED`/`COMPLETED` → `400 INVALID_STATUS_TRANSITION`; 0 new `Payment` or history rows. | `tests/f09-mock-payment.test.ts` |
| `STS-F09-05` | `AC-F09-04` / `NFR-02` | Idempotency & Concurrency / DB Integration | (a) `PENDING` order paid twice with same `idempotencyKey`. (b) 2 concurrent `POST /api/orders/:id/pay` without key. (c) Concurrent `pay` vs `cancel`. | Execute replay and `Promise.all` races. | (a) Both return same `paymentId`/`providerRef`, only 1 DB `Payment`. (b) One `200`, one `409`; 1 `SUCCEEDED` payment & 1 history row. (c) Final state is cleanly `(PAID, stock kept)` or `(CANCELLED, stock restored)` — never both. | `tests/f09-mock-payment.test.ts` |
| `STS-F09-06` | `AC-F09-05` / `FR-06`, `FR-03`, `BR-03` | Cross-Feature Integration | Customer A pays `PENDING` order → `PAID`. | (1) `GET /api/orders/:id/payments` as Customer A & Admin; (2) Customer A calls `PATCH /api/orders/:id/cancel`; (3) Admin advances `PAID → SHIPPED → COMPLETED`. | (1) Both receive `200 OK` with payment record; (2) Cancel rejected `400 INVALID_STATUS_TRANSITION`; (3) Admin transitions succeed cleanly. | `tests/f09-mock-payment.test.ts` |
| `STS-F09-07` | `AC-F09-06` / `NFR-01` | Security / RBAC | Seed Customer A (owns `PENDING` order), Customer B, Admin. | Call `POST /api/orders/:id/pay` as Guest, Admin, and Customer B; call `GET /api/orders/:id/payments` as Guest & Customer B. | Guest → `401 UNAUTHORIZED`; Admin `POST /pay` → `403 FORBIDDEN_ROLE`; Customer B → `403 FORBIDDEN_RESOURCE` with zero data leak; DB unchanged. | `tests/f09-mock-payment.test.ts` |
| `STS-F09-08` | `AC-F09-01` / `NFR-02` | DB Integration (Rollback) | Install test DB trigger failing `order_status_history` insert during payment. | `POST /api/orders/:id/pay` with `APPROVE`. | `500 INTERNAL_ERROR`; transaction rolls back completely — `Order.status` remains `PENDING` and 0 `Payment` rows persisted. | `tests/f09-mock-payment.test.ts` |

---

### 1.4 Sprint 2 Definition of Done (DoD)

Aligned with `docs/sprints/sprint-1/definition-of-done.md` and Lab 5–7 CI/Cloud Run verification rules, a Sprint 2 feature (`F-07`, `F-08`, `F-09`) is **Done** only when ALL criteria below are met:

1. **Contract & Issue Traceability:** GitHub Issue created and linked; feature contract (`FR`/`BR`/`NFR`, SDS, UI/API/Data, AC, STS) reviewed before code implementation.
2. **TDD Red → Green Evidence:** Automated STS tests authored and executed **RED** (failing before implementation), then passing **GREEN** (100% pass rate, 0 failed, 0 skipped) after implementation against real PostgreSQL via `npx vitest run`.
3. **Full Regression & Static Integrity:** All Sprint 1 (`f01`–`f05`), Lab 6 (`server/vitest.lab6.config.ts`), Lab 7 (`CR #25`), and Sprint 2 (`f07`–`f09`) tests pass; `npm run typecheck`, `npm --prefix client run build`, and `docker build -t food-ordering:latest .` succeed.
4. **Additive Migrations & Security Verified:** Any Prisma schema additions (`cart_items`, `payments`) have additive SQL migrations tested via `prisma migrate deploy`; RBAC (`401`/`403 FORBIDDEN_ROLE`) and ownership isolation (`403 FORBIDDEN_RESOURCE`) verified both in automated tests and live demos.
5. **Substantive Peer Review & CI Gate:** Feature branch merged into `main` via Pull Request with substantive teammate review comments and green required GitHub Actions check `test-and-docker`.
6. **Cloud Run Verification & Honest Disclosure:** Deployed via `Deploy demo` to `https://food-ordering-905668196750.asia-southeast1.run.app`, `deploy/smoke_test.py` passed, and any remaining limitations or skipped items disclosed transparently.

---

## 2. TDD Red / Green Evidence Logs

> Populate with actual commit SHAs and Vitest console outputs once implementation begins on feature branches.

### 2.1 `F-07` Persistent Cart Management (`tests/f07-cart-management.test.ts`)
- **Linked Issue / PR:** [#27](https://github.com/supxrpoxm/cpe334-food-ordering/issues/27) / [PR #30](https://github.com/supxrpoxm/cpe334-food-ordering/pull/30) (Merged `7f4962b04fa4ff13f7ade9c4f32afbf4dea211fa`)
- **Branch:** `feat/f07-sprint2`
- **TDD RED Commit:** `cbac795824cf6f4db34ab5b637bac0ea4a20bd9b` (`cbac795`, `test(f07): add failing STS tests for F-07 (TDD red)`) · **Command:** `npx vitest run` (against local PostgreSQL `food-ordering-db` on `localhost:5433`, 2026-12-02 23:22 ICT)
  ```text
  RUN  v3.2.7 C:/Users/panuw/OneDrive/Desktop/cpe334-food-ordering

   ✓ tests/f05-auth-rbac.test.ts (19 tests) 3994ms
   ✓ tests/f02-order-placement.test.ts (37 tests) 3479ms
   ❯ tests/f07-cart-management.test.ts (8 tests | 8 failed) 1560ms
     × STS-F07-01 adds/increments cart items, persists in DB, and serves server-computed totals -> expected [ 200, 201 ] to include 404
     × STS-F07-02 updates item quantity, removes a single item, handles missing cart items, and clears cart -> expected [ 200, 201 ] to include 404
     × STS-F07-03 rejects invalid quantities, over-stock, inactive/unknown products, and client-supplied prices -> expected 404 to be 400
     × STS-F07-04 atomically checks out cart using live DB prices, decrements stock, and clears cart -> expected [ 200, 201 ] to include 404
     × STS-F07-05 rolls back checkout completely on insufficient stock or DB failure while keeping cart intact -> expected [ 200, 201 ] to include 404
     × STS-F07-06 rejects checkout of an empty cart with 400 EMPTY_CART -> expected 404 to be 400
     × STS-F07-07 enforces 401 for unauthenticated/invalid tokens, 403 FORBIDDEN_ROLE for Admin, and per-customer isolation -> expected [ 200, 201 ] to include 404
     × STS-F07-08 prevents duplicate orders and double stock deduction on concurrent cart checkout -> expected [ 200, 201 ] to include 404
   ✓ tests/f04-admin-order-status.test.ts (19 tests) 2817ms
   ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 1565ms
   ✓ tests/f01-product-catalog.test.ts (9 tests) 256ms

   Test Files  1 failed | 5 passed (6)
        Tests  8 failed | 99 passed (107)
     Duration  20.31s
  ```
- **TDD GREEN Commit:** `16d7e21` (`feat(f07): implement F-07 and pass STS verification`, merged in `7f4962b`) · **Commands:** `npx vitest run`, `npx vitest run --config server/vitest.lab6.config.ts`, `npm run typecheck`, `npm --prefix server run build`, `npm --prefix client run build` (2026-12-02 23:33 ICT)
  ```text
  RUN  v3.2.7 C:/Users/panuw/OneDrive/Desktop/cpe334-food-ordering

   ✓ tests/f02-order-placement.test.ts (37 tests) 3775ms
   ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 1555ms
   ✓ tests/f04-admin-order-status.test.ts (19 tests) 2793ms
   ✓ tests/f07-cart-management.test.ts (8 tests) 1866ms
   ✓ tests/f05-auth-rbac.test.ts (19 tests) 3769ms
   ✓ tests/f01-product-catalog.test.ts (9 tests) 253ms

   Test Files  6 passed (6)
        Tests  107 passed (107)
     Duration  20.21s

  Lab 6 focused regressions (`server/vitest.lab6.config.ts`): 1 file passed, 5 passed (5)
  Combined automated tests: 7/7 files, 112/112 passed (0 failed, 0 skipped)
  Builds: `npm run typecheck` PASS · `npm --prefix server run build` PASS · `npm --prefix client run build` PASS (9/9 pages incl. `/cart`)
  ```

### 2.2 `F-08` Advanced Search & Multi-Category Filter (`tests/f08-advanced-search-filter.test.ts`)
- **Linked Issue / PR:** [#28](https://github.com/supxrpoxm/cpe334-food-ordering/issues/28) / [PR #31](https://github.com/supxrpoxm/cpe334-food-ordering/pull/31) (Merged `b6bbeb08660094617ea0c8e1f5a4f436900c2702`)
- **Branch:** `feat/f08-sprint2`
- **TDD RED Commit:** `bc05c807bcda4e4349d06c73d87779d6265cfbfa` (`bc05c80`, `test(f08): add failing STS tests for F-08 (TDD red)`) · **Command:** `npx vitest run` (against local PostgreSQL `food-ordering-db` on `localhost:5433`, 2026-12-02 23:48 ICT)
  ```text
  RUN  v3.2.7 C:/Users/panuw/OneDrive/Desktop/cpe334-food-ordering

   ✓ tests/f02-order-placement.test.ts (37 tests) 3640ms
   ✓ tests/f05-auth-rbac.test.ts (19 tests) 3724ms
   ✓ tests/f04-admin-order-status.test.ts (19 tests) 2785ms
   ✓ tests/f07-cart-management.test.ts (8 tests) 1868ms
   ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 1547ms
   ❯ tests/f08-advanced-search-filter.test.ts (6 tests | 6 failed) 344ms
     × STS-F08-01 multi-category filter -> Chicken Pad Thai (Noodles) not excluded
     × STS-F08-02 description search + inStock + price range -> expected [] to have length 1
     × STS-F08-03 sort modes + limit clamp -> expected ['89.00', '79.00'] to equal ['40.00', '45.00']
     × STS-F08-04 /products/categories active-only counts -> expected 404 to be 200
     × STS-F08-05 invalid sort/price/inStock -> expected 200 to be 400
     × STS-F08-06 public/role read access & filter metadata -> expected 404 to be 200
   ✓ tests/f01-product-catalog.test.ts (9 tests) 264ms

   Test Files  1 failed | 6 passed (7)
        Tests  6 failed | 107 passed (113)
     Duration  20.62s
  ```
- **TDD GREEN Commit:** `62d32c0` (`feat(f08): implement F-08 and pass STS verification`, merged in `b6bbeb0`) · **Commands:** `npx vitest run`, `npx vitest run --config server/vitest.lab6.config.ts`, `npm run typecheck`, `npm --prefix server run build`, `npm --prefix client run build` (2026-12-02 23:55 ICT)
  ```text
  RUN  v3.2.7 C:/Users/panuw/OneDrive/Desktop/cpe334-food-ordering

   ✓ tests/f08-advanced-search-filter.test.ts (6 tests) 390ms
   ✓ tests/f05-auth-rbac.test.ts (19 tests) 3718ms
   ✓ tests/f02-order-placement.test.ts (37 tests) 3488ms
   ✓ tests/f04-admin-order-status.test.ts (19 tests) 2789ms
   ✓ tests/f07-cart-management.test.ts (8 tests) 2003ms
   ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 1777ms
   ✓ tests/f01-product-catalog.test.ts (9 tests) 436ms

   Test Files  7 passed (7)
        Tests  113 passed (113)
     Duration  21.31s

  Lab 6 focused regressions (`server/vitest.lab6.config.ts`): 1 file passed, 5 passed (5)
  Combined automated tests: 8/8 files, 118/118 passed (0 failed, 0 skipped)
  Builds: `npm run typecheck` PASS · `npm --prefix server run build` PASS · `npm --prefix client run build` PASS (9/9 pages incl. `/products`)
  ```

### 2.3 `F-09` Mock Payment Gateway Integration (`tests/f09-mock-payment.test.ts`)
- **Linked Issue / PR:** [#29](https://github.com/supxrpoxm/cpe334-food-ordering/issues/29) / [PR #32](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32) (Merged `644555fbb659bca703499e4e6673b335b9efaca6`)
- **Branch:** `feat/f09-sprint2`
- **TDD RED Commit:** `878648ccedefd125a2dadbe22da1ad02b82327f4` (`878648c`, `test(f09): add failing STS tests for F-09 (TDD red)`) · **Command:** `npx vitest run` (against local PostgreSQL `food-ordering-db` on `localhost:5433`, 2026-12-03 00:08 ICT)
  ```text
  RUN  v3.2.7 C:/Users/panuw/OneDrive/Desktop/cpe334-food-ordering

   ✓ tests/f05-auth-rbac.test.ts (19 tests) 3830ms
   ✓ tests/f02-order-placement.test.ts (37 tests) 3500ms
   ✓ tests/f04-admin-order-status.test.ts (19 tests) 2783ms
   ✓ tests/f07-cart-management.test.ts (8 tests) 1873ms
   ❯ tests/f09-mock-payment.test.ts (8 tests | 8 failed) 1672ms
     × STS-F09-01 approved settlement -> expected 404 to be 200
     × STS-F09-02 declined payment -> expected 404 to be 402
     × STS-F09-03 forged amount / validation -> expected 404 to be 400
     × STS-F09-04 already-PAID & non-PENDING guard -> expected 404 to be 409
     × STS-F09-05 idempotency & concurrency -> expected 404 to be 200
     × STS-F09-06 payment history & post-payment lifecycle -> expected 404 to be 200
     × STS-F09-07 RBAC & ownership isolation -> expected 404 to be 403
     × STS-F09-08 DB failure rollback -> expected 404 to be 500
   ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 1516ms
   ✓ tests/f01-product-catalog.test.ts (9 tests) 261ms
   ✓ tests/f08-advanced-search-filter.test.ts (6 tests) 380ms

   Test Files  1 failed | 7 passed (8)
        Tests  8 failed | 113 passed (121)
     Duration  22.78s
  ```
- **TDD GREEN Commit:** `c0c1ac2` (`feat(f09): implement F-09 and pass STS verification`, merged in `644555f`) · **Commands:** `npx vitest run`, `npx vitest run --config server/vitest.lab6.config.ts`, `npm run typecheck`, `npm --prefix server run build`, `npm --prefix client run build` (2026-12-03 00:16 ICT; re-verified integrated on `main` `644555f` at 00:25 ICT: 8/8 files, 121/121 passed in 24.41s + 5/5 Lab 6)
  ```text
  RUN  v3.2.7 C:/Users/panuw/OneDrive/Desktop/cpe334-food-ordering

   ✓ tests/f09-mock-payment.test.ts (8 tests) 2291ms
   ✓ tests/f05-auth-rbac.test.ts (19 tests) 3726ms
   ✓ tests/f02-order-placement.test.ts (37 tests) 3497ms
   ✓ tests/f04-admin-order-status.test.ts (19 tests) 2911ms
   ✓ tests/f07-cart-management.test.ts (8 tests) 2223ms
   ✓ tests/f03-stock-pricing-engine.test.ts (15 tests) 1756ms
   ✓ tests/f08-advanced-search-filter.test.ts (6 tests) 490ms
   ✓ tests/f01-product-catalog.test.ts (9 tests) 366ms

   Test Files  8 passed (8)
        Tests  121 passed (121)
     Duration  25.01s

  Lab 6 focused regressions (`server/vitest.lab6.config.ts`): 1 file passed, 5 passed (5)
  Combined automated tests: 9/9 files, 126/126 passed (0 failed, 0 skipped)
  Builds: `npm run typecheck` PASS · `npm --prefix server run build` PASS · `npm --prefix client run build` PASS (9/9 pages incl. `/orders/[id]`)
  ```

---

## 3. Sprint 2 Feature Completion Table

| Feature ID | AC | Implementation | Executed Verification | Result | Accepted Release |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **F-07** | `AC-F07-01`–`06` | `server/prisma/schema.prisma` (`CartItem`), `migrations/20261202000000_add_cart_items/migration.sql`, `server/src/services/orderService.ts` (`createOrderInTransaction`), `cartService.ts`, `cartRoutes.ts`, `app.ts`, `client/app/cart/page.tsx`, `products/page.tsx`, `auth-header.tsx`, `order/page.tsx` (`OBS-L6-01` fix) | `tests/f07-cart-management.test.ts` (`STS-F07-01`–`08`), full integrated `main` regression (`121/121` + `5/5` Lab 6), `typecheck`, server & client builds | **ACCEPTED — PASS** (`8/8` F-07; `126/126` total) | Tag `v2.0.0-sprint2` (`d8bdcb9`) · Merged [PR #30](https://github.com/supxrpoxm/cpe334-food-ordering/pull/30) (`7f4962b`) |
| **F-08** | `AC-F08-01`–`05` | `server/src/routes/productRoutes.ts` (multi-category, `name`+`description` search, `inStock`/`minPrice`/`maxPrice`/`sort` validation, `Promise.all` count+query, `/categories` route), `client/app/api.ts`, `client/app/products/page.tsx` (search/filter/sort/pagination UI & `OBS-L6-02` banner cleanup); no DB migration required | `tests/f08-advanced-search-filter.test.ts` (`STS-F08-01`–`06`), full integrated `main` regression (`121/121` + `5/5` Lab 6), `typecheck`, server & client builds | **ACCEPTED — PASS** (`6/6` F-08; `126/126` total) | Tag `v2.0.0-sprint2` (`d8bdcb9`) · Merged [PR #31](https://github.com/supxrpoxm/cpe334-food-ordering/pull/31) (`b6bbeb0`) |
| **F-09** | `AC-F09-01`–`06` | `server/prisma/schema.prisma` (`Payment`, `PaymentStatus`, `PaymentMethod`), `migrations/20261203000000_add_payments/migration.sql`, `server/src/services/mockPaymentGateway.ts`, `paymentService.ts`, `orderRoutes.ts`, `client/app/api.ts`, `orders/order-confirmation-summary.tsx`, `orders/[id]/page.tsx` | `tests/f09-mock-payment.test.ts` (`STS-F09-01`–`08`), full integrated `main` regression (`121/121` + `5/5` Lab 6), `typecheck`, server & client builds | **ACCEPTED — PASS** (`8/8` F-09; `126/126` total) | Tag `v2.0.0-sprint2` (`d8bdcb9`) · Merged [PR #32](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32) (`644555f`) |

---

## 4. Selected Program Demos

### 4.1 Demo 1 — `F-07` Persistent Shopping Cart & Transactional Checkout (UI + API/DB Persistence)
- **Tested Release / URL:** `[TODO: Commit SHA, Cloud Run revision, https://food-ordering-905668196750.asia-southeast1.run.app]`
- **Actor & Preconditions:** `Demo Customer` (`customer@example.com`, `CUSTOMER`) signed in; seeded menu items available.
- **Demo Steps & Observed UI Behavior:**
  1. Add items from `/products` (using `F-08` multi-category filter), navigate to `/cart`, update quantities, reload browser to prove `cart_items` persistence (`GET /api/cart` → `200`).
  2. Click **Checkout cart** (`POST /api/cart/checkout` → `201`), confirm redirect to `/orders/<uuid>`, verify server total, decremented stock on `/products`, and cleared cart (`GET /api/cart` → `[]`).
- **API & DB Persistence Proof (`EVID-B-DEMO-01`):**
  ```text
  [TODO: Paste sanitized GET /api/cart, POST /api/cart/checkout, and post-reload verification output]
  ```
- **Screenshot:** `![TODO: Demo 1 — F-07 Cart & Checkout](images/[TODO-evid-b-demo-01.png])`

### 4.2 Demo 2 — `F-09` Mock Payment Gateway Settlement (`EX-01`) + `F-08` Search/Filter (UI + API/DB Persistence)
- **Tested Release / URL:** `[TODO: Commit SHA, Cloud Run revision, https://food-ordering-905668196750.asia-southeast1.run.app]`
- **Actor & Preconditions:** `Demo Customer` (`customer@example.com`) owns a `PENDING` order on `/orders/<uuid>`.
- **Demo Steps & Observed UI Behavior:**
  1. Attempt mock payment with `DECLINE` (`402 PAYMENT_DECLINED`, order stays `PENDING`, failed payment attempt logged).
  2. Retry with `APPROVE` (`200 OK`, status updates to `PAID`, `providerRef` displayed, `Cancel order` button hidden).
  3. Reload `/orders/<uuid>` and check `GET /api/orders/<uuid>/payments` (`200 OK`) plus Admin `/admin/orders` showing order as `PAID`.
- **API & DB Persistence Proof (`EVID-B-DEMO-02`):**
  ```text
  [TODO: Paste sanitized POST /api/orders/:id/pay (402 then 200) and GET /api/orders/:id/payments output]
  ```
- **Screenshot:** `![TODO: Demo 2 — F-09 Mock Payment Settlement](images/[TODO-evid-b-demo-02.png])`

### 4.3 Security Demo — Forbidden Role (`403 FORBIDDEN_ROLE`) & Cross-Customer Ownership Rejection (`403 FORBIDDEN_RESOURCE`)
- **Tested Release / URL:** `[TODO: Commit SHA, Cloud Run revision, https://food-ordering-905668196750.asia-southeast1.run.app]`
- **Check A — Forbidden Role (`403 FORBIDDEN_ROLE`):**
  - Sign in as `admin@example.com` (`ADMIN`) and call `POST /api/cart/items` and `POST /api/orders/<Customer-A-Order-ID>/pay` → both rejected with `HTTP 403 FORBIDDEN_ROLE`; zero cart/payment mutation.
- **Check B — Cross-Customer Ownership Rejection (`403 FORBIDDEN_RESOURCE`):**
  - Sign in as `customer-b@example.com` (`CUSTOMER`) and call `POST /api/orders/<Customer-A-Order-ID>/pay` and `GET /api/orders/<Customer-A-Order-ID>/payments` → both rejected with `HTTP 403 FORBIDDEN_RESOURCE`; Customer A's order and payment records remain untouched and undisclosed.
- **Sanitized API / Test Proof (`EVID-B-DEMO-SEC`):**
  ```text
  [TODO: Paste sanitized HTTP 401/403 request & response logs (no cookies/tokens)]
  ```
- **Screenshot:** `![TODO: Demo 3 — RBAC & Ownership Rejection](images/[TODO-evid-b-demo-sec.png])`

---

## 5. Issue & Pull Request Review Chains (All 3 Sprint 2 Chains Recorded)

### 5.1 Chain 1 — `F-07` Persistent Shopping Cart Management (`Issue #27` → `PR #30`)

| Stage | Artifact / Link | Author / Reviewer | Date & Commit SHA | Substantive Summary |
| :--- | :--- | :--- | :--- | :--- |
| **1. GitHub Issue** | [#27](https://github.com/supxrpoxm/cpe334-food-ordering/issues/27) | Panuwat (`@supxrpoxm`) | 2026-12-02 · Contract `cf68c8d` | `F-07` (`FR-04`, `BR-04`, `NFR-01`, `NFR-02`) pre-implementation contract & `AC-F07-01`–`06` |
| **2. Branch & TDD RED** | `feat/f07-sprint2` | Panuwat (`@supxrpoxm`) | 2026-12-02 · `cbac795` (`cbac795824cf6f4db34ab5b637bac0ea4a20bd9b`) | `tests/f07-cart-management.test.ts` (`STS-F07-01`–`08`) failed RED (`8` failed / `99` existing passed) before implementation; RED log recorded in `53ca4ef` |
| **3. Implementation & GREEN** | [PR #30](https://github.com/supxrpoxm/cpe334-food-ordering/pull/30) | Panuwat (`@supxrpoxm`) | 2026-12-02 · `16d7e21` | Additive `cart_items` migration, `cartService.ts`, `cartRoutes.ts`, `/cart` UI, `OBS-L6-01` cleanup; `107/107` + `5/5` tests & builds GREEN |
| **4. Substantive Peer Review** | [Review #6155129969](https://github.com/supxrpoxm/cpe334-food-ordering/pull/30#pullrequestreview-6155129969) (`APPROVED`) | Rattananan (`@helloiamyok`) | 2026-12-02 23:43:29 ICT | Verified additive `cart_items` migration with `(user_id, product_id)` unique key, Prisma transactional checkout with live prices & atomic stock decrement, stock/order/cart rollback coverage, RBAC/ownership/forged-price checks, `STS-F07-01`–`08`, `/cart` & cart badge UI, and concurrent user row-locking with `maxWait`/`timeout` |
| **5. CI Check & Merge** | [PR #30 Merged](https://github.com/supxrpoxm/cpe334-food-ordering/pull/30) | Merged by Rattananan (`@helloiamyok`) | 2026-12-02 23:43:37 ICT · `7f4962b04fa4ff13f7ade9c4f32afbf4dea211fa` (`7f4962b`) | Required `test-and-docker` CI check passed; merged into `main` |

- **Screenshot (`EVID-B-PR-01`):** `![TODO: PR #30 Review Chain Screenshot](images/[TODO-evid-b-pr-01.png])`

### 5.2 Chain 2 — `F-09` Mock Payment Gateway Integration (`Issue #29` → `PR #32`)

| Stage | Artifact / Link | Author / Reviewer | Date & Commit SHA | Substantive Summary |
| :--- | :--- | :--- | :--- | :--- |
| **1. GitHub Issue** | [#29](https://github.com/supxrpoxm/cpe334-food-ordering/issues/29) | Panuwat (`@supxrpoxm`) | 2026-12-02 · Contract `cf68c8d` | `F-09` (`FR-06`, `BR-05`, `EX-01`, `NFR-01`, `NFR-02`) pre-implementation contract & `AC-F09-01`–`06` |
| **2. Branch & TDD RED** | `feat/f09-sprint2` | Panuwat (`@supxrpoxm`) | 2026-12-03 · `878648c` (`878648ccedefd125a2dadbe22da1ad02b82327f4`) | `tests/f09-mock-payment.test.ts` (`STS-F09-01`–`08`) failed RED (`8` failed / `113` existing passed) before implementation; RED log recorded in `fe0d2b7` |
| **3. Implementation & GREEN** | [PR #32](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32) | Panuwat (`@supxrpoxm`) | 2026-12-03 · `c0c1ac2` | Additive `payments` migration, `mockPaymentGateway.ts`, `paymentService.ts`, `/orders/[id]` payment UI; `121/121` + `5/5` tests & builds GREEN |
| **4. Substantive Peer Review** | [Review #6155723588](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32#pullrequestreview-6155723588) (`APPROVED`) | Rattananan (`@helloiamyok`) | 2026-12-03 00:21:40 ICT | Verified server-authoritative amount enforcement preventing client tampering, idempotency & concurrency guards, payment history audit persistence, atomic DB transaction rollback on error, `STS-F09-01`–`08` (`121` integration tests), and server/client production builds |
| **5. CI Check & Merge** | [PR #32 Merged](https://github.com/supxrpoxm/cpe334-food-ordering/pull/32) | Merged by Rattananan (`@helloiamyok`) | 2026-12-03 00:21:48 ICT · `644555fbb659bca703499e4e6673b335b9efaca6` (`644555f`) | Required `test-and-docker` CI check passed; merged into `main` |

- **Screenshot (`EVID-B-PR-02`):** `![TODO: PR #32 Review Chain Screenshot](images/[TODO-evid-b-pr-02.png])`

### 5.3 Chain 3 (Bonus Completeness) — `F-08` Advanced Catalog Search & Multi-Category Filter (`Issue #28` → `PR #31`)

| Stage | Artifact / Link | Author / Reviewer | Date & Commit SHA | Substantive Summary |
| :--- | :--- | :--- | :--- | :--- |
| **1. GitHub Issue** | [#28](https://github.com/supxrpoxm/cpe334-food-ordering/issues/28) | Panuwat (`@supxrpoxm`) | 2026-12-02 · Contract `cf68c8d` | `F-08` (`FR-05`, `FR-01`, `NFR-03`, `NFR-01`) pre-implementation contract & `AC-F08-01`–`05` |
| **2. Branch & TDD RED** | `feat/f08-sprint2` | Panuwat (`@supxrpoxm`) | 2026-12-02 · `bc05c80` (`bc05c807bcda4e4349d06c73d87779d6265cfbfa`) | `tests/f08-advanced-search-filter.test.ts` (`STS-F08-01`–`06`) failed RED (`6` failed / `107` existing passed) before implementation; RED log recorded in `cbe6d97` |
| **3. Implementation & GREEN** | [PR #31](https://github.com/supxrpoxm/cpe334-food-ordering/pull/31) | Panuwat (`@supxrpoxm`) | 2026-12-02 · `62d32c0` | Enhanced `productRoutes.ts` (`Promise.all`, multi-category, `name`+`description` search, `/categories` route), `/products` UX & `OBS-L6-02` cleanup; `113/113` + `5/5` tests GREEN |
| **4. Substantive Peer Review** | [Review #6155439681](https://github.com/supxrpoxm/cpe334-food-ordering/pull/31#pullrequestreview-6155439681) (`APPROVED`) | Rattananan (`@helloiamyok`) | 2026-12-03 00:02:05 ICT | Verified separated backend validation (`sort`, `inStock`, price range → `VALIDATION_ERROR`), `Promise.all` parallel count+findMany optimization, `/products` search/filter/sort/pagination UX, `STS-F08-01`–`06`, and `118/118` tests + builds passing |
| **5. CI Check & Merge** | [PR #31 Merged](https://github.com/supxrpoxm/cpe334-food-ordering/pull/31) | Merged by Rattananan (`@helloiamyok`) | 2026-12-03 00:02:17 ICT · `b6bbeb08660094617ea0c8e1f5a4f436900c2702` (`b6bbeb0`) | Required `test-and-docker` CI check passed; merged into `main` |
