-- A small PNG as a data URL. The app shrinks it before saving.
ALTER TABLE companies
  ADD COLUMN logo TEXT,
  ADD CONSTRAINT companies_logo_png CHECK (logo LIKE 'data:image/png;base64,%' AND length(logo) <= 200000);
GRANT UPDATE (logo) ON companies TO payroll_app;
