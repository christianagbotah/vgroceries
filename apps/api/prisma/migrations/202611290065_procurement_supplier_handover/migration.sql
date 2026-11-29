-- Additive handover evidence and explicit completed return state. No existing row changes.
CREATE TABLE "ProcurementSupplierHandover" (
 id TEXT PRIMARY KEY,
 "returnId" TEXT NOT NULL UNIQUE REFERENCES "ProcurementSupplierReturn"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "stockReceiptId" TEXT NOT NULL UNIQUE REFERENCES "StockReceipt"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "custodyReference" TEXT NOT NULL CHECK(char_length("custodyReference") BETWEEN 3 AND 120),
 "handedOverAt" TIMESTAMPTZ(3) NOT NULL, "recordedBy" TEXT NOT NULL,
 "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 note TEXT NOT NULL CHECK(char_length(note) BETWEEN 8 AND 500),
 "beforeQuantity" DECIMAL(15,3) NOT NULL, "afterQuantity" DECIMAL(15,3) NOT NULL,
 CHECK("beforeQuantity">"afterQuantity" AND "afterQuantity">=0),
 CHECK("handedOverAt"<="recordedAt")
);
CREATE INDEX "ProcurementSupplierHandover_recordedAt_idx" ON "ProcurementSupplierHandover"("recordedAt");
ALTER TABLE "ProcurementSupplierReturn" DROP CONSTRAINT "ProcurementSupplierReturn_status_check";
ALTER TABLE "ProcurementSupplierReturn" ADD CONSTRAINT "ProcurementSupplierReturn_status_check" CHECK(status IN ('submitted','approved','rejected','cancelled','handed_over'));
