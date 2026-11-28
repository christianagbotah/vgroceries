-- Additive physical lot count evidence; no stock balances or ledger entries are modified.
CREATE TABLE "PhysicalStocktake" (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE,
 "locationId" TEXT NOT NULL REFERENCES "Location"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "locationName" TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open',
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0), "openedBy" TEXT NOT NULL,
 note TEXT NOT NULL CHECK(char_length(note) BETWEEN 3 AND 500),
 "submittedAt" TIMESTAMPTZ(3), "submissionNote" TEXT,
 "reviewedBy" TEXT, "reviewedAt" TIMESTAMPTZ(3), "reviewNote" TEXT,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT physical_count_status CHECK(status IN ('open','submitted','reviewed','rejected','cancelled')),
 CONSTRAINT physical_count_submission CHECK(
  ("submittedAt" IS NULL AND "submissionNote" IS NULL AND status IN ('open','cancelled')) OR
  ("submittedAt" IS NOT NULL AND "submissionNote" IS NOT NULL AND char_length("submissionNote") BETWEEN 3 AND 500 AND status IN ('submitted','reviewed','rejected','cancelled'))),
 CONSTRAINT physical_count_review CHECK(
  (status IN ('open','submitted') AND "reviewedBy" IS NULL AND "reviewedAt" IS NULL AND "reviewNote" IS NULL) OR
  (status IN ('reviewed','rejected','cancelled') AND "reviewedBy" IS NOT NULL AND "reviewedAt" IS NOT NULL AND "reviewNote" IS NOT NULL AND char_length("reviewNote") BETWEEN 3 AND 500)),
 CONSTRAINT physical_count_separation CHECK(status NOT IN ('reviewed','rejected') OR "reviewedBy"<>"openedBy")
);
CREATE INDEX "PhysicalStocktake_locationId_status_createdAt_id_idx" ON "PhysicalStocktake"("locationId",status,"createdAt",id);
CREATE TABLE "PhysicalStocktakeLine" (
 id TEXT PRIMARY KEY,
 "stocktakeId" TEXT NOT NULL REFERENCES "PhysicalStocktake"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "lotId" TEXT NOT NULL REFERENCES "StockLot"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 sku TEXT NOT NULL, "productName" TEXT NOT NULL, "variantName" TEXT NOT NULL, unit TEXT NOT NULL, "lotNumber" TEXT NOT NULL,
 kind TEXT NOT NULL, quarantined BOOLEAN NOT NULL, "expiryDate" DATE,
 "expectedQty" DECIMAL(15,3) NOT NULL CHECK("expectedQty">=0),
 "countedQty" DECIMAL(15,3) CHECK("countedQty">=0),
 "snapshotHash" TEXT NOT NULL CHECK(char_length("snapshotHash")=64)
);
CREATE UNIQUE INDEX "PhysicalStocktakeLine_stocktakeId_lotId_key" ON "PhysicalStocktakeLine"("stocktakeId","lotId");
CREATE INDEX "PhysicalStocktakeLine_lotId_idx" ON "PhysicalStocktakeLine"("lotId");
