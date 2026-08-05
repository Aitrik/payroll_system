-- Row-Level Security policy for employee master tenant isolation.

ALTER TABLE employees ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'employees'
      AND policyname = 'tenant_isolation_employees'
  ) THEN
    CREATE POLICY tenant_isolation_employees ON employees
      USING (
        current_setting('app.bypass_rls', true) = 'true'
        OR company_id = current_setting('app.current_company_id', true)::bigint
      )
      WITH CHECK (
        current_setting('app.bypass_rls', true) = 'true'
        OR company_id = current_setting('app.current_company_id', true)::bigint
      );
  END IF;
END $$;
