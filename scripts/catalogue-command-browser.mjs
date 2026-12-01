/** Synthetic localhost-only catalogue command acceptance. No live records. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readdirSync} from "node:fs";
import {resolve} from "node:path";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const root=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["127.0.0.1","localhost"].includes(root.hostname)&&process.argv[3]);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
const media=[],withdraw=[],errors=[],unexpected=[];
try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
 page.setDefaultTimeout(15000);
 await page.addInitScript(()=>{globalThis.process={env:{NODE_ENV:"production",NEXT_PUBLIC_API_BASE_URL:"/api/v1",NEXT_PUBLIC_CACHE_TTL_MS:"0"}};});
 page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
 await page.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==root.origin)return route.abort();
  const ok=data=>route.fulfill({contentType:"application/json",body:JSON.stringify({ok:true,data})});
  if(u.pathname==="/__catalogue-harness")return route.fulfill({contentType:"text/html",body:"<!doctype html><html><body><div id=harness></div></body></html>"});
  if(u.pathname.startsWith("/_next/static/")&&req.method()==="GET")return route.continue();
  if(u.pathname==="/api/v1/admin/catalog/media/synthetic-media/alt-text"&&req.method()==="POST"){
   const body=req.postDataJSON(),key=req.headers()["idempotency-key"];assert.ok(key);
   media.push({body,key});if(media.length===1)return route.abort("failed");
   return ok({mediaId:"synthetic-media",productId:"synthetic-product",altText:body.altText,status:"approved"});
  }
  if(u.pathname==="/api/v1/admin/catalog/products/synthetic-product/setup"&&req.method()==="POST"){
   const body=req.postDataJSON(),key=req.headers()["idempotency-key"];assert.ok(key);
   withdraw.push({body,key});if(withdraw.length===1)return route.abort("failed");
   return ok({productId:"synthetic-product",published:false});
  }
  if(u.pathname.startsWith("/api/")||req.method()!=="GET")unexpected.push([req.method(),u.pathname]);return route.abort();
 });
 await page.goto(new URL("/__catalogue-harness",root).href);
 for(const f of readdirSync(".next/static/chunks").filter(p=>p.endsWith(".css")))await page.addStyleTag({url:new URL("/_next/static/chunks/"+f,root).href});
 await page.addScriptTag({path:resolve(process.argv[3])});
 await page.getByRole("button",{name:"Correct alt text",exact:true}).click();
 await page.getByLabel("Corrected image description").fill("Blue synthetic pack");
 await page.getByLabel("Alt text review note").fill("Verified synthetic image");
 await page.getByLabel("I verified this description against the image.").check();
 await page.getByRole("button",{name:"Save description",exact:true}).click();
 const m=page.getByRole("region",{name:"Media",exact:true});
 await m.getByRole("button",{name:"Retry unchanged request",exact:true}).waitFor();
 assert.ok(await page.getByLabel("Corrected image description").isDisabled());
 assert.ok(await m.getByRole("button",{name:"Cancel",exact:true}).isDisabled());
 await m.getByRole("button",{name:"Retry unchanged request",exact:true}).click();
 await m.getByText("Description saved. Refresh failed.",{exact:true}).waitFor();
 assert.deepEqual(media[0],media[1]);assert.deepEqual(media[0].body,{expectedAltText:"Old description",altText:"Blue synthetic pack",note:"Verified synthetic image",confirmedAccurate:true});
 assert.equal(await m.getByRole("button",{name:"Correct alt text",exact:true}).count(),0);
 await page.getByLabel("Simulate refresh failure").uncheck();
 await m.getByRole("button",{name:"Refresh saved description",exact:true}).click();
 await m.getByRole("button",{name:"Correct alt text",exact:true}).waitFor();
 assert.equal(media.length,2);
 await page.getByLabel("Simulate refresh failure").check();
 await page.getByRole("button",{name:"Withdraw from new sales",exact:true}).click();
 const dialog=page.getByRole("dialog");
 await dialog.getByLabel("Reviewed reason").fill("Reviewed synthetic withdrawal");
 await dialog.getByLabel("I authorize removal from new sales, not deletion or adjustment of stock.").check();
 await dialog.getByRole("button",{name:"Withdraw product",exact:true}).click();
 await dialog.getByRole("button",{name:"Retry unchanged request",exact:true}).waitFor();
 assert.ok(await dialog.getByLabel("Reviewed reason").isDisabled());assert.ok(await dialog.getByRole("button",{name:"Cancel",exact:true}).isDisabled());
 await page.keyboard.press("Escape");assert.ok(await dialog.isVisible());
 await dialog.getByRole("button",{name:"Retry unchanged request",exact:true}).click();
 const p=page.getByRole("region",{name:"Product",exact:true});
 await p.getByText("Product withdrawn. Refresh failed.",{exact:true}).waitFor();
 assert.deepEqual(withdraw[0],withdraw[1]);assert.deepEqual(withdraw[0].body,{action:"withdraw",expectedPublished:true,expectedProductName:"Synthetic catalogue pack",expectedVariantIds:["variant-a","variant-b"],confirmedWithdrawal:true,note:"Reviewed synthetic withdrawal"});
 await page.getByLabel("Simulate refresh failure").uncheck();
 await p.getByRole("button",{name:"Refresh withdrawn product",exact:true}).click();
 await p.getByRole("button",{name:"Withdraw from new sales",exact:true}).waitFor();
 assert.equal(withdraw.length,2);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log("CATALOGUE_BROWSER_PASS exact uncertain replay, immutable form, verified success separated from failed refresh; no second mutation");
}finally{await browser.close();}
