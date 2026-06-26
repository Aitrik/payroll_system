# Kompkon Payroll System

A multi-tenant SaaS payroll portal for Indian companies. Built as a modular monolith with company-level tenant isolation using PostgreSQL Row-Level Security (RLS).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vite + React 19 + TypeScript + Refine + Tailwind CSS v4 + shadcn/ui |
| Backend | Node.js + Express 5 + TypeScript (ESM) |
| Database | PostgreSQL 16 (via Prisma ORM) |
| Cache / Queue | Redis 7 (BullMQ — Phase 2+) |
| Auth | Cookie-based JWT (httpOnly) + Argon2id + TOTP MFA + Google OAuth |
| Encryption | AES-256-GCM (node:crypto) for PII fields (Aadhaar, bank account, MFA secret) |
| Money | All currency stored as BIGINT paise — never floats |
| Infra (dev) | Docker Compose (Postgres + Redis) |
| Monorepo | npm workspaces (`apps/*`, `packages/*`) |

---

## Architecture Overview

```
Browser (React + Refine)
        │  HTTP + httpOnly cookies
        ▼
Express API  (:4000)
   ├── Auth Middleware  (JWT verify → sets companyId + userId in AsyncLocalStorage)
   ├── Tenant Middleware  (SET app.current_company_id → RLS kicks in)
   ├── Route Modules  (auth, users, employees, …)
   └── Prisma Client
              │
              ▼
       PostgreSQL (:5432)
        ├── Row-Level Security  (every table isolated by company_id)
        └── RLS bypass  (login/register only — via app.bypass_rls session var)

Redis (:6379)  ← BullMQ background jobs (Phase 2+)
```

### Multi-Tenancy Model
- Every table has a `company_id` column
- Postgres RLS policies enforce isolation at the database level — a query from Company A can never touch Company B's rows
- The backend sets `app.current_company_id` as a Postgres session variable before every query
- Auth bootstrap (login/register) uses `app.bypass_rls = true` to look up users before a tenant context exists

### Auth Flow
```
POST /auth/register  →  creates Company + admin User  →  returns 201 (no auto-login)
POST /auth/login     →  verifies password (Argon2id) + optional TOTP
                     →  sets payroll_access (15m) + payroll_refresh (7d) httpOnly cookies
GET  /auth/me        →  reads JWT from cookie → returns user profile
POST /auth/refresh   →  rotates refresh token → issues new access token
POST /auth/logout    →  revokes refresh token + clears cookies
GET  /auth/google    →  redirects to Google OAuth
GET  /auth/google/callback  →  exchanges code → finds user by email → sets cookies
```

### Role-Based Access
| Role | Access |
|---|---|
| `company_admin` | Full access — all modules, settings, user management |
| `hr` | Employees, Attendance, Payroll, Reports |
| `employee` | Dashboard, own Attendance (future: own payslips) |

---

## Folder Structure

