-- Preserve sale-time merchant text. Existing receipts remain historical;
-- no backfill from the mutable current profile.
ALTER TABLE "PosCashSale" ADD COLUMN "merchantSnapshot" JSONB;
CREATE FUNCTION preserve_pos_merchant_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE profile "BusinessProfile"%ROWTYPE;
BEGIN
 IF TG_OP='UPDATE' THEN
   IF NEW."merchantSnapshot" IS DISTINCT FROM OLD."merchantSnapshot" THEN
     RAISE EXCEPTION 'POS merchant snapshot is immutable' USING ERRCODE='23514';
   END IF;
   RETURN NEW;
 END IF;
 SELECT * INTO STRICT profile FROM "BusinessProfile" WHERE id='main' FOR SHARE;
 IF char_length(btrim(profile."businessName")) NOT BETWEEN 1 AND 160 THEN
   RAISE EXCEPTION 'POS merchant identity unavailable' USING ERRCODE='23514';
 END IF;
 NEW."merchantSnapshot":=jsonb_build_object(
   'businessName',profile."businessName",'address',profile.address,
   'supportPhone',profile."supportPhone",'supportEmail',profile."supportEmail",
   'receiptFooter',profile."receiptFooter");
 RETURN NEW;
END; $$;
CREATE TRIGGER pos_cash_sale_merchant_snapshot
 BEFORE INSERT OR UPDATE ON "PosCashSale"
 FOR EACH ROW EXECUTE FUNCTION preserve_pos_merchant_snapshot();
