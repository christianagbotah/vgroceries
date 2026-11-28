-- Additive purchase drafts and approval history; no stock movement or supplier transmission.
CREATE TABLE "ProcurementPurchaseOrder" (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE,
 "supplierId" TEXT NOT NULL REFERENCES "ProcurementSupplier"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "supplierCode" TEXT NOT NULL, "supplierName" TEXT NOT NULL,
 "locationId" TEXT NOT NULL REFERENCES "Location"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "locationName" TEXT NOT NULL, currency TEXT NOT NULL DEFAULT 'GHS',
 status TEXT NOT NULL DEFAULT 'draft', version INTEGER NOT NULL DEFAULT 1,
 "expectedOn" DATE, note TEXT NOT NULL DEFAULT '', "totalMinor" INTEGER NOT NULL,
 "createdBy" TEXT NOT NULL, "decidedBy" TEXT, "decisionNote" TEXT,
 "submittedAt" TIMESTAMPTZ(3), "submissionNote" TEXT, "decidedAt" TIMESTAMPTZ(3),
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT procurement_po_currency CHECK (currency='GHS'),
 CONSTRAINT procurement_po_status CHECK (status IN ('draft','submitted','approved','rejected','cancelled')),
 CONSTRAINT procurement_po_total CHECK ("totalMinor">=0 AND version>0),
 CONSTRAINT procurement_po_decision CHECK (
 (status IN ('draft','submitted') AND "decidedBy" IS NULL AND "decidedAt" IS NULL AND "decisionNote" IS NULL) OR
 (status IN ('approved','rejected','cancelled') AND "decidedBy" IS NOT NULL AND "decidedAt" IS NOT NULL AND "decisionNote" IS NOT NULL AND char_length("decisionNote") BETWEEN 3 AND 500)),
 CONSTRAINT procurement_po_separation CHECK (status NOT IN ('approved','rejected') OR "decidedBy"<>"createdBy"),
 CONSTRAINT procurement_po_submission CHECK (status NOT IN ('submitted','approved','rejected') OR "submittedAt" IS NOT NULL),
 CONSTRAINT procurement_po_submission_note CHECK (("submittedAt" IS NULL AND "submissionNote" IS NULL) OR ("submittedAt" IS NOT NULL AND "submissionNote" IS NOT NULL AND char_length("submissionNote") BETWEEN 3 AND 500))
);
CREATE INDEX "ProcurementPurchaseOrder_locationId_status_createdAt_id_idx" ON "ProcurementPurchaseOrder"("locationId",status,"createdAt",id);
CREATE INDEX "ProcurementPurchaseOrder_supplierId_createdAt_idx" ON "ProcurementPurchaseOrder"("supplierId","createdAt");
CREATE TABLE "ProcurementPurchaseLine" (
 id TEXT PRIMARY KEY,
 "orderId" TEXT NOT NULL REFERENCES "ProcurementPurchaseOrder"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "variantId" TEXT NOT NULL REFERENCES "Variant"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 sku TEXT NOT NULL, "productName" TEXT NOT NULL, "variantName" TEXT NOT NULL, unit TEXT NOT NULL,
 quantity DECIMAL(12,3) NOT NULL, "unitCostMinor" INTEGER NOT NULL, "lineTotalMinor" INTEGER NOT NULL,
 CONSTRAINT procurement_po_line_quantity CHECK (quantity>0 AND quantity<=1000000),
 CONSTRAINT procurement_po_line_value CHECK ("unitCostMinor">=0 AND "lineTotalMinor"=round(quantity*"unitCostMinor"))
);
CREATE UNIQUE INDEX "ProcurementPurchaseLine_orderId_variantId_key" ON "ProcurementPurchaseLine"("orderId","variantId");
