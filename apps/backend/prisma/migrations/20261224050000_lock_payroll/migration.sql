-- Locking a payroll run makes it final and shows its payslips to employees.
ALTER TABLE payroll_runs
  ADD COLUMN locked_at TIMESTAMP(3),
  ADD COLUMN locked_by BIGINT;

-- The app may only unlock a locked run, not change or delete it, whatever its code does.
-- Other logins can still delete a whole company.
CREATE FUNCTION protect_locked_payroll_run() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'payroll_app' AND OLD.status = 'locked' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'A locked payroll run cannot be deleted';
    ELSIF NEW.status = 'locked' OR
      (NEW.period, NEW.financial_year, NEW.employee_count, NEW.total_gross_paise, NEW.total_deductions_paise, NEW.total_net_paise)
      IS DISTINCT FROM
      (OLD.period, OLD.financial_year, OLD.employee_count, OLD.total_gross_paise, OLD.total_deductions_paise, OLD.total_net_paise) THEN
      RAISE EXCEPTION 'A locked payroll run cannot be changed';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_locked_payroll_run BEFORE UPDATE OR DELETE ON payroll_runs
  FOR EACH ROW EXECUTE FUNCTION protect_locked_payroll_run();

-- Payslips are never edited. Deleting a run still removes them.
REVOKE UPDATE, DELETE ON payroll_run_lines, payroll_line_salary_components FROM payroll_app;
