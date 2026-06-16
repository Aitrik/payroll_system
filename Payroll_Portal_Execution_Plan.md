# Payroll Application Portal — Execution Plan

**Stack:** Next.js (frontend) · Node.js + Express.js (backend) · PostgreSQL (database)
**Architecture:** Single deployable modular monolith
**Model:** Company-based multi-tenant SaaS
**Auth:** In-app auth service (Argon2id + TOTP + cookie-JWT) — **no Keycloak**
**Crypto:** Node built-in `node:crypto` (AES-256-GCM) — **no crypto-js**
**Status:** Build plan v1.1

---

## How to read this document

This is the practical build plan for turning the *Technical & Functional Specification* into a working product. It is organized so the hardest and most foundational decisions come first, then the structure, then the phased build order. The original spec describes the *ideal final-state* system (microservices, multiple data stores, Keycloak for identity, etc.). This plan deliberately scopes that down to **"make it work first, scale later"** without painting you into a corner.

Read it top to bottom once. Then use the **Phased Delivery Roadmap** near the end as your actual checklist.

---

## 1. What you are actually building

In plain terms: a web product where **many companies** each sign up, manage their **employees**, run **monthly payroll**, and get **payslips and statutory outputs** (PF, ESI, PT, TDS, Form 16) — all from one shared application.

It is important to internalize one thing early:

> **This is not a CRUD app with a payroll feature. It is a payroll engine with CRUD screens around it.**

The screens (employee lists, leave forms, dashboards) are the easy 80%. The hard, risky 20% is:

- The **payroll computation engine** — it must be correct, deterministic, and auditable, because it calculates real people's salaries.
- **Indian statutory compliance** — PF/ESI/PT/LWF/TDS file formats and Form 16 / Form 24Q. These are exacting, government-defined, and change over time.
- **Tenant isolation** — one company must never, ever see another company's data.

The plan is built to de-risk those three first.

---

## 2. Scope reality check

The full spec is a multi-quarter platform for a focused team. Do **not** try to build all 15 chapters at once. The strategy is:

1. Build a thin **working spine** end to end (company signs up → adds employees → runs payroll → employee downloads payslip).
2. Then add breadth (leave, attendance, tax, compliance, reports) on top of a spine that already works.

A demoable, genuinely useful product comes from the spine alone. Everything else layers on.

---

## 3. Core architecture decisions (locked)

These three decisions are fixed for the project. Everything else is built around them.

### 3.1 Modular monolith — NOT microservices (for now)

The spec describes 10+ domain microservices. We are **not** building those yet.

**Decision:** One Node.js backend application, one database, deployed as a single unit — but internally organized into the *exact same domain modules* the spec lists (Identity, Employee, Payroll, Attendance, Leave, etc.).

**Why:**

- Microservices add distributed-systems cost (network failures between services, distributed transactions, eventual consistency, complex deployment) that you do not need while still discovering the domain.
- A well-structured monolith gives you clean domain boundaries **without** that cost.
- If a real scaling or team-ownership reason appears later, the cleanly separated modules can be extracted into services. The payroll engine is the most likely first candidate for extraction — but only when there's a concrete reason.

**Rule of thumb:** modules talk to each other through in-process service classes, never over HTTP. If you find yourself wanting an HTTP call between two of your own modules, you've drawn a boundary in the wrong place.

### 3.2 Company-based multi-tenant SaaS

Every company that signs up is one **tenant**. All companies share the same database and the same tables. Every row carries a `company_id`, and **no query is ever allowed to cross that boundary**.

One codebase. One database. Many companies. That's the entire model.

(Details and the isolation mechanism are in Section 5.)

### 3.3 Money is always integer paise — never a float

This is a correctness rule, not a style preference.

- Store all money as **integer paise** in `BIGINT` columns (₹1,234.56 → `123456`).
- Do all computation with a **decimal library** (`decimal.js` or `dinero.js`), never JavaScript's native `number`.
- JavaScript floating-point arithmetic will silently corrupt salary math (e.g. `0.1 + 0.2 !== 0.3`). On a payroll system this is unacceptable.

Build the money utilities (parse, format, add, multiply, round per statutory rules) in week one and force all code to use them.

---

## 4. Technology stack

### 4.1 Frontend — Next.js

