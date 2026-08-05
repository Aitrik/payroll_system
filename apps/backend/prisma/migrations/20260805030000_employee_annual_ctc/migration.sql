-- Add annual_ctc_paise to employees table
ALTER TABLE employees ADD COLUMN IF NOT EXISTS annual_ctc_paise BIGINT NOT NULL DEFAULT 0;
