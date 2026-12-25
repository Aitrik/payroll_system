-- Each company sets up its own roles and what they allow. "Company admin" and "Employee"
-- always exist and can't be changed. HR becomes an ordinary role that can.
CREATE TYPE role_kind AS ENUM ('admin', 'employee', 'custom');
CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  kind role_kind NOT NULL DEFAULT 'custom',
  permissions TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Admins can do everything and employees nothing extra, so neither has a list to go wrong.
  CONSTRAINT roles_fixed_kinds_have_no_list CHECK (kind = 'custom' OR permissions = '{}')
);
CREATE UNIQUE INDEX roles_company_id_id_key ON roles (company_id, id);
CREATE UNIQUE INDEX roles_company_id_lower_name_key ON roles (company_id, lower(name));
CREATE UNIQUE INDEX roles_one_of_each_kind_key ON roles (company_id, kind) WHERE kind <> 'custom';

ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON roles TO payroll_app
  USING (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint)
  WITH CHECK (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint);
-- The kind of a role never changes, so no role can be turned into an admin one.
GRANT SELECT, DELETE ON roles TO payroll_app;
GRANT INSERT (id, company_id, name, permissions, created_at, updated_at) ON roles TO payroll_app;
GRANT UPDATE (name, permissions, updated_at) ON roles TO payroll_app;

-- HR keeps exactly what it could do before, and can also look after the masters and attendance.
INSERT INTO roles (company_id, name, kind, permissions)
SELECT c.id, r.name, r.kind::role_kind, r.permissions
FROM companies c CROSS JOIN (VALUES
  ('Company admin', 'admin', '{}'::text[]),
  ('Employee', 'employee', '{}'::text[]),
  ('HR', 'custom', ARRAY['employees.view', 'employees.manage', 'logins.manage', 'salaries.view', 'salaries.manage',
    'payroll.prepare', 'attendance.view', 'attendance.manage', 'masters.manage'])
) AS r (name, kind, permissions);

ALTER TABLE users ADD COLUMN role_id UUID;
UPDATE users u SET role_id = r.id FROM roles r
WHERE r.company_id = u.company_id
  AND r.name = CASE u.role::text WHEN 'company_admin' THEN 'Company admin' WHEN 'hr' THEN 'HR' ELSE 'Employee' END;
ALTER TABLE users ALTER COLUMN role_id SET NOT NULL,
  ADD CONSTRAINT users_role_fkey FOREIGN KEY (company_id, role_id) REFERENCES roles (company_id, id)
    ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX users_company_id_role_id_idx ON users (company_id, role_id);
ALTER TABLE users DROP COLUMN role;
DROP TYPE "UserRole";

-- One login belongs to at most one employee, so HR and admins can be paid with the login they have.
CREATE UNIQUE INDEX employees_user_id_key ON employees (user_id);
ALTER TABLE employees ADD CONSTRAINT employees_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE;
