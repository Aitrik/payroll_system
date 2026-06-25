# Payroll Backend API

Express + TypeScript + Prisma + PostgreSQL modular monolith.

## Prerequisites

- Node.js 20+
- Docker Desktop (for Postgres + Redis)

## No external API keys required

Phase 0 uses **only local services and self-generated secrets**. You do not need Stripe, AWS, SendGrid, or any third-party API keys yet.

## Setup

### 1. Copy environment file

```powershell
copy .env.example .env
copy .env apps\backend\.env
```

Generate production-grade secrets (recommended even for dev):

```powershell
node -e "const c=require('crypto'); console.log('JWT_ACCESS_SECRET='+c.randomBytes(64).toString('hex')); console.log('JWT_REFRESH_SECRET='+c.randomBytes(64).toString('hex')); console.log('FIELD_ENCRYPTION_KEY='+c.randomBytes(32).toString('base64'));"
```

Paste the output into both `.env` files.

| Variable | Required | Notes |
|----------|----------|-------|
| `DATABASE_URL` | Yes | Default matches `docker/docker-compose.yml` |
| `JWT_ACCESS_SECRET` | Yes | Min 32 chars |
| `JWT_REFRESH_SECRET` | Yes | Min 32 chars |
| `FIELD_ENCRYPTION_KEY` | Yes | Base64, must decode to **32 bytes** |
| `REDIS_URL` | No (Phase 0) | Needed for BullMQ payroll jobs in Phase 2 |
| `CORS_ORIGIN` | Yes | Frontend URL, default `http://localhost:3000` |
| `PORT` | No | Default `4000` |

### 2. Install dependencies

From repo root:

```powershell
npm install
npm run build -w @payroll/shared
```

### 3. Start database

```powershell
npm run db:up
```

### 4. Run migrations

```powershell
npm run db:generate
npm run db:migrate:deploy -w @payroll/backend
```

Or for dev with interactive migrate:

```powershell
cd apps/backend
npx prisma migrate deploy
```

### 5. Start API

```powershell
npm run dev:api
```

API runs at `http://localhost:4000`.

## Endpoints (Phase 0)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/health` | No | Liveness check |
| GET | `/health/db` | No | Database connectivity |
| POST | `/auth/register` | No | Company + admin signup |
| POST | `/auth/login` | No | Login, sets httpOnly cookies |
| POST | `/auth/refresh` | Cookie | Rotate access token |
| POST | `/auth/logout` | Cookie | Revoke session |
| GET | `/auth/me` | Yes | Current user |
| POST | `/auth/mfa/enroll` | Yes | Start TOTP enrollment |
| POST | `/auth/mfa/verify` | Yes | Confirm TOTP enrollment |

## Quick test (PowerShell)

```powershell
# Register
Invoke-RestMethod -Uri http://localhost:4000/auth/register -Method POST -ContentType "application/json" -Body '{"companyName":"Acme Corp","adminEmail":"admin@acme.com","adminPassword":"password123","adminFirstName":"Admin","adminLastName":"User"}'

# Login (use -SessionVariable to keep cookies)
Invoke-RestMethod -Uri http://localhost:4000/auth/login -Method POST -ContentType "application/json" -Body '{"email":"admin@acme.com","password":"password123"}' -SessionVariable session

# Me
Invoke-RestMethod -Uri http://localhost:4000/auth/me -WebSession $session
```

## Project structure

```
apps/backend/src/
  app.ts                 # Express app wiring
  auth/                  # Register, login, MFA, sessions
  common/
    middleware/          # auth, tenant, rbac, error
    database/            # Prisma + RLS helpers
    crypto/              # Argon2id + AES-256-GCM
    audit/               # Append-only audit log
    auth/                # JWT + cookies
  config/env.ts          # Zod-validated env
```
