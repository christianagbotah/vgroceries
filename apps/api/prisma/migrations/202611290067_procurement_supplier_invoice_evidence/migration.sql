-- Additive supplier invoice evidence only. Does not post a payable or payment.
CREATE TABLE "ProcurementSupplierInvoice" (
 id TEXT PRIMARY KEY,
 "receiptId" TEXT NOT NULL UNIQUE REFERENCES "ProcurementMatchedReceipt"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "supplierId" TEXT NOT NULL,
 reference TEXT NOT NULL CHECK(char_length(reference) BETWEEN 3 AND 120),
 "normalizedReference" TEXT NOT NULL CHECK(char_length("normalizedReference") BETWEEN 3 AND 120),
 "issuedOn" DATE NOT NULL,
 "dueOn" DATE CHECK("dueOn">="issuedOn"),
 "amountMinor" INTEGER NOT NULL CHECK("amountMinor">0),
 note TEXT NOT NULL CHECK(char_length(note) BETWEEN 8 AND 500),
 "recordedBy" TEXT NOT NULL,
 "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE("supplierId","normalizedReference")
);
CREATE INDEX "ProcurementSupplierInvoice_supplierId_issuedOn_idx" ON "ProcurementSupplierInvoice"("supplierId","issuedOn");
