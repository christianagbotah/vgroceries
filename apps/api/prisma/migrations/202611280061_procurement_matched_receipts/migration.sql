-- Additive immutable receipt evidence linked to approved procurement lines and physical lots.
CREATE TABLE "ProcurementMatchedReceipt" (
 id TEXT PRIMARY KEY,
 "orderId" TEXT NOT NULL REFERENCES "ProcurementPurchaseOrder"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "stockReceiptId" TEXT NOT NULL UNIQUE REFERENCES "StockReceipt"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "deliveryReference" TEXT NOT NULL,
 "orderVersion" INTEGER NOT NULL CHECK ("orderVersion">1),
 "receivedBy" TEXT NOT NULL,
 "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 note TEXT NOT NULL CHECK (char_length(note) BETWEEN 3 AND 500),
 CONSTRAINT procurement_receipt_ref CHECK (char_length("deliveryReference") BETWEEN 3 AND 120 AND "deliveryReference"=upper(btrim("deliveryReference")))
);
CREATE UNIQUE INDEX "ProcurementMatchedReceipt_orderId_deliveryReference_key" ON "ProcurementMatchedReceipt"("orderId","deliveryReference");
CREATE INDEX "ProcurementMatchedReceipt_orderId_receivedAt_idx" ON "ProcurementMatchedReceipt"("orderId","receivedAt");
CREATE TABLE "ProcurementMatchedReceiptLine" (
 id TEXT PRIMARY KEY,
 "receiptId" TEXT NOT NULL REFERENCES "ProcurementMatchedReceipt"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "purchaseLineId" TEXT NOT NULL REFERENCES "ProcurementPurchaseLine"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "stockLotId" TEXT NOT NULL UNIQUE REFERENCES "StockLot"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 quantity DECIMAL(12,3) NOT NULL CHECK(quantity>0 AND quantity<=1000000),
 "unitCostMinor" INTEGER NOT NULL CHECK("unitCostMinor">=0),
 "lotNumber" TEXT NOT NULL CHECK(char_length("lotNumber") BETWEEN 1 AND 120),
 "expiryDate" DATE, quarantined BOOLEAN NOT NULL
);
CREATE INDEX "ProcurementMatchedReceiptLine_purchaseLineId_idx" ON "ProcurementMatchedReceiptLine"("purchaseLineId");
