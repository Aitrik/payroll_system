# Payroll System

A multi-tenant SaaS payroll portal for Indian companies. Built as a modular monolith with company-level tenant isolation using PostgreSQL Row-Level Security (RLS).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vite + React 19 + TypeScript + TanStack Query + Tailwind CSS v4 + shadcn/ui |
| Backend | Node.js + Express 5 + TypeScript (ESM) |
| Database | PostgreSQL (via Prisma ORM), hosted or in Docker |
| Auth | Cookie-based JWT (httpOnly) + Argon2id + TOTP MFA + Google OAuth |
| Encryption | AES-256-GCM (node:crypto) for PII fields (Aadhaar, bank account, MFA secret) |
| Money | All currency stored as BIGINT paise — never floats |
| Infra (dev) | Docker Compose (Postgres) |
| Monorepo | npm workspaces (`apps/*`, `packages/*`) |

---

## Architecture Overview

```
Browser (React)
        │  HTTP + httpOnly cookies
        ▼
Express API  (:4000)
   ├── Auth middleware  (checks the JWT cookie → companyId + userId for this request)
   ├── Role check       (which roles may use the route)
   ├── Route modules    (auth, users, departments, employees, salary-structure, payroll)
   └── withTenant()     (sets app.current_company_id → RLS applies)
              │
              ▼
       PostgreSQL
        ├── Row-Level Security  (every table isolated by company_id)
        └── RLS bypass  (sign-in and registration only)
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
| `hr` | Departments, employees, salary structures, payroll |
| `employee` | Own payslips |

---

## Folder Structure

```
payroll_system/
├── apps/
│   ├── backend/             # Express API; see apps/backend/README.md
│   │   ├── prisma/          # Schema and migrations
│   │   ├── src/
│   │   │   ├── auth/  users/  departments/  employees/  salary-structure/  payroll/  business/
│   │   │   ├── common/      # Shared helpers: database, errors, sign-in, request reading
│   │   │   └── config/      # Settings, checked at start-up
│   │   └── test/
│   └── frontend/            # Vite + React; see apps/frontend/README.md
│       └── src/
│           ├── app/         # Start-up, router, page guards, layout
│           ├── config/      # Routes, menu, permissions
│           ├── features/    # auth, departments, employees, payroll, salary-structure, business, users, …
│           └── shared/      # Reusable components, API client, helpers
├── packages/shared/         # Sign-in rules (Zod) and types used by the backend
├── docker/                  # Local Postgres, if you don't use a hosted one
└── PROJECT_LOG.md           # What is done, what is left, and decisions
```

---

## Prerequisites

- Node.js 20+
- A PostgreSQL database: hosted (such as Supabase) or local with Docker Desktop
- npm 10+

---

## Initial Setup (First Time Only)

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd payroll_system
npm install
```

### 2. Start the local database (skip this with a hosted one)

```bash
docker compose -f docker/docker-compose.yml up -d
```

Verify containers are running:

```bash
docker ps
# Should show: payroll-postgres (:5432) and payroll-redis (:6379; not used yet, kept for background jobs)
```

### 3. Configure environment

```bash
copy .env.example apps\backend\.env
```

Then open `apps/backend/.env` and fill in:

```env
# Local Docker, or your hosted database's connection string
DATABASE_URL="postgresql://payroll:payroll_dev@localhost:5432/payroll?schema=public"

# Generate strong secrets (run once):
# node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
JWT_ACCESS_SECRET="<64-byte hex>"
JWT_REFRESH_SECRET="<64-byte hex>"

# Generate 32-byte base64 key for field encryption:
# node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# Keep a safe copy: PAN, PF and ESI numbers can't be read without it.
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
npm run db:migrate:deploy
```

### 5. Build the shared package

The backend imports from `@payroll/shared` — this must be built before starting the backend.

```bash
npm run build -w @payroll/shared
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
# From repo root
npm run dev:web
```

Frontend runs at **http://localhost:5173**

---

## Useful Commands

### Database

```bash
# Apply new migrations
npm run db:migrate:deploy

# Regenerate Prisma Client after schema changes (stop the backend first on Windows)
npm run db:generate

# Open Prisma Studio (stop the backend first on Windows)
npm run db:studio -w @payroll/backend
```

### Checks

