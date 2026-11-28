CREATE TABLE "DirectStaffHire" (
 "userId" TEXT NOT NULL PRIMARY KEY,
 "role" "Role" NOT NULL,
 "locationId" TEXT NOT NULL,
 "approvedByUserId" TEXT NOT NULL,
 "reviewNote" TEXT NOT NULL,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "DirectStaffHire_role_check" CHECK ("role" IN ('rider','cashier','inventory_manager')),
 CONSTRAINT "DirectStaffHire_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
