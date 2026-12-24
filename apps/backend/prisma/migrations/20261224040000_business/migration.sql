-- Clients, their projects, and the domains and virtual machines the company looks after.
--
-- Links always include company_id, so a record can only ever point at its own company's records.
-- They use NO ACTION rather than RESTRICT: both stop a client that is in use from being
-- deleted, but only NO ACTION still lets a whole company be deleted.
CREATE TYPE "ClientStatus" AS ENUM ('lead', 'active', 'inactive');
CREATE TYPE "ProjectStatus" AS ENUM ('planned', 'active', 'on_hold', 'completed');
CREATE TYPE "VmStatus" AS ENUM ('running', 'stopped', 'retired');

CREATE UNIQUE INDEX employees_company_id_id_key ON employees (company_id, id);

CREATE TABLE clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  status "ClientStatus" NOT NULL DEFAULT 'active',
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  gstin TEXT,
  notes TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX clients_company_id_id_key ON clients (company_id, id);
CREATE UNIQUE INDEX clients_company_id_lower_name_key ON clients (company_id, lower(name));

CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  status "ProjectStatus" NOT NULL DEFAULT 'active',
  client_id UUID,
  lead_id BIGINT,
  start_date DATE,
  due_date DATE,
  notes TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL,
  CONSTRAINT projects_client_fkey FOREIGN KEY (company_id, client_id) REFERENCES clients (company_id, id) ON UPDATE CASCADE,
  CONSTRAINT projects_lead_fkey FOREIGN KEY (company_id, lead_id) REFERENCES employees (company_id, id) ON UPDATE CASCADE
);
CREATE UNIQUE INDEX projects_company_id_id_key ON projects (company_id, id);
CREATE INDEX projects_company_id_client_id_idx ON projects (company_id, client_id);
CREATE INDEX projects_company_id_lead_id_idx ON projects (company_id, lead_id);

CREATE TABLE domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  project_id UUID,
  client_id UUID,
  registrar TEXT,
  expires_on DATE,
  auto_renew BOOLEAN NOT NULL DEFAULT false,
  yearly_cost_paise BIGINT,
  notes TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL,
  CONSTRAINT domains_client_fkey FOREIGN KEY (company_id, client_id) REFERENCES clients (company_id, id) ON UPDATE CASCADE,
  CONSTRAINT domains_project_fkey FOREIGN KEY (company_id, project_id) REFERENCES projects (company_id, id) ON UPDATE CASCADE
);
-- Domain names are saved in small letters.
CREATE UNIQUE INDEX domains_company_id_name_key ON domains (company_id, name);
CREATE INDEX domains_company_id_client_id_idx ON domains (company_id, client_id);
CREATE INDEX domains_company_id_project_id_idx ON domains (company_id, project_id);

CREATE TABLE virtual_machines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  status "VmStatus" NOT NULL DEFAULT 'running',
  project_id UUID,
  client_id UUID,
  provider TEXT,
  ip_address TEXT,
  operating_system TEXT,
  cpu_cores INTEGER,
  ram_gb INTEGER,
  disk_gb INTEGER,
  renews_on DATE,
  monthly_cost_paise BIGINT,
  notes TEXT,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL,
  CONSTRAINT virtual_machines_client_fkey FOREIGN KEY (company_id, client_id) REFERENCES clients (company_id, id) ON UPDATE CASCADE,
  CONSTRAINT virtual_machines_project_fkey FOREIGN KEY (company_id, project_id) REFERENCES projects (company_id, id) ON UPDATE CASCADE
);
CREATE INDEX virtual_machines_company_id_client_id_idx ON virtual_machines (company_id, client_id);
CREATE INDEX virtual_machines_company_id_project_id_idx ON virtual_machines (company_id, project_id);

ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON clients TO payroll_app
  USING (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint)
  WITH CHECK (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint);
GRANT SELECT, INSERT, UPDATE, DELETE ON clients TO payroll_app;

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON projects TO payroll_app
  USING (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint)
  WITH CHECK (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint);
GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO payroll_app;

ALTER TABLE domains ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON domains TO payroll_app
  USING (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint)
  WITH CHECK (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint);
GRANT SELECT, INSERT, UPDATE, DELETE ON domains TO payroll_app;

ALTER TABLE virtual_machines ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON virtual_machines TO payroll_app
  USING (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint)
  WITH CHECK (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint);
GRANT SELECT, INSERT, UPDATE, DELETE ON virtual_machines TO payroll_app;
