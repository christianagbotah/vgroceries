-- Final unresolved lot disposition: signed quarantine custody or independently authorized missing-stock loss.
-- Preserve old receipt and closure history. A disposition never creates a financial journal.
CREATE TABLE "InternalTransferDispositionRequest" (
 "id" TEXT PRIMARY KEY,
 "discrepancyId" TEXT NOT NULL REFERENCES "InternalTransferDiscrepancy"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "kind" TEXT NOT NULL CHECK(kind IN ('quarantine','loss')),
 "quantity" DECIMAL(15,3) NOT NULL CHECK(quantity>0),
 "acceptedQuantity" DECIMAL(15,3) NOT NULL CHECK("acceptedQuantity">=0),
 "acceptedValueMinor" BIGINT NOT NULL CHECK("acceptedValueMinor">=0),
 "valueMinor" BIGINT NOT NULL CHECK("valueMinor">=0),
 "roundingMinor" BIGINT NOT NULL,
 "requestedBy" TEXT NOT NULL,
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK(length("requestKey") BETWEEN 8 AND 128),
 "requestHash" TEXT NOT NULL,
 "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "InternalTransferDispositionRequest_discrepancyId_requestKey_key" ON "InternalTransferDispositionRequest"("discrepancyId","requestKey");
CREATE INDEX "TransferDispositionRequest_discrepancy_time_idx" ON "InternalTransferDispositionRequest"("discrepancyId","requestedAt");
CREATE TABLE "InternalTransferDispositionDecision" (
 "id" TEXT PRIMARY KEY,
 "requestId" TEXT NOT NULL UNIQUE REFERENCES "InternalTransferDispositionRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "outcome" TEXT NOT NULL CHECK(outcome IN ('approved','rejected')),
 "approvedDispatchLotId" TEXT UNIQUE REFERENCES "InternalTransferDispatchLot"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "stockReceiptId" TEXT UNIQUE REFERENCES "StockReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "quarantineLotId" TEXT UNIQUE REFERENCES "StockLot"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "reviewedBy" TEXT NOT NULL,
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK(length("requestKey") BETWEEN 8 AND 128),
 "requestHash" TEXT NOT NULL,
 "decidedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((outcome='approved' AND "approvedDispatchLotId" IS NOT NULL) OR (outcome='rejected' AND "approvedDispatchLotId" IS NULL AND "stockReceiptId" IS NULL AND "quarantineLotId" IS NULL)),
 CHECK(("stockReceiptId" IS NULL)=("quarantineLotId" IS NULL))
);
CREATE TRIGGER transfer_disposition_request_append_only BEFORE UPDATE OR DELETE ON "InternalTransferDispositionRequest" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_disposition_decision_append_only BEFORE UPDATE OR DELETE ON "InternalTransferDispositionDecision" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();

CREATE FUNCTION verify_transfer_disposition_request() RETURNS trigger AS $$
DECLARE o "InternalTransferDiscrepancy"%ROWTYPE; dispatched_quantity numeric; dispatched_value bigint; source_cost integer; accepted_quantity numeric; accepted_value numeric;
BEGIN
 SELECT * INTO o FROM "InternalTransferDiscrepancy" WHERE id=NEW."discrepancyId";
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown discrepancy' USING ERRCODE='23514'; END IF;
 PERFORM id FROM "InternalTransferRequest" WHERE id=o."transferId" FOR UPDATE;
 SELECT q.quantity,l."valueMinor",l."unitCostMinor" INTO dispatched_quantity,dispatched_value,source_cost
 FROM "InternalTransferRequest" t
 JOIN "InternalTransferDispatch" d ON d."transferId"=t.id
 JOIN "InternalTransferDispatchLot" l ON l."dispatchId"=d.id AND l.id=o."dispatchLotId"
 JOIN "StockDepletionLine" q ON q.id=l."depletionLineId"
 JOIN "Location" dest ON dest.id=t."destinationId" AND dest.active
 JOIN "User" u ON u.id=NEW."requestedBy" AND u.active
 WHERE t.id=o."transferId" AND t.status='in_transit' AND u.id<>d."dispatchedBy"
 AND NEW."requestedAt">=o."observedAt" AND NEW."requestedAt"<=clock_timestamp()
 AND (u.role='admin' OR (u.role='inventory_manager' AND EXISTS(SELECT 1 FROM "UserLocation" ul WHERE ul."userId"=u.id AND ul."locationId"=dest.id)))
 AND ((NEW.kind='loss' AND o.kind='missing') OR (NEW.kind='quarantine' AND o.kind IN ('damaged','expired','quantity_mismatch')));
 IF NOT FOUND OR EXISTS(SELECT 1 FROM "InternalTransferClosure" WHERE "transferId"=o."transferId")
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancyResolution" WHERE "discrepancyId"=o.id)
 OR EXISTS(SELECT 1 FROM "InternalTransferDispositionRequest" r LEFT JOIN "InternalTransferDispositionDecision" d ON d."requestId"=r.id WHERE r."discrepancyId"=o.id AND (d.id IS NULL OR d.outcome='approved'))
 OR EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "approvedDispatchLotId"=o."dispatchLotId")
 OR (SELECT count(*) FROM "InternalTransferDispositionRequest" WHERE "discrepancyId"=o.id)>=20
 THEN RAISE EXCEPTION 'Disposition request state or authority invalid' USING ERRCODE='23514'; END IF;
 SELECT COALESCE(sum(quantity),0),COALESCE(sum("valueMinor"),0) INTO accepted_quantity,accepted_value FROM "InternalTransferReceiptLine" WHERE "dispatchLotId"=o."dispatchLotId";
 IF accepted_quantity<>NEW."acceptedQuantity" OR accepted_value<>NEW."acceptedValueMinor" OR accepted_value<>round(accepted_quantity*dispatched_value/dispatched_quantity)
 OR NEW.quantity<>dispatched_quantity-accepted_quantity OR NEW.quantity>o.quantity OR (NEW.kind='quarantine' AND NEW.quantity<>o.quantity)
 OR NEW."valueMinor"<>dispatched_value-accepted_value
 OR NEW."roundingMinor"<>(CASE WHEN NEW.kind='quarantine' THEN NEW."valueMinor"-round(NEW.quantity*source_cost) ELSE 0 END)
 THEN RAISE EXCEPTION 'Disposition must reconcile the exact final outstanding lot quantity and original value' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_disposition_request_guard BEFORE INSERT ON "InternalTransferDispositionRequest" FOR EACH ROW EXECUTE FUNCTION verify_transfer_disposition_request();

