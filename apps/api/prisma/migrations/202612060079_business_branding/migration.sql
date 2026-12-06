CREATE TABLE "BusinessBranding" (
  "id" TEXT PRIMARY KEY,
  "logo" BYTEA,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessBranding_singleton" CHECK ("id" = 'main'),
  CONSTRAINT "BusinessBranding_version_check" CHECK ("version" > 0),
  CONSTRAINT "BusinessBranding_logo_size" CHECK ("logo" IS NULL OR octet_length("logo") BETWEEN 12 AND 131072)
);
