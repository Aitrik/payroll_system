-- A managed list of departments for each company. employees.department still holds the
-- name, but it must now be one from the list. Renaming a department renames it on its
-- employees; one that has employees can't be deleted.
CREATE TABLE departments (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX departments_company_id_name_key ON departments (company_id, name);
-- "Sales" and "sales" are the same department.
CREATE UNIQUE INDEX departments_company_id_lower_name_key ON departments (company_id, lower(name));

ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON departments TO payroll_app
  USING (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint)
  WITH CHECK (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint);
GRANT SELECT, INSERT, UPDATE, DELETE ON departments TO payroll_app;
GRANT USAGE ON SEQUENCE departments_id_seq TO payroll_app;

-- Fill the list from the departments already typed on employees.
UPDATE employees SET department = nullif(regexp_replace(btrim(department), '\s+', ' ', 'g'), '')
WHERE department IS NOT NULL;

INSERT INTO departments (company_id, name, updated_at)
SELECT DISTINCT ON (company_id, lower(department)) company_id, department, CURRENT_TIMESTAMP
FROM employees WHERE department IS NOT NULL
ORDER BY company_id, lower(department), id;

UPDATE employees e SET department = d.name FROM departments d
WHERE d.company_id = e.company_id AND lower(d.name) = lower(e.department) AND d.name <> e.department;

ALTER TABLE employees ADD CONSTRAINT employees_company_id_department_fkey
  FOREIGN KEY (company_id, department) REFERENCES departments (company_id, name)
  ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX employees_company_id_department_idx ON employees (company_id, department);
