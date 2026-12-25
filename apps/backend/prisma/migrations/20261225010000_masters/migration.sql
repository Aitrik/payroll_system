-- Lists each company keeps for itself: designations, work locations, holidays and leave types.
CREATE TABLE designations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL
);
CREATE UNIQUE INDEX designations_company_id_name_key ON designations (company_id, name);
CREATE UNIQUE INDEX designations_company_id_lower_name_key ON designations (company_id, lower(name));

CREATE TABLE work_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  -- For professional tax. Empty means the company's state, NONE means there is no such tax there.
  state TEXT
);
CREATE UNIQUE INDEX work_locations_company_id_name_key ON work_locations (company_id, name);
CREATE UNIQUE INDEX work_locations_company_id_lower_name_key ON work_locations (company_id, lower(name));

CREATE TABLE holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  date DATE NOT NULL,
  name TEXT NOT NULL
);
CREATE UNIQUE INDEX holidays_company_id_date_key ON holidays (company_id, date);

CREATE TABLE leave_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  -- A few letters for the month view, such as CL.
  code TEXT NOT NULL,
  paid BOOLEAN NOT NULL,
  -- False once deleted, when attendance still uses it.
  is_active BOOLEAN NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX leave_types_company_id_id_key ON leave_types (company_id, id);
CREATE UNIQUE INDEX leave_types_active_name_key ON leave_types (company_id, lower(name)) WHERE is_active;
CREATE UNIQUE INDEX leave_types_active_code_key ON leave_types (company_id, lower(code)) WHERE is_active;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['designations', 'work_locations', 'holidays', 'leave_types'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I TO payroll_app
         USING (company_id = nullif(current_setting(''app.current_company_id'', true), '''')::bigint)
         WITH CHECK (company_id = nullif(current_setting(''app.current_company_id'', true), '''')::bigint)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO payroll_app', t);
  END LOOP;
END $$;

INSERT INTO leave_types (company_id, name, code, paid)
SELECT c.id, l.name, l.code, l.paid FROM companies c
CROSS JOIN (VALUES ('Casual leave', 'CL', true), ('Sick leave', 'SL', true), ('Unpaid leave', 'UL', false)) AS l (name, code, paid);

-- Designations work like departments: chosen from the list, and renamed for everyone at once.
UPDATE employees SET designation = nullif(regexp_replace(btrim(designation), '\s+', ' ', 'g'), '') WHERE designation IS NOT NULL;
INSERT INTO designations (company_id, name)
SELECT DISTINCT ON (company_id, lower(designation)) company_id, designation
FROM employees WHERE designation IS NOT NULL ORDER BY company_id, lower(designation), id;
UPDATE employees e SET designation = d.name FROM designations d
WHERE d.company_id = e.company_id AND lower(d.name) = lower(e.designation) AND d.name <> e.designation;
ALTER TABLE employees ADD CONSTRAINT employees_company_id_designation_fkey
  FOREIGN KEY (company_id, designation) REFERENCES designations (company_id, name) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX employees_company_id_designation_idx ON employees (company_id, designation);

-- The professional tax state moves from each person to the place they work at.
ALTER TABLE employees ADD COLUMN work_location TEXT;
INSERT INTO work_locations (company_id, name, state)
SELECT DISTINCT company_id, CASE work_state
    WHEN 'AP' THEN 'Andhra Pradesh' WHEN 'AS' THEN 'Assam' WHEN 'GJ' THEN 'Gujarat' WHEN 'KA' THEN 'Karnataka'
    WHEN 'MH' THEN 'Maharashtra' WHEN 'TG' THEN 'Telangana' WHEN 'WB' THEN 'West Bengal'
    WHEN 'NONE' THEN 'No professional tax' ELSE work_state END, work_state
FROM employees WHERE work_state IS NOT NULL;
UPDATE employees e SET work_location = l.name FROM work_locations l WHERE l.company_id = e.company_id AND l.state = e.work_state;
ALTER TABLE employees ADD CONSTRAINT employees_company_id_work_location_fkey
  FOREIGN KEY (company_id, work_location) REFERENCES work_locations (company_id, name) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX employees_company_id_work_location_idx ON employees (company_id, work_location);
ALTER TABLE employees DROP COLUMN work_state;

ALTER TABLE companies
  -- 0 is Sunday, 6 is Saturday.
  ADD COLUMN days_off SMALLINT[] NOT NULL DEFAULT '{0}',
  ADD COLUMN alternate_saturdays_off BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN employee_code_prefix TEXT NOT NULL DEFAULT 'EMP',
  ADD COLUMN employee_code_digits SMALLINT NOT NULL DEFAULT 3,
  ADD CONSTRAINT companies_days_off_check CHECK (days_off <@ '{0,1,2,3,4,5,6}'::smallint[] AND cardinality(days_off) < 7),
  ADD CONSTRAINT companies_employee_code_check CHECK (length(employee_code_prefix) <= 10 AND employee_code_digits BETWEEN 1 AND 6);
GRANT UPDATE (days_off, alternate_saturdays_off, employee_code_prefix, employee_code_digits) ON companies TO payroll_app;