| Choice | Recommendation | Why |
|---|---|---|
| Framework | **Next.js (App Router)** | Your requested choice; great for an authenticated dashboard product. |
| Language | **TypeScript** | Non-negotiable for a system this size. |
| Server state | **TanStack Query** | Caching, refetching, and loading states for all the API data. |
| Styling | **Tailwind CSS** | Fast, consistent, matches your existing workflow. |
| UI components | A headless component library (e.g. shadcn/ui or Radix-based) | Accessible primitives without fighting a heavy design system. |
| Forms | **React Hook Form + Zod** | Declarative validation that mirrors backend validation. |

**Principle:** the frontend is a **pure API client**. No business logic, no payroll math, no tax rules, **and no cryptography** in the browser. It renders data and collects input. All computation and all encryption happen on the backend.

### 4.2 Backend — Node.js + Express.js

The backend is **Node.js with Express.js** and **TypeScript**.

Express is intentionally minimal and unopinionated — it gives you routing and middleware and nothing else. That's the appeal (small, fast to start, huge ecosystem, you know exactly what's running), but it also means **you must impose structure yourself**. On a system this size, an unstructured Express app drifts into spaghetti fast. So the rule is: treat the discipline below as mandatory, not optional.

**The layered structure to enforce in every module:**

```
employees/
  employee.routes.ts       # Express router — HTTP only, no logic
  employee.controller.ts   # parses request, calls service, formats response
  employee.service.ts      # ALL business logic lives here
  employee.repository.ts   # all DB access (Prisma calls / raw SQL)
  employee.schema.ts       # Zod request/response validation
```

The strict rule that keeps Express clean: **routes call controllers, controllers call services, services call repositories — never skip a layer, and never put business logic in a route handler.** The service layer is where payroll rules, tax math, and validation live; it should be plain functions/classes that don't even know Express exists (which also makes them easy to unit-test).

**Cross-cutting concerns are Express middleware**, applied globally or per-router:

- `authMiddleware` — verifies the JWT (minted by your own auth service).
- `tenantMiddleware` — extracts `company_id` from the verified JWT and sets the Postgres session variable (Section 5.3).
- `rbacMiddleware` — checks the user's role/scope against the route.
- `errorMiddleware` — central error handler that produces the standard error envelope.
- `requestContext` — `AsyncLocalStorage` to carry `company_id`/`user_id`/correlation ID through the request without threading them manually.

**Helpful libraries to add discipline on top of bare Express:**

- `zod` — validate every request body/query at the controller boundary.
- `express-async-errors` (or wrap handlers) — so thrown errors in async handlers reach the error middleware instead of crashing.
- `helmet`, `express-rate-limit`, `cors` — security headers, rate limiting (apply tight limits on `/auth/*` routes), CORS.
- `pino` — structured logging with correlation IDs.

*(If you later find the manual wiring tedious, NestJS is the structured Node.js framework that bakes all of this in — but Express is a perfectly good choice as long as you hold the layering discipline.)*

**Supporting backend choices:**

| Concern | Choice | Notes |
|---|---|---|
| ORM | **Prisma** | Productive for CRUD. **But** write payroll runs and statutory reports as **raw SQL / Postgres views** — those queries are too complex and performance-sensitive for an ORM. (Drizzle is a fine alternative if you want SQL-first everywhere.) |
| Background jobs | **BullMQ (on Redis)** | For payroll runs, report generation, file builds, notifications. Don't introduce Kafka/RabbitMQ until you genuinely need cross-service event streaming. |
| Auth | **In-app auth service** (own module) | **No Keycloak.** Verify credentials and mint the cookie-JWT inside your own `auth/` module. Keep *application RBAC* in your own DB. Enterprise SSO/SAML is **deferred** — wire an OIDC provider later only when a customer requires it (Section 5.5). |
| Password hashing | **`argon2`** (node-argon2, Argon2id) | One-way hashing for passwords. Not bcrypt-by-default, and never a general-purpose crypto library. |
| MFA | **`otplib`** + **`qrcode`** | TOTP enrollment/verification, compatible with Google Authenticator / Authy. |
| Field encryption | **`node:crypto`** (built-in) | AES-256-GCM authenticated encryption for Aadhaar/sensitive PII at rest. Native, free, faster than pure-JS. **Do NOT use `crypto-js`** — see Section 10.1. |
| PDF generation | **Puppeteer** (HTML→PDF) or **pdfmake** | For payslips and Form 16. |
| Validation | **Zod** | Share schemas conceptually with the frontend. |
| Session/cookies | **`cookie-parser`** + **`jsonwebtoken`** | JWT delivered to the browser in an **httpOnly cookie** (see Section 5.4), not in the response body. Your auth service owns minting and verifying these. |