CREATE FUNCTION verify_transfer_disposition_decision() RETURNS trigger AS $$
DECLARE r "InternalTransferDispositionRequest"%ROWTYPE; o "InternalTransferDiscrepancy"%ROWTYPE; reviewer text; accepted_quantity numeric; accepted_value numeric;
BEGIN
 SELECT * INTO r FROM "InternalTransferDispositionRequest" WHERE id=NEW."requestId";
 SELECT * INTO o FROM "InternalTransferDiscrepancy" WHERE id=r."discrepancyId";
 IF o.id IS NULL THEN RAISE EXCEPTION 'Unknown disposition request' USING ERRCODE='23514'; END IF;
 PERFORM id FROM "InternalTransferRequest" WHERE id=o."transferId" FOR UPDATE;
 SELECT u.id INTO reviewer FROM "InternalTransferRequest" t JOIN "InternalTransferDispatch" d ON d."transferId"=t.id
 JOIN "User" u ON u.id=NEW."reviewedBy" AND u.active AND u.role='admin'
 WHERE t.id=o."transferId" AND t.status='in_transit' AND u.id<>d."dispatchedBy" AND u.id<>o."observedBy" AND u.id<>r."requestedBy"
 AND NEW."decidedAt">=r."requestedAt" AND NEW."decidedAt"<=clock_timestamp()
 AND NOT EXISTS(SELECT 1 FROM "InternalTransferReceiptLine" l JOIN "InternalTransferReceipt" h ON h.id=l."receiptId" WHERE l."dispatchLotId"=o."dispatchLotId" AND h."receivedBy"=u.id);
 IF NOT FOUND OR EXISTS(SELECT 1 FROM "InternalTransferClosure" WHERE "transferId"=o."transferId")
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancyResolution" WHERE "discrepancyId"=o.id)
 THEN RAISE EXCEPTION 'Disposition requires independent administrator review' USING ERRCODE='23514'; END IF;
 SELECT COALESCE(sum(quantity),0),COALESCE(sum("valueMinor"),0) INTO accepted_quantity,accepted_value FROM "InternalTransferReceiptLine" WHERE "dispatchLotId"=o."dispatchLotId";
 IF accepted_quantity<>r."acceptedQuantity" OR accepted_value<>r."acceptedValueMinor" THEN RAISE EXCEPTION 'Stale disposition evidence' USING ERRCODE='23514'; END IF;
 IF NEW.outcome='approved' THEN
  IF NEW."approvedDispatchLotId"<>o."dispatchLotId" THEN RAISE EXCEPTION 'Invalid disposition lot' USING ERRCODE='23514'; END IF;
  IF r.kind='loss' THEN
   IF NEW."stockReceiptId" IS NOT NULL OR NEW."quarantineLotId" IS NOT NULL THEN RAISE EXCEPTION 'Missing-stock loss cannot admit physical stock' USING ERRCODE='23514'; END IF;
  ELSIF NOT EXISTS(
   SELECT 1 FROM "InternalTransferRequest" t JOIN "InternalTransferDispatchLot" l ON l.id=o."dispatchLotId"
   JOIN "StockDepletionLine" q ON q.id=l."depletionLineId"
   JOIN "StockLot" lot ON lot.id=NEW."quarantineLotId"
   JOIN "StockPosition" p ON p.id=lot."positionId"
   JOIN "StockReceipt" sr ON sr.id=NEW."stockReceiptId" AND lot."receiptId"=sr.id
   WHERE t.id=o."transferId" AND p."locationId"=t."destinationId" AND p."variantId"=q."variantId"
   AND lot.quarantined AND lot.kind='regular' AND lot.quantity=r.quantity AND lot."lotNumber"=l."lotNumber"
   AND lot."expiryDate" IS NOT DISTINCT FROM l."expiryDate" AND lot."unitCostMinor"=l."unitCostMinor"
   AND sr."receivedBy"=NEW."reviewedBy" AND sr."poRef" IS NULL
   AND (SELECT count(*) FROM "StockLot" WHERE "receiptId"=sr.id)=1
   AND (SELECT count(*) FROM "StockMovement" WHERE "receiptId"=sr.id)=1
   AND EXISTS(SELECT 1 FROM "StockMovement" m WHERE m."receiptId"=sr.id AND m."lotId"=lot.id AND m.reason='internal_transfer_quarantine' AND m.delta=r.quantity AND m."resultingQty"=r.quantity AND m."actorId"=NEW."reviewedBy")
  ) THEN RAISE EXCEPTION 'Quarantine requires actual matching immutable custody admission' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_disposition_decision_guard BEFORE INSERT ON "InternalTransferDispositionDecision" FOR EACH ROW EXECUTE FUNCTION verify_transfer_disposition_decision();

