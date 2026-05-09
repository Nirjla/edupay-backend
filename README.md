# eduPay Backend

Fee Payment Early-Warning & Recovery System — backend API service.

## Architecture

```
HTTP Request
    → Controller (RBAC guards)
    → Service (business logic)
    → TypeORM Repository
    → PostgreSQL 16
```

Modules: `AuthModule` · `UserModule` · `StudentModule` · `AuditModule`

## Tech Stack

| Layer | Choice |
|-------|--------|
| Runtime | Node 24 |
| Framework | NestJS 10 |
| ORM | TypeORM 0.3 |
| Database | PostgreSQL 16 |
| Auth | JWT (access + refresh rotation) |
| Logging | Winston |
| Queue | BullMQ + Redis (planned) |

## Setup

### Prerequisites

- Node 24
- PostgreSQL 16 running locally (or Docker)

### Install

```bash
npm install
cp .env.example .env   # edit DB credentials + JWT secrets
```

### Database

```bash
# Start dev DB
docker compose up -d postgres

# Start test DB (for E2E tests)
docker compose -f docker-compose.test.yml up -d postgres-test
```

Or use local postgres — create `edupay` (dev) and `edupay_test` (test) databases manually.

### Dev server

```bash
npm run start:dev   # http://localhost:4000/api/v1
```

### E2E tests

```bash
NODE_ENV=test npx jest --config jest-e2e.config.ts --forceExit
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | HTTP port | `4000` |
| `DB_HOST` | Postgres host | `localhost` |
| `DB_PORT` | Postgres port | `5432` |
| `DB_USERNAME` | Postgres user | `postgres` |
| `DB_PASSWORD` | Postgres password | `password` |
| `DB_NAME` | Database name | `edupay` |
| `JWT_ACCESS_SECRET` | Access token secret | — |
| `JWT_REFRESH_SECRET` | Refresh token secret | — |
| `JWT_ACCESS_TTL` | Access token TTL (seconds) | `900` |
| `JWT_REFRESH_TTL` | Refresh token TTL (seconds) | `2592000` |
| `LOG_LEVEL` | Winston log level | `info` |
| `THROTTLE_TTL` | Rate limit window (seconds) | `60` |
| `THROTTLE_LIMIT` | Max requests per window | `120` |

## API Quickstart

All endpoints prefixed: `/api/v1`

Response envelope:
```json
{ "data": <payload> }
{ "data": <items>, "meta": { "total": N, "page": N, "limit": N } }
{ "error": { "code": "...", "message": "...", "path": "...", "timestamp": "..." } }
```

### Auth

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/auth/register` | None | Register new user |
| `POST` | `/auth/login` | None | Login → access + refresh tokens |
| `POST` | `/auth/refresh` | Refresh token (cookie) | Rotate refresh token |
| `POST` | `/auth/logout` | JWT | Revoke refresh token |

### Users

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/users/me` | JWT (any role) | Current user profile |
| `GET` | `/users` | SUPER_ADMIN | List all users |
| `POST` | `/users` | SUPER_ADMIN | Create user |

### Students

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/students` | SUPER_ADMIN, ACCOUNTS_STAFF | Create student + user account |
| `GET` | `/students` | SUPER_ADMIN, ACCOUNTS_STAFF | List students (filter: department, status) |
| `GET` | `/students/:id` | SUPER_ADMIN, ACCOUNTS_STAFF | Get student by ID |
| `PATCH` | `/students/:id` | SUPER_ADMIN, ACCOUNTS_STAFF | Update student |

### Audit Logs

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/audit-logs` | SUPER_ADMIN | List audit logs (filter: resource; paginate: page, limit) |

### Fee Structures

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/fee-structures` | SUPER_ADMIN | Create fee structure (program+semester+academicYear unique) |
| `GET` | `/fee-structures` | SUPER_ADMIN, ACCOUNTS_STAFF | List/filter fee structures |
| `GET` | `/fee-structures/:id` | SUPER_ADMIN, ACCOUNTS_STAFF | Get fee structure |
| `PATCH` | `/fee-structures/:id` | SUPER_ADMIN | Update fee structure (recomputes total) |

