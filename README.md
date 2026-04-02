# Finance Dashboard Backend

A RESTful backend API for a finance dashboard system featuring JWT authentication, role-based access control, financial records management with soft deletes, and aggregated dashboard analytics.

## Tech Stack

| Component        | Technology                        |
|------------------|-----------------------------------|
| Runtime          | Node.js                           |
| Framework        | Express.js v5                     |
| Database         | SQLite via better-sqlite3         |
| Authentication   | JWT (jsonwebtoken)                |
| Password Hashing | bcryptjs (10 salt rounds)         |
| Input Validation | Zod v4                            |
| Rate Limiting    | express-rate-limit                |
| ID Generation    | Node.js crypto.randomUUID         |
| Testing          | Jest + Supertest                  |
| Dev Server       | Nodemon                           |

## Project Structure

```
finance-backend/
├── package.json
├── README.md
├── data/
│   └── finance.db               # SQLite database file (auto-created)
├── src/
│   ├── index.js                 # Express app setup, rate limiter, route mounting, 404 & error handlers
│   ├── models/
│   │   └── db.js                # SQLite connection (WAL mode, foreign keys), schema creation
│   ├── middleware/
│   │   ├── auth.js              # JWT authenticate() + role-hierarchy authorize(minRole)
│   │   └── errorHandler.js      # Centralized error handler (Zod → 400, SQLite constraint → 409, else → 500)
│   ├── routes/
│   │   ├── auth.js              # POST /auth/register, POST /auth/login
│   │   ├── users.js             # GET/POST/PATCH/DELETE /users (Admin only)
│   │   ├── records.js           # GET/POST/PATCH/DELETE /records (role-gated)
│   │   └── dashboard.js         # GET /dashboard/summary|categories|trends|recent
│   └── utils/
│       └── seed.js              # Seeds 3 users + 60 random financial records
└── tests/
    └── api.test.js              # 14 integration tests
```

## Setup & Installation

```bash
# Navigate into the project
cd finance-backend

# Install dependencies
npm install

# Seed the database with sample data
npm run seed

# Start the server (port 3000)
npm start

# Or start in development mode with hot-reload
npm run dev

# Run tests
npm test
```

## Available Scripts

| Command         | Description                                    |
|-----------------|------------------------------------------------|
| `npm start`     | Start Production Server (`node src/index.js`)  |
| `npm run dev`   | Start Development Server with Nodemon          |
| `npm run seed`  | Clear DB + insert 3 users and 60 sample records|
| `npm test`      | Run all integration tests (in-memory SQLite)   |

## Database Schema

### `users` table

| Column      | Type     | Constraints                    |
|-------------|----------|--------------------------------|
| id          | TEXT     | PRIMARY KEY                    |
| name        | TEXT     | NOT NULL                       |
| email       | TEXT     | UNIQUE, NOT NULL               |
| password    | TEXT     | NOT NULL (bcrypt hash)         |
| role        | TEXT     | NOT NULL, DEFAULT 'viewer'     |
| status      | TEXT     | NOT NULL, DEFAULT 'active'     |
| created_at  | DATETIME | DEFAULT CURRENT_TIMESTAMP      |

### `financial_records` table

| Column      | Type     | Constraints                              |
|-------------|----------|------------------------------------------|
| id          | TEXT     | PRIMARY KEY                              |
| user_id     | TEXT     | NOT NULL, FK → users(id) ON DELETE CASCADE|
| amount      | REAL     | NOT NULL                                 |
| type        | TEXT     | NOT NULL ('income' or 'expense')         |
| category    | TEXT     | NOT NULL                                 |
| date        | TEXT     | NOT NULL (YYYY-MM-DD)                    |
| notes       | TEXT     | nullable                                 |
| created_at  | DATETIME | DEFAULT CURRENT_TIMESTAMP                |
| deleted_at  | DATETIME | nullable (used for soft deletes)         |

## Seeded Test Users

After running `npm run seed`:

| Email                  | Password      | Role    |
|------------------------|---------------|---------|
| admin@example.com      | password123   | admin   |
| analyst@example.com    | password123   | analyst |
| viewer@example.com     | password123   | viewer  |

