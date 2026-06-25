-- Row-Level Security policies for tenant isolation

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

-- Auth bootstrap (login/register) sets app.bypass_rls=true for pre-tenant queries.
CREATE POLICY tenant_isolation_users ON users
  USING (
    current_setting('app.bypass_rls', true) = 'true'
    OR company_id = current_setting('app.current_company_id', true)::bigint
  );

CREATE POLICY tenant_isolation_refresh_tokens ON refresh_tokens
  USING (
    current_setting('app.bypass_rls', true) = 'true'
    OR company_id = current_setting('app.current_company_id', true)::bigint
  );

CREATE POLICY tenant_isolation_audit_log ON audit_log
  USING (
    current_setting('app.bypass_rls', true) = 'true'
    OR company_id = current_setting('app.current_company_id', true)::bigint
  );
