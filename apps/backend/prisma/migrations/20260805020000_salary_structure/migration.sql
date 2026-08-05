-- CreateEnum
CREATE TYPE "SalaryComponentType" AS ENUM ('earning', 'deduction');

-- CreateEnum
CREATE TYPE "SalaryCalculationType" AS ENUM ('flat', 'pct_of_basic', 'pct_of_ctc', 'pct_of_gross', 'residual', 'statutory_pf');

-- CreateTable: salary_components
CREATE TABLE "salary_components" (
    "id"               BIGSERIAL NOT NULL,
    "company_id"       BIGINT NOT NULL,
    "name"             TEXT NOT NULL,
    "code"             TEXT NOT NULL,
    "type"             "SalaryComponentType" NOT NULL,
    "calculation_type" "SalaryCalculationType" NOT NULL,
    "default_value"    DECIMAL(15,4) NOT NULL DEFAULT 0,
    "display_order"    INTEGER NOT NULL DEFAULT 0,
    "is_active"        BOOLEAN NOT NULL DEFAULT true,
    "created_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"       TIMESTAMP(3) NOT NULL,
    CONSTRAINT "salary_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable: salary_structures
CREATE TABLE "salary_structures" (
    "id"          BIGSERIAL NOT NULL,
    "company_id"  BIGINT NOT NULL,
    "name"        TEXT NOT NULL,
    "is_default"  BOOLEAN NOT NULL DEFAULT false,
    "is_active"   BOOLEAN NOT NULL DEFAULT true,
    "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"  TIMESTAMP(3) NOT NULL,
    CONSTRAINT "salary_structures_pkey" PRIMARY KEY ("id")
);

-- CreateTable: salary_structure_components (join table with company_id for RLS)
CREATE TABLE "salary_structure_components" (
    "id"                  BIGSERIAL NOT NULL,
    "company_id"          BIGINT NOT NULL,
    "salary_structure_id" BIGINT NOT NULL,
    "salary_component_id" BIGINT NOT NULL,
    "value_override"      DECIMAL(15,4),
    "display_order"       INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "salary_structure_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable: employee_salary_assignments
CREATE TABLE "employee_salary_assignments" (
    "id"                  BIGSERIAL NOT NULL,
    "company_id"          BIGINT NOT NULL,
    "employee_id"         BIGINT NOT NULL,
    "salary_structure_id" BIGINT NOT NULL,
    "annual_ctc_paise"    BIGINT NOT NULL,
    "effective_from"      DATE NOT NULL,
    "effective_to"        DATE,
    "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"          TIMESTAMP(3) NOT NULL,
    CONSTRAINT "employee_salary_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable: payroll_line_salary_components
CREATE TABLE "payroll_line_salary_components" (
    "id"               BIGSERIAL NOT NULL,
    "company_id"       BIGINT NOT NULL,
    "payroll_line_id"  BIGINT NOT NULL,
    "component_id"     BIGINT NOT NULL,
    "component_name"   TEXT NOT NULL,
    "component_code"   TEXT NOT NULL,
    "component_type"   "SalaryComponentType" NOT NULL,
    "amount_paise"     BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT "payroll_line_salary_components_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE UNIQUE INDEX "salary_components_company_id_code_key"
    ON "salary_components"("company_id", "code");
CREATE INDEX "salary_components_company_id_idx"
    ON "salary_components"("company_id");

CREATE INDEX "salary_structures_company_id_idx"
    ON "salary_structures"("company_id");

CREATE UNIQUE INDEX "salary_structure_components_structure_component_key"
    ON "salary_structure_components"("salary_structure_id", "salary_component_id");
CREATE INDEX "salary_structure_components_company_id_idx"
    ON "salary_structure_components"("company_id");

CREATE INDEX "employee_salary_assignments_company_employee_idx"
    ON "employee_salary_assignments"("company_id", "employee_id");

CREATE INDEX "payroll_line_salary_components_line_id_idx"
    ON "payroll_line_salary_components"("payroll_line_id");
CREATE INDEX "payroll_line_salary_components_company_id_idx"
    ON "payroll_line_salary_components"("company_id");

-- Foreign keys
ALTER TABLE "salary_components"
    ADD CONSTRAINT "salary_components_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "salary_structures"
    ADD CONSTRAINT "salary_structures_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "salary_structure_components"
    ADD CONSTRAINT "salary_structure_components_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "salary_structure_components"
    ADD CONSTRAINT "salary_structure_components_structure_id_fkey"
    FOREIGN KEY ("salary_structure_id") REFERENCES "salary_structures"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "salary_structure_components"
    ADD CONSTRAINT "salary_structure_components_component_id_fkey"
    FOREIGN KEY ("salary_component_id") REFERENCES "salary_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "employee_salary_assignments"
    ADD CONSTRAINT "employee_salary_assignments_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "employee_salary_assignments"
    ADD CONSTRAINT "employee_salary_assignments_employee_id_fkey"
    FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "employee_salary_assignments"
    ADD CONSTRAINT "employee_salary_assignments_structure_id_fkey"
    FOREIGN KEY ("salary_structure_id") REFERENCES "salary_structures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payroll_line_salary_components"
    ADD CONSTRAINT "payroll_line_salary_components_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payroll_line_salary_components"
    ADD CONSTRAINT "payroll_line_salary_components_line_id_fkey"
    FOREIGN KEY ("payroll_line_id") REFERENCES "payroll_run_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payroll_line_salary_components"
    ADD CONSTRAINT "payroll_line_salary_components_component_id_fkey"
    FOREIGN KEY ("component_id") REFERENCES "salary_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row Level Security
ALTER TABLE salary_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE salary_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE salary_structure_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_salary_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_line_salary_components ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'salary_components' AND policyname = 'tenant_isolation_salary_components') THEN
    CREATE POLICY tenant_isolation_salary_components ON salary_components
      USING (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint)
      WITH CHECK (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'salary_structures' AND policyname = 'tenant_isolation_salary_structures') THEN
    CREATE POLICY tenant_isolation_salary_structures ON salary_structures
      USING (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint)
      WITH CHECK (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'salary_structure_components' AND policyname = 'tenant_isolation_salary_structure_components') THEN
    CREATE POLICY tenant_isolation_salary_structure_components ON salary_structure_components
      USING (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint)
      WITH CHECK (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'employee_salary_assignments' AND policyname = 'tenant_isolation_employee_salary_assignments') THEN
    CREATE POLICY tenant_isolation_employee_salary_assignments ON employee_salary_assignments
      USING (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint)
      WITH CHECK (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'payroll_line_salary_components' AND policyname = 'tenant_isolation_payroll_line_salary_components') THEN
    CREATE POLICY tenant_isolation_payroll_line_salary_components ON payroll_line_salary_components
      USING (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint)
      WITH CHECK (current_setting('app.bypass_rls', true) = 'true' OR company_id = current_setting('app.current_company_id', true)::bigint);
  END IF;
END $$;