## Role-Based Access Control (RBAC)

Roles follow a strict hierarchy enforced via numeric comparison: **viewer (1) < analyst (2) < admin (3)**

| Action                                | Viewer | Analyst | Admin |
|---------------------------------------|--------|---------|-------|
| Login / Register                      | ✅     | ✅      | ✅    |
| View records (`GET /records`)         | ✅     | ✅      | ✅    |
| View single record (`GET /records/:id`) | ✅   | ✅      | ✅    |
| View dashboard summary                | ✅     | ✅      | ✅    |
| View category breakdown               | ✅     | ✅      | ✅    |
| View recent activity                  | ✅     | ✅      | ✅    |
| View trends (monthly/weekly)          | ❌     | ✅      | ✅    |
| Create records (`POST /records`)      | ❌     | ✅      | ✅    |
| Edit own records (`PATCH /records/:id`) | ❌   | ✅      | ✅    |
| Delete own records (`DELETE /records/:id`) | ❌ | ✅      | ✅    |
| Edit any record                       | ❌     | ❌      | ✅    |
| Delete any record                     | ❌     | ❌      | ✅    |
| List all users (`GET /users`)         | ❌     | ❌      | ✅    |
| Create users (`POST /users`)          | ❌     | ❌      | ✅    |
| Update users (`PATCH /users/:id`)     | ❌     | ❌      | ✅    |
| Delete users (`DELETE /users/:id`)    | ❌     | ❌      | ✅    |
| View own profile (`GET /users/:id`)   | ✅     | ✅      | ✅    |

## API Reference

All authenticated endpoints require the header:
```
Authorization: Bearer <token>
```

---

### Auth Endpoints

#### `POST /auth/register`

Create a new user account and receive a JWT token.

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123",
  "role": "viewer"
}
```

| Field    | Type   | Rules                                      |
|----------|--------|--------------------------------------------|
| name     | string | Required, min 1 character                  |
| email    | string | Required, valid email format               |
| password | string | Required, min 6 characters                 |
| role     | string | Optional, one of: viewer, analyst, admin. Defaults to viewer |

**Response (201):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "a1b2c3d4-...",
    "name": "John Doe",
    "email": "john@example.com",
    "role": "viewer"
  }
}
```

#### `POST /auth/login`

Authenticate an existing user.

**Request Body:**
```json
{
  "email": "admin@example.com",
  "password": "password123"
}
```

