-- Additive evidence of externally transmitted approved purchase orders.
CREATE TABLE "ProcurementPurchaseTransmission" (
 id TEXT PRIMARY KEY,
 "orderId" TEXT NOT NULL UNIQUE REFERENCES "ProcurementPurchaseOrder"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 channel TEXT NOT NULL, reference TEXT NOT NULL, note TEXT NOT NULL,
 "sentAt" TIMESTAMPTZ(3) NOT NULL,
 "recordedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "recordedBy" TEXT NOT NULL,
 CONSTRAINT purchase_transmission_channel CHECK (channel IN ('email','whatsapp','paper','supplier_portal','other')),
 CONSTRAINT purchase_transmission_reference CHECK (char_length(reference) BETWEEN 3 AND 120),
 CONSTRAINT purchase_transmission_note CHECK (char_length(note) BETWEEN 3 AND 500),
 CONSTRAINT purchase_transmission_time CHECK ("sentAt"<="recordedAt")
);
