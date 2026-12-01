-- Immutable internal custody journals. No HTTP command or external posting.
CREATE TABLE "TransferCustodyJournalRequest" (
 id TEXT PRIMARY KEY,
 "transferId" TEXT NOT NULL REFERENCES "InternalTransferRequest"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "custodyDecisionId" TEXT NOT NULL REFERENCES "TransferCustodyDecision"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "periodId" TEXT NOT NULL REFERENCES "TransferAccountingPeriod"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "admissionAggregateId" TEXT REFERENCES "TransferJournalRequest"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "admissionEventId" TEXT REFERENCES "TransferEventJournalRequest"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('original','reversal')),
 "reversalOfId" TEXT REFERENCES "TransferCustodyJournalRequest"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "postingOn" DATE NOT NULL, lines JSONB NOT NULL CHECK(jsonb_typeof(lines)='array' AND jsonb_array_length(lines)<=2),
 "totalMinor" BIGINT NOT NULL CHECK("totalMinor">=0),
 reference TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128),
 note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestedBy" TEXT NOT NULL, "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'),
 "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0), "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(("admissionAggregateId" IS NULL)<>("admissionEventId" IS NULL)),
 CHECK((kind='original')=("reversalOfId" IS NULL))
);
CREATE UNIQUE INDEX "TransferCustodyJournalRequest_transferId_requestKey_key" ON "TransferCustodyJournalRequest"("transferId","requestKey");
CREATE INDEX "TransferCustodyJournalRequest_custodyDecisionId_idx" ON "TransferCustodyJournalRequest"("custodyDecisionId");
CREATE INDEX "TransferCustodyJournalRequest_periodId_idx" ON "TransferCustodyJournalRequest"("periodId");
CREATE INDEX "TransferCustodyJournalRequest_admissionAggregateId_idx" ON "TransferCustodyJournalRequest"("admissionAggregateId");
CREATE INDEX "TransferCustodyJournalRequest_admissionEventId_idx" ON "TransferCustodyJournalRequest"("admissionEventId");
CREATE INDEX "TransferCustodyJournalRequest_reversalOfId_idx" ON "TransferCustodyJournalRequest"("reversalOfId");
CREATE TABLE "TransferCustodyJournalDecision" (
 id TEXT PRIMARY KEY, "requestId" TEXT NOT NULL UNIQUE REFERENCES "TransferCustodyJournalRequest"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 outcome TEXT NOT NULL CHECK(outcome IN ('approved','rejected')), "reviewedBy" TEXT NOT NULL,
 reference TEXT NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 128), note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 8 AND 500),
 "requestKey" TEXT NOT NULL CHECK("requestKey" ~ '^[A-Za-z0-9:_-]{8,128}$'), "requestHash" TEXT NOT NULL CHECK(length("requestHash")>0),
 "decidedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER transfer_custody_journal_request_immutable BEFORE UPDATE OR DELETE ON "TransferCustodyJournalRequest" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();
CREATE TRIGGER transfer_custody_journal_decision_immutable BEFORE UPDATE OR DELETE ON "TransferCustodyJournalDecision" FOR EACH ROW EXECUTE FUNCTION reject_transfer_dispatch_edit();

CREATE FUNCTION transfer_custody_journal_active(cid text) RETURNS SETOF "TransferCustodyJournalRequest"
LANGUAGE sql STABLE AS $$
 SELECT r.* FROM "TransferCustodyJournalRequest" r JOIN "TransferCustodyJournalDecision" d ON d."requestId"=r.id AND d.outcome='approved'
 WHERE r."custodyDecisionId"=cid AND r.kind='original'
 AND NOT EXISTS(SELECT 1 FROM "TransferCustodyJournalRequest" v JOIN "TransferCustodyJournalDecision" x ON x."requestId"=v.id AND x.outcome='approved' WHERE v."reversalOfId"=r.id)
$$;

