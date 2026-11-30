-- Immutable observations and resolutions; no inventory or financial entries.
CREATE TABLE "InternalTransferDiscrepancy" (
 "id" TEXT PRIMARY KEY,
 "transferId" TEXT NOT NULL REFERENCES "InternalTransferRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "dispatchLotId" TEXT NOT NULL REFERENCES "InternalTransferDispatchLot"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "kind" TEXT NOT NULL CHECK(kind IN ('missing','damaged','expired','quantity_mismatch')),
 "quantity" DECIMAL(15,3) NOT NULL CHECK(quantity>0),
 "acceptedAtObservation" DECIMAL(15,3) NOT NULL CHECK("acceptedAtObservation">=0),
 "observedValueMinor" BIGINT NOT NULL CHECK("observedValueMinor">=0),
 "observedBy" TEXT NOT NULL,
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK(length("requestKey") BETWEEN 8 AND 128),
 "requestHash" TEXT NOT NULL,
 "observedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "InternalTransferDiscrepancy_transferId_requestKey_key" ON "InternalTransferDiscrepancy"("transferId","requestKey");
CREATE UNIQUE INDEX "InternalTransferDiscrepancy_reference_normalized_key" ON "InternalTransferDiscrepancy"("transferId",lower(trim(reference)));
CREATE INDEX "InternalTransferDiscrepancy_transferId_observedAt_idx" ON "InternalTransferDiscrepancy"("transferId","observedAt");
CREATE INDEX "InternalTransferDiscrepancy_dispatchLotId_idx" ON "InternalTransferDiscrepancy"("dispatchLotId");
CREATE TABLE "InternalTransferDiscrepancyResolution" (
 "id" TEXT PRIMARY KEY,
 "discrepancyId" TEXT NOT NULL UNIQUE REFERENCES "InternalTransferDiscrepancy"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "reviewedBy" TEXT NOT NULL,
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK(length("requestKey") BETWEEN 8 AND 128),
 "requestHash" TEXT NOT NULL,
 "acceptedAtResolution" DECIMAL(15,3) NOT NULL CHECK("acceptedAtResolution">=0),
 "resolvedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER transfer_discrepancy_append_only BEFORE UPDATE OR DELETE ON "InternalTransferDiscrepancy" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_discrepancy_resolution_append_only BEFORE UPDATE OR DELETE ON "InternalTransferDiscrepancyResolution" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();

CREATE FUNCTION verify_transfer_discrepancy_observation() RETURNS trigger AS $$
DECLARE dispatched_quantity numeric; dispatched_value numeric; prior_quantity numeric; prior_value numeric;
BEGIN
 PERFORM id FROM "InternalTransferRequest" WHERE id=NEW."transferId" FOR UPDATE;
 SELECT q.quantity,l."valueMinor" INTO dispatched_quantity,dispatched_value
 FROM "InternalTransferRequest" t
 JOIN "InternalTransferDispatch" d ON d."transferId"=t.id
 JOIN "InternalTransferDispatchLot" l ON l."dispatchId"=d.id AND l.id=NEW."dispatchLotId"
 JOIN "StockDepletionLine" q ON q.id=l."depletionLineId"
 JOIN "Variant" v ON v.id=q."variantId"
 JOIN "Location" dest ON dest.id=t."destinationId" AND dest.active
 JOIN "User" u ON u.id=NEW."observedBy" AND u.active
 WHERE t.id=NEW."transferId" AND t.status='in_transit' AND d."dispatchedBy"<>u.id
 AND NEW."observedAt">=d."dispatchedAt" AND NEW."observedAt"<=clock_timestamp()
 AND (u.role='admin' OR (u.role='inventory_manager' AND EXISTS(SELECT 1 FROM "UserLocation" ul WHERE ul."userId"=u.id AND ul."locationId"=dest.id)))
 AND (v.unit IN ('kg','litre') OR NEW.quantity=trunc(NEW.quantity))
 AND (NEW.kind<>'expired' OR (l."expiryDate" IS NOT NULL AND l."expiryDate"<=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date));
 IF NOT FOUND OR EXISTS(SELECT 1 FROM "InternalTransferClosure" WHERE "transferId"=NEW."transferId")
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o WHERE o."dispatchLotId"=NEW."dispatchLotId" AND NOT EXISTS(SELECT 1 FROM "InternalTransferDiscrepancyResolution" x WHERE x."discrepancyId"=o.id))
 OR (SELECT count(*) FROM "InternalTransferDiscrepancy" WHERE "transferId"=NEW."transferId")>=100
 THEN RAISE EXCEPTION 'Discrepancy observation authority or state invalid' USING ERRCODE='23514'; END IF;
 SELECT COALESCE(sum(quantity),0),COALESCE(sum("valueMinor"),0) INTO prior_quantity,prior_value FROM "InternalTransferReceiptLine" WHERE "dispatchLotId"=NEW."dispatchLotId";
 IF prior_quantity<>NEW."acceptedAtObservation" OR prior_quantity+NEW.quantity>dispatched_quantity
 OR prior_value<>round(prior_quantity*dispatched_value/dispatched_quantity)
 OR NEW."observedValueMinor"<>round((prior_quantity+NEW.quantity)*dispatched_value/dispatched_quantity)-prior_value
 THEN RAISE EXCEPTION 'Discrepancy quantity or value invalid' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_discrepancy_observation_guard BEFORE INSERT ON "InternalTransferDiscrepancy" FOR EACH ROW EXECUTE FUNCTION verify_transfer_discrepancy_observation();

CREATE FUNCTION verify_transfer_discrepancy_resolution() RETURNS trigger AS $$
DECLARE o "InternalTransferDiscrepancy"%ROWTYPE; dispatched_quantity numeric; accepted_now numeric; later_quantity numeric;
BEGIN
 SELECT * INTO o FROM "InternalTransferDiscrepancy" WHERE id=NEW."discrepancyId";
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown discrepancy' USING ERRCODE='23514'; END IF;
 PERFORM id FROM "InternalTransferRequest" WHERE id=o."transferId" FOR UPDATE;
 SELECT q.quantity INTO dispatched_quantity FROM "InternalTransferRequest" t
 JOIN "InternalTransferDispatch" d ON d."transferId"=t.id
 JOIN "InternalTransferDispatchLot" l ON l."dispatchId"=d.id AND l.id=o."dispatchLotId"
 JOIN "StockDepletionLine" q ON q.id=l."depletionLineId"
 JOIN "User" u ON u.id=NEW."reviewedBy" AND u.active AND u.role='admin'
 WHERE t.id=o."transferId" AND t.status='in_transit'
 AND d."dispatchedBy"<>u.id AND o."observedBy"<>u.id AND o.kind='missing'
 AND NEW."resolvedAt">=o."observedAt" AND NEW."resolvedAt"<=clock_timestamp();
 IF NOT FOUND OR EXISTS(SELECT 1 FROM "InternalTransferClosure" WHERE "transferId"=o."transferId")
 THEN RAISE EXCEPTION 'Resolution requires independent missing-stock review' USING ERRCODE='23514'; END IF;
 SELECT COALESCE(sum(quantity),0) INTO accepted_now FROM "InternalTransferReceiptLine" WHERE "dispatchLotId"=o."dispatchLotId";
 SELECT COALESCE(sum(l.quantity),0) INTO later_quantity FROM "InternalTransferReceiptLine" l
 JOIN "InternalTransferReceipt" r ON r.id=l."receiptId"
 WHERE l."dispatchLotId"=o."dispatchLotId" AND r."createdAt">o."observedAt" AND r."createdAt"<=NEW."resolvedAt";
 IF accepted_now<>NEW."acceptedAtResolution" OR accepted_now>dispatched_quantity
 OR accepted_now<o."acceptedAtObservation"+o.quantity OR later_quantity<o.quantity
 OR EXISTS(SELECT 1 FROM "InternalTransferReceiptLine" l JOIN "InternalTransferReceipt" r ON r.id=l."receiptId"
 WHERE l."dispatchLotId"=o."dispatchLotId" AND r."createdAt">o."observedAt" AND r."receivedBy"=NEW."reviewedBy")
 THEN RAISE EXCEPTION 'Resolution lacks independent later physical receipt coverage' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_discrepancy_resolution_guard BEFORE INSERT ON "InternalTransferDiscrepancyResolution" FOR EACH ROW EXECUTE FUNCTION verify_transfer_discrepancy_resolution();

CREATE FUNCTION guard_transfer_discrepancy_closure() RETURNS trigger AS $$
BEGIN
 PERFORM id FROM "InternalTransferRequest" WHERE id=NEW."transferId" FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o WHERE o."transferId"=NEW."transferId" AND NOT EXISTS(SELECT 1 FROM "InternalTransferDiscrepancyResolution" x WHERE x."discrepancyId"=o.id))
 THEN RAISE EXCEPTION 'Unresolved discrepancies block closure' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_discrepancy_closure_guard BEFORE INSERT ON "InternalTransferClosure" FOR EACH ROW EXECUTE FUNCTION guard_transfer_discrepancy_closure();

CREATE FUNCTION guard_transfer_discrepancy_receipt() RETURNS trigger AS $$
DECLARE transfer_id text;
BEGIN
 SELECT "transferId" INTO transfer_id FROM "InternalTransferReceipt" WHERE id=NEW."receiptId";
 PERFORM id FROM "InternalTransferRequest" WHERE id=transfer_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "InternalTransferClosure" WHERE "transferId"=transfer_id)
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o WHERE o."dispatchLotId"=NEW."dispatchLotId" AND o.kind<>'missing' AND NOT EXISTS(SELECT 1 FROM "InternalTransferDiscrepancyResolution" x WHERE x."discrepancyId"=o.id))
 THEN RAISE EXCEPTION 'Disputed custody requires separate disposition' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_discrepancy_receipt_guard BEFORE INSERT ON "InternalTransferReceiptLine" FOR EACH ROW EXECUTE FUNCTION guard_transfer_discrepancy_receipt();
