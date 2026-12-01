import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, scryptSync } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { createApplication } from "../src/bootstrap";
import { readConfig } from "../src/config";
import { Database } from "../src/database/database";

let app: INestApplication;
let db: Database;
let base = "";
let mediaRoot = "";
const password = "Verified-media-password-2026";

function fixtureHash() {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$32768$8$1$${salt}$${scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex")}`;
}

function config(root: string) {
  return readConfig({
    DATABASE_URL: process.env.DATABASE_URL!,
    WEB_ORIGINS: "http://localhost:3000",
    API_STOCK_LOCATION_ID: "loc_accra",
    API_INSECURE_COOKIES: "true",
    PRODUCT_MEDIA_STORAGE: "filesystem",
    PRODUCT_MEDIA_FILESYSTEM_ROOT: root,
    PRODUCT_MEDIA_PUBLIC_BASE_URL: "http://media.example.test/products/",
  });
}

async function request(path: string, body?: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(base + "/api/v1" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

async function login(email: string) {
  const result = await request(
    "/auth/sessions",
    { email, password, client: "web" },
    { origin: "http://localhost:3000" },
  );
  assert.equal(result.response.status, 201);
  return {
    cookie: result.response.headers.get("set-cookie")!.split(";")[0],
    origin: "http://localhost:3000",
    "x-csrf-token": result.body.data.csrfToken,
  };
}

before(async () => {
  if (!new URL(process.env.DATABASE_URL!).pathname.endsWith("variety_foundation_test"))
    throw Error("Product draft tests require the isolated variety_foundation_test database");
  mediaRoot = await mkdtemp(join(tmpdir(), "vg-media-draft-"));
  app = await createApplication(config(mediaRoot));
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();
  db = app.get(Database);
  await db.$executeRawUnsafe('TRUNCATE "User", "Category", "AuditEvent", "OutboxEvent", "LoginThrottle" CASCADE');
  for (const [email, role] of [
    ["admin-media@example.test", "admin"],
    ["inventory-media@example.test", "inventory_manager"],
    ["customer-media@example.test", "customer"],
  ] as const) {
    await db.user.create({ data: { id: email, email, name: email, passwordHash: fixtureHash(), role } });
  }
  await db.category.createMany({
    data: [
      { id: "cat-media", slug: "media", name: "Media" },
      { id: "cat-inactive-media", slug: "inactive-media", name: "Inactive", active: false },
    ],
  });
});

after(async () => {
  await app?.close();
  if (mediaRoot) await rm(mediaRoot, { recursive: true, force: true });
});

test("admin creates an unpublished stable product draft and duplicate slug cannot overwrite it", async () => {
  const headers = await login("admin-media@example.test");
  const payload = {
    name: "Fresh Garden Tomatoes",
    slug: "fresh-garden-tomatoes",
    categoryId: "cat-media",
    shortDescription: "Fresh tomatoes for the catalogue.",
    tags: ["fresh", "produce"],
  };
  const created = await request("/admin/catalog/products", payload, headers);
  assert.equal(created.response.status, 201);
  assert.match(created.body.data.productId, /^[a-f0-9-]{36}$/);
  assert.equal(created.body.data.editorPath, `/admin/products/${created.body.data.productId}`);
  const product = await db.product.findUniqueOrThrow({ where: { id: created.body.data.productId } });
  assert.equal(product.published, false);
  assert.equal(product.image, "");
  assert.equal(product.brandMode, "auto");
  assert.equal(product.slug, payload.slug);
  assert.equal(product.categoryId, payload.categoryId);
  assert.equal(await db.auditEvent.count({ where: { action: "catalog.product.draft.created", entityId: product.id } }), 1);

  const duplicate = await request("/admin/catalog/products", payload, headers);
  assert.equal(duplicate.response.status, 409);
  assert.equal(await db.product.count({ where: { slug: payload.slug } }), 1);
});

test("draft creation is admin-only and validates strict input plus an active category", async () => {
  for (const email of ["inventory-media@example.test", "customer-media@example.test"]) {
    const denied = await request(
      "/admin/catalog/products",
      { name: "Denied", slug: `denied-${email.split("@")[0]}`, categoryId: "cat-media" },
      await login(email),
    );
    assert.equal(denied.response.status, 403);
  }
  const admin = await login("admin-media@example.test");
  const invalid = await request(
    "/admin/catalog/products",
    { name: "Bad", slug: "Bad Slug", categoryId: "cat-media", published: true },
    admin,
  );
  assert.equal(invalid.response.status, 400);
  const missing = await request(
    "/admin/catalog/products",
    { name: "Missing", slug: "missing-category", categoryId: "missing-category" },
    admin,
  );
  assert.equal(missing.response.status, 404);
  const inactive = await request(
    "/admin/catalog/products",
    { name: "Inactive", slug: "inactive-category-product", categoryId: "cat-inactive-media" },
    admin,
  );
  assert.equal(inactive.response.status, 404);
});

test("catalogue integrity is admin-only, bounded and non-mutating",async()=>{
 const admin=await login("admin-media@example.test"),manager=await login("inventory-media@example.test"),customer=await login("customer-media@example.test");
 const product=await db.product.create({data:{slug:"synthetic-integrity-review",name:"Synthetic integrity review",categoryId:"cat-media",published:true,tags:[],variants:{create:[{sku:"UAT-INTEGRITY-001",name:"Review candidate",unit:"piece",priceMinor:100},{sku:"REAL-INTEGRITY-001",name:"Normal SKU",unit:"piece",priceMinor:100}]}}});
 const path="/admin/catalog/integrity/test-labelled";
 assert.equal((await request(path)).response.status,401);
 assert.equal((await request(path,undefined,customer)).response.status,403);
 assert.equal((await request(path,undefined,manager)).response.status,403);
 assert.equal((await request(path+"?page=1001",undefined,admin)).response.status,400);
 assert.equal((await request(path+"?unexpected=1",undefined,admin)).response.status,400);
 const result=await request(path+"?q=INTEGRITY",undefined,admin);assert.equal(result.response.status,200,JSON.stringify(result.body));
 assert.equal(result.body.data.total,1);const row=result.body.data.rows[0];
 assert.equal(row.sku,"UAT-INTEGRITY-001");assert.equal(row.productId,product.id);assert.equal(row.positiveLots,0);assert.equal(row.activeClaims,0);assert.equal(row.orderLines,0);
 assert.equal(row.active,true);assert.equal(row.published,true);
 const skuSearch=await request("/admin/products?q=UAT-INTEGRITY-001",undefined,admin);
 assert.equal(skuSearch.response.status,200);assert.ok(skuSearch.body.data.some((p:{id:string})=>p.id===product.id));
 assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).published,true);
 assert.equal(await db.variant.count({where:{productId:product.id,active:true}}),2);
});

test("genuine catalogue setup is admin-only, idempotent and never creates stock",async()=>{
 const admin=await login("admin-media@example.test"),customer=await login("customer-media@example.test");
 const product=await db.product.create({data:{slug:"genuine-entry-synthetic",name:"Genuine entry fixture",categoryId:"cat-media",tags:[]}});
 const path="/admin/catalog/products/"+product.id+"/setup";
 const input={action:"add_variant",sku:"entry-genuine-001",name:"500 gram pack",unit:"pack",unitSize:"500 g",priceMinor:1250,note:"Verified synthetic item details"};
 const save=(body:unknown,key:string,auth=admin)=>request(path,body,{...auth,"idempotency-key":key});
 assert.equal((await save(input,"setup-no-admin",customer)).response.status,403);
 assert.equal((await save({...input,sku:"UAT-ENTRY-001"},"setup-bad-sku")).response.status,400);
 const first=await save(input,"setup-create-variant");assert.equal(first.response.status,201,JSON.stringify(first.body));
 const variantId=first.body.data.variantId;
 assert.deepEqual((await save(input,"setup-create-variant")).body.data,first.body.data);
 assert.equal((await save({...input,priceMinor:1300},"setup-create-variant")).response.status,409);
 assert.equal((await save(input,"setup-duplicate-sku")).response.status,409);
 assert.equal((await db.variant.findUniqueOrThrow({where:{id:variantId}})).sku,"ENTRY-GENUINE-001");
 assert.equal(await db.stockPosition.count({where:{variantId}}),0);
 const publish={action:"publish",confirmedCatalogue:true,note:"Verified synthetic catalogue and approved image"};
 assert.equal((await save(publish,"setup-no-photo")).response.status,409);
 const image=await db.productMedia.create({data:{productId:product.id,source:"upload",status:"approved",storageKey:"synthetic-catalogue-image",publicUrl:"http://media.example.test/products/synthetic.png",mimeType:"image/png",width:100,height:100,byteSize:100,sha256:"a".repeat(64),createdBy:"admin-media@example.test",approvedBy:"admin-media@example.test",approvedAt:new Date()}});
 await db.product.update({where:{id:product.id},data:{featuredMediaId:image.id}});
 assert.equal((await save(publish,"setup-missing-alt")).response.status,409);
 await db.productMedia.update({where:{id:image.id},data:{altText:"Synthetic 500 gram pack"}});
 await db.productMedia.update({where:{id:image.id},data:{approvedAt:null}});
 assert.equal((await save(publish,"setup-missing-approval")).response.status,409);
 await db.productMedia.update({where:{id:image.id},data:{approvedAt:new Date(),approvedBy:"  "}});
 assert.equal((await save(publish,"setup-missing-approver")).response.status,409);
 await db.productMedia.update({where:{id:image.id},data:{approvedBy:"admin-media@example.test"}});
 assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).published,false);
 assert.equal(await db.stockPosition.count({where:{variantId}}),0);
 const published=await save(publish,"setup-publish-product");assert.equal(published.response.status,201,JSON.stringify(published.body));
 assert.equal(published.body.data.published,true);
 assert.deepEqual((await save(publish,"setup-publish-product")).body.data,published.body.data);
 assert.equal((await save({...input,sku:"ENTRY-GENUINE-002"},"setup-after-publish")).response.status,409);
 assert.equal(await db.stockPosition.count({where:{variantId}}),0);
 assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).published,true);
});