-- A request freezes receipt quantity until reviewed. Before a request, unaffected
-- quantities can be admitted without consuming the observed unsafe quantity.
CREATE OR REPLACE FUNCTION guard_transfer_discrepancy_receipt() RETURNS trigger AS $$
DECLARE transfer_id text; dispatched_quantity numeric; prior_quantity numeric; held_quantity numeric;
BEGIN
 SELECT "transferId" INTO transfer_id FROM "InternalTransferReceipt" WHERE id=NEW."receiptId";
 PERFORM id FROM "InternalTransferRequest" WHERE id=transfer_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "InternalTransferClosure" WHERE "transferId"=transfer_id)
 OR EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "approvedDispatchLotId"=NEW."dispatchLotId")
 OR EXISTS(SELECT 1 FROM "InternalTransferDispositionRequest" r JOIN "InternalTransferDiscrepancy" o ON o.id=r."discrepancyId" LEFT JOIN "InternalTransferDispositionDecision" d ON d."requestId"=r.id WHERE o."dispatchLotId"=NEW."dispatchLotId" AND d.id IS NULL)
 THEN RAISE EXCEPTION 'Pending or final disposition prevents receipt' USING ERRCODE='23514'; END IF;
 SELECT q.quantity INTO dispatched_quantity FROM "InternalTransferDispatchLot" l JOIN "StockDepletionLine" q ON q.id=l."depletionLineId" WHERE l.id=NEW."dispatchLotId";
 SELECT COALESCE(sum(quantity),0) INTO prior_quantity FROM "InternalTransferReceiptLine" WHERE "dispatchLotId"=NEW."dispatchLotId";
 SELECT COALESCE(sum(o.quantity),0) INTO held_quantity FROM "InternalTransferDiscrepancy" o WHERE o."dispatchLotId"=NEW."dispatchLotId" AND o.kind<>'missing' AND NOT EXISTS(SELECT 1 FROM "InternalTransferDiscrepancyResolution" x WHERE x."discrepancyId"=o.id);
 IF prior_quantity+NEW.quantity+held_quantity>dispatched_quantity THEN RAISE EXCEPTION 'Unsafe observed quantity cannot enter saleable stock' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE FUNCTION guard_missing_resolution_disposition() RETURNS trigger AS $$