CREATE FUNCTION transfer_custody_journal_plan(tid text,cid text,pid text,reverse_id text,posting date)
RETURNS TABLE(admission_aggregate_id text,admission_event_id text,expected_lines jsonb,total_minor numeric)
LANGUAGE plpgsql STABLE AS $$
DECLARE s record; p "TransferAccountingPeriod"%ROWTYPE; old "TransferCustodyJournalRequest"%ROWTYPE; expected jsonb; total numeric;
BEGIN
 SELECT * INTO s FROM transfer_custody_accounting_source(cid);
 IF NOT FOUND OR s.transfer_id<>tid THEN RAISE EXCEPTION 'Verified active admission and custody source required' USING ERRCODE='23514'; END IF;
 SELECT * INTO p FROM "TransferAccountingPeriod" WHERE id=pid;
 IF NOT FOUND OR p."sourceId"<>s.source_id OR p."destinationId"<>s.destination_id OR posting<p."from" OR posting>p."to" OR posting>(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
 OR NOT EXISTS(SELECT 1 FROM "TransferAccountingDecision" WHERE "periodId"=pid AND outcome='approved')
 OR EXISTS(SELECT 1 FROM "TransferAccountingClosure" WHERE "periodId"=pid)
 THEN RAISE EXCEPTION 'Approved open custody posting period required' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM "TransferJournalRequest" v LEFT JOIN "TransferJournalDecision" d ON d."requestId"=v.id WHERE s.admission_kind='aggregate' AND v."reversalOfId"=s.admission_id AND d.id IS NULL)
 OR EXISTS(SELECT 1 FROM "TransferEventJournalRequest" v LEFT JOIN "TransferEventJournalDecision" d ON d."requestId"=v.id WHERE s.admission_kind='event' AND v."reversalOfId"=s.admission_id AND d.id IS NULL)
 THEN RAISE EXCEPTION 'Pending admission reversal prevents custody recognition' USING ERRCODE='23514'; END IF;
 IF reverse_id IS NULL THEN
  IF posting<>s.resolved_on OR p."quarantineInventory"<>s.quarantine_account
  OR EXISTS(SELECT 1 FROM transfer_custody_journal_active(cid))
  OR EXISTS(SELECT 1 FROM "TransferCustodyJournalRequest" r JOIN "TransferCustodyJournalDecision" d ON d."requestId"=r.id AND d.outcome='approved' WHERE r."custodyDecisionId"=cid AND r.kind='reversal' AND r."postingOn">posting)
  THEN RAISE EXCEPTION 'Custody recognition must use actual date, active account and unrecognized source' USING ERRCODE='23514'; END IF;
  total:=s.nominal_minor;
  expected:=CASE WHEN total=0 THEN '[]'::jsonb ELSE jsonb_build_array(
    jsonb_build_object('role','quarantineInventory','accountCode',s.quarantine_account,'debitMinor','0','creditMinor',total::text),
    jsonb_build_object('role',CASE WHEN s.action='release' THEN 'destinationInventory' ELSE 'inventoryLoss' END,'accountCode',CASE WHEN s.action='release' THEN p."destinationInventory" ELSE p."inventoryLoss" END,'debitMinor',total::text,'creditMinor','0')) END;
 ELSE
  SELECT * INTO old FROM transfer_custody_journal_active(cid) WHERE id=reverse_id;
  IF NOT FOUND OR old."transferId"<>tid OR old."totalMinor"=0 OR posting<old."postingOn"
  OR COALESCE(old."admissionAggregateId",old."admissionEventId")<>s.admission_id
  THEN RAISE EXCEPTION 'Only active nonzero custody journal can reverse' USING ERRCODE='23514'; END IF;
  total:=old."totalMinor";
  SELECT jsonb_agg(jsonb_build_object('role',line->>'role','accountCode',line->>'accountCode','debitMinor',line->>'creditMinor','creditMinor',line->>'debitMinor') ORDER BY ord) INTO expected FROM jsonb_array_elements(old.lines) WITH ORDINALITY a(line,ord);
 END IF;
 IF total<0 OR total>9223372036854775807 OR total<>(SELECT COALESCE(sum((l->>'debitMinor')::numeric),0) FROM jsonb_array_elements(expected) l) OR total<>(SELECT COALESCE(sum((l->>'creditMinor')::numeric),0) FROM jsonb_array_elements(expected) l)
 THEN RAISE EXCEPTION 'Custody journal must balance' USING ERRCODE='23514'; END IF;
 RETURN QUERY SELECT CASE WHEN s.admission_kind='aggregate' THEN s.admission_id END,CASE WHEN s.admission_kind='event' THEN s.admission_id END,expected,total;
END; $$;

