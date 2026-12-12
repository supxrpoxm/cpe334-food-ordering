# Feature Contract: F-11 Admin Sales Analytics Dashboard

> **Sprint:** Sprint 3 (Final Release)  
> **Requirement Mapping:** `FR-09`, `NFR-01`, `NFR-03`  
> **Primary Actor:** `ADMIN`  
> **Schema Impact:** None (read-only server-side aggregation over `orders`, `order_items`, `refund_requests`, and `products`)

---

## 1. Purpose & Domain Rules
Provide administrators with a server-aggregated sales analytics dashboard summarizing gross revenue, approved refunds, net revenue, order lifecycle counts, refund status breakdown, and top-selling menu items, with optional ISO / calendar date-range filtering.

### Business & Security Rules
- **Revenue Inclusion Rule:** `totalRevenue` and `topProducts` include ONLY orders in `PAID`, `SHIPPED`, or `COMPLETED` status. Unpaid (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`) and `CANCELLED` orders are strictly excluded from revenue and units-sold calculations.
- **Net Revenue & Refund Attribution Rule:** Computed using exact `Prisma.Decimal` arithmetic (`netRevenue = totalRevenue - refundedAmount`, where `refundedAmount` sums `RefundRequest.amount` across all `APPROVED` refund requests in range), serialized to 2 decimal places (`"0.00"`). When date filters are provided, resolved refunds (`APPROVED` and `REJECTED`) are filtered by **`reviewedAt`** (reflecting actual financial resolution date), while pending `REQUESTED` refunds are filtered by **`createdAt`**.
- **Strict ISO-8601 Date-Range Filtering:** Optional `from` and `to` query parameters accept ONLY strict `YYYY-MM-DD` (UTC inclusive day bounds `00:00:00.000Z`–`23:59:59.999Z`) or full ISO-8601 timestamps with explicit timezone (`Z` or `[+-]HH:MM`). Non-ISO JS-parseable strings (e.g., `2026/12/01`, `Dec 1 2026`), timestamps missing a timezone, invalid calendar dates (e.g., `2026-02-30`, `2026-02-30T10:00:00.000Z`), non-string array parameters, or inverted ranges (`from > to`) MUST return `400 VALIDATION_ERROR`.
- **Query Performance (`NFR-03`):** Executes independent database aggregations concurrently via `Promise.all` (`order.groupBy`, `order.aggregate`, `refundRequest.count` for `REQUESTED`, `refundRequest.groupBy` for `APPROVED`/`REJECTED`, and filtered `orderItem.findMany`), capped to Top 10 products sorted deterministically by `unitsSold DESC`, `revenue DESC`, `name ASC`.
- **Access Control (`NFR-01`):** Protected by `authenticate` and `authorize(Role.ADMIN)`. Unauthenticated/invalid/expired tokens return `401 UNAUTHORIZED`; `CUSTOMER` accounts return `403 FORBIDDEN_ROLE`.

---

## 2. UI & API Specification

### 2.1 UI Behavior (`client/app/admin/analytics/page.tsx` & `client/app/auth-header.tsx`)
- **Navigation Link:** `client/app/auth-header.tsx` renders an **Analytics** link (`/admin/analytics`) exclusively when `user.role === 'ADMIN'`.
- **Dashboard Page (`/admin/analytics`):**
  - Displays a **Date-Range Filter Form** (`From date` / `To date` `<input type="date">`, `Apply filter`, `Clear` button) backed by `GET /api/v1/admin/analytics/summary?from=...&to=...`.
  - Displays **4 KPI Summary Cards:** Gross Revenue (`PAID`/`SHIPPED`/`COMPLETED`), Approved Refunds (`refundedAmount`), Net Revenue (`totalRevenue - refundedAmount`), and Total Orders.
  - Displays **Order Status Distribution** grid across all 8 `OrderStatus` values, **Refund Overview** (`Requested`, `Approved`, `Rejected`), and **Top-Selling Menu Items** table (Top 10 by `unitsSold DESC`, `revenue DESC`).
  - Displays accessible `role="alert"` error feedback on `400 VALIDATION_ERROR` or `401`/`403` access denials.

### 2.2 API Contract (`GET /api/v1/admin/analytics/summary`)
- **Auth:** `ADMIN` (`HttpOnly` JWT cookie)
- **Query Parameters:**
  - `from` *(optional)*: `YYYY-MM-DD` or ISO-8601 timestamp
  - `to` *(optional)*: `YYYY-MM-DD` or ISO-8601 timestamp
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "range": { "from": null, "to": null },
    "totalRevenue": "253.00",
    "netRevenue": "174.00",
    "totalOrders": 5,
    "ordersByStatus": {
      "PENDING": 1,
      "CONFIRMED": 0,
      "PREPARING": 0,
      "READY": 0,
      "PAID": 1,
      "SHIPPED": 0,
      "COMPLETED": 1,
      "CANCELLED": 2
    },
    "refundSummary": {
      "requested": 1,
      "approved": 1,
      "rejected": 0,
      "refundedAmount": "79.00"
    },
    "topProducts": [
      {
        "productId": "...",
        "name": "Grilled Chicken Rice Bowl",
        "unitsSold": 2,
        "revenue": "178.00"
      }
    ]
  }
}
```
- **Error Responses:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `403 FORBIDDEN_ROLE`

---

## 3. Acceptance Criteria (AC) & System Test Scenarios (STS)

| AC ID | Acceptance Criterion | STS ID | Automated Verification (`tests/f11-admin-analytics.test.ts`) |
| :--- | :--- | :--- | :--- |
| `AC-F11-01` | Aggregates `totalRevenue`, `approved` refund totals, `netRevenue`, `ordersByStatus` across all 8 statuses, `refundSummary`, and `topProducts` while excluding `CANCELLED`/`PENDING` orders | `STS-F11-01` | Verifies exact Decimal totals, refund deduction, status counts, and Top-10 ranking over multi-status orders in PostgreSQL |
| `AC-F11-02` | Filters all summary metrics accurately by `from`/`to` date range and rejects malformed or inverted ranges with `400 VALIDATION_ERROR` | `STS-F11-02` | Verifies historical vs current date slicing, malformed strings (`not-a-date`), invalid calendar dates (`2026-02-30`), and `from > to` rejection |
| `AC-F11-03` | Enforces real backend authentication and RBAC (`401` unauth/invalid/expired token, `403 FORBIDDEN_ROLE` for `CUSTOMER`) | `STS-F11-03` | Verifies guest, wrong-secret JWT, expired JWT (`401`), and authenticated `CUSTOMER` (`403 FORBIDDEN_ROLE`) |