DECLARE transfer_id text;
BEGIN
 SELECT "transferId" INTO transfer_id FROM "InternalTransferDiscrepancy" WHERE id=NEW."discrepancyId";
 PERFORM id FROM "InternalTransferRequest" WHERE id=transfer_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionRequest" r LEFT JOIN "InternalTransferDispositionDecision" d ON d."requestId"=r.id WHERE r."discrepancyId"=NEW."discrepancyId" AND (d.id IS NULL OR d.outcome='approved'))
 THEN RAISE EXCEPTION 'Pending or approved disposition blocks located-missing resolution' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_resolution_disposition_guard BEFORE INSERT ON "InternalTransferDiscrepancyResolution" FOR EACH ROW EXECUTE FUNCTION guard_missing_resolution_disposition();

-- Preserve held lots and movements until a separate authorized quarantine
-- release/disposal workflow with original lineage is implemented.
CREATE FUNCTION guard_transfer_quarantine_lot() RETURNS trigger AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "stockReceiptId"=NEW."receiptId") THEN RAISE EXCEPTION 'Custody receipt is immutable' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "quarantineLotId"=OLD.id) THEN RAISE EXCEPTION 'Quarantined transfer stock requires governed release or disposal' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "stockReceiptId"=NEW."receiptId") THEN RAISE EXCEPTION 'Custody receipt is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_quarantine_lot_guard BEFORE INSERT OR UPDATE OR DELETE ON "StockLot" FOR EACH ROW EXECUTE FUNCTION guard_transfer_quarantine_lot();
CREATE FUNCTION guard_transfer_quarantine_movement() RETURNS trigger AS $$
BEGIN
 IF TG_OP<>'INSERT' AND (OLD.reason='internal_transfer_quarantine' OR EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "quarantineLotId"=OLD."lotId" OR "stockReceiptId"=OLD."receiptId")) THEN RAISE EXCEPTION 'Custody movement is immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "quarantineLotId"=NEW."lotId" OR "stockReceiptId"=NEW."receiptId") THEN RAISE EXCEPTION 'Custody movement is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_quarantine_movement_guard BEFORE INSERT OR UPDATE OR DELETE ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION guard_transfer_quarantine_movement();
CREATE FUNCTION verify_transfer_quarantine_movement_commit() RETURNS trigger AS $$
BEGIN
 IF NEW.reason='internal_transfer_quarantine' AND NOT EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "quarantineLotId"=NEW."lotId" AND "stockReceiptId"=NEW."receiptId" AND outcome='approved') THEN RAISE EXCEPTION 'Quarantine movement lacks approved disposition' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER transfer_quarantine_movement_commit AFTER INSERT ON "StockMovement" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_transfer_quarantine_movement_commit();

ALTER TABLE "InternalTransferClosure" ADD COLUMN "quarantinedValueMinor" BIGINT NOT NULL DEFAULT 0 CHECK("quarantinedValueMinor">=0),
 ADD COLUMN "lossValueMinor" BIGINT NOT NULL DEFAULT 0 CHECK("lossValueMinor">=0),
 ADD COLUMN "dispositionCount" INTEGER NOT NULL DEFAULT 0 CHECK("dispositionCount">=0);
ALTER TABLE "InternalTransferClosure" DROP CONSTRAINT "InternalTransferClosure_receiptCount_check";
ALTER TABLE "InternalTransferClosure" ADD CONSTRAINT transfer_closure_evidence_count CHECK("receiptCount">=0 AND "receiptCount"+"dispositionCount">0);
CREATE OR REPLACE FUNCTION guard_transfer_discrepancy_closure() RETURNS trigger AS $$
BEGIN
 PERFORM id FROM "InternalTransferRequest" WHERE id=NEW."transferId" FOR UPDATE;
 IF EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o WHERE o."transferId"=NEW."transferId"
 AND NOT EXISTS(SELECT 1 FROM "InternalTransferDiscrepancyResolution" x WHERE x."discrepancyId"=o.id)
 AND NOT EXISTS(SELECT 1 FROM "InternalTransferDispositionRequest" r JOIN "InternalTransferDispositionDecision" d ON d."requestId"=r.id AND d.outcome='approved' WHERE r."discrepancyId"=o.id))
 THEN RAISE EXCEPTION 'Unresolved discrepancies block closure' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE OR REPLACE FUNCTION verify_internal_transfer_closure() RETURNS trigger AS $$
