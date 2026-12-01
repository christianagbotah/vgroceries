/** Operational evidence, synthetic localhost only; never contacts a live API. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readdirSync} from "node:fs";
import {resolve} from "node:path";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const root=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["127.0.0.1","localhost"].includes(root.hostname)&&process.argv[3]);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
const empty={total:0,pending:0,acceptedAwaitingDelivery:0,outcomeUnknown:0,attemptStarted:0,otherSending:0,delivered:0,failed:0,suppressed:0};
const snapshot={asOf:"2026-12-01T10:00:00.000Z",scope:"connected_database_current",messages:[{...empty,channel:"sms",total:13,acceptedAwaitingDelivery:8,suppressed:5},{...empty,channel:"email",total:7,acceptedAwaitingDelivery:7},{...empty,channel:"whatsapp"}],expiredClaims:{reservationRows:3,paidProjectionOrders:2,pendingPaymentOrders:1,otherOrders:0,missingOrderRows:0,nonOrderRows:0},payments:{pendingAttempts:1,settlementExceptions:0,ordersRequiringReview:0}};
let scenario="valid",requests=0;
const unexpected=[],errors=[];
async function mount(demo=false){
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
 page.setDefaultTimeout(15000);
 await page.addInitScript(demo=>{globalThis.process={env:{NODE_ENV:"production",NEXT_PUBLIC_API_BASE_URL:"/api/v1",NEXT_PUBLIC_CACHE_TTL_MS:"0"}};if(demo)sessionStorage.setItem("vg-staff-demo-session-v1","1");},demo);
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==root.origin)return route.abort();
  if(u.pathname==="/__operational-evidence-harness")return route.fulfill({contentType:"text/html",body:"<!doctype html><html><body><div id=harness></div></body></html>"});
  if(u.pathname.startsWith("/_next/static/")&&req.method()==="GET")return route.continue();
  if(u.pathname==="/api/v1/admin/reports/operational-evidence"&&req.method()==="GET"){
   requests++;
   if(scenario==="offline")return route.abort("failed");
   if(scenario==="denied")return route.fulfill({status:403,contentType:"application/json",body:JSON.stringify({ok:false,error:{code:"FORBIDDEN",message:"Administrator access required."}})});
   const data=structuredClone(snapshot);
   if(scenario==="invalid")data.messages[0].total++;
   if(scenario==="pii")data.messages[0].recipient="synthetic-forbidden-identifier";
   if(scenario==="duplicates")data.messages[2].channel="sms";
   return route.fulfill({contentType:"application/json",body:JSON.stringify({ok:true,data})});
  }
  if(u.pathname.startsWith("/api/")||req.method()!=="GET")unexpected.push([req.method(),u.pathname]);return route.abort();
 });
 await page.goto(new URL("/__operational-evidence-harness",root).href);
 for(const f of readdirSync(".next/static/chunks").filter(p=>p.endsWith(".css")))await page.addStyleTag({url:new URL("/_next/static/chunks/"+f,root).href});
 await page.addScriptTag({path:resolve(process.argv[3])});
 return page;
}
try{
 const page=await mount();
 const row=page.locator("tbody tr").filter({has:page.locator("th").filter({hasText:/^sms$/i})});
 try{await row.waitFor();}catch(e){console.error("SYNTHETIC_REPORT_STATE",JSON.stringify({requests,errors,unexpected,text:(await page.locator("body").innerText()).slice(0,1500)}));throw e;}
 assert.deepEqual((await row.getByRole("cell").allTextContents()).map(s=>s.trim()),["0","8","0 / 0 / 0","0","0","5"]);
 assert.ok(await page.getByText("Paid is the stored order projection, not an independent capture verification.",{exact:false}).isVisible());
 assert.equal(await page.getByRole("link",{name:"Fulfilment exceptions"}).getAttribute("href"),"/admin/fulfilment/exceptions");
 for(const width of [390,768,1280]){
  await page.setViewportSize({width,height:900});
  const b=await page.locator("table").locator("..").boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=width+1);
 }
 for(const mode of ["invalid","pii","duplicates","offline","denied"]){
  scenario=mode;const prior=requests;
  await page.getByRole("button",{name:"Refresh evidence",exact:true}).click();
  if(mode==="invalid"||mode==="pii"||mode==="duplicates")await page.getByText("Operational evidence could not be verified.",{exact:true}).waitFor();
  else await page.getByRole("button",{name:"Try again",exact:true}).waitFor();
  assert.ok(requests>prior);assert.equal(await page.getByRole("table").count(),0);assert.equal(await page.getByText("synthetic-forbidden-identifier").count(),0);
  scenario="valid";await page.getByRole("button",{name:"Refresh evidence",exact:true}).click();await row.waitFor();
 }
 await page.close();
 const prior=requests;const demo=await mount(true);
 await demo.getByText("Real administrator session required.",{exact:true}).waitFor();
 assert.equal(requests,prior);assert.equal(await demo.getByRole("table").count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log("OPERATIONAL_EVIDENCE_BROWSER_PASS exact categories, failed refresh hides stale data, invalid payload and extra fields rejected, no demo fallback or mutation");
}finally{await browser.close();}
