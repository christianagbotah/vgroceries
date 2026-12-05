import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, stat, readdir } from "node:fs/promises";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FilesystemProductMediaStorage } from "../src/product-media/filesystem-product-media.storage";
import { S3ProductMediaStorage } from "../src/product-media/s3-product-media.storage";
import { createProductMediaStorageKey, parseProductMediaStorageKey } from "../src/product-media/storage-key";

const digest = "a".repeat(64);

test("storage keys are immutable namespace-scoped and traversal-safe", () => {
  assert.equal(createProductMediaStorageKey("product-1", digest, "private"), `private/product-1/aa/${digest}.webp`);
  assert.equal(createProductMediaStorageKey("product-1", digest, "public"), `public/product-1/aa/${digest}.webp`);
  for (const productId of ["../escape", "a/b", "", "."])
    assert.throws(() => createProductMediaStorageKey(productId, digest, "private"));
  assert.throws(() => createProductMediaStorageKey("product-1", "bad", "private"));
});

test("filesystem storage isolates private candidates and serves only public keys", async () => {
  const root = await mkdtemp(join(tmpdir(), "vg-media-"));
  try {
    const storage = new FilesystemProductMediaStorage(root, "https://media.example.test/products/");
    const privateKey = createProductMediaStorageKey("product-1", digest, "private");
    const publicKey = createProductMediaStorageKey("product-1", digest, "public");
    const bytes = Buffer.from("verified-image-bytes");
    await storage.put({ key: privateKey, bytes, contentType: "image/webp", visibility: "private" });
    assert.equal(await storage.exists(privateKey), true);
    assert.deepEqual(await storage.read(privateKey), bytes);
    assert.throws(() => storage.publicUrl(privateKey), /private/i);
    await storage.put({ key: publicKey, bytes, contentType: "image/webp", visibility: "public" });
    assert.equal(storage.publicUrl(publicKey), `https://media.example.test/products/product-1/aa/${digest}.webp`);
    for (const key of ["../escape.webp", "/absolute.webp", "public/../private/file.webp"])
      await assert.rejects(storage.exists(key), /storage key/i);
    await storage.delete(privateKey);
    assert.equal(await storage.exists(privateKey), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("S3 storage uses the same private/public namespace and public URL contract", () => {
  const storage = new S3ProductMediaStorage({
    endpoint: "https://s3.example.test",
    region: "auto",
    bucket: "variety-products",
    accessKeyId: "test-access",
    secretAccessKey: "test-secret",
    publicBaseUrl: "https://cdn.example.test/products/",
  }, { send: async () => ({}) } as never);
  const privateKey = createProductMediaStorageKey("product-9", digest, "private");
  const publicKey = createProductMediaStorageKey("product-9", digest, "public");
  assert.throws(() => storage.publicUrl(privateKey), /private/i);
  assert.equal(storage.publicUrl(publicKey), `https://cdn.example.test/products/product-9/aa/${digest}.webp`);
});

test("filesystem publication works under restrictive service umask without exposing private candidates", async () => {
  const root = await mkdtemp(join(tmpdir(), "vg-media-permission-"));
  const previousUmask = process.umask(0o027);
  try {
    const storage = new FilesystemProductMediaStorage(root, "https://media.example.test/products/");
    const publicKey = createProductMediaStorageKey("permissions", digest, "public");
    const privateKey = createProductMediaStorageKey("permissions", digest, "private");
    const bytes = Buffer.from("verified fixture");
    const publish = () => storage.put({key:publicKey,bytes,contentType:"image/webp",visibility:"public"});
    await Promise.all([publish(), publish()]);
    await storage.put({key:privateKey,bytes,contentType:"image/webp",visibility:"private"});
    assert.equal((await stat(root)).mode & 0o777, 0o700);
    for (const path of ["public","public/permissions","public/permissions/aa"])
      assert.equal((await stat(join(root,path))).mode & 0o777, 0o755);
    assert.equal((await stat(join(root,publicKey))).mode & 0o777, 0o644);
    assert.equal((await stat(join(root,"private"))).mode & 0o777, 0o750);
    assert.equal((await stat(join(root,privateKey))).mode & 0o777, 0o640);
    await assert.rejects(storage.put({key:publicKey,bytes:Buffer.from("different"),contentType:"image/webp",visibility:"public"}),/immutable/i);
    assert.deepEqual(await storage.read(publicKey), bytes);
    assert.ok((await readdir(join(root,"private"))).every(name => !name.startsWith(".media-write-")));
    assert.throws(()=>parseProductMediaStorageKey(publicKey.replace("/aa/","/bb/")),/storage key/i);
  } finally { process.umask(previousUmask); await rm(root,{recursive:true,force:true}); }
});

test("S3 conditional creation preserves immutable bytes and never overwrites on conflict", async () => {
  const objects = new Map<string, Buffer>();
  let conditionalWrites = 0;
  const storage = new S3ProductMediaStorage({
    endpoint:"https://s3.example.test",region:"auto",bucket:"variety-products",
    accessKeyId:"test-access",secretAccessKey:"test-secret",publicBaseUrl:"https://cdn.example.test/products/",
  }, {send: async (command: unknown) => {
    if (command instanceof PutObjectCommand) {
      assert.equal(command.input.IfNoneMatch,"*");
      conditionalWrites++;
      const key=command.input.Key!;
      if(objects.has(key)) throw Object.assign(new Error("exists"),{name:"PreconditionFailed",$metadata:{httpStatusCode:412}});
      objects.set(key,Buffer.from(command.input.Body as Uint8Array));
      return {};
    }
    if (command instanceof GetObjectCommand) return {Body:{transformToByteArray:async()=>objects.get(command.input.Key!)}};
    throw new Error("Unexpected S3 operation");
  }} as never);
  const key=createProductMediaStorageKey("s3-immutable",digest,"public");
  const bytes=Buffer.from("original fixture");
  const put=(value:Buffer)=>storage.put({key,bytes:value,contentType:"image/webp",visibility:"public"});
  await Promise.all([put(bytes),put(bytes)]);
  await assert.rejects(put(Buffer.from("different")),/immutable/i);
  assert.equal(conditionalWrites,3);
  assert.deepEqual(await storage.read(key),bytes);
});