CREATE FUNCTION verify_transfer_custody_journal_request() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE plan record;
BEGIN
 PERFORM transfer_event_lock(NEW."transferId");
 IF NOT transfer_accounting_admin(NEW."requestedBy") OR NEW."requestedAt">clock_timestamp()
 OR (SELECT count(*) FROM "TransferCustodyJournalRequest" WHERE "transferId"=NEW."transferId")>=500
 OR EXISTS(SELECT 1 FROM "TransferCustodyJournalRequest" r LEFT JOIN "TransferCustodyJournalDecision" d ON d."requestId"=r.id WHERE r."transferId"=NEW."transferId" AND d.id IS NULL)
 THEN RAISE EXCEPTION 'One pending custody journal per transfer required' USING ERRCODE='23514'; END IF;
 SELECT * INTO plan FROM transfer_custody_journal_plan(NEW."transferId",NEW."custodyDecisionId",NEW."periodId",NEW."reversalOfId",NEW."postingOn");
 IF NEW.lines IS DISTINCT FROM plan.expected_lines OR NEW."totalMinor"<>plan.total_minor OR NEW."admissionAggregateId" IS DISTINCT FROM plan.admission_aggregate_id OR NEW."admissionEventId" IS DISTINCT FROM plan.admission_event_id
 THEN RAISE EXCEPTION 'Custody journal differs from authoritative evidence' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER transfer_custody_journal_request_guard BEFORE INSERT ON "TransferCustodyJournalRequest" FOR EACH ROW EXECUTE FUNCTION verify_transfer_custody_journal_request();

CREATE FUNCTION verify_transfer_custody_journal_decision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r "TransferCustodyJournalRequest"%ROWTYPE; plan record;
BEGIN
 SELECT * INTO r FROM "TransferCustodyJournalRequest" WHERE id=NEW."requestId";
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown custody journal' USING ERRCODE='23514'; END IF;
 PERFORM transfer_event_lock(r."transferId");
 IF NOT transfer_accounting_admin(NEW."reviewedBy") OR NEW."reviewedBy"=r."requestedBy" OR NEW."decidedAt"<r."requestedAt" OR NEW."decidedAt">clock_timestamp()
 OR EXISTS(SELECT 1 FROM "TransferAccountingClosure" WHERE "periodId"=r."periodId")
 OR EXISTS(SELECT 1 FROM "TransferCustodyDecision" d JOIN "TransferCustodyRequest" q ON q.id=d."requestId" WHERE d.id=r."custodyDecisionId" AND NEW."reviewedBy" IN (q."requestedBy",d."reviewedBy"))
 OR EXISTS(SELECT 1 FROM "InternalTransferRequest" t JOIN "InternalTransferDispatch" d ON d."transferId"=t.id JOIN "InternalTransferClosure" c ON c."transferId"=t.id WHERE t.id=r."transferId" AND NEW."reviewedBy" IN (t."requestedBy",d."dispatchedBy",c."closedBy"))
 OR EXISTS(SELECT 1 FROM "InternalTransferReceipt" WHERE "transferId"=r."transferId" AND "receivedBy"=NEW."reviewedBy")
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o LEFT JOIN "InternalTransferDiscrepancyResolution" x ON x."discrepancyId"=o.id WHERE o."transferId"=r."transferId" AND (o."observedBy"=NEW."reviewedBy" OR x."reviewedBy"=NEW."reviewedBy"))
 OR EXISTS(SELECT 1 FROM "InternalTransferDiscrepancy" o JOIN "InternalTransferDispositionRequest" q ON q."discrepancyId"=o.id JOIN "InternalTransferDispositionDecision" x ON x."requestId"=q.id AND x.outcome='approved' WHERE o."transferId"=r."transferId" AND NEW."reviewedBy" IN (q."requestedBy",x."reviewedBy"))
 THEN RAISE EXCEPTION 'Independent custody accounting reviewer required' USING ERRCODE='23514'; END IF;
 IF NEW.outcome='approved' THEN
  SELECT * INTO plan FROM transfer_custody_journal_plan(r."transferId",r."custodyDecisionId",r."periodId",r."reversalOfId",r."postingOn");
  IF r.lines IS DISTINCT FROM plan.expected_lines OR r."totalMinor"<>plan.total_minor OR r."admissionAggregateId" IS DISTINCT FROM plan.admission_aggregate_id OR r."admissionEventId" IS DISTINCT FROM plan.admission_event_id
  THEN RAISE EXCEPTION 'Custody journal source changed' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER transfer_custody_journal_decision_guard BEFORE INSERT ON "TransferCustodyJournalDecision" FOR EACH ROW EXECUTE FUNCTION verify_transfer_custody_journal_decision();

