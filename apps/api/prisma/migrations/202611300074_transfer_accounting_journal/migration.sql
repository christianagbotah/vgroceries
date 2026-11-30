-- Immutable branch-pair chart policy and internal transfer posting subledger.
-- No bank, cash, supplier, revenue, tax or external GL transactions are generated.
CREATE TABLE "TransferAccountingPeriod" (
 "id" TEXT PRIMARY KEY,
 "sourceId" TEXT NOT NULL REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "destinationId" TEXT NOT NULL REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "from" DATE NOT NULL, "to" DATE NOT NULL,
 "sourceInventory" TEXT NOT NULL, "destinationInventory" TEXT NOT NULL, "quarantineInventory" TEXT NOT NULL, "inventoryLoss" TEXT NOT NULL, "inventoryRounding" TEXT NOT NULL,
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "requestedBy" TEXT NOT NULL, "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK("sourceId"<>"destinationId" AND "from"<="to" AND "to"-"from"<=365)
);
CREATE UNIQUE INDEX "TransferAccountingPeriod_sourceId_destinationId_requestKey_key" ON "TransferAccountingPeriod"("sourceId","destinationId","requestKey");
CREATE INDEX "TransferAccountingPeriod_sourceId_destinationId_from_to_idx" ON "TransferAccountingPeriod"("sourceId","destinationId","from","to");
CREATE TABLE "TransferAccountingDecision" (
 "id" TEXT PRIMARY KEY, "periodId" TEXT NOT NULL UNIQUE REFERENCES "TransferAccountingPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "outcome" TEXT NOT NULL CHECK(outcome IN ('approved','rejected')),
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "reviewedBy" TEXT NOT NULL, "decidedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "TransferAccountingClosure" (
 "id" TEXT PRIMARY KEY, "periodId" TEXT NOT NULL UNIQUE REFERENCES "TransferAccountingPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "closedBy" TEXT NOT NULL, "closedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "TransferJournalRequest" (
 "id" TEXT PRIMARY KEY, "transferId" TEXT NOT NULL REFERENCES "InternalTransferRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "periodId" TEXT NOT NULL REFERENCES "TransferAccountingPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "kind" TEXT NOT NULL CHECK(kind IN ('original','reversal')),
 "reversalOfId" TEXT REFERENCES "TransferJournalRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "postingOn" DATE NOT NULL, "lines" JSONB NOT NULL CHECK(jsonb_typeof(lines)='array' AND jsonb_array_length(lines)<=5),
 "totalMinor" BIGINT NOT NULL CHECK("totalMinor">=0),
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "requestedBy" TEXT NOT NULL, "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((kind='original' AND "reversalOfId" IS NULL) OR (kind='reversal' AND "reversalOfId" IS NOT NULL))
);
CREATE UNIQUE INDEX "TransferJournalRequest_transferId_requestKey_key" ON "TransferJournalRequest"("transferId","requestKey");
CREATE INDEX "TransferJournalRequest_periodId_idx" ON "TransferJournalRequest"("periodId");
CREATE INDEX "TransferJournalRequest_transferId_requestedAt_idx" ON "TransferJournalRequest"("transferId","requestedAt");
CREATE INDEX "TransferJournalRequest_reversalOfId_idx" ON "TransferJournalRequest"("reversalOfId");
CREATE TABLE "TransferJournalDecision" (
 "id" TEXT PRIMARY KEY, "requestId" TEXT NOT NULL UNIQUE REFERENCES "TransferJournalRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "outcome" TEXT NOT NULL CHECK(outcome IN ('approved','rejected')),
 "reference" TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 "note" TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "reviewedBy" TEXT NOT NULL, "decidedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER transfer_accounting_append_only_0 BEFORE UPDATE OR DELETE ON "TransferAccountingPeriod" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_accounting_append_only_1 BEFORE UPDATE OR DELETE ON "TransferAccountingDecision" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_accounting_append_only_2 BEFORE UPDATE OR DELETE ON "TransferAccountingClosure" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_accounting_append_only_3 BEFORE UPDATE OR DELETE ON "TransferJournalRequest" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_accounting_append_only_4 BEFORE UPDATE OR DELETE ON "TransferJournalDecision" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE FUNCTION transfer_accounting_lock(source_id text,destination_id text) RETURNS void AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array('transfer-accounting',source_id,destination_id)::text,0));
END; $$ LANGUAGE plpgsql;
CREATE FUNCTION transfer_accounting_admin(actor_id text) RETURNS boolean AS $$
 SELECT EXISTS(SELECT 1 FROM "User" WHERE id=actor_id AND active AND role='admin');
$$ LANGUAGE sql;
CREATE FUNCTION verify_transfer_accounting_period() RETURNS trigger AS $$
BEGIN
 PERFORM transfer_accounting_lock(NEW."sourceId",NEW."destinationId");
 IF NOT transfer_accounting_admin(NEW."requestedBy") OR NOT EXISTS(SELECT 1 FROM "Location" WHERE id=NEW."sourceId" AND active) OR NOT EXISTS(SELECT 1 FROM "Location" WHERE id=NEW."destinationId" AND active)
 OR NEW."requestedAt">clock_timestamp()
 OR EXISTS(SELECT 1 FROM unnest(ARRAY[NEW."sourceInventory",NEW."destinationInventory",NEW."quarantineInventory",NEW."inventoryLoss",NEW."inventoryRounding"]) c WHERE c !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$')
 OR (SELECT count(DISTINCT lower(c)) FROM unnest(ARRAY[NEW."sourceInventory",NEW."destinationInventory",NEW."quarantineInventory",NEW."inventoryLoss",NEW."inventoryRounding"]) c)<>5
 OR (SELECT count(*) FROM "TransferAccountingPeriod" WHERE "sourceId"=NEW."sourceId" AND "destinationId"=NEW."destinationId")>=100
 OR EXISTS(SELECT 1 FROM "TransferAccountingPeriod" p LEFT JOIN "TransferAccountingDecision" d ON d."periodId"=p.id WHERE p."sourceId"=NEW."sourceId" AND p."destinationId"=NEW."destinationId" AND p."from"<=NEW."to" AND p."to">=NEW."from" AND (d.id IS NULL OR d.outcome='approved'))
 THEN RAISE EXCEPTION 'Invalid or overlapping accounting policy' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_accounting_period_guard BEFORE INSERT ON "TransferAccountingPeriod" FOR EACH ROW EXECUTE FUNCTION verify_transfer_accounting_period();
CREATE FUNCTION verify_transfer_accounting_decision() RETURNS trigger AS $$
DECLARE p "TransferAccountingPeriod"%ROWTYPE;
BEGIN
 SELECT * INTO p FROM "TransferAccountingPeriod" WHERE id=NEW."periodId";
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown accounting period' USING ERRCODE='23514'; END IF;
 PERFORM transfer_accounting_lock(p."sourceId",p."destinationId");
 IF NOT transfer_accounting_admin(NEW."reviewedBy") OR NEW."reviewedBy"=p."requestedBy" OR NEW."decidedAt"<p."requestedAt" OR NEW."decidedAt">clock_timestamp()
 THEN RAISE EXCEPTION 'Accounting policy requires independent review' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_accounting_decision_guard BEFORE INSERT ON "TransferAccountingDecision" FOR EACH ROW EXECUTE FUNCTION verify_transfer_accounting_decision();
CREATE FUNCTION verify_transfer_accounting_close() RETURNS trigger AS $$
DECLARE p "TransferAccountingPeriod"%ROWTYPE;
BEGIN
 SELECT * INTO p FROM "TransferAccountingPeriod" WHERE id=NEW."periodId";
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown accounting period' USING ERRCODE='23514'; END IF;
 PERFORM transfer_accounting_lock(p."sourceId",p."destinationId");
 IF NOT transfer_accounting_admin(NEW."closedBy") OR NEW."closedBy"=p."requestedBy" OR NEW."closedAt">clock_timestamp()
 OR NOT EXISTS(SELECT 1 FROM "TransferAccountingDecision" d WHERE d."periodId"=p.id AND d.outcome='approved' AND d."decidedAt"<=NEW."closedAt")
 OR EXISTS(SELECT 1 FROM "TransferJournalRequest" r LEFT JOIN "TransferJournalDecision" d ON d."requestId"=r.id WHERE r."periodId"=p.id AND d.id IS NULL)
 THEN RAISE EXCEPTION 'Close requires approved period and no undecided journals' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_accounting_close_guard BEFORE INSERT ON "TransferAccountingClosure" FOR EACH ROW EXECUTE FUNCTION verify_transfer_accounting_close();

CREATE FUNCTION verify_transfer_journal_request() RETURNS trigger AS $$
DECLARE p "TransferAccountingPeriod"%ROWTYPE; t "InternalTransferRequest"%ROWTYPE; c "InternalTransferClosure"%ROWTYPE; d "InternalTransferDispatch"%ROWTYPE; old "TransferJournalRequest"%ROWTYPE; expected jsonb; total numeric; saleable_nominal numeric; quarantine_nominal numeric; rounding numeric;
BEGIN
 SELECT * INTO p FROM "TransferAccountingPeriod" WHERE id=NEW."periodId";
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown accounting period' USING ERRCODE='23514'; END IF;
 PERFORM transfer_accounting_lock(p."sourceId",p."destinationId");
 SELECT * INTO t FROM "InternalTransferRequest" WHERE id=NEW."transferId" FOR UPDATE;
 SELECT * INTO c FROM "InternalTransferClosure" WHERE "transferId"=t.id;
 SELECT * INTO d FROM "InternalTransferDispatch" WHERE "transferId"=t.id;
 IF t.id IS NULL OR c.id IS NULL OR d.id IS NULL OR t."sourceId" IS DISTINCT FROM p."sourceId" OR t."destinationId"<>p."destinationId"
 OR NOT transfer_accounting_admin(NEW."requestedBy") OR NEW."requestedAt">clock_timestamp()
 OR NEW."postingOn"<p."from" OR NEW."postingOn">p."to" OR NEW."postingOn">(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
 OR NOT EXISTS(SELECT 1 FROM "TransferAccountingDecision" WHERE "periodId"=p.id AND outcome='approved')
 OR EXISTS(SELECT 1 FROM "TransferAccountingClosure" WHERE "periodId"=p.id)
 OR EXISTS(SELECT 1 FROM "TransferJournalRequest" r LEFT JOIN "TransferJournalDecision" x ON x."requestId"=r.id WHERE r."transferId"=t.id AND x.id IS NULL)
 OR (SELECT count(*) FROM "TransferJournalRequest" WHERE "transferId"=t.id)>=100
 THEN RAISE EXCEPTION 'Closed transfer, approved open period and no pending journal required' USING ERRCODE='23514'; END IF;
 IF NEW.kind='original' THEN
  IF (d."dispatchedAt" AT TIME ZONE 'UTC')::date<p."from" OR (c."closedAt" AT TIME ZONE 'UTC')::date>NEW."postingOn"
  OR EXISTS(SELECT 1 FROM "TransferJournalRequest" r JOIN "TransferJournalDecision" x ON x."requestId"=r.id AND x.outcome='approved' WHERE r."transferId"=t.id AND r.kind='original')
  THEN RAISE EXCEPTION 'Transfer source already posted or spans accounting periods' USING ERRCODE='23514'; END IF;
  SELECT c."acceptedValueMinor"-COALESCE(sum(l."roundingMinor"),0) INTO saleable_nominal FROM "InternalTransferReceiptLine" l JOIN "InternalTransferReceipt" h ON h.id=l."receiptId" WHERE h."transferId"=t.id;
  SELECT c."quarantinedValueMinor"-COALESCE(sum(r."roundingMinor"),0) INTO quarantine_nominal FROM "InternalTransferDispositionRequest" r JOIN "InternalTransferDiscrepancy" o ON o.id=r."discrepancyId" JOIN "InternalTransferDispositionDecision" x ON x."requestId"=r.id AND x.outcome='approved' WHERE o."transferId"=t.id AND r.kind='quarantine';
  rounding:=c."acceptedValueMinor"+c."quarantinedValueMinor"-saleable_nominal-quarantine_nominal;
  IF saleable_nominal<0 OR quarantine_nominal<0 OR d."totalValueMinor"<>saleable_nominal+quarantine_nominal+c."lossValueMinor"+rounding
  THEN RAISE EXCEPTION 'Source valuation or rounding does not balance' USING ERRCODE='23514'; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('role',role,'accountCode',code,'debitMinor',greatest(amount,0)::text,'creditMinor',greatest(-amount,0)::text) ORDER BY ord),'[]'::jsonb),COALESCE(sum(greatest(amount,0)),0)
  INTO expected,total FROM (VALUES (1,'sourceInventory',p."sourceInventory",-d."totalValueMinor"::numeric),(2,'destinationInventory',p."destinationInventory",saleable_nominal),(3,'quarantineInventory',p."quarantineInventory",quarantine_nominal),(4,'inventoryLoss',p."inventoryLoss",c."lossValueMinor"::numeric),(5,'inventoryRounding',p."inventoryRounding",rounding)) v(ord,role,code,amount) WHERE amount<>0;
 ELSE
  SELECT r.* INTO old FROM "TransferJournalRequest" r JOIN "TransferJournalDecision" x ON x."requestId"=r.id AND x.outcome='approved' WHERE r.id=NEW."reversalOfId" AND r."transferId"=t.id AND r.kind='original';
  IF NOT FOUND OR old."totalMinor"=0 OR NEW."postingOn"<old."postingOn" OR EXISTS(SELECT 1 FROM "TransferJournalRequest" r JOIN "TransferJournalDecision" x ON x."requestId"=r.id AND x.outcome='approved' WHERE r."reversalOfId"=old.id)
  THEN RAISE EXCEPTION 'Original posting is unavailable for reversal' USING ERRCODE='23514'; END IF;
  SELECT jsonb_agg(jsonb_build_object('role',line->>'role','accountCode',line->>'accountCode','debitMinor',line->>'creditMinor','creditMinor',line->>'debitMinor') ORDER BY ord) INTO expected FROM jsonb_array_elements(old.lines) WITH ORDINALITY a(line,ord);
  total:=old."totalMinor";
 END IF;
 IF NEW.lines IS DISTINCT FROM expected OR NEW."totalMinor"<>total THEN RAISE EXCEPTION 'Journal differs from immutable source and approved chart' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_journal_request_guard BEFORE INSERT ON "TransferJournalRequest" FOR EACH ROW EXECUTE FUNCTION verify_transfer_journal_request();

CREATE FUNCTION verify_transfer_journal_decision() RETURNS trigger AS $$
DECLARE r "TransferJournalRequest"%ROWTYPE; p "TransferAccountingPeriod"%ROWTYPE;
BEGIN
 SELECT * INTO r FROM "TransferJournalRequest" WHERE id=NEW."requestId";
 SELECT * INTO p FROM "TransferAccountingPeriod" WHERE id=r."periodId";
 IF p.id IS NULL THEN RAISE EXCEPTION 'Unknown journal request' USING ERRCODE='23514'; END IF;
 PERFORM transfer_accounting_lock(p."sourceId",p."destinationId");
 PERFORM id FROM "InternalTransferRequest" WHERE id=r."transferId" FOR UPDATE;
 IF NOT transfer_accounting_admin(NEW."reviewedBy") OR NEW."reviewedBy"=r."requestedBy"
 OR NEW."decidedAt"<r."requestedAt" OR NEW."decidedAt">clock_timestamp()
 OR EXISTS(SELECT 1 FROM "TransferAccountingClosure" WHERE "periodId"=p.id)
 OR EXISTS(SELECT 1 FROM "InternalTransferRequest" t JOIN "InternalTransferDispatch" d ON d."transferId"=t.id JOIN "InternalTransferClosure" c ON c."transferId"=t.id WHERE t.id=r."transferId" AND NEW."reviewedBy" IN (t."requestedBy",d."dispatchedBy",c."closedBy"))
 OR EXISTS(SELECT 1 FROM "InternalTransferReceipt" WHERE "transferId"=r."transferId" AND "receivedBy"=NEW."reviewedBy")
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o LEFT JOIN "InternalTransferDiscrepancyResolution" x ON x."discrepancyId"=o.id WHERE o."transferId"=r."transferId" AND (o."observedBy"=NEW."reviewedBy" OR x."reviewedBy"=NEW."reviewedBy"))
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o JOIN "InternalTransferDispositionRequest" q ON q."discrepancyId"=o.id JOIN "InternalTransferDispositionDecision" x ON x."requestId"=q.id AND x.outcome='approved' WHERE o."transferId"=r."transferId" AND NEW."reviewedBy" IN (q."requestedBy",x."reviewedBy"))
 THEN RAISE EXCEPTION 'Journal decision requires independent accounting reviewer' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER transfer_journal_decision_guard BEFORE INSERT ON "TransferJournalDecision" FOR EACH ROW EXECUTE FUNCTION verify_transfer_journal_decision();