```
payroll_system/
├── apps/
│   ├── backend/                        # Express API
│   │   ├── prisma/
│   │   │   ├── schema.prisma           # All models + enums
│   │   │   ├── seed.ts                 # DB seed script
│   │   │   └── migrations/             # SQL migration history
│   │   └── src/
│   │       ├── index.ts                # Entry point — loads env, starts server
│   │       ├── app.ts                  # Express app factory — wires middleware + routes
│   │       ├── config/
│   │       │   └── env.ts              # Zod-validated environment config
│   │       ├── auth/
│   │       │   ├── auth.controller.ts  # Request handlers
│   │       │   ├── auth.service.ts     # Business logic (register, login, MFA, tokens)
│   │       │   ├── auth.repository.ts  # DB queries for auth
│   │       │   ├── auth.routes.ts      # Public + protected auth routes
│   │       │   └── google.oauth.ts     # Google OAuth2 redirect + callback
│   │       ├── users/
│   │       │   ├── users.controller.ts
│   │       │   ├── users.repository.ts # list + create portal users
│   │       │   └── users.routes.ts
│   │       ├── employees/
│   │       │   ├── employees.controller.ts
│   │       │   ├── employees.repository.ts  # Employee master CRUD
│   │       │   └── employees.routes.ts
│   │       └── common/
│   │           ├── auth/
│   │           │   ├── cookies.ts      # setAuthCookies / clearAuthCookies
│   │           │   └── jwt.ts          # sign + verify access/refresh tokens
│   │           ├── audit/
│   │           │   └── audit.service.ts # Write to audit_log table
│   │           ├── context/
│   │           │   └── request-context.ts  # AsyncLocalStorage for per-request context
│   │           ├── crypto/
│   │           │   ├── field-crypto.ts  # AES-256-GCM encrypt/decrypt for PII
│   │           │   └── password.ts      # Argon2id hash + verify
│   │           ├── database/
│   │           │   └── prisma.ts        # PrismaClient factory + withTenant + withBypassRls
│   │           ├── errors/
│   │           │   └── app-error.ts     # Typed error classes (Unauthorized, NotFound, etc.)
│   │           ├── middleware/
│   │           │   ├── auth.middleware.ts       # JWT cookie → sets ctx.userId/companyId
│   │           │   ├── tenant.middleware.ts     # Sets Postgres RLS session variable
│   │           │   ├── rbac.middleware.ts       # Role-based access guard
│   │           │   ├── error.middleware.ts      # Global error handler → JSON responses
│   │           │   └── request-context.middleware.ts  # Initialises AsyncLocalStorage
│   │           └── routes/
│   │               └── health.routes.ts  # GET /health
│   │
│   └── frontend/                        # Vite + React + Refine
│       ├── public/
│       │   └── images/
│       │       ├── logo.png
│       │       └── favicon.png
│       └── src/
│           ├── App.tsx                  # Refine app — routes, resources, auth guard
│           ├── providers/
│           │   ├── auth.ts              # Refine authProvider (login, logout, check, register)
│           │   ├── data.ts              # Refine dataProvider (fetch + credentials:include)
│           │   └── constants.ts         # API_URL
│           ├── pages/
│           │   ├── dashboard/
│           │   ├── users/
│           │   ├── employee/
│           │   ├── attendance/
│           │   ├── payroll/
│           │   ├── payroll-calendar/
│           │   ├── report-analytics/
│           │   └── settings-configuration/
│           ├── components/
│           │   ├── ui/                  # shadcn/ui primitives (Button, Card, Input, …)
│           │   └── refine-ui/
│           │       ├── form/            # sign-in, sign-up, add-user, add-employee forms
│           │       ├── layout/          # Header, Sidebar, Layout, UserAvatar
│           │       ├── data-table/      # DataTable, filters, pagination, sorters
│           │       ├── notification/    # Toast provider
│           │       ├── theme/           # Dark/light toggle
│           │       ├── buttons/         # Refine action buttons
│           │       └── views/           # List, Create, Edit, Show wrappers
│           ├── types/
│           │   └── user.ts
│           └── hooks/
│               └── use-mobile.ts
│
└── packages/
    └── shared/                          # Shared TypeScript library
        └── src/
            ├── index.ts                 # Re-exports everything
            ├── money/
            │   └── index.ts            # rupeesToPaise, paiseToRupees, formatINR, addPaise
            └── schemas/
                └── auth.ts             # Zod schemas: registerRequestSchema, loginRequestSchema
```

---

## Prerequisites

- Node.js 20+
- Docker Desktop (for Postgres + Redis)
- npm 10+

---

## Initial Setup (First Time Only)

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd payroll_system
npm install
```

### 2. Start Docker services (Postgres + Redis)

```bash
docker compose -f docker/docker-compose.yml up -d
```

Verify containers are running:

```bash
docker ps
# Should show: payroll-postgres (:5432) and payroll-redis (:6379)
```

### 3. Configure environment

```bash
# Copy root env (used by Prisma CLI)
copy .env.example .env

# Copy backend env
copy .env apps\backend\.env
```

Then open `apps/backend/.env` and fill in:

```env
# Required — already set for local Docker
DATABASE_URL="postgresql://payroll:payroll_dev@localhost:5432/payroll?schema=public"
REDIS_URL="redis://localhost:6379"

# Generate strong secrets (run once):
# node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
JWT_ACCESS_SECRET="<64-byte hex>"
JWT_REFRESH_SECRET="<64-byte hex>"

# Generate 32-byte base64 key for field encryption:
# node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
FIELD_ENCRYPTION_KEY="<32-byte base64>"

# Google OAuth (optional — leave blank to disable)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GOOGLE_CALLBACK_URL="http://localhost:4000/auth/google/callback"
FRONTEND_URL="http://localhost:5173"

