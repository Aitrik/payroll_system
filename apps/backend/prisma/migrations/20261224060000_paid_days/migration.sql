-- Unpaid leave for each employee and month. It is kept apart from the payroll run, so it
-- survives when a draft is worked out again.
CREATE TABLE unpaid_leave (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  employee_id BIGINT NOT NULL,
  period TEXT NOT NULL,
  days NUMERIC(3,1) NOT NULL CHECK (days > 0 AND days <= 31),
  updated_at TIMESTAMP(3) NOT NULL,
  updated_by BIGINT,
  CONSTRAINT unpaid_leave_employee_fkey FOREIGN KEY (company_id, employee_id)
    REFERENCES employees (company_id, id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX unpaid_leave_company_id_period_employee_id_key ON unpaid_leave (company_id, period, employee_id);

ALTER TABLE unpaid_leave ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON unpaid_leave TO payroll_app
  USING (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint)
  WITH CHECK (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint);
GRANT SELECT, INSERT, UPDATE, DELETE ON unpaid_leave TO payroll_app;
GRANT USAGE ON SEQUENCE unpaid_leave_id_seq TO payroll_app;

-- The days behind each payslip. Empty on payslips made before this.
ALTER TABLE payroll_run_lines
  ADD COLUMN month_days INTEGER,
  ADD COLUMN paid_days NUMERIC(3,1),
  ADD COLUMN unpaid_leave_days NUMERIC(3,1);
