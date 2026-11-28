CREATE TABLE "BranchMerchantDraft" (
 "branchId" TEXT NOT NULL, "provider" TEXT NOT NULL, "branchVersion" INTEGER NOT NULL,
 "country" TEXT NOT NULL, "currency" TEXT NOT NULL, "ciphertext" TEXT NOT NULL,
 "version" INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "BranchMerchantDraft_pkey" PRIMARY KEY ("branchId","provider"),
 CONSTRAINT "BranchMerchantDraft_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "BranchMarketDraft"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "BranchMerchantDraft_versions_check" CHECK ("branchVersion">0 AND "version">0),
 CONSTRAINT "BranchMerchantDraft_market_check" CHECK (
   ("country"='GH' AND "currency"='GHS' AND "provider" IN ('hubtel','paystack','flutterwave')) OR
   ("country"='NG' AND "currency"='NGN' AND "provider" IN ('paystack','flutterwave')) OR
   ("country"='TG' AND "currency"='XOF' AND "provider"='flutterwave') OR
   ("country"='CI' AND "currency"='XOF' AND "provider" IN ('paystack','flutterwave'))
 )
);
