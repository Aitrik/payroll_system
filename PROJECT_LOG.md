# Project Log: fixes, enhancements and roadmap

Created 23 Dec 2026. This is the working list for turning this project into a usable payroll system.

**How to use it:** refer to items by ID (for example "do FIX-01"). Tick the box when an item is done, and add a line to the [change log](#change-log).

**Priority:** P0 = before any real employee data · P1 = before the first real payroll · P2 = soon after · P3 = later

Findings come from reading the code and type-checking it; [section 7](#7-test-results-23-dec-2026) lists what was confirmed in the running app. Statutory rules were checked online on 23 Dec 2026, mostly in secondary sources, so **have a payroll or PF consultant confirm them before a live run**.

---

## 1. Decisions

### Made
| ID | Decision |
|---|---|
| DEC-01 | PF must be flexible per employee: some employees at the first company have PF, some don't. |
| DEC-02 | The frontend design will be redone entirely. |
| DEC-03 | Refine will be removed from the frontend. |
| DEC-05 | "Basic only" pay is built in: a monthly amount per employee, PF on or off, no CTC and no salary structure. |
| DEC-06 | Each company makes its own roles. HR is an ordinary role that can be changed; Company admin and Employee are built in. Only a company admin can change their own pay. |
| DEC-07 | Attendance only suggests unpaid days. Someone has to save them before they change anyone's pay. |
| DEC-04 | Development database: Supabase, Mumbai, free plan, used as plain Postgres through Prisma only. Test data only. |

### Still needed
| ID | Question | Why it matters |
|---|---|---|
| ASK-01 | For each employee without PF: monthly Basic + DA, and were they ever a PF member? | Decides whether they can legally stay out ([section 3](#3-flexible-pf)). |
| ASK-02 | Is the company registered with EPFO and ESIC? How many employees? | Decides which deductions apply at all. |
| ASK-03 | Is employer PF inside the CTC or on top of it? | Changes everyone's take-home pay. |
| ASK-04 | Is PF calculated on actual Basic, or limited to the wage ceiling? | Changes the PF amount for higher earners. |
| ASK-05 | Which state(s) do employees work in? | Professional Tax and Labour Welfare Fund differ by state. |
| ASK-06 | Is unpaid leave divided by calendar days, 26 days or working days? | Calendar days are used since 24 Dec 2026 (`paid-days.ts`). To confirm with the user. |
| ASK-07 | Which bank pays salaries? | Decides the payment file format. |
| ASK-08 | Any design references, brand colours or products you like? | Starting point for the redesign. |

---

## 2. Required fixes

### Security and access
- [x] **FIX-01 (P0) Roles are not enforced by the API.** `requireRoles` exists but no route uses it. Any logged-in employee can read all salaries, delete payroll runs or create an admin. *Fix:* apply it to the users, employees, payroll and salary-structure routes; employees see only their own data. `apps/backend/src/common/middleware/rbac.middleware.ts`
- [x] **FIX-02 (P0) Users can be visible across companies.** The user list has no company filter and relies on row-level security, which the Docker database user (a superuser) bypasses. *Fix:* add the filter, connect as a limited database role, force row-level security, and add it to `companies`. `apps/backend/src/users/users.repository.ts`
- [x] **FIX-03 (P0) IDs from other companies are not rejected.** Assigning a salary or building a structure accepts employee, structure and component IDs without checking who owns them. `apps/backend/src/salary-structure/salary-structure.repository.ts`
- [x] **FIX-04 (P0) Deactivated users can log in,** and doing so reactivates them. `apps/backend/src/auth/auth.service.ts`
- [x] **FIX-05 (P0) Google login skips MFA** and has no `state` check. It should also require a verified email. `apps/backend/src/auth/google.oauth.ts`
- [x] **FIX-06 (P1) The same email can exist in two companies,** but login picks the first match. Fixed 24 Dec: a new login needs an email no other company uses.
- [x] **FIX-07 (P1) Emails with capital letters can't log in** with a password. Lowercase them when creating users and employees.
- [x] **FIX-08 (P1) Sessions end after 15 minutes** because the frontend never calls `/auth/refresh`.
- [x] **FIX-09 (P1) The login rate limit also covered `/auth/me`,** so normal browsing could log people out. Fixed 25 Dec: only wrong sign-ins count towards it, and the whole API has its own limits.
- [x] **FIX-10 (P1) PAN is stored unencrypted.** Fixed 24 Dec: PAN, PF and ESI numbers are encrypted, lists show only the last 4 characters, and the database refuses unencrypted ones. Bank account and Aadhaar have encrypted columns, but the app never collects them. **Back up `FIELD_ENCRYPTION_KEY`: without it these numbers can't be read.**

### Payroll calculation
All in `apps/backend/src/payroll/payroll.repository.ts` unless noted.
- [x] **FIX-11 (P1) The PF cap is out of date.** The code fixes it at ₹1,800 (12% of ₹15,000). The ceiling became ₹25,000 on 17 Sep 2026, making the cap ₹3,000. Fixed 24 Dec: ₹3,000 from October 2026, ₹1,800 before. **Ask the consultant about September 2026:** the ceiling changed mid-month, and the app uses the old one for the whole month.
- [x] **FIX-12 (P1) Basic is recognised only if its code is `BASIC` and it is a % of CTC.** With a flat Basic, PF and any "% of Basic" item become zero. Fixed 24 Dec: every earning whose code starts with `BASIC` counts, and PF can't be added to a structure without one.
- [ ] **FIX-13 (P1) Some component settings silently pay zero:** "% of gross" earnings are skipped, and "% of CTC" deductions come out as zero. Support them or block them.
- [x] **FIX-14 (P1) The same month can be paid twice** under two financial years. Derive the year from the month and make company + month unique.
- [x] **FIX-15 (P1) No part-month pay** for joiners, leavers or unpaid leave.
- [x] **FIX-16 (P1) Locked runs can be deleted.** The check looks for `approved`, which is not a valid status, and nothing sets a run to locked. The frontend has the same check.
- [ ] **FIX-17 (P1) Employees with no salary structure are paid Basic only,** with no deductions and no warning. The new frontend warns on the dashboard and payroll page; the calculation is unchanged.
- [ ] **FIX-18 (P1) Money uses floating-point arithmetic.** Use `decimal.js` (removed on 24 Dec because nothing used it; install it again for this) with one agreed rounding rule.
- [ ] **FIX-19 (P1) Backdated salary changes corrupt history.** The old assignment can end before it starts. `salary-structure.repository.ts`
- [ ] **FIX-20 (P1) A mid-month salary change** applies the newest rate to the whole month.

### Everyday bugs
- [x] **FIX-21 (P1) CTC edits are ignored** by the employee update API; optional fields also can't be cleared. `employees.controller.ts`
- [x] **FIX-22 (P1) The salary assignment dropdown loads only 20 employees.** `salary-structure.tsx`
- [x] **FIX-23 (P1) Payroll cards overstate totals 10x:** ₹10 lakh shows as "₹1.0Cr". `payroll.tsx`
- [x] **FIX-24 (P1) Failed salary assignment is hidden** when adding an employee, so they are later paid wrongly. `add-employee-form.tsx`
- [x] **FIX-25 (P1) The backend type-check fails** with 3 errors, all in `payroll.repository.ts`.
- [ ] **FIX-29 (P1) Adding two employees at the same moment fails for one of them,** because the next employee code comes from a count. Use a proper sequence. `employees.repository.ts`
- [x] **FIX-30 (P1) Payroll nearly hits the 5-second limit at 45 employees** (3.9 seconds on Supabase). Fixed 24 Dec: payslips are saved in bulk and the limit is 30 seconds. Recalculating 45 employees on Supabase now takes 1.0 to 1.8 seconds. `payroll.repository.ts`
- [ ] **FIX-26 (P2) Missing actions:** resetting a password and turning a login off or on are done (24 Dec). Still missing: editing a portal user, and resetting two-step sign-in for someone who loses their phone.
- [x] **FIX-27 (P2) The dashboard is fake data** in dollars.
- [x] **FIX-28 (P2) The README lacks the payroll endpoints.** Fixed 24 Dec: the README was brought up to date with every feature and endpoint. The frontend path and `CORS_ORIGIN` in `.env.example` are corrected.
- [ ] **FIX-31 (P2) A short database connection drop shows "An unexpected error occurred".** Seen twice on 24 Dec with Supabase. Retry safe requests and show a clearer message.

---

## 3. Flexible PF

### What works today
Create two salary structures, one with the PF component and one without, and assign each employee the right one. For people paid only a monthly Basic, choose "Basic only" and switch PF on or off. This is still a stopgap: there is no employer PF, and the reason for having no PF isn't recorded.

### Rules to know first
**"No PF" is not always a free choice.** As reported since 17 Sep 2026:

| Employee | PF position |
|---|---|
| PF wages up to ₹25,000 | Must be enrolled, if the company is covered by EPF. This includes people at ₹15,001-25,000 who could stay out before. |
| Above ₹25,000, never a member | Can stay out, or join voluntarily with the employer's agreement. |
| Above ₹25,000, already a member | Remains a member. |

- **Check now:** anyone on ₹15,001-25,000 without PF may have needed enrolling from 17 Sep 2026. The September return was reportedly due by 31 Oct 2026.
- PF wages are broadly Basic + DA. If excluded allowances exceed 50% of total pay, the excess is reportedly added back.
- We could not confirm the minimum company size for EPF (traditionally 20 employees) under the new rules. Ask the consultant.

| Contribution | Rate | At the ₹25,000 ceiling |
|---|---|---|
| Employee PF | 12% | ₹3,000 |
| Employer pension (EPS) | 8.33% | ₹2,083 |
| Employer PF | 3.67% (12% less EPS) | ₹917 |
| Employer insurance (EDLI) | 0.5% | ₹125 |
| Employer admin charge | 0.5% | ₹125 (reported ₹500 monthly minimum per company) |

### To build
- [ ] **PF-01 (P1) PF settings per employee,** with start and end dates so past payslips never change:
  - Status: covered, not covered, or voluntary
  - Reason and signed declaration when not covered
  - UAN, PF number and joining date
  - Wage basis: limited to the ceiling, or actual Basic
  - Extra voluntary contribution (VPF)
  - Eligible for pension (EPS): yes or no
- [ ] **PF-02 (P1) (partly done: the PF ceilings are dated, but in `payroll-calculation.ts`, not in a table) Dated table of statutory rates and ceilings,** so a rule change is a data entry, not a code change. September 2026 needs both ceilings.
- [ ] **PF-03 (P1) Company PF settings:** registered or not, establishment code, default wage basis, employer PF inside or on top of CTC.
- [ ] **PF-04 (P1) The calculation follows the employee's setting,** so one salary structure serves people with and without PF.
- [ ] **PF-05 (P1) Employer contributions** calculated, stored and shown separately. If inside CTC, reduce the balancing allowance to match.
- [ ] **PF-06 (P1) Warning, not a block,** when someone at or under the ceiling is marked "not covered": require a reason and record who approved it.
- [ ] **PF-07 (P1) Tests** for each case: covered, not covered, voluntary, above the ceiling, mid-month change.
- [ ] **PF-08 (P2) Use the same pattern for ESI, Professional Tax and Labour Welfare Fund.**

---

## 4. Making it a real payroll system

### Stage 1: a correct monthly payroll (P1)
- [x] **PAY-01** Move the calculation into a standalone module, tested against hand-checked payslips.
- [ ] **PAY-02** Run stages: draft → review → approved → locked → paid. Locked runs can't be edited or deleted. *Draft and locked are done (24 Dec); the screens call them Draft and Confirmed, and an admin can reopen with a reason. Review, approved and paid are not.*
- [ ] **PAY-03** Store the inputs and rates used by each run, so any payslip can be explained later.
- [x] **PAY-04** Monthly inputs screen: paid days, unpaid leave, overtime, bonus, one-off additions and deductions. Manual entry or Excel upload is enough at first. *Done 24 Dec, entered by hand. There is no Excel upload.*
- [ ] **PAY-05** Review screen before approval: compare with last month and flag missing bank details, missing structures and negative pay.
- [ ] **PAY-06** ESI: reported as 0.75% employee and 3.25% employer, for wages up to ₹21,000 (₹25,000 for persons with disabilities). *Employee share done 24 Dec, on gross pay. **Ask the consultant** whether gross or the new Labour Code wage applies. Not done: employer share, the higher limit for disabilities.*
- [ ] **PAY-07** Professional Tax and Labour Welfare Fund by state. *Professional tax done 24 Dec for Andhra Pradesh, Assam, Gujarat, Karnataka, Maharashtra, Telangana and West Bengal, from payroll guides: check them against the official slabs. Other states need a fixed deduction. Labour Welfare Fund is not done.*
- [ ] **PAY-08** Income tax (TDS): old or new regime per employee, projected over the year. *New regime for 2026-27 done 24 Dec. For the old regime, enter a fixed monthly amount. New slabs are needed each April.*
- [ ] **PAY-09** Collect encrypted bank details and generate a bank payment file.
- [ ] **PAY-10** Payslips made on the server and stored, with real paid days, UAN and year-to-date totals. Today they show "-" for days and label the generation date as the payment date.
- [ ] **PAY-11** Company profile: legal name, address, logo, PAN, TAN, PF and ESI codes.
- [ ] **PAY-12** Import employees from Excel with an error report, plus edit and exit screens.
- [ ] **PAY-13** Audit trail for salary, bank, PF and payroll changes. Only register, login and logout are recorded now.

**Ready when:** one full month run in parallel with the company's current method matches to the rupee.

### Stage 2: compliance and corrections (P2)
- [ ] **PAY-14** PF return (ECR) file, ESI contribution file and Professional Tax reports.
- [ ] **PAY-15** Quarterly salary TDS return and annual certificate. From 1 Apr 2026 these are reported as **Form 138** (was 24Q) and **Form 130** (was Form 16); the spec still uses the old names.
- [ ] **PAY-16** Arrears, bonus and supplementary runs.
- [ ] **PAY-17** Full and final settlement: notice, leave encashment, gratuity.
- [ ] **PAY-18** Reports: salary register, PF/ESI registers, bank reconciliation, cost by department.
- [ ] **PAY-19** Employee self-service: own payslips (done 24 Dec) and tax declarations (not yet).
- [ ] **PAY-20** Review salary structures against the new "wages" definition (50% rule).

### Stage 3: wider HR features (P3)
- [ ] **PAY-21** Attendance, shifts, holidays and leave feeding payroll. Done 25 Dec: check-in and check-out, holidays, leave entered by HR, and unpaid days suggested to payroll. Not yet: shifts, overtime from hours, leave requests and balances, limits on where people can check in.
- [ ] **PAY-22** Loans, advances and reimbursements.
- [ ] **PAY-23** Accounting export (Tally, Zoho Books), notifications, manager approvals.

### Running it safely
- [ ] **OPS-01 (P0)** Automated tests. Security tests exist (`npm run test:api`); so do pay calculation tests with hand-checked figures.
- [ ] **OPS-02 (P1)** Automatic checks on every push: type-check, tests, build.
- [ ] **OPS-03 (P1)** Encrypted daily backups with a tested restore.
- [ ] **OPS-04 (P1)** HTTPS hosting, managed secrets, a separate test environment, error monitoring. Set `TRUST_PROXY=1` behind the host's proxy.
- [ ] **OPS-05 (P2)** Run large payrolls as background jobs. Redis is configured but unused.

---

## 5. Frontend rebuild without Refine

**Current state (24 Dec 2026):** the new app is in `apps/frontend`, without Refine; its `README.md` explains the structure. The old `frontend/` folder was deleted on 24 Dec 2026.

| Refine did this | Replaced with |
|---|---|
| Data loading and saving | TanStack Query plus one shared API client |
| Tables | TanStack Table (already installed) |
| Forms | React Hook Form + Zod (already installed) |
| Login state and route guards | Small auth provider + React Router |
| Menu and permissions | One navigation file with roles |
| Notifications | Sonner (already installed) |
| Command menu | Not rebuilt |

Keep React, Vite, Tailwind and the shadcn/ui building blocks, restyled. They don't depend on Refine.

- [x] **UI-01 (P1)** Agree the design direction: colours, type, spacing, and sample screens for payroll, employee and dashboard.
- [x] **UI-02 (P1)** Shared API client with automatic session refresh (solves FIX-08) and consistent errors. It replaces three copies of `apiFetch` and the hardcoded API address.
- [x] **UI-03 (P1)** New auth provider, route guards and app layout. Pages must check roles, not just the sidebar.
- [x] **UI-04 (P1)** Core components: table, form fields, money display, status badge, empty/loading/error states.
- [x] **UI-05 (P1)** Rebuild in order: login → employees → salary structure → payroll → users → dashboard.
- [ ] **UI-06 (P1)** Employee profile page: personal, job, salary history, tax/PF/bank are done. Still missing: payslips, and PF settings (PF-01).
- [ ] **UI-07 (P1)** Payroll as guided steps: inputs → review → approve → pay → payslips.
- [x] **UI-08 (P2)** Delete the old `frontend/` folder, which removes all `@refinedev/*` packages, the `refine-ui` folder and unused components.
- [ ] **UI-09 (P2)** Unfinished pages (attendance, calendar, reports) are out of the menu, and mobile and dark mode were checked. Still to do: a full keyboard and contrast check.

---

## 6. Suggested order

1. **Make it safe:** FIX-01 to FIX-05, FIX-25, OPS-01
2. **Make pay correct:** FIX-11 to FIX-20, PF-01 to PF-07, PAY-01 to PAY-03
3. **Replace the frontend:** UI-01 to UI-07. Settle the PF and payroll API first so screens aren't built twice.
4. **Finish Stage 1,** then run one month in parallel with the current method
5. **Go live,** then Stage 2

Don't fix Refine-specific screen bugs separately (FIX-22 to FIX-24, FIX-26, FIX-27) unless the current screens will be used meanwhile; the rebuild replaces them.

---

## 7. Test results, 23 Dec 2026

Run against Supabase with made-up data: two companies, 53 employees.

**Works:** register, sign in, add employee, salary components and structures, assignment, payroll run, payslip PDF. Pay for people with PF and without PF matched hand calculations (using the app's old PF cap). Employee and payroll data stayed separate between companies.

**Confirmed problems** (FIX-01, 02, 03, 04 and 07 were fixed on 24 Dec and retested)
| ID | What happened |
|---|---|
| FIX-01 | An employee read everyone's salaries, created an admin account and deleted a payroll run. |
| FIX-02 | Company A's user list showed 46 users from company B. |
| FIX-03 | Company A assigned company B's salary structure to its own employee. |
| FIX-04 | A deactivated user signed in and became active again. |
| FIX-07 | A user added with capital letters in their email could not sign in. |
| FIX-11 | PF on Basic of ₹25,000 was ₹1,800 instead of ₹3,000. |
| FIX-12 | With a fixed Basic of ₹20,000, Basic showed as 0 and no PF was deducted. |
| FIX-14 | December 2026 was generated twice, under two financial years. |
| FIX-15 | Someone who joined on 16 December got the full month's pay. |
| FIX-17 | Someone with a CTC but no structure or Basic was paid ₹0 with no warning. |
| FIX-21 | A CTC edit reported success but was not saved. |
| FIX-22 | The assignment dropdown request returned 20 of 45 employees. |
| FIX-29 | Two employees added at once: one failed. |
| FIX-30 | Payroll for 45 employees took 3.9 seconds of the 5 allowed. |

**Not tested on 23 Dec:** Google login, MFA, session expiry, the add-employee and salary forms on screen (their API was tested), mobile.

**Clean up before real use:** delete the TEST companies. Test logins are in `.env.test.local` (ignored by git).

---

## Sources
- PF ceiling: [Corp Law Updates](https://www.corplawupdates.in/updates/epfo-wage-ceiling-rs-25000-cabinet-approval-2026), [Chambers](https://chambers.com/articles/epf-wage-ceiling-raised-to-25-000-september-2026-transition-employer-compliance), [CAclubindia](https://www.caclubindia.com/articles/epf-wage-ceiling-increased-to-rs-25000-from-rs-15000-new-rules-from-17th-september-2026-56352.asp). They cite Notification S.O. 5109(E), 17 Sep 2026. The [Labour Ministry release](https://www.labour.gov.in/static/uploads/2026/09/4f607a88c5342aeb980c6b999997caab.pdf) could not be opened to confirm.
- Tax and ESI rules used on 24 Dec 2026: [HR Tailor (ESI)](https://hrtailor.com/esic-wage-ceiling-2026-employer-guide/), [Fundraksha (TDS)](https://www.fundraksha.com/payroll/tds-on-salary), [Verdeshell](https://hrms.verdeshell.com/guides/professional-tax-slabs-by-state) and [SatinHR](https://satinhr.com/blog/professional-tax-slab-state-wise/) (professional tax). None is an official notification.
- ESI: [Corp Law Updates](https://www.corplawupdates.in/updates/esi-wage-ceiling-21000-code-social-security-2026), [SCC Online](https://www.scconline.com/blog/post/2026/11/23/esi-wage-ceiling-social-security-code-2026/) (search summaries only)
- Income tax forms: [Taxmann](https://www.taxmann.com/post/blog/tds-on-salary-section-392-income-tax-act-2025), [India Briefing](https://www.india-briefing.com/news/form-130-tds-certificate-salary-income-tax-act-2025-45463.html/) (search summaries only)
- Full product scope: `requirements&plan/Payroll_Portal_Spec.docx`. Its PF ceiling and tax form names predate the 2026 changes.

## Change log
| Date | Change |
|---|---|
| 23 Dec 2026 | Log created. No code changed. |
| 23 Dec 2026 | Supabase connected and tables created. Full flow tested; results in section 7. FIX-29 and FIX-30 added, FIX-09 corrected. |
| 24 Dec 2026 | Security fixes: roles on every route, company isolation through a restricted database role (`payroll_app`), ownership checks, deactivated users, Google sign-in, lowercase emails, MFA code field on sign-in. Backend type-check passes. 10 security tests added. FIX-16: locked runs can no longer be deleted; locking itself is PAY-02. |
| 24 Dec 2026 | New frontend in `apps/frontend`: sign-in, dashboard, employees, salary structure, payroll, users and settings, all checked in a browser. Backend: employee edits now save the CTC and cleared fields, and a wrong two-step code gives a clear error. Google sign-in confirmed by the owner on the old frontend. |
| 24 Dec 2026 | Basic only salaries added (migration `20261224010000_basic_only_salary`, applied to Supabase). The pay calculation moved to `payroll-calculation.ts` with 5 tests; PF cap and fixed Basic corrected. Existing payroll runs keep their old figures until they are deleted and run again. |
| 24 Dec 2026 | Every table column can be sorted, including PF and salary on Employees. Fixed two ordering bugs: rows could repeat or go missing between pages when sorting by status or department, and the salary shown could differ from the one paid when two started on the same day. The app now shows each company's own name instead of Kompkon. |
| 24 Dec 2026 | Departments page added (migration `20261224020000_departments`, applied to Supabase): one list per company, used by the employee forms and filters. An employee can only have a department from the list; renaming one updates its employees, but not payslips already generated. Every table has an Export Excel button (`write-excel-file`), which replaces the payroll CSV. |
| 24 Dec 2026 | Employees and payroll runs now have a random UUID, used by the API and page addresses (migration `20261224030000_public_ids`, applied to Supabase). Employee codes stay EMP001. Old addresses such as `/employees/2` no longer open. |
| 24 Dec 2026 | Backend cleanup with no change in behaviour, except that a wrong or malformed ID now gives 404: repeated sign-in checks, page/sort reading and money conversion became shared helpers, and `any` was replaced with real types. Removed unused code, the empty seed script, the unused money helpers in `packages/shared`, `decimal.js` and `pino-http`. READMEs rewritten to match the code. Departments moved above Employees in the menu. The old `frontend/` folder was deleted (UI-08); its committed files are still in git history. |
| 24 Dec 2026 | Clients, Projects, Domains and VMs added for company admins (migration `20261224040000_business`, applied to Supabase; `src/business` in the backend, `features/business` in the frontend). Domains and VMs link to a project or a client; the dashboard warns 30 days before a domain or VM is due and once the date has passed. Records only: nothing connects to registrars or servers. Not included yet: choosing per company which modules are on, project teams, tasks, invoices, and email reminders. |
| 24 Dec 2026 | Payroll can be locked by a company admin (migration `20261224050000_lock_payroll`, applied to Supabase). Locking makes the month final and shows each employee their own payslips; drafts stay hidden. The database refuses changes to a locked run and any edit of a payslip. Unlocking needs a reason and is written to the audit log. A month can now only be run once, under its correct financial year (FIX-14). Draft PDFs say "Draft payslip". |
| 24 Dec 2026 | Pay now follows the days worked (migration `20261224060000_paid_days`, applied to Supabase). Joiners and leavers are paid from joining to their last working day, less unpaid leave entered on the Payroll page; one day is the monthly amount ÷ calendar days in the month. Earnings are cut first, then PF is 12% of the Basic earned, up to the full wage ceiling; fixed deductions stay whole unless nothing was earned. Employees have a "Last working day", which is required when marking them Terminated. Drafts can be recalculated in place; leave is kept in `unpaid_leave`, apart from the run. Still open: a salary change during a month uses the newest salary for the whole month. |
| 24 Dec 2026 | Logins, one-off pay, taxes and encryption (migrations `20261224070000_logins_adjustments_taxes` and `20261224080000_only_encrypted_numbers`, applied to Supabase). A password set by someone else must be replaced at first sign-in; HR and admins can reset an employee's password or turn off their login, which ends their sessions within 15 seconds. Bonuses, overtime, advances, fines and reimbursements can be added to a draft month. ESI, professional tax and TDS are off until an admin turns them on in Settings. PAN, PF and ESI numbers were encrypted. "Lock" is now "Confirm payroll" (green) and "Unlock" is "Reopen"; the API paths keep the old names. The app is called PeopleDesk, with a new sign-in page. 37 backend tests pass, and the screens were checked as admin, HR and employee in TEST Company B. |
| 24 Dec 2026 | Company logos (migration `20261224090000_company_logo`, applied to Supabase). A logo can be added when creating a company, or changed and removed by an admin in Settings. In the menu it takes the place of the icon and company name, and it is on payslip PDFs; companies without one keep the default icon and name. The browser shrinks PNG, JPG and WebP files to a small PNG, which is stored in the database; the backend refuses anything else. |
| 24 Dec 2026 | Every company starts with three salary structures: With PF, No PF and Fixed Basic with PF (`starter-salaries.ts`; migration `20261224100000_starter_salaries` gave them to companies that had none). Structures and components can be deleted once unused; ones that earlier salaries or payslips need are hidden instead (migration `20261224110000_delete_salaries`). Both applied to Supabase. README brought up to date and `GETTING_STARTED.txt` added. 40 backend tests pass. |
| 24 Dec 2026 | Payslip PDF redesigned after the user's sample: centred logo, title and company name, details in two columns, one bordered table with totals and net pay, net pay in words, signature lines, and a DRAFT mark until payroll is confirmed. It now shows the joining date, PAN, PF and ESI numbers and bank, read from the employee record, and uses the app's Inter font so it can print ₹. Admins can set the company address in Settings, up to 4 lines; it is printed under the company name (migration `20261224120000_company_address`, applied to Supabase). |
| 25 Dec 2026 | Roles, masters and attendance (migrations `20261225000000_roles`, `20261225010000_masters` and `20261225020000_attendance`, applied to Supabase; all 64 logins kept their access). Routes and pages now ask for permissions, and each company ticks them per role. HR and admins can be employees with the login they have. New lists: designations, work locations (which replace the state on each employee), holidays and leave types, plus days off and the format of employee codes. Attendance is off until an admin turns it on. 59 backend tests pass, and the screens were checked as admin, HR, a limited role and an employee in TEST Company B, which was put back afterwards. |
| 25 Dec 2026 | Request limits for the whole API, by internet address and by person, answered with 429 (`rate-limit.middleware.ts`; table in the README). Wrong two-step codes now count towards the account lock, and many guesses at once can't get past it. The server no longer believes a made-up visitor address: `TRUST_PROXY` is 0 unless a host needs it. Employee codes can be typed when adding or editing someone, for companies moving from another system. 66 backend tests pass. |
| 25 Dec 2026 | Coloured stat cards; pay keeps its chart colours. The dashboard now counts someone who is leaving until their last working day, like attendance does. |
| 25 Dec 2026 | Dashboard: counts of clients, projects, domains and VMs, instead of the PF card. Every card opens its page. Projects can be filtered by overdue or due soon. |
| 25 Dec 2026 | Holidays can be ticked off a ready-made list and added at once. 2027 dates come from the central government order of 16 July 2026. **To do every July:** add the next year's festival dates (`indian-holidays.ts`). |
