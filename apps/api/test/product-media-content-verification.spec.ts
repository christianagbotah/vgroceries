import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { verifyMediaContent, type MediaEvidenceRow } from "../scripts/verify-product-media-content";
import { FilesystemProductMediaStorage } from "../src/product-media/filesystem-product-media.storage";
import { createProductMediaStorageKey } from "../src/product-media/storage-key";

test("recovery verification reads all referenced bytes including archived content, rejects corrupt, missing and unsafe metadata", async () => {
  const root = await mkdtemp(join(tmpdir(), "vg-media-recovery-test-"));
  const storage = new FilesystemProductMediaStorage(root, "https://media.example.test/products/");
  const bytes = Buffer.from("test-only immutable bytes");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  async function fixture(productId: string, status: string, visibility: "private" | "public", put = true): Promise<MediaEvidenceRow> {
    const storageKey = createProductMediaStorageKey(productId, sha256, visibility);
    if (put) await storage.put({ key: storageKey, bytes, contentType: "image/webp", visibility });
    return { productId, status, storageKey, sha256, byteSize: bytes.length, publicUrl: visibility === "public" ? storage.publicUrl(storageKey) : null };
  }
  try {
    const good = await fixture("good", "approved", "public");
    const archived = await fixture("archived", "archived", "public");
    const privateRow = await fixture("draft", "draft", "private");
    const corrupted = await fixture("bad", "draft", "private");
    await writeFile(join(root, corrupted.storageKey), Buffer.alloc(bytes.length));
    const absent = await fixture("absent", "rejected", "private", false);
    const invalid = { ...privateRow, storageKey: "../escape.webp" };
    const wrongVisibility = { ...good, status: "draft" };
    const report = await verifyMediaContent([good, archived, privateRow, corrupted, absent, invalid, wrongVisibility], storage);
    assert.deepEqual(report, { rows: 7, verified: 3, invalidMetadata: 2, missing: 1, unreadable: 0, mismatchedBytes: 1, allReferencedObjectsVerified: false });
    assert.equal((await verifyMediaContent([good, archived, privateRow], storage)).allReferencedObjectsVerified, true);
    assert.equal((await verifyMediaContent([], storage)).allReferencedObjectsVerified, false);
  } finally { await rm(root, { recursive: true, force: true }); }
});
