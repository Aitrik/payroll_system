-- Off until the company chooses a first day. Earlier days are never counted as absent.
ALTER TABLE companies ADD COLUMN attendance_from DATE;
GRANT UPDATE (attendance_from) ON companies TO payroll_app;

CREATE TYPE attendance_mark AS ENUM ('present', 'half_day', 'absent', 'leave');
-- One row for each person and day with something to remember. A day with no row is worked out:
-- a day off, a holiday, or absent.
CREATE TABLE attendance (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  employee_id BIGINT NOT NULL,
  date DATE NOT NULL,
  check_in_at TIMESTAMP(3),
  check_out_at TIMESTAMP(3),
  -- Set by HR. It counts instead of the times.
  mark attendance_mark,
  leave_type_id UUID,
  note TEXT,
  changed_by BIGINT,
  changed_at TIMESTAMP(3),
  CONSTRAINT attendance_employee_fkey FOREIGN KEY (company_id, employee_id)
    REFERENCES employees (company_id, id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT attendance_leave_type_fkey FOREIGN KEY (company_id, leave_type_id)
    REFERENCES leave_types (company_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT attendance_times_check CHECK (check_out_at IS NULL OR check_out_at >= check_in_at),
  CONSTRAINT attendance_leave_check CHECK (CASE mark
    WHEN 'leave' THEN leave_type_id IS NOT NULL WHEN 'half_day' THEN true ELSE leave_type_id IS NULL END)
);
CREATE UNIQUE INDEX attendance_company_id_employee_id_date_key ON attendance (company_id, employee_id, date);
CREATE INDEX attendance_company_id_date_idx ON attendance (company_id, date);

ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON attendance TO payroll_app
  USING (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint)
  WITH CHECK (company_id = nullif(current_setting('app.current_company_id', true), '')::bigint);
GRANT SELECT, INSERT, UPDATE, DELETE ON attendance TO payroll_app;
GRANT USAGE ON SEQUENCE attendance_id_seq TO payroll_app;
