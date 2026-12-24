-- A deleted component that old payslips or salaries still need is kept as inactive,
-- so its code must be free for a new one.
DROP INDEX "salary_components_company_id_code_key";
CREATE UNIQUE INDEX "salary_components_company_id_code_key" ON "salary_components" ("company_id", "code") WHERE "is_active";
