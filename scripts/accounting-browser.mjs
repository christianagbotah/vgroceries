/** Actual custody, combined report and supplier register screens; synthetic REST only. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {readdirSync,readFileSync} from "node:fs";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const root=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["127.0.0.1","localhost"].includes(root.hostname));assert.ok(process.argv[3]);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
const date="2026-11-25",instant=date+"T10:00:00.000Z";
const lines=[{role:"destinationInventory",accountCode:"INV-D",debitMinor:"1250",creditMinor:"0"},{role:"quarantineInventory",accountCode:"QUAR",debitMinor:"0",creditMinor:"1250"}];
const source={custodyDecisionId:"decision",dispositionId:"disposition",action:"release",nominalMinor:"1250",resolvedOn:date,admissionId:"admission",admissionKind:"event",periodId:"period",activeJournalId:null};
const journal={id:"custody-journal",custodyDecisionId:"decision",periodId:"period",admissionId:"admission",admissionKind:"event",kind:"original",reversalOfId:null,postingOn:date,lines,totalMinor:"1250",reference:"SYNTHETIC-CUSTODY",note:"Synthetic browser evidence only",requestedBy:"maker",requestedAt:instant,decision:null};
const review={id:"review",outcome:"approved",reviewedBy:"checker",reference:"SYNTHETIC-REVIEW",note:"Synthetic independent review only",decidedAt:instant};
const invoice={receiptId:"receipt",supplierName:"Synthetic supplier",supplierCode:"SYN-001",orderReference:"PO-SYN",deliveryReference:"DEL-SYN",issuedOn:"2026-11-01",dueOn:"2026-11-20",invoiceMinor:10000,creditEvidenceMinor:"1000",creditDocumentCount:1,documentAgeDays:24,dueDatePassed:true};
try{
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:"reduce",acceptDownloads:true});
 page.setDefaultTimeout(15000);
 await page.addInitScript(()=>{globalThis.process={env:{NODE_ENV:"production",NEXT_PUBLIC_API_BASE_URL:"/api/v1",NEXT_PUBLIC_CACHE_TTL_MS:"0"}};});
 const errors=[],unexpected=[],writes=[];let enabled=false,posted=false,approved=false,invalidSupplier=false;
 page.on("pageerror",e=>{errors.push(e.message);console.error("ACCOUNTING_BROWSER_JS_ERROR",e.message);});
 const workspace=()=>({transferId:"synthetic-transfer",actorId:posted?"checker":"maker",commandsEnabled:enabled,sources:[{...source,activeJournalId:approved?journal.id:null}],periods:[{id:"period",from:"2026-11-01",to:"2026-11-30",quarantineAccount:"QUAR"}],journals:posted?[{...journal,decision:approved?review:null}]:[],externalPostingCreated:false,fundsMoved:false});
 await page.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==root.origin)return route.abort();
  const respond=(data,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify({ok:true,data})});
  if(u.pathname==="/__accounting-harness"&&req.method()==="GET")return route.fulfill({contentType:"text/html",body:"<!doctype html><html><head></head><body><div id=harness></div></body></html>"});
  if(u.pathname.startsWith("/_next/static/")&&req.method()==="GET")return route.continue();
  if(u.pathname==="/api/v1/inventory/transfer-requisitions/synthetic-transfer/custody-journal"){
   if(req.method()==="GET")return respond(workspace());
   if(req.method()==="POST"){
    const body=req.postDataJSON();assert.ok(req.headers()["idempotency-key"]);writes.push(body);
    if(body.action==="submit"){assert.equal(enabled,true);posted=true;}
    else if(body.action==="decide"){assert.equal(posted,true);approved=true;}
    else throw Error("Unexpected synthetic command");
    return respond(workspace());
   }
  }
  if(u.pathname==="/api/v1/inventory/transfer-requisitions/accounting-report"&&req.method()==="GET"){
   const scope={from:u.searchParams.get("from"),to:u.searchParams.get("to")};
   for(const k of ["sourceId","destinationId"]){if(u.searchParams.has(k))scope[k]=u.searchParams.get(k);}
   const item={journalId:journal.id,transferId:"synthetic-transfer",periodId:"period",sourceId:"source",destinationId:"destination",kind:"custody",reversalOfId:null,postingOn:date,approvedAt:instant,reference:journal.reference,totalMinor:"1250",lines};
   return respond({scope,currency:"GHS",items:[item],debitMinor:"1250",creditMinor:"1250",zeroValueCount:0,externalPostingCreated:false});
  }
  if(u.pathname==="/api/v1/admin/purchases/documents"&&req.method()==="GET"){
   const rows=[{...invoice,invoiceId:"unposted",invoiceReference:"INV-UNPOSTED",ledgerState:"unposted",postedBalanceMinor:invalidSupplier?10000:null,pendingPostingCount:1,overduePosted:false},{...invoice,invoiceId:"open",invoiceReference:"INV-OPEN",ledgerState:"open",postedBalanceMinor:6000,pendingPostingCount:0,overduePosted:true},{...invoice,invoiceId:"settled",invoiceReference:"INV-SETTLED",ledgerState:"settled",postedBalanceMinor:0,pendingPostingCount:0,overduePosted:false},{...invoice,invoiceId:"reversed",invoiceReference:"INV-REVERSED",ledgerState:"reversed",postedBalanceMinor:null,pendingPostingCount:0,overduePosted:false}];
   return respond({locationId:"source",locationName:"Synthetic branch",q:u.searchParams.get("q")||"",page:Number(u.searchParams.get("page")||1),pageSize:25,observedOn:date,hasNext:false,limitReached:false,rows});
  }
  if(u.pathname.startsWith("/api/")||req.method()!=="GET")unexpected.push([req.method(),u.pathname]);
  return route.abort();
 });
 async function mount(screen){
  await page.goto(new URL("/__accounting-harness?screen="+screen,root).href);
  const css=readdirSync(".next/static/chunks").filter(p=>p.endsWith(".css"));assert.ok(css.length);
  for(const filename of css)await page.addStyleTag({url:new URL("/_next/static/chunks/"+filename,root).href});
  await page.addScriptTag({path:resolve(process.argv[3])});
 }
 await mount("custody");
 await page.getByRole("button",{name:"Load custody accounting",exact:true}).click();
 await page.getByText("Custody accounting commands are disabled. Read-only evidence.",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Record custody accounting evidence",exact:true}).count(),0);
 assert.equal(writes.length,0);
 enabled=true;
 await page.getByRole("button",{name:"Refresh custody accounting",exact:true}).click();
 await page.getByRole("button",{name:"Record custody accounting evidence",exact:true}).waitFor();
 await page.getByLabel("Source or journal",{exact:true}).selectOption("decision");
 await page.getByLabel("Evidence reference",{exact:true}).fill(journal.reference);
 await page.getByLabel("Accounting evidence",{exact:true}).fill(journal.note);
 await page.getByRole("checkbox").check();
 await page.getByRole("button",{name:"Record custody accounting evidence",exact:true}).click();
 await page.getByText(/Awaiting independent review/).waitFor();
 assert.deepEqual(writes[0],{action:"submit",custodyDecisionId:"decision",periodId:"period",reference:journal.reference,note:journal.note,confirmed:true});
 await page.getByLabel("Action",{exact:true}).selectOption("decide");
 await page.getByLabel("Source or journal",{exact:true}).selectOption(journal.id);
 await page.getByLabel("Evidence reference",{exact:true}).fill(review.reference);
 await page.getByLabel("Accounting evidence",{exact:true}).fill(review.note);
 await page.getByRole("checkbox").check();
 await page.getByRole("button",{name:"Record custody accounting evidence",exact:true}).click();
 await page.getByText("Recognized",{exact:true}).waitFor();
 assert.deepEqual(writes[1],{action:"decide",journalId:journal.id,outcome:"approved",reference:review.reference,note:review.note,confirmed:true});
 await mount("report");
 await page.locator("summary").click();
 await page.locator('input[type="date"]').nth(0).fill(date);
 await page.locator('input[type="date"]').nth(1).fill(date);
 await page.getByRole("button",{name:"Load report",exact:true}).click();
 await page.getByText("Custody recognition",{exact:true}).waitFor();
 const downloaded=page.waitForEvent("download");
 await page.getByRole("button",{name:"Export exact journal CSV",exact:true}).click();
 const download=await downloaded;assert.ok(download.suggestedFilename().endsWith(".csv"));
 const csv=readFileSync(await download.path(),"utf8");
 assert.match(csv,/"custody-journal","2026-11-25","INV-D","1250","0",""/);
 assert.match(csv,/"custody-journal","2026-11-25","QUAR","0","1250",""/);
 await mount("supplier");
 await page.getByText("Open posted liability",{exact:true}).waitFor();
 await page.getByText("Posted balance overdue",{exact:true}).waitFor();
 await page.getByText("Not posted",{exact:true}).waitFor();
 await page.getByText("Internally settled",{exact:true}).waitFor();
 await page.getByText("Invoice reversed",{exact:true}).waitFor();
 await page.getByText("1 pending review",{exact:true}).waitFor();
 const unposted=page.getByRole("row").filter({hasText:"INV-UNPOSTED"});
 assert.equal(await unposted.getByText("—",{exact:true}).count(),1);
 for(const width of [390,768,1280]){
  await page.setViewportSize({width,height:900});
  const table=page.locator("table").locator("..");
  const b=await table.boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=width+1,"Financial register scroll wrapper stays in viewport");
 }
 invalidSupplier=true;
 await page.getByRole("button",{name:"Refresh",exact:true}).click();
 await page.getByText("Supplier document register could not be verified.",{exact:true}).waitFor();
 assert.equal(await page.getByText("INV-UNPOSTED",{exact:true}).count(),0);
 assert.equal(writes.length,2);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log("ACCOUNTING_BROWSER_PASS default-off gate, independent synthetic command/review, exact CSV, supplier states, fail-closed projection, responsive overflow");
}finally{await browser.close();}
