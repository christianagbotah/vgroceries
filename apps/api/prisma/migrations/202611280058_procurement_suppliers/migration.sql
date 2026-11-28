-- Additive supplier master data. No existing stock, order or payment data is modified.
CREATE TABLE "ProcurementSupplier" (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  notes TEXT NOT NULL DEFAULT '',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  version INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT supplier_code_format CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  CONSTRAINT supplier_name_bounds CHECK (char_length(name) BETWEEN 2 AND 160 AND name=btrim(name)),
  CONSTRAINT supplier_phone_bounds CHECK (char_length(phone) BETWEEN 7 AND 24),
  CONSTRAINT supplier_email_bounds CHECK (email IS NULL OR char_length(email) BETWEEN 3 AND 254),
  CONSTRAINT supplier_notes_bounds CHECK (char_length(notes)<=1000),
  CONSTRAINT supplier_version_positive CHECK (version>0)
);
CREATE INDEX "ProcurementSupplier_isActive_name_id_idx" ON "ProcurementSupplier"("isActive",name,id);
