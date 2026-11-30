-- Full-lot post-closure custody resolution. Original quarantine admission and
-- original transfer valuation stay immutable. No accounting journal is created.
CREATE TABLE "TransferCustodyRequest" (
 "id" TEXT PRIMARY KEY, "dispositionId" TEXT NOT NULL REFERENCES "InternalTransferDispositionDecision"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "action" TEXT NOT NULL CHECK(action IN ('release','dispose')),
 "quantity" DECIMAL(15,3) NOT NULL CHECK(quantity>0),
 "nominalValueMinor" BIGINT NOT NULL CHECK("nominalValueMinor">=0),
 "originalValueMinor" BIGINT NOT NULL CHECK("originalValueMinor">=0),
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestedBy" TEXT NOT NULL,"requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "TransferCustodyRequest_dispositionId_requestKey_key" ON "TransferCustodyRequest"("dispositionId","requestKey");
CREATE INDEX "TransferCustodyRequest_dispositionId_requestedAt_idx" ON "TransferCustodyRequest"("dispositionId","requestedAt");
CREATE TABLE "TransferCustodyDecision" (
 "id" TEXT PRIMARY KEY,"requestId" TEXT NOT NULL UNIQUE REFERENCES "TransferCustodyRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "outcome" TEXT NOT NULL CHECK(outcome IN ('approved','rejected')),
 "approvedDispositionId" TEXT UNIQUE,
 "receiptId" TEXT UNIQUE REFERENCES "StockReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "releaseLotId" TEXT UNIQUE REFERENCES "StockLot"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "reviewedBy" TEXT NOT NULL,
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "decidedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((outcome='approved' AND "approvedDispositionId" IS NOT NULL AND "receiptId" IS NOT NULL) OR (outcome='rejected' AND "approvedDispositionId" IS NULL AND "receiptId" IS NULL AND "releaseLotId" IS NULL))
);
CREATE TRIGGER transfer_custody_request_history BEFORE UPDATE OR DELETE ON "TransferCustodyRequest" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_custody_decision_history BEFORE UPDATE OR DELETE ON "TransferCustodyDecision" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();

-- Serialize by transfer first, then inventory position, then held lot.
CREATE FUNCTION lock_transfer_custody(disposition_id text) RETURNS text AS $$
DECLARE transfer_id text; lot_id text; position_id text;
BEGIN
 SELECT o."transferId",x."quarantineLotId",l."positionId" INTO transfer_id,lot_id,position_id
 FROM "InternalTransferDispositionDecision" x JOIN "InternalTransferDispositionRequest" p ON p.id=x."requestId"
 JOIN "InternalTransferDiscrepancy" o ON o.id=p."discrepancyId" JOIN "StockLot" l ON l.id=x."quarantineLotId"
 WHERE x.id=disposition_id AND x.outcome='approved' AND p.kind='quarantine';
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown quarantine custody' USING ERRCODE='23514'; END IF;
 PERFORM id FROM "InternalTransferRequest" WHERE id=transfer_id FOR UPDATE;
 PERFORM id FROM "StockPosition" WHERE id=position_id FOR UPDATE;
 PERFORM id FROM "StockLot" WHERE id=lot_id FOR UPDATE;
 RETURN transfer_id;
END; $$ LANGUAGE plpgsql;
CREATE FUNCTION verify_transfer_custody_request() RETURNS trigger AS $$
DECLARE transfer_id text;
BEGIN
 transfer_id:=lock_transfer_custody(NEW."dispositionId");
 IF NOT EXISTS(
 SELECT 1 FROM "InternalTransferDispositionDecision" x JOIN "InternalTransferDispositionRequest" p ON p.id=x."requestId"
 JOIN "InternalTransferDiscrepancy" o ON o.id=p."discrepancyId" JOIN "InternalTransferRequest" t ON t.id=o."transferId"
 JOIN "InternalTransferClosure" c ON c."transferId"=t.id JOIN "StockLot" l ON l.id=x."quarantineLotId"
 JOIN "StockPosition" pos ON pos.id=l."positionId" JOIN "Location" loc ON loc.id=pos."locationId" AND loc.active
 JOIN "Variant" v ON v.id=pos."variantId" JOIN "User" u ON u.id=NEW."requestedBy" AND u.active
 WHERE x.id=NEW."dispositionId" AND pos."locationId"=t."destinationId" AND l.quarantined AND l.kind='regular'
 AND l.quantity=p.quantity AND NEW.quantity=p.quantity AND NEW."originalValueMinor"=p."valueMinor"
 AND NEW."nominalValueMinor"=p."valueMinor"-p."roundingMinor" AND NEW."nominalValueMinor"=round(l.quantity*l."unitCostMinor")
 AND NEW."requestedAt">=c."closedAt" AND NEW."requestedAt"<=clock_timestamp()
 AND (u.role='admin' OR (u.role='inventory_manager' AND EXISTS(SELECT 1 FROM "UserLocation" ul WHERE ul."userId"=u.id AND ul."locationId"=loc.id)))
 AND (NEW.action='dispose' OR (NEW.action='release' AND o.kind='quantity_mismatch' AND v.active AND l."expiryDate">(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date))
 AND NOT EXISTS(SELECT 1 FROM "Reservation" r WHERE r."lotId"=l.id AND r.state='active' AND r."expiresAt">CURRENT_TIMESTAMP))
 OR EXISTS(SELECT 1 FROM "TransferCustodyRequest" r LEFT JOIN "TransferCustodyDecision" d ON d."requestId"=r.id WHERE r."dispositionId"=NEW."dispositionId" AND (d.id IS NULL OR d.outcome='approved'))
 OR (SELECT count(*) FROM "TransferCustodyRequest" WHERE "dispositionId"=NEW."dispositionId")>=20
 THEN RAISE EXCEPTION 'Custody action requires closed transfer, unchanged held stock and verified eligibility' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_custody_request_guard BEFORE INSERT ON "TransferCustodyRequest" FOR EACH ROW EXECUTE FUNCTION verify_transfer_custody_request();

CREATE FUNCTION verify_transfer_custody_decision() RETURNS trigger AS $$
DECLARE q "TransferCustodyRequest"%ROWTYPE; transfer_id text;
BEGIN
 SELECT * INTO q FROM "TransferCustodyRequest" WHERE id=NEW."requestId";
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown custody request' USING ERRCODE='23514'; END IF;
 transfer_id:=lock_transfer_custody(q."dispositionId");
 IF NOT EXISTS(
 SELECT 1 FROM "InternalTransferDispositionDecision" x JOIN "InternalTransferDispositionRequest" p ON p.id=x."requestId"
 JOIN "InternalTransferDiscrepancy" o ON o.id=p."discrepancyId" JOIN "StockLot" l ON l.id=x."quarantineLotId"
 JOIN "StockPosition" pos ON pos.id=l."positionId" JOIN "Location" loc ON loc.id=pos."locationId" AND loc.active
 JOIN "Variant" v ON v.id=pos."variantId" JOIN "User" u ON u.id=NEW."reviewedBy" AND u.active AND u.role='admin'
 WHERE x.id=q."dispositionId" AND u.id NOT IN (q."requestedBy",o."observedBy",p."requestedBy",x."reviewedBy")
 AND l.quantity=q.quantity AND l.quarantined AND l.kind='regular'
 AND NEW."decidedAt">=q."requestedAt" AND NEW."decidedAt"<=clock_timestamp()
 AND (NEW.outcome='rejected' OR q.action='dispose' OR (o.kind='quantity_mismatch' AND v.active AND l."expiryDate">(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date))
 AND NOT EXISTS(SELECT 1 FROM "Reservation" r WHERE r."lotId"=l.id AND r.state='active' AND r."expiresAt">CURRENT_TIMESTAMP))
 THEN RAISE EXCEPTION 'Independent custody decision or current eligibility invalid' USING ERRCODE='23514'; END IF;
 IF NEW.outcome='approved' THEN
  IF NEW."approvedDispositionId" IS DISTINCT FROM q."dispositionId" OR (q.action='release')<>(NEW."releaseLotId" IS NOT NULL)
  OR NOT EXISTS(SELECT 1 FROM "StockReceipt" sr WHERE sr.id=NEW."receiptId" AND sr."receivedBy"=NEW."reviewedBy" AND sr."poRef" IS NULL)
  OR (q.action='release' AND NOT EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" x JOIN "StockLot" held ON held.id=x."quarantineLotId" JOIN "StockLot" l ON l.id=NEW."releaseLotId" WHERE x.id=q."dispositionId" AND l.id<>held.id AND l."positionId"=held."positionId" AND l."receiptId"=NEW."receiptId" AND l.quantity=q.quantity AND l.kind='regular' AND NOT l.quarantined AND l."lotNumber"=held."lotNumber" AND l."expiryDate" IS NOT DISTINCT FROM held."expiryDate" AND l."unitCostMinor"=held."unitCostMinor"))
  THEN RAISE EXCEPTION 'Custody resolution provenance invalid' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_custody_decision_guard BEFORE INSERT ON "TransferCustodyDecision" FOR EACH ROW EXECUTE FUNCTION verify_transfer_custody_decision();

-- The only permitted change to the original held lot is a single exact
-- approved full-lot decrement. Never flip its quarantine bit or alter history.
CREATE OR REPLACE FUNCTION guard_transfer_quarantine_lot() RETURNS trigger AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "stockReceiptId"=NEW."receiptId") OR EXISTS(SELECT 1 FROM "TransferCustodyDecision" WHERE "receiptId"=NEW."receiptId") THEN RAISE EXCEPTION 'Custody receipt is immutable' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "quarantineLotId"=OLD.id) THEN
  IF TG_OP='UPDATE' AND OLD.quantity>0 AND NEW.quantity=0 AND (to_jsonb(OLD)-'quantity')=(to_jsonb(NEW)-'quantity')
   AND EXISTS(SELECT 1 FROM "TransferCustodyDecision" d JOIN "TransferCustodyRequest" r ON r.id=d."requestId" JOIN "InternalTransferDispositionDecision" x ON x.id=r."dispositionId" WHERE x."quarantineLotId"=OLD.id AND d.outcome='approved' AND r.quantity=OLD.quantity)
  THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Quarantined transfer stock requires governed release or disposal' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "stockReceiptId"=NEW."receiptId") OR EXISTS(SELECT 1 FROM "TransferCustodyDecision" WHERE "receiptId"=NEW."receiptId" AND "releaseLotId" IS DISTINCT FROM NEW.id) THEN RAISE EXCEPTION 'Custody receipt is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION guard_transfer_quarantine_movement() RETURNS trigger AS $$
BEGIN
 IF TG_OP<>'INSERT' AND (OLD.reason IN ('internal_transfer_quarantine','transfer_custody_dispose','transfer_custody_release_out','transfer_custody_release_in') OR EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "quarantineLotId"=OLD."lotId" OR "stockReceiptId"=OLD."receiptId") OR EXISTS(SELECT 1 FROM "TransferCustodyDecision" WHERE "receiptId"=OLD."receiptId")) THEN RAISE EXCEPTION 'Custody movement is immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF NEW.reason IN ('transfer_custody_dispose','transfer_custody_release_out','transfer_custody_release_in') THEN
  IF TG_OP='INSERT' AND EXISTS(SELECT 1 FROM "TransferCustodyDecision" d JOIN "TransferCustodyRequest" q ON q.id=d."requestId" JOIN "InternalTransferDispositionDecision" x ON x.id=q."dispositionId"
   WHERE d."receiptId"=NEW."receiptId" AND d.outcome='approved' AND d."reviewedBy"=NEW."actorId"
   AND ((x."quarantineLotId"=NEW."lotId" AND NEW.delta=-q.quantity AND NEW."resultingQty"=0 AND NEW.reason=CASE WHEN q.action='release' THEN 'transfer_custody_release_out' ELSE 'transfer_custody_dispose' END) OR (q.action='release' AND d."releaseLotId"=NEW."lotId" AND NEW.reason='transfer_custody_release_in' AND NEW.delta=q.quantity AND NEW."resultingQty"=q.quantity))
   AND NOT EXISTS(SELECT 1 FROM "StockMovement" m WHERE m."receiptId"=NEW."receiptId" AND m."lotId"=NEW."lotId"))
  THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Invalid custody resolution movement' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "quarantineLotId"=NEW."lotId" OR "stockReceiptId"=NEW."receiptId") OR EXISTS(SELECT 1 FROM "TransferCustodyDecision" WHERE "receiptId"=NEW."receiptId") THEN RAISE EXCEPTION 'Custody movement is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE OR REPLACE FUNCTION guard_transfer_quarantine_receipt_header() RETURNS trigger AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM "InternalTransferDispositionDecision" WHERE "stockReceiptId"=OLD.id) OR EXISTS(SELECT 1 FROM "TransferCustodyDecision" WHERE "receiptId"=OLD.id) THEN RAISE EXCEPTION 'Quarantine receipt header is immutable' USING ERRCODE='23514'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE FUNCTION verify_transfer_custody_commit() RETURNS trigger AS $$