CORS_ORIGIN="http://localhost:5173"
```

### 4. Run database migrations

```bash
npx prisma migrate deploy --schema apps/backend/prisma/schema.prisma
```

### 5. Build the shared package

The backend imports from `@payroll/shared` — this must be built before starting the backend.

```bash
cd packages/shared
npm install
npm run build
cd ../..
```

---

## Running in Development

Open **two terminals** — one for the backend, one for the frontend.

### Terminal 1 — Backend

```bash
# From repo root
npm run dev:api
```

API runs at **http://localhost:4000**

> **Windows note:** Prisma Studio and the backend cannot run at the same time — they both lock the Prisma engine DLL. Stop the backend before opening Studio.

### Terminal 2 — Frontend

```bash
cd frontend
npm run dev
```

Frontend runs at **http://localhost:5173**

---

## Useful Commands

### Database

```bash
# Run migrations (apply new schema changes)
npx prisma migrate dev --schema apps/backend/prisma/schema.prisma

# Open Prisma Studio (stop backend first on Windows)
npm run db:studio -w @payroll/backend

# Regenerate Prisma Client after schema changes
npx prisma generate --schema apps/backend/prisma/schema.prisma

# Seed the database
npm run db:seed -w @payroll/backend
```

### Shared Package

```bash
# Rebuild after any changes to packages/shared/src/
cd packages/shared && npm run build
```

### Docker

```bash
# Start services
docker compose -f docker/docker-compose.yml up -d

# Stop services
docker compose -f docker/docker-compose.yml down

# View logs
docker logs payroll-postgres
docker logs payroll-redis
```

---

## API Endpoints

### Auth (`/auth`)
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | Public | Register company + admin user |
| POST | `/auth/login` | Public | Login with email + password |
| POST | `/auth/logout` | Public | Clear session cookies |
| POST | `/auth/refresh` | Public | Rotate refresh token |
| GET | `/auth/me` | Protected | Get current user profile |
| GET | `/auth/google` | Public | Start Google OAuth flow |
| GET | `/auth/google/callback` | Public | Google OAuth callback |
| POST | `/auth/mfa/enroll` | Protected | Begin TOTP MFA setup |
| POST | `/auth/mfa/verify` | Protected | Confirm TOTP enrollment |

### Users (`/users`)
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/users` | Protected | List portal users (paginated) |
| POST | `/users` | Protected | Create portal user |

### Employees (`/employees`)
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/employees` | Protected | List employee master records |
| POST | `/employees` | Protected | Create employee + portal user account |
| GET | `/employees/:id` | Protected | Get single employee |
| PATCH | `/employees/:id` | Protected | Update employee |

### Health
| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness check |

---

## Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a project → APIs & Services → OAuth consent screen → External
3. APIs & Services → Credentials → Create OAuth 2.0 Client ID
   - Application type: **Web application**
   - Authorised JavaScript origins: `http://localhost:5173`
   - Authorised redirect URIs: `http://localhost:4000/auth/google/callback`
4. Copy the **Client ID** and **Client Secret** into `apps/backend/.env`

---

## Key Design Decisions

- **Money as paise** — all salary/payment values are stored as `BIGINT` paise (1 INR = 100 paise). The frontend sends rupees; the backend multiplies by 100 before storing and divides by 100 before returning.
- **RLS over application-level filtering** — PostgreSQL enforces tenant isolation at the DB level, so even a bug in the application layer cannot leak cross-tenant data.
- **AsyncLocalStorage for request context** — `companyId` and `userId` are set once by middleware and readable anywhere in the call stack without passing them as parameters.
- **Shared package** — Zod schemas defined in `@payroll/shared` are used by both the backend (validation) and can be imported by the frontend (type safety). Always rebuild after changes.
- **httpOnly cookies** — tokens are never accessible to JavaScript, preventing XSS token theft.

---

## Delivery Roadmap

| Phase | Scope | Status |
|---|---|---|
| 0 | Foundations — auth, tenant isolation, employee master, portal users | In Progress |
| 1 | Company profile, employee CRUD, department/designation management | Planned |
| 2 | Salary structure, payroll run, payslip generation | Planned |
| 3 | Attendance & leave management | Planned |
| 4 | TDS / income tax computation | Planned |
| 5 | PF / ESI / PT compliance | Planned |
| 6 | Reports, analytics, audit trail UI | Planned |
