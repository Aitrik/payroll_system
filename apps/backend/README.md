# Payroll backend

Express 5 + TypeScript + Prisma + PostgreSQL. Setup, commands and the list of endpoints are in the [main README](../../README.md).

## Where things go

Each feature has its own folder in `src/` with three files:

| File | Job |
|---|---|
| `*.routes.ts` | Addresses, and which permissions they need (`createProtectedRouter`) |
| `*.controller.ts` | Checks the request with Zod and shapes the reply |
| `*.repository.ts` | Database queries |

`payroll/payroll-calculation.ts` holds the pay and PF maths on its own, without a database, so it is easy to test. `payroll/deductions/` holds ESI, professional tax and income tax the same way, and `payslip-calculation.ts` puts a whole payslip together.

Shared helpers are in `src/common/`:

| Helper | Use |
|---|---|
| `currentUser()`, `currentCompanyId()` | Who is signed in. Never read a company from the request |
| `withTenant()` | Every query. The database then only shows that company's rows |
| `pageQuery()`, `idParam()`, `publicIdParam()` | Reading the address |
| `sealPrivate()`, `unsealPrivate()`, `maskPrivate()` in `employees/private-fields.ts` | PAN, PF and ESI numbers. The database refuses unencrypted ones |
| `toRupees()`, `toPaise()`, `toIsoDate()` | Money is stored as whole paise |
| `NotFoundError`, `ConflictError`, … | Throw these; the error middleware writes the reply |

## Rules

- A new table needs a `company_id`, a Row-Level Security policy and grants for `payroll_app`. Copy `prisma/migrations/20261224020000_departments`.
- Employees and payroll runs are known outside the database by `publicId` (a UUID). Don't send their numeric `id`.
- PF ceilings and professional tax slabs carry the month they start from. Add a new entry when a rule changes, so older months keep the old one. The income tax slabs in `income-tax.ts` have no dates yet and need this before April 2027.
- Run `npm test -w @payroll/backend` before finishing. The tests use a separate `payroll_test` schema, which they wipe.
