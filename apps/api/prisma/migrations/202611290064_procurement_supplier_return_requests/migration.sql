-- Additive supplier return requests; no stock or financial movements.
CREATE TABLE "ProcurementSupplierReturn" (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE,
 "receiptLineId" TEXT NOT NULL REFERENCES "ProcurementMatchedReceiptLine"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 quantity DECIMAL(12,3) NOT NULL CHECK(quantity>0),
 "unitCostMinor" INTEGER NOT NULL CHECK("unitCostMinor">=0),
 "estimatedMinor" INTEGER NOT NULL CHECK("estimatedMinor">=0),
 "baselineHash" TEXT NOT NULL CHECK(char_length("baselineHash")=64),
 status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','approved','rejected','cancelled')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 reason TEXT NOT NULL CHECK(reason IN ('damaged','expired','quality','wrong_item','supplier_agreement','other')),
 note TEXT NOT NULL CHECK(char_length(note) BETWEEN 8 AND 500),
 "requestedBy" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "decidedBy" TEXT, "decidedAt" TIMESTAMPTZ(3), "decisionNote" TEXT,
 CHECK((status='submitted' AND "decidedBy" IS NULL AND "decidedAt" IS NULL AND "decisionNote" IS NULL)
 OR (status<>'submitted' AND "decidedBy" IS NOT NULL AND "decidedAt" IS NOT NULL AND char_length("decisionNote") BETWEEN 3 AND 500)),
 CHECK(status NOT IN ('approved','rejected') OR "requestedBy"<>"decidedBy")
);
CREATE INDEX "ProcurementSupplierReturn_receiptLineId_status_createdAt_idx" ON "ProcurementSupplierReturn"("receiptLineId",status,"createdAt");
CREATE INDEX "ProcurementSupplierReturn_status_createdAt_id_idx" ON "ProcurementSupplierReturn"(status,"createdAt",id);
CREATE UNIQUE INDEX "ProcurementSupplierReturn_active_line_key" ON "ProcurementSupplierReturn"("receiptLineId") WHERE status IN ('submitted','approved');
