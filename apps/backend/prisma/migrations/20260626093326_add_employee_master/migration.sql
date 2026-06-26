-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('male', 'female', 'other');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('full_time', 'part_time', 'contract', 'intern');

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('active', 'probation', 'on_leave', 'terminated');

-- CreateTable
CREATE TABLE "employees" (
    "id" BIGSERIAL NOT NULL,
    "company_id" BIGINT NOT NULL,
    "employee_code" TEXT NOT NULL,
    "user_id" BIGINT,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "date_of_birth" DATE,
    "gender" "Gender",
    "phone" TEXT,
    "personal_email" TEXT,
    "address_line1" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "department" TEXT,
    "designation" TEXT,
    "employment_type" "EmploymentType" NOT NULL DEFAULT 'full_time',
    "date_of_joining" DATE NOT NULL,
    "date_of_leaving" DATE,
    "status" "EmployeeStatus" NOT NULL DEFAULT 'active',
    "manager_id" BIGINT,
    "basic_salary_paise" BIGINT NOT NULL DEFAULT 0,
    "pan_number" TEXT,
    "aadhaar_enc" TEXT,
    "pf_number" TEXT,
    "esi_number" TEXT,
    "bank_account_enc" TEXT,
    "ifsc_code" TEXT,
    "bank_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_by" BIGINT,
    "updated_by" BIGINT,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "employees_company_id_idx" ON "employees"("company_id");

-- CreateIndex
CREATE INDEX "employees_company_id_status_idx" ON "employees"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "employees_company_id_employee_code_key" ON "employees"("company_id", "employee_code");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