```bash
npm test -w @payroll/backend
npm test -w @payroll/frontend
```

### Shared Package

```bash
# Rebuild after any changes to packages/shared/src/
npm run build -w @payroll/shared
```

### Docker

```bash
# Start services
docker compose -f docker/docker-compose.yml up -d

# Stop services
docker compose -f docker/docker-compose.yml down

# View logs
docker logs payroll-postgres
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
| POST | `/auth/change-password` | Protected | Change your own password; ends your other sessions |
| GET | `/auth/google` | Public | Start Google OAuth flow |
| GET | `/auth/google/callback` | Public | Google OAuth callback |
| POST | `/auth/mfa/enroll` | Protected | Begin TOTP MFA setup |
| POST | `/auth/mfa/verify` | Protected | Confirm TOTP enrollment |

### Users (`/users`)
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/users` | Protected | List portal users (paginated) |
| POST | `/users` | Protected | Create portal user |
| POST | `/users/:id/reset-password` | Protected | Returns a temporary password |
| PUT | `/users/:id/active` | Protected | Turn a login off or on |

### Company (`/company`)
| Method | Path | Description |
|---|---|---|
| PUT | `/company/logo` | Save the logo as a small PNG data URL, or `null` to remove it (admin). Everyone reads it from `/auth/me` |

### Departments (`/departments`)
| Method | Path | Description |
|---|---|---|
| GET | `/departments` | List with employee counts |
| POST | `/departments` | Add |
| PATCH | `/departments/:id` | Rename, also on its employees |
| DELETE | `/departments/:id` | Delete, if it has no employees |

### Employees (`/employees`)
| Method | Path | Description |
|---|---|---|
| GET | `/employees` | List (search, filter, sort, pages) |
| POST | `/employees` | Create an employee and their portal account |
| GET | `/employees/:id` | Get one |
| PATCH | `/employees/:id` | Update |
| GET | `/employees/:id/login` | The employee's login |
| POST | `/employees/:id/login/reset-password` | Returns a temporary password |
| PUT | `/employees/:id/login/active` | Turn the login off or on |

### Salary (`/salary-structure`)
| Method | Path | Description |
|---|---|---|
| GET, POST | `/components` | List or add salary components |
| PUT | `/components/:id` | Change a component |
| GET, POST | `/structures` | List or add structures |
| GET, PUT | `/structures/:id` | Get or change a structure |
| GET, POST | `/assignments` | List salaries, or set an employee's salary |

### Business (`/clients`, `/projects`, `/domains`, `/vms`)
The same four requests for each. They need the `company_admin` role.

| Method | Path | Description |
|---|---|---|
| GET, POST | `/clients` | List or add |
| PUT | `/clients/:id` | Save the whole form; empty fields are cleared |
| DELETE | `/clients/:id` | Delete, if nothing is linked to it |

### Payroll (`/payroll`)
| Method | Path | Description |
|---|---|---|
| GET, POST | `/runs` | List runs, or generate one |
| GET, DELETE | `/runs/:id` | Get a run, or delete a draft |
| POST | `/runs/:id/recalculate` | Work a draft out again with current salaries and dates |
| PUT | `/runs/:id/unpaid-leave` | Save unpaid leave days and recalculate the draft |
| PUT | `/runs/:id/adjustments` | Save bonuses and one-off deductions and recalculate the draft |
| GET, PUT | `/settings` | ESI, professional tax and TDS for the company (PUT: admin) |
| GET, PUT | `/tax/:employeeId/:financialYear` | One person's income tax details |
| POST | `/runs/:id/lock` | Make it final and show employees their payslips (admin) |
| POST | `/runs/:id/unlock` | Back to a draft, with a reason (admin) |

`GET /payslips` gives any signed-in person their own payslips from locked runs.

Departments, employees, salary and payroll need the `company_admin` or `hr` role; users and business records need `company_admin`.

### Health
| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness check |
| GET | `/health/db` | Database check |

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
- **UUIDs in addresses** — employees and payroll runs are known outside the database by a random ID, so addresses can't be guessed. Employee codes stay short (EMP001).
- **httpOnly cookies** — tokens are never accessible to JavaScript, preventing XSS token theft.

---

## What is done and what is next

See [PROJECT_LOG.md](PROJECT_LOG.md).
