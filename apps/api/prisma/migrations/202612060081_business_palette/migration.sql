ALTER TABLE "BusinessBranding" ADD COLUMN "palette" TEXT;
ALTER TABLE "BusinessBranding" ADD CONSTRAINT "BusinessBranding_palette_check" CHECK ("palette" IS NULL OR "palette" IN ('forest','ocean','plum','slate','copper'));
