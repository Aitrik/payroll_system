-- Company isolation that the database really enforces.
--
-- The login the app connects with (postgres on Supabase, neondb_owner on Neon, the
-- Docker superuser) bypasses row-level security. So company-scoped work now switches
-- to payroll_app inside each transaction (see withTenant in common/database/prisma.ts).
-- payroll_app cannot log in, needs no password, and is always subject to the policies.
--
-- WHEN ADDING A TABLE with a company_id: enable RLS, add a tenant_isolation policy and
-- grant payroll_app access. Without the grant, requests fail instead of leaking.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'payroll_app') THEN
    CREATE ROLE payroll_app NOLOGIN;
  END IF;
  EXECUTE format('GRANT payroll_app TO %I', current_user);
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO payroll_app', current_schema());
END $$;

-- Replace the old policies, which any session could switch off with app.bypass_rls.
DO $$
DECLARE
  t text;
  p record;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'refresh_tokens', 'audit_log', 'employees', 'payroll_runs', 'payroll_run_lines',
    'salary_components', 'salary_structures', 'salary_structure_components',
    'employee_salary_assignments', 'payroll_line_salary_components'
  ] LOOP
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = current_schema() AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON %I', p.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I TO payroll_app
         USING (company_id = nullif(current_setting(''app.current_company_id'', true), '''')::bigint)
         WITH CHECK (company_id = nullif(current_setting(''app.current_company_id'', true), '''')::bigint)', t);
  END LOOP;
END $$;

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON companies TO payroll_app
  USING (id = nullif(current_setting('app.current_company_id', true), '')::bigint);

-- Only the access the app uses. The audit log can be added to, never changed.
GRANT SELECT ON companies TO payroll_app;
GRANT SELECT, INSERT ON audit_log TO payroll_app;
GRANT SELECT, INSERT, UPDATE ON users, refresh_tokens, employees TO payroll_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  payroll_runs, payroll_run_lines, payroll_line_salary_components, salary_components,
  salary_structures, salary_structure_components, employee_salary_assignments TO payroll_app;
GRANT USAGE ON SEQUENCE
  users_id_seq, refresh_tokens_id_seq, audit_log_id_seq, employees_id_seq, payroll_runs_id_seq,
  payroll_run_lines_id_seq, payroll_line_salary_components_id_seq, salary_components_id_seq,
  salary_structures_id_seq, salary_structure_components_id_seq,
  employee_salary_assignments_id_seq TO payroll_app;

-- Sign-in looks emails up in lowercase, so accounts saved with capitals could never sign in.
UPDATE users u SET email = lower(u.email)
WHERE u.email <> lower(u.email)
  AND NOT EXISTS (
    SELECT 1 FROM users o WHERE o.company_id = u.company_id AND o.id <> u.id AND lower(o.email) = lower(u.email)
  );
