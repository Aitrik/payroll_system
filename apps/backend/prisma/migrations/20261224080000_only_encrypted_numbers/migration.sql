-- PAN, PF and ESI numbers are encrypted by the app. Refuse any that aren't.
-- On a database with older employees, run prisma/encrypt-private-fields.ts first, or this fails and changes nothing.
ALTER TABLE "employees"
  ADD CONSTRAINT "employees_pan_encrypted" CHECK ("pan_number" IS NULL OR "pan_number" LIKE 'enc1:%'),
  ADD CONSTRAINT "employees_pf_encrypted" CHECK ("pf_number" IS NULL OR "pf_number" LIKE 'enc1:%'),
  ADD CONSTRAINT "employees_esi_encrypted" CHECK ("esi_number" IS NULL OR "esi_number" LIKE 'enc1:%');
