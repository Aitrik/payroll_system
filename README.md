# PeopleDesk

Payroll, employee records and client work for Indian companies. Many companies can use one installation, and each sees only its own data. The repository and packages are still called `payroll`.

---

## What It Does

| Area | Features |
|---|---|
| **Employees** | Records, departments, joining and leaving dates, a login for each person |
| **Salaries** | Salary structures from a yearly CTC, or a monthly Basic only; each with or without PF |
| **Payroll** | Monthly runs with part-month pay, unpaid leave, bonuses, overtime, advances, fines and reimbursements |
| **Deductions** | PF, ESI, professional tax and income tax (TDS) |
| **Payslips** | PDF with the company's logo and address; employees see their own once a payroll is confirmed |
| **Client work** | Clients, projects, domains and VMs, with reminders before a renewal |
| **Company** | Own logo and address, portal users, password resets, two-step sign-in, light and dark mode |

Every table can be sorted and exported to Excel.

### A month's payroll

1. **Run payroll** for the month. It starts as a draft that only admins and HR can see.
2. Add unpaid leave, bonuses and one-off deductions. Each save works the draft out again. After changing a salary or a setting, click **Recalculate**.
3. An admin clicks **Confirm payroll**. The payslips become final and employees can see their own.
4. If something is wrong, an admin can **Reopen** it with a reason, which is recorded.

### Deductions and their limits

PF is set with each person's salary. ESI, professional tax and TDS are off until an admin turns them on under **Settings → Payroll deductions**.

| Deduction | How it is worked out | Not covered |
|---|---|---|
| PF | 12% of Basic, up to ₹25,000 (₹15,000 before October 2026) | Employer's share |
| ESI | 0.75% of gross pay, when full monthly pay is ₹21,000 or less | Employer's share; the higher limit for people with disabilities |
| Professional tax | Andhra Pradesh, Assam, Gujarat, Karnataka, Maharashtra, Telangana and West Bengal | Other states: add a fixed deduction to the salary structure |
| TDS | New tax regime for 2026-27, spread over the rest of the year | Old regime: enter a fixed monthly amount for the person |

> **Before paying anyone:** have an accountant check the first month. The rates come mostly from payroll guides, not official notifications. The rules are in `apps/backend/src/payroll/deductions/`, and the tax slabs need checking every April.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vite + React 19 + TypeScript + TanStack Query + Tailwind CSS v4 + shadcn/ui |
| Backend | Node.js + Express 5 + TypeScript (ESM) |
| Database | PostgreSQL (via Prisma ORM), hosted or in Docker |
| Auth | Cookie-based JWT (httpOnly) + Argon2id + TOTP MFA + Google OAuth |
| Encryption | AES-256-GCM (node:crypto) for PAN, PF and ESI numbers and two-step sign-in secrets |
| Money | Stored as whole paise (BIGINT) |
| Infra (dev) | Docker Compose (Postgres) |
| Monorepo | npm workspaces (`apps/*`, `packages/*`) |

---

## Architecture Overview

```
Browser (React)
        │  HTTP + httpOnly cookies
        ▼
Express API  (:4000)
   ├── Auth middleware  (checks the JWT cookie and that the login is still on → companyId + userId)
   ├── First password   (someone with a temporary password can only change it)
   ├── Role check       (which roles may use the route)
   ├── Route modules    (auth, company, users, departments, employees, salary-structure, payroll, business)
   └── withTenant()     (switches to the payroll_app role for one company → RLS applies)
              │
              ▼
       PostgreSQL
        ├── Row-Level Security  (every table isolated by company_id)
        └── Login role  (sees every company; used only for sign-in, registration and session checks)
```

### Multi-Tenancy Model
- Every table has a `company_id` column
- `withTenant()` runs each piece of work in a transaction as `payroll_app`, a restricted role that cannot log in, with `app.current_company_id` set. RLS policies then show it only that company's rows
- The queries also filter by company themselves, so there are two separate checks
- Sign-in, registration and session checks use `withBypassRls()`, because the company isn't known yet. It runs as the normal database login, which RLS does not limit, so never use it for anything else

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

- A password set by someone else (a new account or a reset) is temporary. Until the person chooses their own, the other routes answer `403 PASSWORD_CHANGE_REQUIRED`.
- Turning a login off or resetting its password ends its sessions within 15 seconds.
- An email can belong to only one login across all companies.

### Role-Based Access
| Role | Access |
|---|---|
| `company_admin` | Everything, including confirming payroll, deduction settings, the logo and address, portal users and client work |
| `hr` | Departments, employees and their logins, salary structures, and preparing payroll (not confirming it) |
| `employee` | Own payslips |

---

## Folder Structure

