# eduPay Backend — CLAUDE.md

## Project
Fee Payment Early-Warning & Recovery System — backend service.

## Repo
`github.com/Nirjla/edupay-backend` | branch: `develop` (merge to `main` only when feature-complete)

## Git Workflow
- **Always work on `develop`** — never commit directly to `main`
- `main` = stable, released code only
- Merge `develop` → `main` when a plan/milestone is fully complete and tested

## Stack
- **Runtime:** Node 24 (no nvm needed — already active)
- **Framework:** NestJS 10 (module-per-domain architecture)
- **ORM:** TypeORM 0.3 with PostgreSQL 16
- **Auth:** JWT (access + refresh rotation), Passport, bcrypt
- **Validation:** class-validator + class-transformer (global ValidationPipe)
- **Logging:** Winston (WinstonLogger implements NestJS LoggerService)
- **Queue:** BullMQ + Redis (planned — reminder engine)
- **Testing:** Jest + Supertest (E2E against real Postgres test DB)
- **Language:** TypeScript (strict mode, emitDecoratorMetadata: true)

## Architecture
```
routes → controllers → services → repositories → TypeORM → PostgreSQL
```
- Module per domain: `AuthModule`, `UserModule`, `StudentModule`, `AuditModule`
- Guards: `JwtAuthGuard`, `RolesGuard` (from `src/common/guards/`)
- Global: `ValidationPipe`, `GlobalExceptionFilter`, `WinstonLogger`
- API prefix: `/api/v1`

## Database
- Dev DB: `localhost:5432` (docker compose up -d postgres)
- Test DB: `localhost:5433` (docker compose -f docker-compose.test.yml up -d postgres-test)
- TypeORM `synchronize: true` in dev/test (auto-schema), `false` in production
- No migrations yet — synchronize handles schema for now

## User Roles
`SUPER_ADMIN` | `ACCOUNTS_STAFF` | `STUDENT`

## Entities (src/modules/*/entities/)
- `UserEntity` — users table, role enum, isActive, passwordHash
- `RefreshTokenEntity` — refresh_tokens table, tokenHash, revokedAt, replacedById (rotation)
- `StudentEntity` — students table, rollNumber, semester, scholarshipPct, status enum
- `AuditLogEntity` — audit_logs table, action, resource, resourceId, metadata(jsonb)
- `FeeStructureEntity` — fee_structures table, items(jsonb), totalAmount, unique(program,semester,academicYear)
- `InvoiceEntity` — invoices table, invoiceNumber unique (INV-YYYY-NNNNNN), status enum, FK to student+feeStructure

## Completed Features
- [x] NestJS scaffold + TypeScript + ESLint + Prettier
- [x] Docker Compose (dev + test postgres)
- [x] TypeORM entities (User, RefreshToken, Student, AuditLog)
- [x] Winston logger service
- [x] JWT + throttler config
- [x] Common layer (GlobalExceptionFilter, JwtAuthGuard, RolesGuard, decorators, PaginationDto)
- [x] Auth module (register, login, refresh token rotation, logout)
- [x] User module (list, create, /me — RBAC protected)
- [x] Student module (CRUD, RBAC, audit trail)
- [x] Audit module (GET /audit-logs, SUPER_ADMIN only, pagination + resource filter)
- [x] Dockerfile (multi-stage, node:24-alpine)
- [x] GitHub Actions CI (.github/workflows/ci.yml)
- [x] README + API quickstart table
- [x] Billing module (FeeStructure CRUD with uniqueness + total auto-compute)
- [x] Invoice module (create with scholarship calc, bulk, list, update, cancel, lazy OVERDUE, /me)

## Response Envelope
```json
// success
{ "data": <payload>, "meta"?: { "total": N, "page": N, "limit": N } }
// error
{ "error": { "code": string, "message": string, "details"?: any, "path": string, "timestamp": string } }
```

## Key Conventions
- Commits: Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `refactor:`)
- Git user: `shakyanirjala6@gmail.com` / `Nirjla`
- No `uuid` package — use `crypto.randomUUID()` (uuid v14 is ESM-only, breaks ts-jest)
- No external algorithm libraries for core business logic
- Test DB must be running for E2E tests: `sudo docker compose -f docker-compose.test.yml up -d postgres-test`

## Dev Commands
```bash
npm run start:dev      # dev server (port 4000)
npm run build          # compile TypeScript
npm run lint           # ESLint
NODE_ENV=test npx jest --config jest-e2e.config.ts --forceExit  # E2E tests
```

## Upcoming Features (other plans)
- Billing & invoicing (`edupay-docs` → `2026-05-07-billing-invoicing.md`)
- Payment gateway: Khalti + eSewa
- BullMQ reminder engine + escalation algorithm
- Python ML service (separate repo `edupay-ml`)
- Frontend (`edupay-frontend`)
