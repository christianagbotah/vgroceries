import { mkdir, readFile, unlink, writeFile, access, chmod, lstat, mkdtemp, link, rm } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { ProductMediaStorageError, type ProductMediaStorage, type PutProductMediaInput, type StoredProductMedia } from "./product-media.storage";
import { parseProductMediaStorageKey } from "./storage-key";

export class FilesystemProductMediaStorage implements ProductMediaStorage {
  private readonly root: string;

  constructor(root: string, private readonly publicBaseUrl: string) {
    this.root = resolve(root);
    if (!publicBaseUrl.endsWith("/")) throw new Error("Product media public base URL must end in /.");
  }

  private pathFor(storageKey: string): string {
    parseProductMediaStorageKey(storageKey);
    const path = resolve(this.root, storageKey);
    if (path !== this.root && !path.startsWith(this.root + sep))
      throw new Error("Invalid product media storage key.");
    return path;
  }

  private async ensureDirectory(path: string, visibility: "private" | "public") {
    try { await mkdir(path, { mode: visibility === "public" ? 0o755 : 0o750 }); }
    catch (error: any) { if (error?.code !== "EEXIST") throw error; }
    const info = await lstat(path);
    if (!info.isDirectory() || info.isSymbolicLink())
      throw new ProductMediaStorageError("STORAGE_UNAVAILABLE", "Invalid media storage directory.");
    // The public subtree is deliberately served by a separate unprivileged
    // nginx identity; chmod explicitly because the service has UMask=0027.
    // Never widen the configured root or any private directory.
    if (visibility === "public" && (info.mode & 0o777) !== 0o755) await chmod(path, 0o755);
    if (visibility === "private" && (info.mode & 0o007) !== 0)
      throw new ProductMediaStorageError("STORAGE_UNAVAILABLE", "Private media storage directory is accessible to other users.");
  }

  async put(input: PutProductMediaInput): Promise<StoredProductMedia> {
    const parsed = parseProductMediaStorageKey(input.key);
    if (parsed.visibility !== input.visibility) throw new Error("Product media visibility does not match its storage key.");
    const path = this.pathFor(input.key);
    await mkdir(this.root, { recursive: true, mode: 0o750 });
    const privateRoot = resolve(this.root, "private");
    await this.ensureDirectory(privateRoot, "private");
    const namespace = resolve(this.root, parsed.visibility);
    await this.ensureDirectory(namespace, parsed.visibility);
    const productRoot = resolve(namespace, parsed.productId);
    await this.ensureDirectory(productRoot, parsed.visibility);
    await this.ensureDirectory(dirname(path), parsed.visibility);

    // Complete the object in a private, operation-owned directory before
    // linking it into its immutable final name. Readers never see partial bytes.
    const temp = await mkdtemp(resolve(privateRoot, ".media-write-"));
    const staged = resolve(temp, "object");
    try {
      await writeFile(staged, input.bytes, { flag: "wx", mode: 0o600 });
      await chmod(staged, input.visibility === "public" ? 0o644 : 0o640);
      try { await link(staged, path); }
      catch (error: any) {
        if (error?.code !== "EEXIST") throw error;
        const existingInfo = await lstat(path);
        if (!existingInfo.isFile() || existingInfo.isSymbolicLink())
          throw new ProductMediaStorageError("STORAGE_KEY_CONFLICT", "Invalid immutable media object.");
        const existing = await readFile(path);
        if (!existing.equals(input.bytes))
          throw new ProductMediaStorageError("STORAGE_KEY_CONFLICT", "An immutable product media key already contains different bytes.");
        // Repair only the exact matching existing object, not unrelated files.
        const mode = input.visibility === "public" ? 0o644 : 0o640;
        if ((existingInfo.mode & 0o777) !== mode) await chmod(path, mode);
      }
    } finally { await rm(temp, { recursive: true, force: true }); }
    return {
      storageKey: input.key,
      byteSize: input.bytes.length,
      ...(input.visibility === "public" ? { publicUrl: this.publicUrl(input.key) } : {}),
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    try { return await readFile(this.pathFor(storageKey)); }
    catch (error: any) {
      if (error?.code === "ENOENT") throw new ProductMediaStorageError("STORAGE_NOT_FOUND", "Product media object not found.");
      throw error;
    }
  }

  async delete(storageKey: string): Promise<void> {
    try { await unlink(this.pathFor(storageKey)); }
    catch (error: any) { if (error?.code !== "ENOENT") throw error; }
  }

  async exists(storageKey: string): Promise<boolean> {
    try { await access(this.pathFor(storageKey)); return true; }
    catch (error: any) { if (error?.code === "ENOENT") return false; throw error; }
  }

  publicUrl(storageKey: string): string {
    const parsed = parseProductMediaStorageKey(storageKey);
    if (parsed.visibility !== "public") throw new Error("Private product media has no public URL.");
    return this.publicBaseUrl + storageKey.slice("public/".length);
  }
}
