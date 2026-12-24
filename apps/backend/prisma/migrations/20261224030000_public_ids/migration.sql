-- Random IDs for the records that appear in page addresses, so addresses can't be guessed
-- and don't show how many there are. The numeric IDs stay, but only inside the database.
ALTER TABLE employees ADD COLUMN public_id UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX employees_public_id_key ON employees (public_id);

ALTER TABLE payroll_runs ADD COLUMN public_id UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX payroll_runs_public_id_key ON payroll_runs (public_id);
