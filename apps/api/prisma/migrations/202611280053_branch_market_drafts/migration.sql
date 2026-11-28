-- Additive planning records only; do not rewrite existing locations, orders or currencies.
CREATE TABLE "BranchMarketDraft" (
  "id" TEXT PRIMARY KEY, "code" TEXT NOT NULL UNIQUE, "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL, "country" TEXT NOT NULL, "currency" TEXT NOT NULL,
  "timezone" TEXT NOT NULL, "primaryProvider" TEXT, "fallbackProvider" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BranchMarketDraft_kind_check" CHECK ("kind" IN ('head_office','branch')),
  CONSTRAINT "BranchMarketDraft_version_check" CHECK ("version" > 0),
  CONSTRAINT "BranchMarketDraft_country_currency_check" CHECK (
    ("country"='GH' AND "currency"='GHS' AND "timezone"='Africa/Accra') OR
    ("country"='NG' AND "currency"='NGN' AND "timezone"='Africa/Lagos') OR
    ("country"='TG' AND "currency"='XOF' AND "timezone"='Africa/Lome') OR
    ("country"='CI' AND "currency"='XOF' AND "timezone"='Africa/Abidjan')
  ),
  CONSTRAINT "BranchMarketDraft_fallback_check" CHECK (
    "fallbackProvider" IS NULL OR ("primaryProvider" IS NOT NULL AND "fallbackProvider" <> "primaryProvider")
  )
);
CREATE UNIQUE INDEX "BranchMarketDraft_one_head_office" ON "BranchMarketDraft" ("kind") WHERE "kind"='head_office';
