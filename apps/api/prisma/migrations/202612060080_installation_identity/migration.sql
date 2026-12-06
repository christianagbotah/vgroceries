CREATE TABLE "InstallationIdentity" (
  "id" TEXT PRIMARY KEY,
  "tenantId" UUID NOT NULL,
  "slug" TEXT NOT NULL,
  "hostname" TEXT NOT NULL,
  CONSTRAINT "InstallationIdentity_singleton" CHECK ("id"='main'),
  CONSTRAINT "InstallationIdentity_hostname" CHECK ("hostname" = "slug" || '-commerce.lightworldtech.com')
);
CREATE UNIQUE INDEX "InstallationIdentity_tenantId_key" ON "InstallationIdentity"("tenantId");
CREATE UNIQUE INDEX "InstallationIdentity_slug_key" ON "InstallationIdentity"("slug");
CREATE UNIQUE INDEX "InstallationIdentity_hostname_key" ON "InstallationIdentity"("hostname");
-- No default identity or grants. The trusted provisioning operator enrolls
-- the marker in the dedicated DB; runtime role gets SELECT only on this table.
