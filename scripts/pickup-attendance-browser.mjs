/** Synthetic localhost-only booking binding, exact request replay, and refresh. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readdirSync} from "node:fs";
import {resolve} from "node:path";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const root=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["127.0.0.1","localhost"].includes(root.hostname)&&process.argv[3]);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
const original={bookedAt:"2026-12-01T09:00:00.000Z",startsAt:"2026-12-01T10:00:00.000Z",endsAt:"2026-12-01T10:30:00.000Z"};
const replacement={bookedAt:"2026-12-01T09:15:00.000Z",startsAt:"2026-12-01T11:00:00.000Z",endsAt:"2026-12-01T11:30:00.000Z"};
let booking=original,enabled=false,readFailure=false;
const posts=[],rows=[],errors=[],unexpected=[];
const endpoint="/api/v1/admin/logistics/orders/synthetic-order/pickup-attendance";
try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
 page.setDefaultTimeout(15000);
 await page.addInitScript(()=>{globalThis.process={env:{NODE_ENV:"production",NEXT_PUBLIC_API_BASE_URL:"/api/v1",NEXT_PUBLIC_CACHE_TTL_MS:"0"}};});
 page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
 await page.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==root.origin)return route.abort();
  const ok=data=>route.fulfill({contentType:"application/json",body:JSON.stringify({ok:true,data})});
  if(u.pathname==="/__pickup-harness")return route.fulfill({contentType:"text/html",body:"<!doctype html><html><body><div id=harness></div></body></html>"});
  if(u.pathname.startsWith("/_next/static/")&&req.method()==="GET")return route.continue();
  if(u.pathname===endpoint+"/context"&&req.method()==="GET"){
    if(readFailure)return route.abort("failed");
    return ok({enabled,canRecordLateArrival:enabled,canRecordMissedWindow:enabled,appointment:{...booking,status:"booked"}});
  }
  if(u.pathname===endpoint&&req.method()==="GET"){
    if(readFailure)return route.abort("failed");
    return ok(rows);
  }
  if(u.pathname===endpoint&&req.method()==="POST"){
    const body=req.postDataJSON(),key=req.headers()["idempotency-key"];
    assert.ok(key);posts.push({body,key});
    if(posts.length===1)return route.abort("failed");
    if(posts.length===2){
      assert.deepEqual(posts[0],posts[1]);
      const record={id:"synthetic-attendance",orderId:"synthetic-order",nodeId:"synthetic-node",appointmentBookedAt:original.bookedAt,startsAt:original.startsAt,endsAt:original.endsAt,kind:body.observation.kind,reason:body.observation.reason,note:body.observation.note??null,observedAt:"2026-12-01T10:05:00.000Z",recordedById:"synthetic-admin"};
      rows.push(record);readFailure=true;
      return ok(record);
    }
    unexpected.push(["UNEXPECTED_POST",u.pathname]);return route.abort();
  }
  if(u.pathname.startsWith("/api/")||req.method()!=="GET")unexpected.push([req.method(),u.pathname]);return route.abort();
 });
 await page.goto(new URL("/__pickup-harness",root).href);
 for(const f of readdirSync(".next/static/chunks").filter(p=>p.endsWith(".css")))await page.addStyleTag({url:new URL("/_next/static/chunks/"+f,root).href});
 await page.addScriptTag({path:resolve(process.argv[3])});
 const panel=page.getByRole("region",{name:"Collection appointment attendance"});
 await panel.getByText("Staff attendance recording is disabled until pickup operations are approved.",{exact:false}).waitFor();
 const review=panel.getByRole("button",{name:"Review attendance observation",exact:true});
 assert.ok(await review.isDisabled());
 enabled=true;
 await panel.getByRole("button",{name:"Refresh",exact:true}).click();
 await review.click();
 await panel.getByText("Reviewed booking:",{exact:false}).waitFor();
 await panel.getByRole("button",{name:"Confirm & record",exact:true}).click();
 const retry=panel.getByRole("button",{name:"Retry reviewed request",exact:true});
 await retry.waitFor();
 assert.ok(await panel.getByLabel("Additional observation (optional)").isDisabled());
 const back=panel.getByRole("button",{name:"Return to refreshed evidence",exact:true});
 assert.ok(await back.isDisabled());
 booking=replacement;
 await panel.getByRole("button",{name:"Refresh",exact:true}).click();
 await panel.getByText("Current appointment",{exact:true}).waitFor();
 await panel.getByText(/11:00 am.*11:30 am.*Ghana time/i).waitFor();
 await retry.click();
 try {
  await panel.getByText("Observation saved. Refresh the records to see the latest server status.",{exact:true}).waitFor();
 } catch(error) {
  console.error("Synthetic pickup failure",JSON.stringify({posts,visible:await panel.innerText(),errors,unexpected}));
  throw error;
 }
 assert.deepEqual(posts[0].body,{expectedBooking:original,observation:{kind:"late_arrival",reason:"customer_arrived_after_start"}});
 assert.deepEqual(posts[0],posts[1]);
 assert.ok(await review.isDisabled());
 readFailure=false;
 await panel.getByRole("button",{name:"Refresh",exact:true}).click();
 await review.click();
 const reviewedText=await panel.getByText("Reviewed booking:",{exact:false}).innerText();
 assert.ok(reviewedText.includes("11:00"),reviewedText);
 await panel.getByRole("button",{name:"Back",exact:true}).click();
 assert.equal(posts.length,2);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log("PICKUP_ATTENDANCE_BROWSER_PASS booking snapshot, disabled gate, immutable retry after rebooking, confirmed write with failed refresh");
}finally{await browser.close();}
