/** Isolated delivery schedule UI acceptance; no real network or booking. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readdirSync} from "node:fs";
import {resolve} from "node:path";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const root=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["127.0.0.1","localhost"].includes(root.hostname)&&process.argv[3]);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
const day=new Date(Date.now()+10*86400000).toISOString().slice(0,10),zone="synthetic-zone";
let enabled=false,created=false,retired=false,invalid=false;
const requests=[],errors=[],unexpected=[];
const baseRow={id:"booked-slot",zoneId:zone,startsAt:day+"T08:00:00.000Z",endsAt:day+"T09:00:00.000Z",capacity:2,active:true,activeBookings:1};
const newRow={id:"new-slot",zoneId:zone,startsAt:day+"T10:00:00.000Z",endsAt:day+"T12:00:00.000Z",capacity:3,active:true,activeBookings:0};
try{
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:"reduce"});
 page.setDefaultTimeout(15000);
 await page.addInitScript(()=>{globalThis.process={env:{NODE_ENV:"production",NEXT_PUBLIC_API_BASE_URL:"/api/v1",NEXT_PUBLIC_CACHE_TTL_MS:"0"}};});
 page.on("pageerror",e=>{errors.push(e.message);console.error("DELIVERY_BROWSER_JS_ERROR",e.message);});
 await page.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==root.origin)return route.abort();
  const ok=data=>route.fulfill({contentType:"application/json",body:JSON.stringify({ok:true,data})});
  if(u.pathname==="/__delivery-harness")return route.fulfill({contentType:"text/html",body:"<!doctype html><html><body><div id=harness></div></body></html>"});
  if(u.pathname.startsWith("/_next/static/")&&req.method()==="GET")return route.continue();
  if(u.pathname==="/api/v1/checkout/zones"&&req.method()==="GET")return ok([{id:zone,name:"Synthetic delivery zone",slotPolicy:"required"}]);
  if(u.pathname==="/api/v1/admin/delivery-schedules/"+zone){
   if(req.method()==="GET")return ok({zoneId:zone,zoneName:"Synthetic delivery zone",zoneActive:true,slotPolicy:"required",serviceHours:"08:00-18:00",slotsPerDay:4,commandsEnabled:enabled,page:1,rows:[{...baseRow,activeBookings:invalid?3:1},...(created?[{...newRow,active:!retired}]:[])],nextPage:false,limitReached:false});
   if(req.method()==="POST"){
    assert.ok(enabled);const body=req.postDataJSON(),key=req.headers()["idempotency-key"];assert.ok(key);requests.push({body,key});
    if(body.action==="schedule"){
     created=true;
     if(requests.length===1)return route.abort("failed");
     return ok({slotId:newRow.id,zoneId:zone,action:"schedule",capacity:3,active:true});
    }
    assert.equal(body.action,"retire");assert.equal(body.slotId,newRow.id);retired=true;
    return ok({slotId:newRow.id,zoneId:zone,action:"retire",capacity:3,active:false});
   }
  }
  if(u.pathname.startsWith("/api/")||req.method()!=="GET")unexpected.push([req.method(),u.pathname]);
  return route.abort();
 });
 await page.goto(new URL("/__delivery-harness",root).href);
 for(const f of readdirSync(".next/static/chunks").filter(p=>p.endsWith(".css")))await page.addStyleTag({url:new URL("/_next/static/chunks/"+f,root).href});
 await page.addScriptTag({path:resolve(process.argv[3])});
 await page.getByRole("button",{name:"Load delivery zones",exact:true}).click();
 await page.getByLabel("Delivery zone",{exact:true}).selectOption(zone);
 await page.getByRole("button",{name:"Load schedule",exact:true}).click();
 await page.getByText("Delivery schedule commands are disabled. Read-only capacity.",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Record schedule",exact:true}).count(),0);assert.equal(requests.length,0);
 enabled=true;
 await page.getByRole("button",{name:"Load schedule",exact:true}).click();
 await page.getByLabel("Slot date",{exact:true}).fill(day);
 await page.getByLabel("Start time",{exact:true}).fill("10:00");
 await page.getByLabel("End time",{exact:true}).fill("12:00");
 await page.getByLabel("Confirmed capacity",{exact:true}).fill("3");
 await page.getByLabel("Operational evidence",{exact:true}).fill("Synthetic confirmed capacity only");
 await page.getByRole("checkbox").check();
 await page.getByRole("button",{name:"Record schedule",exact:true}).click();
 await page.getByRole("button",{name:"Retry unchanged request",exact:true}).waitFor();
 assert.ok(await page.getByLabel("Confirmed capacity",{exact:true}).isDisabled());
 await page.getByRole("button",{name:"Retry unchanged request",exact:true}).click();
 await page.getByText("Delivery capacity recorded.",{exact:true}).waitFor();
 assert.deepEqual(requests[0],requests[1]);
 assert.deepEqual(requests[0].body,{action:"schedule",zoneId:zone,startsAt:day+"T10:00:00Z",endsAt:day+"T12:00:00Z",capacity:3,note:"Synthetic confirmed capacity only",confirmedCapacity:true});
 await page.getByLabel("Schedule action",{exact:true}).selectOption("retire");
 assert.equal(await page.getByLabel("Eligible slot",{exact:true}).locator('option[value="booked-slot"]').count(),0);
 await page.getByLabel("Eligible slot",{exact:true}).selectOption(newRow.id);
 await page.getByLabel("Operational evidence",{exact:true}).fill("Synthetic approved retirement");
 await page.getByRole("checkbox").check();
 await page.getByRole("button",{name:"Record schedule",exact:true}).click();
 await page.getByText("Delivery slot retired. Existing history preserved.",{exact:true}).waitFor();
 await page.getByText("Retired",{exact:true}).waitFor();
 assert.equal(requests.length,3);assert.notEqual(requests[2].key,requests[0].key);
 for(const width of [390,768,1280]){
  await page.setViewportSize({width,height:900});
  const b=await page.locator("table").locator("..").boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=width+1,"Schedule scroll wrapper fits viewport");
 }
 invalid=true;
 await page.getByRole("button",{name:"Load schedule",exact:true}).click();
 await page.getByRole("alert").filter({hasText:"Delivery schedule evidence could not be verified."}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Record schedule",exact:true}).count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log("DELIVERY_BROWSER_PASS read-only gate, exact ambiguous retry, booked retirement excluded, responsive layout, invalid data rejected");
}finally{await browser.close();}