**Response (200):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "a1b2c3d4-...",
    "name": "Admin User",
    "email": "admin@example.com",
    "role": "admin"
  }
}
```

Rejects inactive accounts and incorrect credentials with `401`.

---

### User Management Endpoints (Admin Only)

All user routes require authentication. Most require admin role.

#### `GET /users`

List all users with optional filters and pagination. **Admin only.**

| Query Param | Type   | Description                    |
|-------------|--------|--------------------------------|
| role        | string | Filter by role                 |
| status      | string | Filter by status               |
| page        | number | Page number (default: 1)       |
| limit       | number | Results per page (default: 10) |

**Response (200):**
```json
{
  "users": [
    {
      "id": "...",
      "name": "Admin User",
      "email": "admin@example.com",
      "role": "admin",
      "status": "active",
      "created_at": "2024-03-15 10:30:00"
    }
  ]
}
```

#### `GET /users/:id`

Get a single user. Admin can view any user; non-admins can only view their own profile (returns `403` otherwise).

#### `POST /users`

Admin directly creates a new user. **Admin only.**

**Request Body:**
```json
{
  "name": "New User",
  "email": "new@example.com",
  "password": "password123",
  "role": "analyst"
}
```

#### `PATCH /users/:id`

Update a user's name, role, or status. **Admin only.**

**Request Body (all fields optional):**
```json
{
  "name": "Updated Name",
  "role": "admin",
  "status": "inactive"
}
```

#### `DELETE /users/:id`

Hard-delete a user. **Admin only.** Cannot delete own account (returns `400`).

**Response:** `204 No Content`

---

### Financial Records Endpoints

All record routes require authentication.

#### `GET /records`

List financial records with optional filters, search, and pagination. Available to all authenticated roles.

| Query Param | Type   | Description                          |
|-------------|--------|--------------------------------------|
| type        | string | Filter by `income` or `expense`      |
| category    | string | Filter by category name              |
| start_date  | string | Filter records on or after (YYYY-MM-DD) |
| end_date    | string | Filter records on or before (YYYY-MM-DD)|
| search      | string | Search within notes field (LIKE match)  |
| page        | number | Page number (default: 1)             |
| limit       | number | Results per page (default: 10)       |

Soft-deleted records (those with a `deleted_at` value) are excluded from results.

#### `GET /records/:id`

Get a single record by ID. Returns `404` if not found or soft-deleted.

#### `POST /records` — Analyst or Admin

Create a new financial record.

**Request Body:**
```json
{
  "amount": 1500.00,
  "type": "income",
  "category": "Salary",
  "date": "2024-03-15",
  "notes": "March salary"
}
```

| Field    | Type   | Rules                                 |
|----------|--------|---------------------------------------|
| amount   | number | Required, must be positive            |
| type     | string | Required, must be `income` or `expense` |
| category | string | Required, min 1 character             |
| date     | string | Required, must match `YYYY-MM-DD`     |
| notes    | string | Optional                              |

The `user_id` is automatically set from the authenticated user's JWT.

#### `PATCH /records/:id` — Analyst or Admin

Update a record. Analysts can only edit records they created; admins can edit any record. Returns `403` if an analyst tries to edit another user's record.

**Request Body (all fields optional):**
```json
{
  "amount": 2000.00,
  "category": "Bonus"
}
```

#### `DELETE /records/:id` — Analyst or Admin

Soft-delete a record by setting `deleted_at = CURRENT_TIMESTAMP`. Same ownership rule as edit: analysts can only delete their own records, admins can delete any.

**Response:** `204 No Content`

---

### Dashboard Endpoints

All dashboard routes require authentication.

#### `GET /dashboard/summary`

Returns aggregated financial totals. Available to all authenticated roles.

| Query Param | Type   | Description                              |
|-------------|--------|------------------------------------------|
| start_date  | string | Optional, filter from date (YYYY-MM-DD)  |
| end_date    | string | Optional, filter to date (YYYY-MM-DD)    |

**Response (200):**
```json
{
  "total_income": 25000.00,
  "total_expenses": 18000.00,
  "net_balance": 7000.00,
  "record_count": 60
}
```

#### `GET /dashboard/categories`

Returns category-wise totals grouped by type. Available to all authenticated roles.

| Query Param | Type   | Description                          |
|-------------|--------|--------------------------------------|
| type        | string | Optional, filter by `income` or `expense` |
| start_date  | string | Optional (YYYY-MM-DD)                |
| end_date    | string | Optional (YYYY-MM-DD)                |

**Response (200):**
```json
{
  "categories": [
    { "type": "income", "category": "Salary", "total": 15000.00 },
    { "type": "expense", "category": "Rent", "total": 6000.00 }
  ]
}
```

#### `GET /dashboard/trends` — Analyst or Admin

Returns income and expense aggregated by time period. **Blocked for viewers (returns 403).**

| Query Param | Type   | Description                                   |
|-------------|--------|-----------------------------------------------|
| period      | string | `monthly` (default) or `weekly`               |

Uses SQLite `strftime('%Y-%m')` for monthly and `strftime('%Y-%W')` for weekly grouping.

**Response (200):**
```json
{
  "trends": [
    { "period": "2024-01", "income": 5000.00, "expense": 3200.00 },
    { "period": "2024-02", "income": 4800.00, "expense": 2900.00 }
  ]
}
```

#### `GET /dashboard/recent`

Returns the most recent financial records. Available to all authenticated roles.

| Query Param | Type   | Description                        |
|-------------|--------|------------------------------------|
| limit       | number | Number of records (default 10, max 50) |

Records are sorted by `date DESC, created_at DESC`. Soft-deleted records are excluded.

---

## Error Handling

All errors return consistent JSON responses. The centralized error handler in `src/middleware/errorHandler.js` processes:

| Error Type                  | HTTP Status | Response Format                                                |
|-----------------------------|-------------|----------------------------------------------------------------|
| Zod validation failure      | 400         | `{ "error": "Validation failed", "details": [{ "field": "...", "message": "..." }] }` |
| Missing or invalid JWT      | 401         | `{ "error": "Unauthorized: missing or invalid token" }`       |
| Expired JWT                 | 401         | `{ "error": "Unauthorized: token is invalid or expired" }`    |
| Invalid credentials         | 401         | `{ "error": "Unauthorized: invalid credentials or inactive account" }` |
| Insufficient role           | 403         | `{ "error": "Forbidden: insufficient permissions" }`          |
| Ownership violation         | 403         | `{ "error": "Forbidden: can only edit own records" }`         |
| Resource not found          | 404         | `{ "error": "Not found" }`                                    |
| Unknown route               | 404         | `{ "error": "Not Found" }`                                    |
| SQLite UNIQUE constraint    | 409         | `{ "error": "Conflict: data constraint violation", "details": "..." }` |
| Unhandled server error      | 500         | `{ "error": "Internal Server Error" }`                        |

## Optional Enhancements Implemented

| Enhancement                          | Status | Implementation Details                                           |
|--------------------------------------|--------|------------------------------------------------------------------|
| Authentication using tokens          | ✅     | JWT tokens via `jsonwebtoken`, issued on register/login, 24h expiry |
| Pagination for record listing        | ✅     | `page` and `limit` query params on `GET /records` and `GET /users` |
| Search support                       | ✅     | `search` query param on `GET /records` — SQL `LIKE` on notes field |
| Soft delete functionality            | ✅     | `DELETE /records/:id` sets `deleted_at` timestamp; all queries filter `WHERE deleted_at IS NULL` |
| Rate limiting                        | ✅     | `express-rate-limit` — 100 requests per 15 minutes per IP       |
| Integration tests                    | ✅     | 14 test cases via Jest + Supertest covering auth, RBAC, CRUD, dashboard |
| API documentation                    | ✅     | This README                                                      |

## Testing

14 integration tests covering all major features:

```
Auth Endpoints
  ✓ should reject duplicate email (409)
  ✓ should reject weak password (400)