```
payroll_system/
├── apps/
│   ├── backend/             # Express API; see apps/backend/README.md
│   │   ├── prisma/          # Schema and migrations
│   │   ├── src/
│   │   │   ├── auth/  company/  users/  departments/  employees/  salary-structure/  payroll/  business/
│   │   │   ├── common/      # Shared helpers: database, errors, sign-in, request reading
│   │   │   └── config/      # Settings, checked at start-up
│   │   └── test/
│   └── frontend/            # Vite + React; see apps/frontend/README.md
│       └── src/
│           ├── app/         # Start-up, router, page guards, layout
│           ├── config/      # Routes, menu, permissions
│           ├── features/    # auth, employees, payroll, deductions, logins, business, settings, …
│           └── shared/      # Reusable components, API client, helpers
├── packages/shared/         # Sign-in rules (Zod) and types used by the backend
├── docker/                  # Local Postgres, if you don't use a hosted one
└── PROJECT_LOG.md           # What is done, what is left, and decisions
```

---

## Prerequisites

- Node.js 22+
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
copy .env.example apps\backend\.env      # Windows
cp .env.example apps/backend/.env         # macOS or Linux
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
npm run db:generate
```

With a hosted database that has a connection pooler, use the direct or session connection string for migrations.

> **Updating a database from before 24 December 2026?** Encrypt its PAN, PF and ESI numbers first, or the migration that requires it will stop. In `apps/backend`: `npx tsx prisma/encrypt-private-fields.ts`. It is safe to run again.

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

The first time, click **Create a company** to make the company and its first admin. That admin adds employees and other users. [GETTING_STARTED.txt](GETTING_STARTED.txt) explains the next steps for admins, HR and employees.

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
npm run test:api                        # needs the database; about 3 minutes with a hosted one
npm run test:web
npm run typecheck -w @payroll/backend
npm run typecheck -w @payroll/frontend
npm run lint -w @payroll/frontend
```

The backend tests wipe and use a separate `payroll_test` schema in the same database. Your real tables are not touched.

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
| POST | `/auth/register` | Public | Create a company, with an optional logo, and its first admin |
| POST | `/auth/login` | Public | Login with email + password |
| POST | `/auth/logout` | Public | End the session and clear its cookies |
| POST | `/auth/refresh` | Public | Rotate refresh token |
| GET | `/auth/me` | Protected | The signed-in user, with their company's name, logo and address |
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
| PUT | `/company/address` | Save the address printed on payslips, up to 4 lines (admin). An empty one removes it |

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
| GET | `/employees` | List (search, filter, sort, pages). Shows only the last 4 characters of PAN, PF and ESI numbers |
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
| DELETE | `/components/:id` | Delete it, if no structure uses it |
| GET, POST | `/structures` | List or add structures |
| GET, PUT | `/structures/:id` | Get or change a structure |
| DELETE | `/structures/:id` | Delete it, if nobody is paid by it |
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
| POST | `/runs/:id/lock` | **Confirm payroll:** make it final and show employees their payslips (admin) |
| POST | `/runs/:id/unlock` | **Reopen:** back to a draft, with a reason (admin) |

`GET /payslips` gives any signed-in person their own payslips from confirmed runs. The API and database call these `locked`.

Departments, employees, salary and payroll need the `company_admin` or `hr` role; the company, users and business records need `company_admin`.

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
- **RLS as well as filtering** — the queries filter by company and PostgreSQL checks again, so a query that forgets the filter still returns only one company's rows.
- **AsyncLocalStorage for request context** — `companyId` and `userId` are set once by middleware and readable anywhere in the call stack without passing them as parameters.
- **Shared package** — `@payroll/shared` holds the sign-in rules (Zod) and types the backend uses. Always rebuild it after changes.
- **Encrypted numbers** — the app encrypts PAN, PF and ESI numbers before saving, and the database refuses them otherwise. Losing `FIELD_ENCRYPTION_KEY` means losing these numbers.
- **Departments by name** — employees refer to a department by its name, which is unique within a company whatever its capitals. The database allows only names from the list and passes a rename on to the employees.
- **Starter salaries** — every new company gets three salary structures to change or delete (`salary-structure/starter-salaries.ts`). One that earlier salaries or payslips still need is hidden instead of deleted.
- **Logos in the database** — the browser shrinks a logo to a small PNG, stored with the company, so no file storage is needed.
- **UUIDs in addresses** — employees and payroll runs are known outside the database by a random ID, so addresses can't be guessed. Employee codes stay short (EMP001).
- **httpOnly cookies** — tokens are never accessible to JavaScript, preventing XSS token theft.

---

## What is done and what is next

See [PROJECT_LOG.md](PROJECT_LOG.md).