### 4.3 Database — PostgreSQL

- Single Postgres instance to start.
- **Row-Level Security (RLS)** enabled for tenant isolation (Section 5.3).
- Read replicas and an analytical store come *later*, only when reporting load demands it.
- Point-in-time recovery and regular backups from day one (it holds salary data).

---

## 5. Multi-tenancy: the company-based SaaS model

This is the heart of the SaaS design. Get it right before building any feature.

### 5.1 The model

- **Tenant = Company.** One row in the `companies` table per company.
- Each company has its own employees, payroll runs, leave policies, salary structures, and settings — all in shared tables, all tagged with `company_id`.
- **Users belong to a company.** Both admins and employees are users scoped to exactly one company.

### 5.2 The SaaS entry flow (signup → login)

1. A company signs up → you create a `companies` row **and** the first **Company Admin** user.
2. The admin configures the company (salary components, leave policies, etc.) and adds employees.
3. Employees are users too, scoped to that same company.
4. On login, the server issues a signed JWT carrying `company_id` + `user_id` + roles, and delivers it to the browser in an **httpOnly cookie** (see Section 5.4 for the full flow).
5. Every request is scoped to the company **from the JWT claim** — you **never** trust a `company_id` sent from the frontend body or query string.

**Tenant resolution:** for "make it work," resolve the tenant from the **JWT claim**. Subdomains (`acme.yourapp.com`) are a later nice-to-have — they don't change the data model, so skipping them now costs nothing.

### 5.3 Tenant isolation — the thing you must not get wrong

If Company A ever sees Company B's data, the product is finished. Use **two independent layers of defense**:

**Layer 1 — Postgres Row-Level Security (RLS).**
A database policy that physically filters every query by a `company_id` set in a session variable. Even a buggy or forgotten `WHERE` clause cannot leak data, because the database itself enforces the filter.

```sql
-- conceptual example
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON employees
  USING (company_id = current_setting('app.current_company_id')::bigint);
```

**Layer 2 — a request-scoped guard.**
An Express middleware (`tenantMiddleware`) reads `company_id` from the verified JWT at the start of every request and sets the Postgres session variable. Applied globally, it makes isolation automatic — a developer cannot forget to apply it.

```
Request → verify JWT → extract company_id → SET app.current_company_id → handler runs → RLS enforces
```

Build both layers in **week one**, before any feature. Retrofitting tenant isolation onto an existing schema is painful and error-prone.

### 5.4 Authentication & session flow (cookie-based JWT — industry standard)

The token lives in an **httpOnly cookie**, never in `localStorage`. This is the secure, standard pattern: JavaScript cannot read an httpOnly cookie, so an XSS bug can't steal the token.

**On login:**

1. The frontend posts credentials to `POST /auth/login`. The **auth service verifies the password with Argon2id**, and if the user has MFA enabled, checks the submitted **TOTP** code. (Enterprise SSO is a later add-on — Section 5.5.)
2. On success, the Express server mints a signed JWT (claims: `user_id`, `company_id`, `roles`) and sets it as a cookie with these flags:
   - `HttpOnly` — not readable by JS; protects against XSS token theft.
   - `Secure` — sent only over HTTPS.
   - `SameSite=Lax` (or `Strict`) — CSRF protection.
   - `Path=/` and a `Max-Age` matching the access-token TTL.
3. **The response body carries no token** — only success status and minimal user info for rendering the UI.

**On every subsequent request:**

- The browser automatically attaches the cookie. On the **Next.js** side, server components / route handlers / server actions read it with `cookies()` from `next/headers` and forward it to the Express API; any client-side `fetch` uses `credentials: 'include'`.
- Express reads the JWT from the cookie (via `cookie-parser`), verifies the signature, and the **auth + tenant middleware** extract `user_id` / `company_id` / `roles`. No `Authorization: Bearer` header is involved — the cookie *is* the credential.

```
Login → server sets HttpOnly JWT cookie → browser stores it
Request → cookie auto-sent → Next.js cookies() forwards it → Express cookie-parser reads JWT → verify → tenant + RBAC middleware
```

