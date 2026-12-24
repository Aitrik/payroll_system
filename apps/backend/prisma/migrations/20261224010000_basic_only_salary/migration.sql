-- "Basic only" salaries: a monthly Basic for one employee, with PF on or off, and no
-- salary structure or CTC. Existing salaries are unchanged.
ALTER TABLE employee_salary_assignments
  ALTER COLUMN salary_structure_id DROP NOT NULL,
  ADD COLUMN monthly_basic_paise BIGINT,
  ADD COLUMN pf_applicable BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT salary_is_structure_or_basic CHECK (
    (salary_structure_id IS NOT NULL AND monthly_basic_paise IS NULL AND NOT pf_applicable)
    OR (salary_structure_id IS NULL AND monthly_basic_paise > 0)
  );

-- Payslip lines of a Basic only salary have no component to point to. They keep their
-- own name, code and type, like every other line.
ALTER TABLE payroll_line_salary_components ALTER COLUMN component_id DROP NOT NULL;
