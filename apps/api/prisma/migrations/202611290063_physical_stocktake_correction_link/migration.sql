-- Additive evidence link between reviewed physical count and governed adjustment.
CREATE TABLE "PhysicalStocktakeCorrection" (
 id TEXT PRIMARY KEY,
 "stocktakeLineId" TEXT NOT NULL UNIQUE REFERENCES "PhysicalStocktakeLine"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "adjustmentId" TEXT NOT NULL UNIQUE REFERENCES "StockAdjustment"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
