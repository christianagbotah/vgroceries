-- Additive supplier payable subledger, independent approval, immutable posted rows.
CREATE TABLE "ProcurementPayablePosting" (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE,
 "invoiceId" TEXT NOT NULL REFERENCES "ProcurementSupplierInvoice"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "periodId" TEXT NOT NULL REFERENCES "ProcurementPayablePeriod"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "creditNoteId" TEXT REFERENCES "ProcurementSupplierCreditNote"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "reversalOfId" TEXT REFERENCES "ProcurementPayablePosting"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "sourceKey" TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('invoice','credit','payment','reversal')),
 "postingOn" DATE NOT NULL,
 "amountMinor" INTEGER NOT NULL CHECK("amountMinor">0),
 "debitCode" TEXT NOT NULL, "creditCode" TEXT NOT NULL CHECK("creditCode"<>"debitCode"),
 "paymentReference" TEXT, "paymentOn" DATE, "settlementAccount" TEXT,
 status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','posted','rejected','cancelled')),
 sequence INTEGER, version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 note TEXT NOT NULL CHECK(char_length(note) BETWEEN 8 AND 500),
 "requestedBy" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "decidedBy" TEXT, "decidedAt" TIMESTAMPTZ(3), "decisionNote" TEXT,
 CHECK((kind='credit')=("creditNoteId" IS NOT NULL)),
 CHECK((kind='reversal')=("reversalOfId" IS NOT NULL)),
 CHECK("reversalOfId" IS NULL OR "reversalOfId"<>id),
 CHECK((kind='payment' AND "paymentReference" IS NOT NULL AND char_length("paymentReference") BETWEEN 3 AND 120 AND "paymentOn" IS NOT NULL AND "paymentOn"<="postingOn" AND "settlementAccount" IS NOT NULL AND "settlementAccount" IN ('bank','cash')) OR (kind<>'payment' AND "paymentReference" IS NULL AND "paymentOn" IS NULL AND "settlementAccount" IS NULL)),
 CHECK((status='posted' AND sequence IS NOT NULL AND sequence>0) OR (status<>'posted' AND sequence IS NULL)),
 CHECK((status='submitted' AND "decidedBy" IS NULL AND "decidedAt" IS NULL AND "decisionNote" IS NULL) OR (status<>'submitted' AND "decidedBy" IS NOT NULL AND "decidedAt" IS NOT NULL AND "decisionNote" IS NOT NULL AND char_length("decisionNote") BETWEEN 3 AND 500)),
 CHECK(status NOT IN ('posted','rejected') OR "requestedBy"<>"decidedBy"),
 UNIQUE("invoiceId",sequence)
);
CREATE UNIQUE INDEX "ProcurementPayablePosting_active_source_key" ON "ProcurementPayablePosting"("sourceKey") WHERE status IN ('submitted','posted');
CREATE INDEX "ProcurementPayablePosting_invoiceId_status_createdAt_idx" ON "ProcurementPayablePosting"("invoiceId",status,"createdAt");
CREATE INDEX "ProcurementPayablePosting_periodId_status_idx" ON "ProcurementPayablePosting"("periodId",status);
CREATE FUNCTION vg_payable_posting_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Payable posting evidence cannot be deleted'; END IF;
 IF OLD.status<>'submitted' THEN RAISE EXCEPTION 'Decided payable posting evidence is immutable'; END IF;
 IF (to_jsonb(NEW)-ARRAY['status','sequence','version','decidedBy','decidedAt','decisionNote']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','sequence','version','decidedBy','decidedAt','decisionNote']) THEN RAISE EXCEPTION 'Submitted payable posting evidence is immutable'; END IF;
 IF NEW.status='submitted' OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Payable posting decision required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER "ProcurementPayablePosting_immutable" BEFORE UPDATE OR DELETE ON "ProcurementPayablePosting" FOR EACH ROW EXECUTE FUNCTION vg_payable_posting_immutable();