-- Shared transfer lock serializes dependency checks at both reversal request and approval.
CREATE FUNCTION guard_admission_custody_dependency(tid text,aid text,mode text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM transfer_event_lock(tid);
 IF EXISTS(SELECT 1 FROM "TransferCustodyJournalRequest" r LEFT JOIN "TransferCustodyJournalDecision" d ON d."requestId"=r.id
 WHERE r."transferId"=tid AND (CASE WHEN mode='aggregate' THEN r."admissionAggregateId" ELSE r."admissionEventId" END)=aid
 AND (d.id IS NULL OR (r.kind='original' AND d.outcome='approved' AND EXISTS(SELECT 1 FROM transfer_custody_journal_active(r."custodyDecisionId") a WHERE a.id=r.id))))
 THEN RAISE EXCEPTION 'Reverse dependent custody recognition first' USING ERRCODE='23514'; END IF;
END; $$;
CREATE FUNCTION guard_custody_admission_reversal_request() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.kind='reversal' THEN PERFORM guard_admission_custody_dependency(NEW."transferId",NEW."reversalOfId",TG_ARGV[0]); END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER custody_blocks_aggregate_reversal_request BEFORE INSERT ON "TransferJournalRequest" FOR EACH ROW EXECUTE FUNCTION guard_custody_admission_reversal_request('aggregate');
CREATE TRIGGER custody_blocks_event_reversal_request BEFORE INSERT ON "TransferEventJournalRequest" FOR EACH ROW EXECUTE FUNCTION guard_custody_admission_reversal_request('event');
CREATE FUNCTION guard_custody_admission_reversal_decision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
 IF NEW.outcome='approved' THEN
  IF TG_ARGV[0]='aggregate' THEN SELECT "transferId",kind,"reversalOfId" INTO r FROM "TransferJournalRequest" WHERE id=NEW."requestId";
  ELSE SELECT "transferId",kind,"reversalOfId" INTO r FROM "TransferEventJournalRequest" WHERE id=NEW."requestId"; END IF;
  IF FOUND AND r.kind='reversal' THEN PERFORM guard_admission_custody_dependency(r."transferId",r."reversalOfId",TG_ARGV[0]); END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER custody_blocks_aggregate_reversal_decision BEFORE INSERT ON "TransferJournalDecision" FOR EACH ROW EXECUTE FUNCTION guard_custody_admission_reversal_decision('aggregate');
CREATE TRIGGER custody_blocks_event_reversal_decision BEFORE INSERT ON "TransferEventJournalDecision" FOR EACH ROW EXECUTE FUNCTION guard_custody_admission_reversal_decision('event');
CREATE FUNCTION guard_custody_journal_period_close() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p "TransferAccountingPeriod"%ROWTYPE;
BEGIN
 SELECT * INTO p FROM "TransferAccountingPeriod" WHERE id=NEW."periodId";
 PERFORM transfer_accounting_lock(p."sourceId",p."destinationId");
 IF EXISTS(SELECT 1 FROM "TransferCustodyJournalRequest" r LEFT JOIN "TransferCustodyJournalDecision" d ON d."requestId"=r.id WHERE r."periodId"=p.id AND d.id IS NULL)
 OR EXISTS(SELECT 1 FROM "TransferCustodyDecision" d JOIN "TransferCustodyRequest" q ON q.id=d."requestId"
 JOIN "InternalTransferDispositionDecision" x ON x.id=q."dispositionId" JOIN "InternalTransferDispositionRequest" z ON z.id=x."requestId"
 JOIN "InternalTransferDiscrepancy" o ON o.id=z."discrepancyId" JOIN "InternalTransferRequest" t ON t.id=o."transferId"
 WHERE d.outcome='approved' AND t."sourceId"=p."sourceId" AND t."destinationId"=p."destinationId"
 AND (d."decidedAt" AT TIME ZONE 'UTC')::date BETWEEN p."from" AND p."to"
 AND NOT EXISTS(SELECT 1 FROM transfer_custody_journal_active(d.id)))
 THEN RAISE EXCEPTION 'Pending or unrecognized custody accounting prevents period closure' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER custody_journal_period_close_guard BEFORE INSERT ON "TransferAccountingClosure" FOR EACH ROW EXECUTE FUNCTION guard_custody_journal_period_close();
