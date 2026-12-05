import { createHash } from "node:crypto";
import { Database } from "../src/database/database";
import { readConfig } from "../src/config";
import { FilesystemProductMediaStorage } from "../src/product-media/filesystem-product-media.storage";
import { S3ProductMediaStorage } from "../src/product-media/s3-product-media.storage";
import { createProductMediaStorageKey, parseProductMediaStorageKey } from "../src/product-media/storage-key";
import { ProductMediaStorageError, type ProductMediaStorage } from "../src/product-media/product-media.storage";

export interface MediaEvidenceRow {
  productId: string; status: string; storageKey: string; sha256: string;
  byteSize: number; publicUrl: string | null;
}
type Reader = Pick<ProductMediaStorage, "read" | "publicUrl">;

// Read-only comparison of every referenced object, including archived evidence.
// Run against a quiescent or isolated restored DB and its matching storage snapshot.
export async function verifyMediaContent(rows: AsyncIterable<MediaEvidenceRow> | Iterable<MediaEvidenceRow>, storage: Reader) {
  const report = { rows: 0, verified: 0, invalidMetadata: 0, missing: 0, unreadable: 0, mismatchedBytes: 0 };
  for await (const row of rows) {
    report.rows++;
    try {
      const key = parseProductMediaStorageKey(row.storageKey);
      const isPublic = key.visibility === "public";
      if (createProductMediaStorageKey(row.productId, row.sha256, key.visibility) !== row.storageKey ||
          !Number.isSafeInteger(row.byteSize) || row.byteSize <= 0 ||
          !["draft", "ready_for_review", "rejected", "approved", "archived"].includes(row.status) ||
          (row.status === "approved" && !isPublic) ||
          (row.status !== "approved" && row.status !== "archived" && isPublic) ||
          row.publicUrl !== (isPublic ? storage.publicUrl(row.storageKey) : null)) {
        report.invalidMetadata++;
        continue;
      }
    } catch { report.invalidMetadata++; continue; }
    try {
      const bytes = await storage.read(row.storageKey);
      if (bytes.length !== row.byteSize || createHash("sha256").update(bytes).digest("hex") !== row.sha256) report.mismatchedBytes++;
      else report.verified++;
    } catch (error) {
      // AWS SDK and the filesystem adapter use different missing-object errors.
      const e = error as { name?: string; $metadata?: { httpStatusCode?: number } } | null;
      if ((error instanceof ProductMediaStorageError && error.code === "STORAGE_NOT_FOUND") ||
          e?.name === "NoSuchKey" || e?.$metadata?.httpStatusCode === 404) report.missing++;
      else report.unreadable++;
    }
  }
  return { ...report, allReferencedObjectsVerified: report.rows > 0 && report.verified === report.rows };
}

async function main() {
  if (process.argv.length !== 2) throw new Error("No command-line arguments accepted.");
  const config = readConfig();
  if (!config.productMedia) throw new Error("Product media storage must be configured.");
  const storage = config.productMedia.kind === "filesystem"
    ? new FilesystemProductMediaStorage(config.productMedia.root, config.productMedia.publicBaseUrl)
    : new S3ProductMediaStorage(config.productMedia);
  const db = new Database(config);
  try {
    // Bounded database pages; no writes, network URL fetching, or private object identifiers in output.
    async function* records() {
      let cursor: string | undefined;
      for (;;) {
        const rows = await db.productMedia.findMany({
          take: 100, orderBy: { id: "asc" },
          ...(cursor ? {cursor: {id: cursor}, skip: 1} : {}),
          select: { id: true, productId: true, status: true, storageKey: true, sha256: true, byteSize: true, publicUrl: true },
        });
        if (!rows.length) break;
        for (const row of rows) yield row;
        cursor = rows[rows.length - 1]!.id;
      }
    }
    const result = await verifyMediaContent(records(), storage);
    console.log(JSON.stringify({ event: "product_media.content_verification", ...result }));
    if (!result.allReferencedObjectsVerified) process.exitCode = 2;
  } finally { await db.$disconnect(); }
}
if (require.main === module) {
  main().catch(() => {
    console.error(JSON.stringify({ event: "product_media.content_verification_failed" }));
    process.exitCode = 1;
  });
}
