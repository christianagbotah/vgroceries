import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const OLD_MANIFEST = "4172a075408ede3fa82eb2fa6e38a9feeb0c66c84b51e93fef2d28247270feb2";
const NEW_MIGRATIONS = [
  "202612060079_business_branding",
  "202612060080_installation_identity",
  "202612060081_business_palette",
  "202612060082_pos_merchant_snapshot",
];
const client = (connectionString: string) =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

/** Only the disposable GitHub Actions PostgreSQL service is eligible.
 * Never restore a customer backup or run DDL on a deployment database here.
 */
test("RC57 exact 86-migration baseline upgrades to RC58 without losing legacy profile data", {
  skip: process.env.GITHUB_ACTIONS !== "true",
  timeout: 240_000,
}, async () => {
  assert.equal(process.env.DATABASE_URL,
    "postgresql://postgres:postgres@127.0.0.1:5432/variety_foundation_test",
    "rehearsal must use the isolated CI PostgreSQL service");
  const root = process.cwd();
  const migrations = resolve(root, "prisma/migrations");
  const names = readdirSync(migrations, { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  assert.equal(names.length, 90);
  assert.deepEqual(names.slice(86), NEW_MIGRATIONS);
  const historical = names.slice(0, 86);
  const manifest = historical.map((name) => {
    const bytes = readFileSync(join(migrations, name, "migration.sql"));
    const blob = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    return name + "/migration.sql " + blob + "\n";
  }).join("");
  assert.equal(createHash("sha256").update(manifest).digest("hex"), OLD_MANIFEST,
    "old migration SQL must be byte-identical to deployed RC57");

  const database = "variety_rc58_upgrade_" + randomBytes(8).toString("hex");
  const original = process.env.DATABASE_URL!;
  const url = new URL(original);
  url.pathname = "/" + database;
  const admin = client(original);
  try {
    await admin.$executeRawUnsafe('CREATE DATABASE "' + database + '"');
  } finally {
    await admin.$disconnect();
  }
  // Both the temporary files and scratch DB are discarded by the hosted
  // runner at job termination. No DROP, truncate, production URL or remote
  // database credentials are used.
  const temp = mkdtempSync(join(root, ".rc58-upgrade-"));
  const old = join(temp, "migrations");
  mkdirSync(old);
  cpSync(join(migrations, "migration_lock.toml"), join(old, "migration_lock.toml"));
  for (const name of historical) cpSync(join(migrations, name), join(old, name), { recursive: true });
  cpSync(resolve(root, "prisma/schema.prisma"), join(temp, "schema.prisma"));
  const config = join(temp, "prisma.config.ts");
  const writeConfig = () => writeFileSync(config,
    'import { defineConfig } from "prisma/config";\n' +
    'export default defineConfig({schema:"schema.prisma",migrations:{path:"migrations"},datasource:{url:process.env.DATABASE_URL!}});\n');
  const migrate = () => {
    writeConfig();
    execFileSync(process.execPath, [resolve(root, "node_modules/prisma/build/index.js"),
      "migrate", "deploy", "--config", config], {
      cwd: root, env: { ...process.env, DATABASE_URL: url.href },
      stdio: "pipe", timeout: 100_000,
    });
  };
  migrate();
  const db = client(url.href);
  try {
    const count = async () => {
      const rows = await db.$queryRaw<{ applied: number; failed: number }[]>`
        SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::int AS applied,
          count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::int AS failed
        FROM "_prisma_migrations"
      `;
      return rows[0];
    };
    assert.deepEqual(await count(), { applied: 86, failed: 0 });
    await db.$executeRaw`
      INSERT INTO "BusinessProfile" (id, "businessName", "supportPhone", "supportEmail", address,
        "registrationNumber", "operatingHours", "receiptFooter")
      VALUES ('main', 'RC57 synthetic merchant', '', '', '', '', '', 'Original receipt footer')
      ON CONFLICT (id) DO UPDATE SET "businessName"=EXCLUDED."businessName",
        "receiptFooter"=EXCLUDED."receiptFooter"
    `;
    const legacyProfile = () => db.$queryRaw<{ businessName: string; receiptFooter: string }[]>`
      SELECT "businessName", "receiptFooter" FROM "BusinessProfile" WHERE id='main'
    `;
    const before = await legacyProfile();
    assert.deepEqual(before, [{ businessName: "RC57 synthetic merchant", receiptFooter: "Original receipt footer" }]);
    for (const name of NEW_MIGRATIONS) cpSync(join(migrations, name), join(old, name), { recursive: true });
    migrate();
    assert.deepEqual(await count(), { applied: 90, failed: 0 });
    assert.deepEqual(await legacyProfile(), before);
    const result = await db.$queryRaw<{ branding: number; enrolled: number; nullable: string; trigger: number }[]>`
      SELECT (SELECT count(*)::int FROM "BusinessBranding") AS branding,
        (SELECT count(*)::int FROM "InstallationIdentity") AS enrolled,
        (SELECT is_nullable FROM information_schema.columns WHERE table_schema='public'
          AND table_name='PosCashSale' AND column_name='merchantSnapshot') AS nullable,
        (SELECT count(*)::int FROM pg_trigger WHERE tgname='pos_cash_sale_merchant_snapshot'
          AND NOT tgisinternal) AS trigger
    `;
    assert.deepEqual(result, [{ branding: 0, enrolled: 0, nullable: "YES", trigger: 1 }]);
    await db.$executeRaw`UPDATE "BusinessProfile" SET "receiptFooter"='Legacy-compatible update' WHERE id='main'`;
    assert.equal((await legacyProfile())[0].receiptFooter, "Legacy-compatible update");
    migrate(); // re-running the deploy command must not reapply migrations.
    assert.deepEqual(await count(), { applied: 90, failed: 0 });
    console.log("RC57_TO_RC58_SYNTHETIC_UPGRADE_PASS");
  } finally {
    await db.$disconnect();
  }
});