**Refresh & logout:**

- Short-lived access JWT (e.g. 15 min) in one cookie; a longer-lived **rotating refresh token** in a separate httpOnly cookie. `POST /auth/refresh` mints a fresh access cookie.
- Store refresh tokens server-side (hashed) so they can be revoked; rotate on every use and detect reuse.
- Logout clears both cookies server-side (`Max-Age=0`) and revokes the refresh token.

**CORS / cookie-domain notes (get this right or cookies silently won't send):**

- If the frontend and API are on **different origins**, the backend must send `Access-Control-Allow-Credentials: true` with an **explicit** allowed origin (never `*`), and the cookie needs `SameSite=None; Secure`.
- Cleanest setup: serve both under the **same parent domain**, or **proxy the API through Next.js** (the BFF pattern). Then cookies are first-party and `SameSite=Lax` works without special-casing — this is the most robust industry-standard arrangement and the one to prefer.

### 5.5 Authentication building blocks (in-app, no Keycloak)

The original spec named Keycloak. This plan **deliberately drops it**: Keycloak is a heavy JVM service with its own datastore and realm configuration, and for the MVP its main value (sessions, RBAC, schema) is work you are already doing yourself. Instead, build a small, self-contained auth module using battle-tested primitives.

**What the auth module owns:**

- **Registration / first-admin creation** — create the `users` row, hash the password.
- **Password hashing** — `argon2` (Argon2id). Passwords are **hashed, never encrypted** (Section 10.1). Never store plaintext, never store reversibly.
- **Login** — constant-time verify of the Argon2id hash, then optional TOTP check.
- **MFA (TOTP)** — `otplib` to generate a per-user secret and verify 6-digit codes; `qrcode` to render the enrollment QR. Store the TOTP secret encrypted (AES-256-GCM via `node:crypto`), not in plaintext.
- **Sessions** — mint/verify the cookie-JWT and rotate refresh tokens (Section 5.4).
- **Brute-force protection** — tight `express-rate-limit` on `/auth/*` plus account lockout after repeated failures.
- **Application RBAC** — roles/scopes live in **your own DB** (the `roles`/`user_roles` tables), checked by `rbacMiddleware`. This was always going to be in your DB, Keycloak or not.

**What is explicitly deferred (and how to add it later without rework):**

- **Enterprise SSO / SAML / OIDC.** Most MVP customers don't need it. Because the cookie-JWT session layer is yours, you can later add an OIDC login path (via `openid-client`, or a managed IdP) that, on success, mints the *same* internal cookie-JWT. Nothing downstream of login changes — tenant resolution, RBAC, and RLS all stay identical.

This keeps the door open for SSO while removing an entire infrastructure component from the MVP.

---

## 6. Project structure

### 6.1 Monorepo

```
payroll-portal/
  apps/
    frontend/        # Next.js frontend
    backend/        # Node.js + Express.js backend
  packages/
    shared/     # shared  Zod schemas, money utils
  docker/       # Postgres, Redis for local dev
```

### 6.2 Backend module layout (single app)

One Express.js application, organized by domain. No services to deploy, no network between modules — just folders with clear boundaries. Each domain folder contains its own `routes / controller / service / repository / schema` (the layering from Section 4.2):

```
apps/api/src/
  app.ts           # Express app: global middleware, mounts all routers
  common/          # auth/tenant/rbac/error middleware, RLS session setup, money utils, crypto utils, audit, pagination
  auth/            # register, login, TOTP MFA, JWT/session handling, refresh rotation, RBAC (company-scoped roles)
  companies/       # tenant/company management, signup, settings
  employees/       # employee master + employment events
  attendance/      # punch in/out, shifts, calendars
  leave/           # leave types, policies, requests, balances
  payroll/         # salary structures + the run engine   ← the hard part
  tax/             # declarations, TDS projection, Form 16
  compliance/      # PF / ESI / PT / LWF / TDS file outputs
  reimbursements/  # claims + payouts
  loans/           # loans, advances, EMI deduction
  reports/         # registers, dashboards, ad-hoc reports
  notifications/   # email / SMS / push / in-app
```

Each module owns its tables, routes, services, and repository. Modules call each other through **service functions (in-process)**, never HTTP — e.g. the payroll service imports and calls the leave service directly to read LOP data.

The `common/crypto` utility wraps `node:crypto` (encrypt/decrypt for field-level AES-256-GCM) and `argon2` (hash/verify for passwords), so no module ever talks to a crypto primitive directly.

### 6.3 Frontend layout

Mirror the same domains as route groups in the Next.js App Router (`/employees`, `/leave`, `/payroll`, etc.), each calling the matching backend module's API.

---

## 7. Data model (high-level)

### 7.1 The repeating pattern

Every transactional table follows the same shape:

- `company_id BIGINT NOT NULL` — first-class, on every row, RLS keyed off it.
- Audit columns: `created_at`, `updated_at`, `created_by`, `updated_by`.
- Soft delete via `deleted_at` where retention is required; hard delete only via privileged purge jobs.
- Money as `BIGINT` paise — never a float column.
- Timestamps stored in **UTC**, rendered in the company's timezone.

### 7.2 Core entities

```sql
companies          (id, name, status, timezone, created_at, ...)
users              (id, company_id, email, password_hash, mfa_enabled, mfa_secret_enc, role, status, ...)  -- password_hash = Argon2id; mfa_secret_enc = AES-256-GCM
refresh_tokens     (id, company_id, user_id, token_hash, expires_at, revoked_at, ...)  -- server-side, hashed, rotating
employees          (id, company_id, employee_code, personal/contact/statutory/bank sections, ...)
employment_events  (id, company_id, employee_id, type, effective_date, ...)   -- hire/transfer/promotion/separation, immutable history
salary_structures  (id, company_id, version, components_json, ...)            -- versioned
salary_assignments (id, company_id, employee_id, structure_id, effective_from, effective_to)
payroll_runs       (id, company_id, period, status, locked_at, input_snapshot, ruleset_version)
payroll_run_lines  (id, company_id, run_id, employee_id, component, amount_paise)
attendance_days    (id, company_id, employee_id, date, status, hours, source)
leave_requests     (id, company_id, employee_id, type, start, end, status)
leave_balances     (id, company_id, employee_id, type, balance)
reimbursement_claims(id, company_id, employee_id, category, amount_paise, status)
loans              (id, company_id, employee_id, principal_paise, tenure, ...)
loan_repayments    (id, company_id, loan_id, emi_paise, period)
statutory_registers(id, company_id, period, statute, rows_json)
documents          (id, company_id, entity_type, entity_id, object_key)       -- points to object storage
audit_log          (id, company_id, actor, action, entity, before, after, ip, ts)  -- append-only
```

Sensitive fields (e.g. Aadhaar, bank account) are stored **encrypted** with AES-256-GCM via `node:crypto`, under a separate KMS-managed key (Section 10.1) — not as plaintext columns.

### 7.3 The audit log

Append-only, immutable, captures actor / action / entity / before-state / after-state / IP / timestamp. **Build this primitive early** — retrofitting audit logging across an existing codebase is a major task, and the spec requires multi-year retention.

---

## 8. The payroll engine (the crown jewel)

Budget the most time and care here. This is where correctness matters most.

### 8.1 Design principles

- **Deterministic & pure.** The computation must be a set of pure functions: given the same inputs, it always produces the identical output. No hidden state, no "current time" sneaking into the math.
- **Snapshot everything on lock.** When inputs are locked for a run, store a full **snapshot of the inputs** (attendance, leave/LOP, salary structures, reimbursements, variable pay) *and* the **ruleset version** in force. The run is computed against that snapshot.
- **Immutable after approval.** Once a run is locked/approved, it can never be edited in place. Corrections happen only via **arrears or supplementary runs** in a later period.
- **Idempotent.** Re-running the same locked period must never double-pay. Use the snapshot + run status to guarantee this.

### 8.2 The run pipeline

```
1. Period setup        → pay period, cut-off date, payment date
2. Inputs lock         → snapshot attendance, leave, LOP, reimbursements, variable pay, joiners/leavers
3. Preview compute     → gross, deductions, net, statutory contributions per employee
4. Variance review     → compare with prior period, flag outliers and missing data
5. Approval lock        → run becomes immutable
6. Disbursement        → generate bank file (NEFT/IMPS)
7. Post-run            → publish payslips, generate GL/JV file, prepare statutory challans
```

### 8.3 Testing the engine

Build **golden datasets**: hand-verified input → expected output cases. Run them on every change. This is the only reliable way to catch a regression in salary math before it reaches a real payslip.

### 8.4 A note on Node and CPU-bound work

Payroll runs are CPU-bound batch jobs (the spec targets 50,000 employees in under 90 minutes). Node is single-threaded, so for large runs:

- Process runs as **background jobs** (BullMQ), not in the HTTP request.
- Parallelize across employees using **worker threads** or multiple worker processes.
- Partition work by company and by employee batches.

It is very doable in Node — just be deliberate about it rather than computing in a request handler.

---

## 9. Phased delivery roadmap

Sequenced by dependency, not by spec chapter order. Each phase should be genuinely shippable.

### Phase 0 — Foundations (the skeleton)
Monorepo, CI/CD, Postgres with migrations, `companies` table, **RLS + tenant guard**, **audit log primitive**, **money/decimal utilities**, **crypto utilities (`node:crypto` AES-256-GCM + `argon2`)**, base API conventions (error envelope, pagination, `Idempotency-Key`), and the **RBAC engine**. Build the **in-app auth service** (Argon2id password hashing, TOTP MFA, cookie-JWT sessions, refresh-token rotation, login rate limiting). Nothing user-facing ships, but everything depends on this being right.

### Phase 1 — Company signup + Employee Master (the first running loop)
Company registration → first admin user → admin logs in. Then RBAC roles/scopes and the employee master with all its data sections, plus employment events as immutable history. This is your first full end-to-end vertical slice and proves the whole stack.

### Phase 2 — Salary structures + basic payroll run + payslip (the spine completes)
Define salary components and structures, run a month, produce payslip lines, lock the run immutably, and let an employee download a **payslip PDF**. Even on the simple version, enforce the deterministic-engine discipline from Section 8. **At the end of this phase you have a real, demoable payroll SaaS.**

### Phase 3 — Attendance & Leave
Web punch-in/out + manual entry (defer biometric device integrations), shifts/calendars, leave types/policies/accruals, and the approval workflow. These feed payroll inputs (LOP, encashment), so they connect back into the run.

### Phase 4 — Tax, Declarations & Form 16
Regime selection, investment declarations, FBP, proof submission/verification, monthly TDS projection (model it as part of the payroll run, not a separate batch), and Form 16 generation.

### Phase 5 — Statutory Compliance outputs
PF ECR, ESI challans, PT/LWF returns, Form 24Q with FVU generation.
**⚠️ Budget the most caution here.** These government file formats are exacting, version-specific, and change periodically. Either involve a payroll-compliance domain expert or budget heavily to validate each format against the actual EPFO/ESIC/NSDL utilities. This is the area teams most underestimate.

### Phase 6 — Remaining breadth
Reimbursements, loans/advances with EMI auto-deduction, performance management, reports/analytics (build on materialized views / read replicas), and richer integrations (banks, accounting/ERP, biometric devices). Notifications run as a cross-cutting concern throughout. **Enterprise SSO/SAML (deferred from Phase 0) also belongs here** — add an OIDC login path only when a customer requires it, minting the same internal cookie-JWT (Section 5.5).

---

## 10. Security & compliance baseline

Apply from the start, not as an afterthought:

- **Passwords:** hashed with **Argon2id** (`argon2`) — one-way, never encrypted, never plaintext. **MFA:** TOTP (`otplib`). **Secrets & keys:** stored in a managed secrets store / KMS (AWS KMS, GCP KMS, or HashiCorp Vault), never hardcoded and never committed to source.
- **Encryption at rest:** AES-256 at the database / disk / object-storage / backup layer, **plus** application-level field encryption for the most sensitive fields (next bullet).
- **Encryption in transit:** TLS 1.2+, HSTS, secure cookies, CSP.
- **Aadhaar / sensitive PII:** application-level field encryption with **`node:crypto` AES-256-GCM** (authenticated) under a **separate, rotatable key** from KMS/Vault (prefer envelope encryption — a per-tenant or per-field data key wrapped by a KMS master key). Masked display, restricted-access role.
- **PII / DPDP Act 2023:** consent capture, purpose limitation, breach-notification readiness.
- **Audit:** append-only log of all material events (Section 7.3).
- **Sessions:** short-lived JWT access token + rotating refresh token, both delivered as **HttpOnly, Secure, SameSite** cookies (Section 5.4); idle timeout enforced.

### 10.1 Cryptography: what to use, and what to avoid

There are **two different problems** here, and they need different tools. Mixing them up is a classic, dangerous mistake.

**1. Passwords → hashing (one-way).** Use **Argon2id** via the `argon2` package. A password is never decrypted — you verify a login by hashing the input and comparing. Do not encrypt passwords; do not use a fast/general-purpose hash.

**2. Aadhaar / PII → encryption (reversible).** Use Node's built-in **`node:crypto`** with **AES-256-GCM**. GCM is *authenticated* encryption: it detects tampering on decrypt, which CBC does not. Store `iv` + `authTag` + ciphertext together; load the key from KMS/Vault.

```typescript
// common/crypto/field-crypto.ts
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

const ALGO = 'aes-256-gcm';   // authenticated encryption

export function encryptField(plaintext: string, key: Buffer): string {
  const iv = randomBytes(12);                       // 96-bit nonce
  const cipher = createCipheriv(ALGO, key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();                  // tamper detection
  return Buffer.concat([iv, tag, ct]).toString('base64');
}

export function decryptField(payload: string, key: Buffer): string {
  const buf = Buffer.from(payload, 'base64');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ct = buf.subarray(28);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}
```

**Do NOT use `crypto-js` on this backend.** Reasons:

- It is a pure-JS reimplementation of primitives that **`node:crypto` already provides natively** — so it's an extra dependency that is slower and unnecessary on a Node backend.
- Its default key-derivation has a known weakness (**CVE-2023-46233**): the default PBKDF2 uses SHA-1 with a single iteration, which is far below any modern standard and brute-forceable.
- Its simple `AES.encrypt(text, passphrase)` API defaults to **CBC with no authentication**, so encrypted data can be tampered with undetected unless you bolt on an HMAC yourself.

`crypto-js`'s only legitimate niche is browser-side crypto where Web Crypto isn't available — and this plan keeps **all** cryptography on the backend, so it never applies here.

**Key management rules:** separate keys per purpose (Aadhaar key ≠ MFA-secret key ≠ JWT signing key), all from KMS/Vault; rotate keys on a schedule and on suspected compromise; prefer envelope encryption so rotation doesn't require re-reading every row at once.

---

## 11. Where this goes wrong (avoid these)

The recurring failure modes on systems like this:

1. **Treating payroll as CRUD** instead of a deterministic, snapshot-based compute engine. → Section 8 prevents this.
2. **Bolting on audit logging and tenant isolation late.** → Built in Phase 0.
3. **Underestimating statutory file-format work.** → Flagged in Phase 5; budget for it.
4. **Using floats for money.** → Integer paise + decimal library from day one.
5. **Trying to build microservices on day one.** → Modular monolith instead.
6. **Trusting a `company_id` from the client.** → Always derive it from the verified JWT.
7. **Confusing hashing with encryption, or reaching for the wrong crypto library.** → Argon2id for passwords, `node:crypto` AES-256-GCM for PII; never `crypto-js` (Section 10.1).

---

## 12. Recommended next steps

1. **Phase 0 scaffold:** monorepo + Express module layout (routes/controller/service/repository per domain) + Next.js app + auth/tenant/rbac/error middleware + RLS wiring + money utils + **crypto utils (`node:crypto` + `argon2`)** + audit log.
2. **Build the in-app auth module:** register → login (Argon2id verify) → TOTP enroll/verify → cookie-JWT issue → refresh rotation → logout, with rate limiting on `/auth/*`.
3. **Define the exact Prisma schema** for `companies`, `users`, `refresh_tokens`, `employees`, `salary_structures`, `payroll_runs`, `payroll_run_lines`, and `audit_log` with the cross-cutting columns.
4. **Build the signup → login → add-employee loop** to validate the full stack end to end.
5. **Then** build the basic payroll run + payslip PDF to complete the spine.

Get Phase 0 exactly right; everything else is built on top of it.

---

*Document generated as a build plan derived from the Payroll Application Portal Technical & Functional Specification v1.0. This v1.1 revision replaces the spec's Keycloak dependency with an in-app auth service (Argon2id + TOTP + cookie-JWT) and standardizes field encryption on Node's built-in `node:crypto` (AES-256-GCM) instead of `crypto-js`. Statutory details (PF/ESI/PT/TDS/Form 16/24Q) must be validated against current government formats before production use.*