DECLARE q "TransferCustodyRequest"%ROWTYPE; held_id text;
BEGIN
 IF NEW.outcome<>'approved' THEN RETURN NULL; END IF;
 SELECT * INTO q FROM "TransferCustodyRequest" WHERE id=NEW."requestId";
 SELECT "quarantineLotId" INTO held_id FROM "InternalTransferDispositionDecision" WHERE id=q."dispositionId";
 IF NOT EXISTS(SELECT 1 FROM "StockLot" WHERE id=held_id AND quarantined AND quantity=0)
 OR (SELECT count(*) FROM "StockMovement" WHERE "receiptId"=NEW."receiptId")<>(CASE WHEN q.action='release' THEN 2 ELSE 1 END)
 OR NOT EXISTS(SELECT 1 FROM "StockMovement" WHERE "receiptId"=NEW."receiptId" AND "lotId"=held_id AND delta=-q.quantity AND "resultingQty"=0)
 OR (q.action='release' AND (NOT EXISTS(SELECT 1 FROM "StockMovement" WHERE "receiptId"=NEW."receiptId" AND "lotId"=NEW."releaseLotId" AND delta=q.quantity AND "resultingQty"=q.quantity) OR NOT EXISTS(SELECT 1 FROM "StockLot" WHERE id=NEW."releaseLotId" AND "receiptId"=NEW."receiptId" AND quantity=q.quantity AND NOT quarantined)))
 OR (SELECT count(*) FROM "StockLot" WHERE "receiptId"=NEW."receiptId")<>(CASE WHEN q.action='release' THEN 1 ELSE 0 END)
 THEN RAISE EXCEPTION 'Incomplete custody resolution stock evidence' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END; $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER transfer_custody_commit AFTER INSERT ON "TransferCustodyDecision" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_transfer_custody_commit();
