CREATE TABLE "RecruitmentVacancy" (
 "id" TEXT NOT NULL PRIMARY KEY, "title" TEXT NOT NULL, "role" "Role" NOT NULL,
 "locationId" TEXT NOT NULL, "locationName" TEXT NOT NULL, "description" TEXT NOT NULL,
 "requirements" TEXT NOT NULL, "employmentType" TEXT NOT NULL,
 "closingAt" TIMESTAMPTZ(3) NOT NULL, "status" TEXT NOT NULL DEFAULT 'draft',
 "version" INTEGER NOT NULL DEFAULT 1, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "RecruitmentVacancy_role_check" CHECK ("role" IN ('rider','cashier','inventory_manager')),
 CONSTRAINT "RecruitmentVacancy_status_check" CHECK ("status" IN ('draft','open','closed')),
 CONSTRAINT "RecruitmentVacancy_employment_check" CHECK ("employmentType" IN ('full_time','part_time','contract'))
);
CREATE INDEX "RecruitmentVacancy_status_closingAt_idx" ON "RecruitmentVacancy"("status","closingAt");
CREATE TABLE "RecruitmentApplication" (
 "id" TEXT NOT NULL PRIMARY KEY, "vacancyId" TEXT NOT NULL REFERENCES "RecruitmentVacancy"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "name" TEXT NOT NULL, "email" TEXT NOT NULL, "phone" TEXT NOT NULL, "locality" TEXT NOT NULL,
 "experience" TEXT NOT NULL, "consentAt" TIMESTAMPTZ(3) NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'submitted', "reviewNote" TEXT NOT NULL DEFAULT '',
 "interviewAt" TIMESTAMPTZ(3), "hiredUserId" TEXT, "version" INTEGER NOT NULL DEFAULT 1,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "RecruitmentApplication_status_check" CHECK ("status" IN ('submitted','shortlisted','interview','approved','rejected','converted')),
 CONSTRAINT "RecruitmentApplication_hire_check" CHECK (("status"='converted')=("hiredUserId" IS NOT NULL))
);
CREATE UNIQUE INDEX "RecruitmentApplication_vacancyId_email_key" ON "RecruitmentApplication"("vacancyId","email");
CREATE UNIQUE INDEX "RecruitmentApplication_hiredUserId_key" ON "RecruitmentApplication"("hiredUserId");
CREATE INDEX "RecruitmentApplication_vacancyId_status_createdAt_idx" ON "RecruitmentApplication"("vacancyId","status","createdAt");
