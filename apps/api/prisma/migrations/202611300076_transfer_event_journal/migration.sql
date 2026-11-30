-- Append-only event recognition. Existing chart mappings remain immutable.
ALTER TABLE "TransferAccountingPeriod" ADD COLUMN "inventoryInTransit" TEXT;
ALTER TABLE "TransferAccountingPeriod" ADD CONSTRAINT "TransferAccountingPeriod_transit_code_check" CHECK (
 "inventoryInTransit" IS NULL OR ("inventoryInTransit" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$' AND lower("inventoryInTransit") NOT IN (lower("sourceInventory"),lower("destinationInventory"),lower("quarantineInventory"),lower("inventoryLoss"),lower("inventoryRounding"))));
CREATE TABLE "TransferEventJournalRequest" (
 id TEXT PRIMARY KEY,
 "transferId" TEXT NOT NULL REFERENCES "InternalTransferRequest"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "periodId" TEXT NOT NULL REFERENCES "TransferAccountingPeriod"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "eventKey" TEXT NOT NULL CHECK(length("eventKey") BETWEEN 1 AND 160),
 kind TEXT NOT NULL CHECK(kind IN ('event','reversal')),
 "reversalOfId" TEXT REFERENCES "TransferEventJournalRequest"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "postingOn" DATE NOT NULL,
 lines JSONB NOT NULL CHECK(jsonb_typeof(lines)='array' AND jsonb_array_length(lines)<=6),
 "totalMinor" BIGINT NOT NULL CHECK("totalMinor">=0),
 reference TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "requestedBy" TEXT NOT NULL,"requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((kind='event' AND "reversalOfId" IS NULL) OR (kind='reversal' AND "reversalOfId" IS NOT NULL))
);
CREATE UNIQUE INDEX "TransferEventJournalRequest_transferId_requestKey_key" ON "TransferEventJournalRequest"("transferId","requestKey");
CREATE INDEX "TransferEventJournalRequest_transferId_eventKey_idx" ON "TransferEventJournalRequest"("transferId","eventKey");
CREATE INDEX "TransferEventJournalRequest_periodId_idx" ON "TransferEventJournalRequest"("periodId");
CREATE INDEX "TransferEventJournalRequest_reversalOfId_idx" ON "TransferEventJournalRequest"("reversalOfId");
CREATE TABLE "TransferEventJournalDecision" (
 id TEXT PRIMARY KEY,
 "requestId" TEXT NOT NULL UNIQUE REFERENCES "TransferEventJournalRequest"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 outcome TEXT NOT NULL CHECK(outcome IN ('approved','rejected')),
 reference TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "reviewedBy" TEXT NOT NULL,"decidedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER transfer_event_request_immutable BEFORE UPDATE OR DELETE ON "TransferEventJournalRequest" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_event_decision_immutable BEFORE UPDATE OR DELETE ON "TransferEventJournalDecision" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();

CREATE FUNCTION transfer_event_sources(tid text)
RETURNS TABLE(event_key text,event_kind text,occurred_at timestamptz,value_minor numeric,nominal_minor numeric,rounding_minor numeric)
LANGUAGE sql STABLE AS $$
 SELECT 'dispatch:'||d.id,'dispatch',d."dispatchedAt",d."totalValueMinor"::numeric,d."totalValueMinor"::numeric,0::numeric FROM "InternalTransferDispatch" d WHERE d."transferId"=tid
 UNION ALL
 SELECT 'receipt:'||h.id,'receipt',h."createdAt",sum(l."valueMinor"::numeric),sum(l."valueMinor"::numeric-l."roundingMinor"),sum(l."roundingMinor"::numeric)
 FROM "InternalTransferReceipt" h JOIN "InternalTransferReceiptLine" l ON l."receiptId"=h.id WHERE h."transferId"=tid GROUP BY h.id,h."createdAt"
 UNION ALL
 SELECT 'disposition:'||x.id,CASE WHEN r.kind='quarantine' THEN 'quarantine' ELSE 'loss' END,x."decidedAt",r."valueMinor"::numeric,r."valueMinor"::numeric-r."roundingMinor",r."roundingMinor"::numeric
 FROM "InternalTransferDispositionDecision" x JOIN "InternalTransferDispositionRequest" r ON r.id=x."requestId" JOIN "InternalTransferDiscrepancy" o ON o.id=r."discrepancyId"
 WHERE x.outcome='approved' AND o."transferId"=tid
$$;
CREATE FUNCTION transfer_event_active(tid text) RETURNS TABLE(journal_id text,event_key text,period_id text,posting_on date,lines jsonb,total_minor bigint)
LANGUAGE sql STABLE AS $$
 SELECT r.id,r."eventKey",r."periodId",r."postingOn",r.lines,r."totalMinor"
 FROM "TransferEventJournalRequest" r JOIN "TransferEventJournalDecision" d ON d."requestId"=r.id AND d.outcome='approved'
 WHERE r."transferId"=tid AND r.kind='event' AND NOT EXISTS(
  SELECT 1 FROM "TransferEventJournalRequest" v JOIN "TransferEventJournalDecision" x ON x."requestId"=v.id AND x.outcome='approved' WHERE v."reversalOfId"=r.id)
$$;
CREATE FUNCTION transfer_event_lock(tid text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE t "InternalTransferRequest"%ROWTYPE;
BEGIN
 SELECT * INTO t FROM "InternalTransferRequest" WHERE id=tid;
 IF NOT FOUND OR t."sourceId" IS NULL THEN RAISE EXCEPTION 'Unknown transfer pair' USING ERRCODE='23514'; END IF;
 PERFORM transfer_accounting_lock(t."sourceId",t."destinationId");
 PERFORM id FROM "InternalTransferRequest" WHERE id=tid FOR UPDATE;
END; $$;
CREATE FUNCTION transfer_event_plan(tid text,pid text,ekey text,reverse_id text,posting date)
RETURNS TABLE(expected_lines jsonb,total_minor numeric) LANGUAGE plpgsql STABLE AS $$
DECLARE p "TransferAccountingPeriod"%ROWTYPE; t "InternalTransferRequest"%ROWTYPE; e record; next_key text; old record; original_value numeric; expected jsonb; total numeric;
BEGIN
 SELECT * INTO t FROM "InternalTransferRequest" WHERE id=tid;
 SELECT * INTO p FROM "TransferAccountingPeriod" WHERE id=pid;
 IF t.id IS NULL OR p.id IS NULL OR p."sourceId" IS DISTINCT FROM t."sourceId" OR p."destinationId"<>t."destinationId"
 OR p."inventoryInTransit" IS NULL OR posting<p."from" OR posting>p."to" OR posting>(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
 OR NOT EXISTS(SELECT 1 FROM "TransferAccountingDecision" WHERE "periodId"=pid AND outcome='approved')
 OR EXISTS(SELECT 1 FROM "TransferAccountingClosure" WHERE "periodId"=pid)
 OR EXISTS(SELECT 1 FROM "TransferJournalRequest" r LEFT JOIN "TransferJournalDecision" x ON x."requestId"=r.id WHERE r."transferId"=tid AND (x.id IS NULL OR x.outcome='approved'))
 OR EXISTS(SELECT 1 FROM "TransferEventJournalRequest" r JOIN "TransferEventJournalDecision" x ON x."requestId"=r.id AND x.outcome='approved' JOIN "TransferAccountingPeriod" q ON q.id=r."periodId" WHERE r."transferId"=tid AND q."inventoryInTransit" IS DISTINCT FROM p."inventoryInTransit")
 THEN RAISE EXCEPTION 'Approved open period and exclusive stable clearing account required' USING ERRCODE='23514'; END IF;
 SELECT d."totalValueMinor"::numeric INTO original_value FROM "InternalTransferDispatch" d WHERE d."transferId"=tid;
 IF original_value IS NULL OR (SELECT count(*) FROM transfer_event_sources(tid))>500
 OR EXISTS(SELECT 1 FROM transfer_event_sources(tid) s WHERE s.value_minor<0 OR s.nominal_minor<0 OR s.value_minor<>s.nominal_minor+s.rounding_minor OR s.occurred_at>clock_timestamp())
 OR EXISTS(SELECT 1 FROM transfer_event_sources(tid) s JOIN "InternalTransferDispatch" d ON d."transferId"=tid WHERE s.occurred_at<d."dispatchedAt")
 OR COALESCE((SELECT sum(s.value_minor) FROM transfer_event_sources(tid) s WHERE s.event_kind<>'dispatch'),0)>original_value
 OR (EXISTS(SELECT 1 FROM "InternalTransferClosure" WHERE "transferId"=tid) AND COALESCE((SELECT sum(s.value_minor) FROM transfer_event_sources(tid) s WHERE s.event_kind<>'dispatch'),0)<>original_value)
 THEN RAISE EXCEPTION 'Transfer source evidence does not conserve original value' USING ERRCODE='23514'; END IF;
 IF reverse_id IS NULL THEN
  SELECT s.event_key INTO next_key FROM transfer_event_sources(tid) s WHERE NOT EXISTS(SELECT 1 FROM transfer_event_active(tid) a WHERE a.event_key=s.event_key)
  ORDER BY s.occurred_at,CASE WHEN s.event_kind='dispatch' THEN 0 ELSE 1 END,s.event_key LIMIT 1;
  IF next_key IS DISTINCT FROM ekey THEN RAISE EXCEPTION 'Only next unrecognized source event may post' USING ERRCODE='23514'; END IF;
  SELECT * INTO e FROM transfer_event_sources(tid) s WHERE s.event_key=ekey;
  IF NOT FOUND OR (e.occurred_at AT TIME ZONE 'UTC')::date<>posting OR EXISTS(SELECT 1 FROM "TransferEventJournalRequest" v JOIN "TransferEventJournalDecision" d ON d."requestId"=v.id AND d.outcome='approved' WHERE v."transferId"=tid AND v.kind='reversal' AND v."eventKey"=ekey AND v."postingOn">posting) THEN RAISE EXCEPTION 'Posting date must equal actual source event date' USING ERRCODE='23514'; END IF;
  IF e.event_kind IN ('dispatch','loss') AND (e.value_minor<>e.nominal_minor OR e.rounding_minor<>0)
  THEN RAISE EXCEPTION 'Dispatch and loss must use exact original carrying value' USING ERRCODE='23514'; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('role',role,'accountCode',code,'debitMinor',greatest(amount,0)::text,'creditMinor',greatest(-amount,0)::text) ORDER BY ord),'[]'::jsonb),COALESCE(sum(greatest(amount,0)),0)
  INTO expected,total FROM (VALUES
  (1,'sourceInventory',p."sourceInventory",CASE WHEN e.event_kind='dispatch' THEN -e.value_minor ELSE 0 END),
  (2,'destinationInventory',p."destinationInventory",CASE WHEN e.event_kind='receipt' THEN e.nominal_minor ELSE 0 END),
  (3,'quarantineInventory',p."quarantineInventory",CASE WHEN e.event_kind='quarantine' THEN e.nominal_minor ELSE 0 END),
  (4,'inventoryLoss',p."inventoryLoss",CASE WHEN e.event_kind='loss' THEN e.value_minor ELSE 0 END),
  (5,'inventoryRounding',p."inventoryRounding",CASE WHEN e.event_kind IN ('receipt','quarantine') THEN e.rounding_minor ELSE 0 END),
  (6,'inventoryInTransit',p."inventoryInTransit",CASE WHEN e.event_kind='dispatch' THEN e.value_minor ELSE -e.value_minor END)) v(ord,role,code,amount) WHERE amount<>0;
 ELSE
  SELECT a.* INTO old FROM transfer_event_active(tid) a JOIN transfer_event_sources(tid) s ON s.event_key=a.event_key
  ORDER BY s.occurred_at DESC,CASE WHEN s.event_kind='dispatch' THEN 0 ELSE 1 END DESC,s.event_key DESC LIMIT 1;
  IF NOT FOUND OR old.journal_id<>reverse_id OR old.event_key<>ekey OR old.total_minor=0 OR posting<old.posting_on
  THEN RAISE EXCEPTION 'Only latest active nonzero event can reverse' USING ERRCODE='23514'; END IF;
  SELECT jsonb_agg(jsonb_build_object('role',line->>'role','accountCode',line->>'accountCode','debitMinor',line->>'creditMinor','creditMinor',line->>'debitMinor') ORDER BY ord) INTO expected FROM jsonb_array_elements(old.lines) WITH ORDINALITY a(line,ord);
  total:=old.total_minor;
 END IF;
 IF total>9223372036854775807 OR total<>(SELECT COALESCE(sum((l->>'creditMinor')::numeric),0) FROM jsonb_array_elements(expected) l)
 THEN RAISE EXCEPTION 'Event journal does not balance' USING ERRCODE='23514'; END IF;
 RETURN QUERY SELECT expected,total;
END; $$;
CREATE FUNCTION verify_transfer_event_request() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE plan record;
BEGIN
 PERFORM transfer_event_lock(NEW."transferId");
 IF NOT transfer_accounting_admin(NEW."requestedBy") OR NEW."requestedAt">clock_timestamp()
 OR (SELECT count(*) FROM "TransferEventJournalRequest" WHERE "transferId"=NEW."transferId")>=500
 OR EXISTS(SELECT 1 FROM "TransferEventJournalRequest" r LEFT JOIN "TransferEventJournalDecision" d ON d."requestId"=r.id WHERE r."transferId"=NEW."transferId" AND d.id IS NULL)
 THEN RAISE EXCEPTION 'One pending independently reviewed event request permitted' USING ERRCODE='23514'; END IF;
 SELECT * INTO plan FROM transfer_event_plan(NEW."transferId",NEW."periodId",NEW."eventKey",NEW."reversalOfId",NEW."postingOn");
 IF NEW.lines IS DISTINCT FROM plan.expected_lines OR NEW."totalMinor"<>plan.total_minor THEN RAISE EXCEPTION 'Event journal differs from immutable source' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER transfer_event_request_guard BEFORE INSERT ON "TransferEventJournalRequest" FOR EACH ROW EXECUTE FUNCTION verify_transfer_event_request();
CREATE FUNCTION verify_transfer_event_decision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r "TransferEventJournalRequest"%ROWTYPE; plan record;
BEGIN
 SELECT * INTO r FROM "TransferEventJournalRequest" WHERE id=NEW."requestId";
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown event journal request' USING ERRCODE='23514'; END IF;
 PERFORM transfer_event_lock(r."transferId");
 IF NOT transfer_accounting_admin(NEW."reviewedBy") OR NEW."reviewedBy"=r."requestedBy" OR NEW."decidedAt"<r."requestedAt" OR NEW."decidedAt">clock_timestamp()
 OR EXISTS(SELECT 1 FROM "TransferAccountingClosure" WHERE "periodId"=r."periodId")
 OR EXISTS(SELECT 1 FROM "InternalTransferRequest" t JOIN "InternalTransferDispatch" d ON d."transferId"=t.id LEFT JOIN "InternalTransferClosure" c ON c."transferId"=t.id WHERE t.id=r."transferId" AND (NEW."reviewedBy"=t."requestedBy" OR NEW."reviewedBy"=d."dispatchedBy" OR NEW."reviewedBy"=c."closedBy"))
 OR EXISTS(SELECT 1 FROM "InternalTransferReceipt" WHERE "transferId"=r."transferId" AND "receivedBy"=NEW."reviewedBy")
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o LEFT JOIN "InternalTransferDiscrepancyResolution" x ON x."discrepancyId"=o.id WHERE o."transferId"=r."transferId" AND (o."observedBy"=NEW."reviewedBy" OR x."reviewedBy"=NEW."reviewedBy"))
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o JOIN "InternalTransferDispositionRequest" q ON q."discrepancyId"=o.id JOIN "InternalTransferDispositionDecision" x ON x."requestId"=q.id AND x.outcome='approved' WHERE o."transferId"=r."transferId" AND NEW."reviewedBy" IN (q."requestedBy",x."reviewedBy"))
 THEN RAISE EXCEPTION 'Independent accounting reviewer required' USING ERRCODE='23514'; END IF;
 IF NEW.outcome='approved' THEN
  SELECT * INTO plan FROM transfer_event_plan(r."transferId",r."periodId",r."eventKey",r."reversalOfId",r."postingOn");
  IF r.lines IS DISTINCT FROM plan.expected_lines OR r."totalMinor"<>plan.total_minor THEN RAISE EXCEPTION 'Current event evidence differs' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER transfer_event_decision_guard BEFORE INSERT ON "TransferEventJournalDecision" FOR EACH ROW EXECUTE FUNCTION verify_transfer_event_decision();
CREATE FUNCTION guard_aggregate_event_exclusion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM transfer_event_lock(NEW."transferId");
 IF EXISTS(SELECT 1 FROM "TransferEventJournalRequest" r LEFT JOIN "TransferEventJournalDecision" d ON d."requestId"=r.id WHERE r."transferId"=NEW."transferId" AND (d.id IS NULL OR d.outcome='approved'))
 THEN RAISE EXCEPTION 'Event accounting excludes aggregate journal' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER transfer_aggregate_event_exclusion BEFORE INSERT ON "TransferJournalRequest" FOR EACH ROW EXECUTE FUNCTION guard_aggregate_event_exclusion();
CREATE FUNCTION guard_event_period_close() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p "TransferAccountingPeriod"%ROWTYPE;
BEGIN
 SELECT * INTO p FROM "TransferAccountingPeriod" WHERE id=NEW."periodId";
 PERFORM transfer_accounting_lock(p."sourceId",p."destinationId");
 IF EXISTS(SELECT 1 FROM "TransferEventJournalRequest" r LEFT JOIN "TransferEventJournalDecision" d ON d."requestId"=r.id WHERE r."periodId"=p.id AND d.id IS NULL)
 THEN RAISE EXCEPTION 'Pending event journals prevent period closure' USING ERRCODE='23514'; END IF;
 IF p."inventoryInTransit" IS NOT NULL AND p."to">=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date THEN RAISE EXCEPTION 'Clearing period must have ended' USING ERRCODE='23514'; END IF;
 IF p."inventoryInTransit" IS NOT NULL AND EXISTS(
 SELECT 1 FROM "InternalTransferRequest" t CROSS JOIN LATERAL transfer_event_sources(t.id) s
 WHERE t."sourceId"=p."sourceId" AND t."destinationId"=p."destinationId" AND (s.occurred_at AT TIME ZONE 'UTC')::date BETWEEN p."from" AND p."to"
 AND NOT EXISTS(SELECT 1 FROM transfer_event_active(t.id) a WHERE a.event_key=s.event_key)
 AND NOT EXISTS(SELECT 1 FROM "TransferJournalRequest" r JOIN "TransferJournalDecision" d ON d."requestId"=r.id AND d.outcome='approved' WHERE r."transferId"=t.id AND r.kind='original' AND NOT EXISTS(SELECT 1 FROM "TransferJournalRequest" v JOIN "TransferJournalDecision" x ON x."requestId"=v.id AND x.outcome='approved' WHERE v."reversalOfId"=r.id)))
 THEN RAISE EXCEPTION 'Unrecognized source events prevent closing clearing period' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER transfer_event_period_close_guard BEFORE INSERT ON "TransferAccountingClosure" FOR EACH ROW EXECUTE FUNCTION guard_event_period_close();