### Invoices

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/invoices` | SUPER_ADMIN, ACCOUNTS_STAFF | Create single invoice (applies scholarship) |
| `POST` | `/invoices/bulk` | SUPER_ADMIN, ACCOUNTS_STAFF | Bulk create for program+semester cohort |
| `GET` | `/invoices` | SUPER_ADMIN, ACCOUNTS_STAFF | List/filter (studentId, status, dueBefore, dueAfter) |
| `GET` | `/invoices/me` | STUDENT | Current student's own invoices |
| `GET` | `/invoices/:id` | SUPER_ADMIN, ACCOUNTS_STAFF | Get invoice |
| `PATCH` | `/invoices/:id` | SUPER_ADMIN, ACCOUNTS_STAFF | Update dueDate/notes (rejects PAID/CANCELLED) |
| `DELETE` | `/invoices/:id` | SUPER_ADMIN | Cancel invoice |

### Payments

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/payments/khalti/initiate` | SUPER_ADMIN, ACCOUNTS_STAFF, STUDENT | Initiate Khalti payment → returns paymentUrl + pidx |
| `POST` | `/payments/khalti/verify` | SUPER_ADMIN, ACCOUNTS_STAFF, STUDENT | Verify payment by pidx → updates invoice to PAID |
| `GET` | `/payments` | SUPER_ADMIN, ACCOUNTS_STAFF | List payments (filter: invoiceId, status; paginated) |

## Docker (production)

```bash
docker build -t edupay-backend .
docker run -p 4000:4000 --env-file .env edupay-backend
```

### Tenants

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/tenants` | PLATFORM_ADMIN | Create tenant |
| `GET` | `/tenants` | PLATFORM_ADMIN | List tenants |
| `GET` | `/tenants/:id` | PLATFORM_ADMIN | Get tenant |
| `PATCH` | `/tenants/:id` | PLATFORM_ADMIN | Update tenant + settings |
| `POST` | `/auth/platform-login` | None | Login as PLATFORM_ADMIN |

## User Roles

| Role | Scope | Access |
|------|-------|--------|
| `PLATFORM_ADMIN` | Global (tenantId = null) | Manage tenants; login via `/auth/platform-login` |
| `SUPER_ADMIN` | Tenant-scoped | Full access within tenant including audit logs |
| `ACCOUNTS_STAFF` | Tenant-scoped | Students + users (no audit logs) |
| `STUDENT` | Tenant-scoped | Own profile + own invoices via `/invoices/me` |

## Multi-Tenancy

Every domain entity (User, Student, FeeStructure, Invoice, AuditLog, RefreshToken) carries a `tenantId` FK to the `tenants` table. Tenant resolution:

1. `POST /auth/login` and `/auth/register` require `tenantCode` in the body.
2. JWT access token embeds `tenantId`.
3. Service layer enforces `where: { tenantId }` on every query.
4. Cross-tenant access returns 404 (never reveals existence).

`PLATFORM_ADMIN` (`tenantId = null`) manages tenants via `/auth/platform-login` and `/tenants` endpoints.

Per-tenant configuration lives in `tenants.settings` (jsonb): invoice prefix, currency, gateway credentials, branding.

Invoice numbers format: `INV-{CODE}-{YEAR}-{NNNNNN}` (e.g. `INV-KCC-2026-000001`).

## Payment Gateway (Khalti)

Khalti v2 hosted checkout. Per-tenant credentials stored in `tenants.settings.paymentGateways.khalti`:

```json
{
  "paymentGateways": {
    "khalti": {
      "secretKey": "live_secret_key_...",
      "mode": "live"
    }
  }
}
```

Flow:
1. `POST /payments/khalti/initiate` — validates invoice (PENDING/OVERDUE), calls Khalti, returns `paymentUrl`.
2. User pays on Khalti hosted page.
3. `POST /payments/khalti/verify` — calls Khalti lookup by `pidx`, marks Invoice PAID on success.
