-- Logins: people choose their own password, and old sessions can be ended at once.
ALTER TABLE users
  ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN sessions_from TIMESTAMP(3);

-- Which deductions each company makes. All off until an admin chooses.
ALTER TABLE companies
  ADD COLUMN esi_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN tds_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN professional_tax_state TEXT,
  ADD COLUMN deductions_set_at TIMESTAMP(3);
GRANT UPDATE (esi_enabled, tds_enabled, professional_tax_state, deductions_set_at, updated_at) ON companies TO payroll_app;

-- Only for people who work in another state than the company's.
ALTER TABLE employees ADD COLUMN work_state TEXT;

-- What counts as salary income in the payslip. Empty on payslips made before this.
ALTER TABLE payroll_run_lines
  ADD COLUMN taxable_paise BIGINT,
  -- Earlier pay this year is unknown, so the income tax may be too low.
  ADD COLUMN tax_check BOOLEAN NOT NULL DEFAULT false;

-- Bonuses, advances, fines and so on for one month. Kept apart from the run, like unpaid leave.
CREATE TYPE pay_adjustment_kind AS ENUM (
  'bonus', 'incentive', 'overtime', 'arrears', 'reimbursement', 'advance_paid',
  'advance_recovery', 'fine', 'other_deduction'
);
CREATE TABLE pay_adjustments (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  employee_id BIGINT NOT NULL,
  period TEXT NOT NULL,
  kind pay_adjustment_kind NOT NULL,
  label TEXT,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by BIGINT,
  CONSTRAINT pay_adjustments_employee_fkey FOREIGN KEY (company_id, employee_id)
    REFERENCES employees (company_id, id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX pay_adjustments_company_id_period_idx ON pay_adjustments (company_id, period);

-- How each person's income tax is worked out in a financial year.
CREATE TYPE tds_method AS ENUM ('automatic', 'fixed', 'none');
CREATE TABLE employee_tax_details (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  employee_id BIGINT NOT NULL,
  financial_year TEXT NOT NULL,
  method tds_method NOT NULL DEFAULT 'automatic',
  fixed_monthly_paise BIGINT NOT NULL DEFAULT 0 CHECK (fixed_monthly_paise >= 0),
  earlier_income_paise BIGINT NOT NULL DEFAULT 0 CHECK (earlier_income_paise >= 0),
  earlier_tds_paise BIGINT NOT NULL DEFAULT 0 CHECK (earlier_tds_paise >= 0),
  updated_at TIMESTAMP(3) NOT NULL,
  updated_by BIGINT,
  CONSTRAINT employee_tax_details_employee_fkey FOREIGN KEY (company_id, employee_id)
    REFERENCES employees (company_id, id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX employee_tax_details_company_id_employee_id_financial_year_key
  ON employee_tax_details (company_id, employee_id, financial_year);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['pay_adjustments', 'employee_tax_details'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I TO payroll_app
         USING (company_id = nullif(current_setting(''app.current_company_id'', true), '''')::bigint)
         WITH CHECK (company_id = nullif(current_setting(''app.current_company_id'', true), '''')::bigint)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO payroll_app', t);
    EXECUTE format('GRANT USAGE ON SEQUENCE %I TO payroll_app', t || '_id_seq');
  END LOOP;
END $$;