Records Endpoints
  ✓ viewer cannot create a record (403)
  ✓ analyst can create a record (201)
  ✓ viewer can read records (200)
  ✓ unauthenticated request blocked (401)
  ✓ validates amount must be positive (400)
  ✓ soft deletes record and hides from GET (204 → 404)

Dashboard Endpoints
  ✓ summary returns correct fields
  ✓ trends blocked for viewer (403)
  ✓ recent respects the limit parameter

Users Endpoints
  ✓ viewer cannot list users (403)
  ✓ admin can list users (200)
  ✓ admin can update user roles (200)
```

Tests use an in-memory SQLite database (`NODE_ENV=test` → `:memory:`) for fast, isolated execution.

## Design Decisions & Assumptions

1. **SQLite** was chosen for zero-configuration persistence. The database file (`data/finance.db`) is auto-created on first run. WAL mode is enabled for better read concurrency.
2. **In-memory SQLite** is used during tests (`NODE_ENV=test`) so tests run fast and don't affect the production database.
3. **Soft deletes** on financial records preserve audit history. The `deleted_at` column is set instead of removing rows. All read queries filter with `WHERE deleted_at IS NULL`.
4. **Hard deletes** on users (via `DELETE /users/:id`) cascade to their financial records via the foreign key constraint `ON DELETE CASCADE`.
5. **Users cannot delete their own account** — the `DELETE /users/:id` endpoint returns `400` if `req.user.id === req.params.id`.
6. **crypto.randomUUID** (Node.js built-in) is used for ID generation instead of the `uuid` package to avoid ESM/CJS compatibility issues with Jest.
7. **Rate limiting** at 100 requests per 15-minute window per IP is applied globally.
8. **JWT tokens** expire after 24 hours. The secret defaults to an environment variable `JWT_SECRET` or falls back to a hardcoded value for development.
9. **Password validation** requires a minimum of 6 characters. Passwords are hashed with bcrypt using 10 salt rounds.
10. **Record ownership** is enforced on edit and delete: analysts can only modify their own records, while admins can modify any record.
