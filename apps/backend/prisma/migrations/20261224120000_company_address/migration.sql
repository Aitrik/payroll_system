-- Printed on payslips, on the lines it was typed in.
ALTER TABLE companies
  ADD COLUMN address TEXT,
  ADD CONSTRAINT companies_address_length CHECK (length(address) BETWEEN 1 AND 300);
GRANT UPDATE (address) ON companies TO payroll_app;
