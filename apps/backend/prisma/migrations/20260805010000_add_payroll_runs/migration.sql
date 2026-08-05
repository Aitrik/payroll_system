-- CreateEnum
CREATE TYPE "PayrollRunStatus" AS ENUM ('generated', 'locked');

-- CreateTable
CREATE TABLE "payroll_runs" (
    "id" BIGSERIAL NOT NULL,
    "company_id" BIGINT NOT NULL,
    "financial_year" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "status" "PayrollRunStatus" NOT NULL DEFAULT 'generated',
    "generated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "generated_by" BIGINT,
    "employee_count" INTEGER NOT NULL DEFAULT 0,
    "total_gross_paise" BIGINT NOT NULL DEFAULT 0,
    "total_deductions_paise" BIGINT NOT NULL DEFAULT 0,
    "total_net_paise" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_run_lines" (
    "id" BIGSERIAL NOT NULL,
    "company_id" BIGINT NOT NULL,
    "payroll_run_id" BIGINT NOT NULL,
    "employee_id" BIGINT NOT NULL,
    "employee_code" TEXT NOT NULL,
    "employee_name" TEXT NOT NULL,
    "department" TEXT,
    "designation" TEXT,
    "basic_salary_paise" BIGINT NOT NULL DEFAULT 0,
    "gross_salary_paise" BIGINT NOT NULL DEFAULT 0,
    "deductions_paise" BIGINT NOT NULL DEFAULT 0,
    "net_salary_paise" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_run_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payroll_runs_company_id_financial_year_period_key" ON "payroll_runs"("company_id", "financial_year", "period");

-- CreateIndex
CREATE INDEX "payroll_runs_company_id_period_idx" ON "payroll_runs"("company_id", "period");

-- CreateIndex
CREATE INDEX "payroll_runs_company_id_generated_at_idx" ON "payroll_runs"("company_id", "generated_at");

-- CreateIndex
CREATE INDEX "payroll_run_lines_company_id_payroll_run_id_idx" ON "payroll_run_lines"("company_id", "payroll_run_id");

-- CreateIndex
CREATE INDEX "payroll_run_lines_company_id_employee_id_idx" ON "payroll_run_lines"("company_id", "employee_id");

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_run_lines" ADD CONSTRAINT "payroll_run_lines_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_run_lines" ADD CONSTRAINT "payroll_run_lines_payroll_run_id_fkey" FOREIGN KEY ("payroll_run_id") REFERENCES "payroll_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_run_lines ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'payroll_runs'
      AND policyname = 'tenant_isolation_payroll_runs'
  ) THEN
    CREATE POLICY tenant_isolation_payroll_runs ON payroll_runs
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

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'payroll_run_lines'
      AND policyname = 'tenant_isolation_payroll_run_lines'
  ) THEN
    CREATE POLICY tenant_isolation_payroll_run_lines ON payroll_run_lines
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