test("commercial review exposes metadata gaps, with no mutation",async()=>{
 const admin=await login("admin-media@example.test"),customer=await login("customer-media@example.test");
 const p=await db.product.create({data:{slug:"commercial-review-synthetic",name:"Commercial review fixture",categoryId:"cat-media",published:true,tags:[],variants:{create:{sku:"TEST-COMMERCIAL-REVIEW",name:"Synthetic pack",unit:"pack",priceMinor:1200}}}});
 const path="/admin/catalog/integrity/launch-review";
 assert.equal((await request(path)).response.status,401);
 assert.equal((await request(path,undefined,customer)).response.status,403);
 assert.equal((await request(path+"?page=1001",undefined,admin)).response.status,400);
 const result=await request(path+"?q=TEST-COMMERCIAL-REVIEW",undefined,admin);
 assert.equal(result.response.status,200,JSON.stringify(result.body));assert.equal(result.body.data.total,1);
 assert.deepEqual(result.body.data.summary,{withTestLabels:1,withoutNonTestPricedVariant:1,withoutApprovedFeatured:1,withoutAltText:1,inactiveCategory:0});
 assert.equal(result.body.data.rows[0].productId,p.id);assert.equal(result.body.data.rows[0].positiveLots,0);
 assert.equal((await db.product.findUniqueOrThrow({where:{id:p.id}})).published,true);
 assert.equal(await db.variant.count({where:{productId:p.id}}),1);
});