DECLARE expected_value bigint; actual_receipts integer; actual_dispositions integer; accepted_value numeric; quarantine_value numeric; loss_value numeric;
BEGIN
 PERFORM id FROM "InternalTransferRequest" WHERE id=NEW."transferId" FOR UPDATE;
 SELECT d."totalValueMinor" INTO expected_value FROM "InternalTransferRequest" t
 JOIN "InternalTransferDispatch" d ON d."transferId"=t.id JOIN "User" u ON u.id=NEW."closedBy" AND u.role='admin' AND u.active
 WHERE t.id=NEW."transferId" AND t.status='in_transit' AND t."requestedBy"<>u.id AND d."dispatchedBy"<>u.id
 AND NOT EXISTS(SELECT 1 FROM "InternalTransferReceipt" r WHERE r."transferId"=t.id AND r."receivedBy"=u.id)
 AND NOT EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o JOIN "InternalTransferDispositionRequest" r ON r."discrepancyId"=o.id JOIN "InternalTransferDispositionDecision" x ON x."requestId"=r.id AND x.outcome='approved' WHERE o."transferId"=t.id AND (x."reviewedBy"=u.id OR o."observedBy"=u.id OR r."requestedBy"=u.id));
 IF NOT FOUND OR expected_value<>NEW."acceptedValueMinor"+NEW."quarantinedValueMinor"+NEW."lossValueMinor" THEN RAISE EXCEPTION 'Transfer closure requires independent reconciled dispatch' USING ERRCODE='23514'; END IF;
 SELECT count(*),COALESCE(sum((SELECT sum(l."valueMinor") FROM "InternalTransferReceiptLine" l WHERE l."receiptId"=r.id)),0) INTO actual_receipts,accepted_value FROM "InternalTransferReceipt" r WHERE r."transferId"=NEW."transferId";
 SELECT count(*),COALESCE(sum(r."valueMinor") FILTER (WHERE r.kind='quarantine'),0),COALESCE(sum(r."valueMinor") FILTER (WHERE r.kind='loss'),0)
 INTO actual_dispositions,quarantine_value,loss_value FROM "InternalTransferDiscrepancy" o JOIN "InternalTransferDispositionRequest" r ON r."discrepancyId"=o.id JOIN "InternalTransferDispositionDecision" d ON d."requestId"=r.id AND d.outcome='approved' WHERE o."transferId"=NEW."transferId";
 IF actual_receipts<>NEW."receiptCount" OR actual_dispositions<>NEW."dispositionCount" OR accepted_value<>NEW."acceptedValueMinor" OR quarantine_value<>NEW."quarantinedValueMinor" OR loss_value<>NEW."lossValueMinor" OR EXISTS(
 SELECT 1 FROM "InternalTransferDispatch" d JOIN "InternalTransferDispatchLot" l ON l."dispatchId"=d.id JOIN "StockDepletionLine" q ON q.id=l."depletionLineId"
 LEFT JOIN "InternalTransferDispositionDecision" x ON x."approvedDispatchLotId"=l.id LEFT JOIN "InternalTransferDispositionRequest" p ON p.id=x."requestId"
 WHERE d."transferId"=NEW."transferId" AND (
 q.quantity<>COALESCE((SELECT sum(r.quantity) FROM "InternalTransferReceiptLine" r WHERE r."dispatchLotId"=l.id),0)+COALESCE(p.quantity,0)
 OR l."valueMinor"<>COALESCE((SELECT sum(r."valueMinor") FROM "InternalTransferReceiptLine" r WHERE r."dispatchLotId"=l.id),0)+COALESCE(p."valueMinor",0))
 ) THEN RAISE EXCEPTION 'Unreconciled transfer quantity or value' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE FUNCTION guard_transfer_quarantine_receipt_header() RETURNS trigger AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "stockReceiptId"=OLD.id) THEN RAISE EXCEPTION 'Quarantine receipt header is immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_quarantine_receipt_header_guard BEFORE UPDATE OR DELETE ON "StockReceipt" FOR EACH ROW EXECUTE FUNCTION guard_transfer_quarantine_receipt_header();
