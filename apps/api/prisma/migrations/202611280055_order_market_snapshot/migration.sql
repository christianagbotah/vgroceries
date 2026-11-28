-- The previous commerce/price/payment authority is GHS-only. No amounts are converted.
ALTER TABLE "Order"
 ADD COLUMN "marketCountry" TEXT NOT NULL DEFAULT 'GH',
 ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'GHS',
 ADD COLUMN "sourceLocationId" TEXT,
 ADD CONSTRAINT "Order_market_currency_current_gate" CHECK ("marketCountry"='GH' AND "currency"='GHS');

-- Historical locations remain NULL unless an independently audited migration proves them.
CREATE FUNCTION order_market_snapshot_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW."marketCountry" IS DISTINCT FROM OLD."marketCountry"
 OR NEW."currency" IS DISTINCT FROM OLD."currency"
 OR NEW."sourceLocationId" IS DISTINCT FROM OLD."sourceLocationId" THEN
   RAISE EXCEPTION 'Order market snapshot is immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER "Order_market_snapshot_immutable"
 BEFORE UPDATE OF "marketCountry","currency","sourceLocationId" ON "Order"
 FOR EACH ROW EXECUTE FUNCTION order_market_snapshot_immutable();
