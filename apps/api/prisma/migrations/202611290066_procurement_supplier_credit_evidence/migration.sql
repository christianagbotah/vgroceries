-- Additive supplier credit-note evidence; no payable or accounting entries.
CREATE TABLE "ProcurementSupplierCreditNote" (
 id TEXT PRIMARY KEY,
 "returnId" TEXT NOT NULL REFERENCES "ProcurementSupplierReturn"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "supplierId" TEXT NOT NULL,
 reference TEXT NOT NULL CHECK(char_length(reference) BETWEEN 3 AND 120),
 "normalizedReference" TEXT NOT NULL CHECK(char_length("normalizedReference") BETWEEN 3 AND 120),
 "issuedOn" DATE NOT NULL,
 "amountMinor" INTEGER NOT NULL CHECK("amountMinor">0),
 "recordedBy" TEXT NOT NULL,
 "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 note TEXT NOT NULL CHECK(char_length(note) BETWEEN 8 AND 500),
 UNIQUE("supplierId","normalizedReference")
);
CREATE INDEX "ProcurementSupplierCreditNote_returnId_recordedAt_idx" ON "ProcurementSupplierCreditNote"("returnId","recordedAt");
