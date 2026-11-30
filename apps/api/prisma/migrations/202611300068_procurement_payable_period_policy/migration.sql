-- Additive branch accounting policy and posting-period approvals; no journals or payments.
CREATE TABLE "ProcurementPayablePeriod" (
 id TEXT PRIMARY KEY,
 "locationId" TEXT NOT NULL REFERENCES "Location"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 reference TEXT NOT NULL UNIQUE,
 "from" DATE NOT NULL, "to" DATE NOT NULL CHECK("to">="from" AND "to"-"from"<=365),
 "purchaseClearing" TEXT NOT NULL, "supplierPayable" TEXT NOT NULL, "returnClearing" TEXT NOT NULL, bank TEXT NOT NULL, cash TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','open','closed','rejected','cancelled')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 note TEXT NOT NULL CHECK(char_length(note) BETWEEN 8 AND 500),
 "requestedBy" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "decidedBy" TEXT, "decidedAt" TIMESTAMPTZ(3), "decisionNote" TEXT,
 "closedBy" TEXT, "closedAt" TIMESTAMPTZ(3), "closeNote" TEXT,
 CHECK("purchaseClearing" ~ '^[A-Z0-9][A-Z0-9._-]{0,31}$' AND "supplierPayable" ~ '^[A-Z0-9][A-Z0-9._-]{0,31}$' AND "returnClearing" ~ '^[A-Z0-9][A-Z0-9._-]{0,31}$' AND bank ~ '^[A-Z0-9][A-Z0-9._-]{0,31}$' AND cash ~ '^[A-Z0-9][A-Z0-9._-]{0,31}$'),
 CHECK("purchaseClearing" NOT IN ("supplierPayable","returnClearing",bank,cash) AND "supplierPayable" NOT IN ("returnClearing",bank,cash) AND "returnClearing" NOT IN (bank,cash) AND bank<>cash),
 CHECK((status='submitted' AND "decidedBy" IS NULL AND "decidedAt" IS NULL AND "decisionNote" IS NULL) OR (status<>'submitted' AND "decidedBy" IS NOT NULL AND "decidedAt" IS NOT NULL AND "decisionNote" IS NOT NULL AND char_length("decisionNote") BETWEEN 3 AND 500)),
 CHECK(status NOT IN ('open','closed','rejected') OR "requestedBy"<>"decidedBy"),
 CHECK((status='closed' AND "closedBy" IS NOT NULL AND "closedAt" IS NOT NULL AND "closeNote" IS NOT NULL AND char_length("closeNote") BETWEEN 3 AND 500) OR (status<>'closed' AND "closedBy" IS NULL AND "closedAt" IS NULL AND "closeNote" IS NULL))
);
CREATE INDEX "ProcurementPayablePeriod_locationId_from_to_status_idx" ON "ProcurementPayablePeriod"("locationId","from","to",status);
