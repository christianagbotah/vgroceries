/** Browser regression of actual purchase-order production component; intercepted synthetic API only. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {readdirSync} from "node:fs";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||"playwright-core");
const root=new URL(process.argv[2]||"http://127.0.0.1:3000");
assert.ok(["127.0.0.1","localhost"].includes(root.hostname));
assert.ok(process.argv[3]);
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:"reduce"});
 page.setDefaultTimeout(15000);
 await page.addInitScript(()=>{globalThis.process={env:{NODE_ENV:"production",NEXT_PUBLIC_API_BASE_URL:"/api/v1",NEXT_PUBLIC_CACHE_TTL_MS:"0"}};});
 const errors=[],queries=[],writes=[],unexpected=[];
 page.on("pageerror",err=>{errors.push(err.message);console.error("PURCHASE_BROWSER_JS_ERROR",err.message);});
 const suppliers=[{id:"00000000-0000-4000-8000-000000000001",code:"SUP-001",name:"Fresh Farm Supplier"}];
 const variants=[{id:"synthetic-rice",sku:"RICE-01",name:"1 kg",productName:"Rice",unit:"kg"},{id:"synthetic-water",sku:"WATER-01",name:"750 ml",productName:"Bottled water",unit:"piece"},{id:"synthetic-oil",sku:"OIL-01",name:"1 litre",productName:"Cooking oil",unit:"litre"}];
 await page.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==root.origin)return route.abort();
  if(u.pathname==="/__purchase-harness"&&req.method()==="GET")return route.fulfill({contentType:"text/html",body:"<!doctype html><html><head></head><body><div id=harness></div></body></html>"});
  if(u.pathname.startsWith("/_next/static/")&&req.method()==="GET")return route.continue();
  const respond=(data,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify({ok:true,data})});
  if(u.pathname==="/api/v1/admin/purchases"&&req.method()==="GET")return respond({locationId:"loc_accra",locationName:"Accra",status:u.searchParams.get("status")||"all",q:u.searchParams.get("q")||"",page:Number(u.searchParams.get("page")||1),pageSize:25,hasNext:false,limitReached:false,rows:[]});
  if(u.pathname==="/api/v1/admin/purchases/options"&&req.method()==="GET"){
   const supplierQ=u.searchParams.get("supplierQ")||"",variantQ=u.searchParams.get("variantQ")||"";
   queries.push({supplierQ,variantQ});
   const match=(value,q)=>value.toLowerCase().includes(q.toLowerCase());
   return respond({locationId:"loc_accra",locationName:"Accra",suppliers:suppliers.filter(v=>match(v.code+" "+v.name,supplierQ)),variants:variants.filter(v=>match(v.sku+" "+v.productName,variantQ)),moreSuppliers:false,moreVariants:false});
  }
  if(u.pathname==="/api/v1/admin/purchases"&&req.method()==="POST"){
   const body=req.postDataJSON();writes.push(body);
   assert.ok(req.headers()["idempotency-key"]);
   return respond({id:"00000000-0000-4000-8000-000000000002",reference:"PO-SYNTHETIC",version:1,status:"draft"},201);
  }
  if(u.pathname.startsWith("/api/")||req.method()!=="GET")unexpected.push([req.method(),u.pathname]);
  return route.abort();
 });
 await page.goto(new URL("/__purchase-harness",root).href);
 const css=readdirSync(".next/static/chunks").filter(p=>p.endsWith(".css"));assert.ok(css.length);
 for(const filename of css)await page.addStyleTag({url:new URL("/_next/static/chunks/"+filename,root).href});
 await page.addScriptTag({path:resolve(process.argv[3])});
 const newOrder=page.getByRole("button",{name:"New purchase order",exact:true});
 await newOrder.waitFor();await newOrder.click();
 await page.getByRole("heading",{name:"New purchase order",exact:true}).waitFor();
 assert.equal(await page.getByText("Find supplier",{exact:true}).count(),0);
 await page.locator("#po-supplier").click();
 const supplierSearch=page.getByRole("combobox",{name:"Search Supplier"});
 await supplierSearch.fill("Fresh Farm");await page.getByRole("option",{name:"SUP-001 · Fresh Farm Supplier"}).click();
 assert.ok(queries.some(q=>q.supplierQ==="Fresh Farm"&&!q.variantQ));
 await page.locator("#po-variant-0").click();
 await page.getByRole("combobox",{name:"Search Product variant 1"}).fill("RICE-01");
 await page.getByRole("option",{name:/RICE-01/}).click();
 await page.locator("#po-qty-0").fill("2.5");await page.locator("#po-cost-0").fill("10.00");
 await page.getByRole("button",{name:"Add line",exact:true}).click();
 await page.locator("#po-variant-1").click();
 await page.getByRole("combobox",{name:"Search Product variant 2"}).fill("WATER-01");
 await page.getByRole("option",{name:/WATER-01/}).click();
 await page.locator("#po-qty-1").fill("2");await page.locator("#po-cost-1").fill("3.00");
 assert.ok(queries.some(q=>q.variantQ==="RICE-01"&&!q.supplierQ));
 assert.ok(queries.some(q=>q.variantQ==="WATER-01"&&!q.supplierQ));
 assert.ok((await page.locator("#po-variant-0").innerText()).includes("RICE-01"));
 const remove=page.getByRole("button",{name:"Remove line 2"}),qty=page.locator("#po-qty-1"),cost=page.locator("#po-cost-1");
 const bounds=await Promise.all([remove.boundingBox(),qty.boundingBox(),cost.boundingBox()]);assert.ok(bounds.every(Boolean));
 assert.ok(Math.abs(bounds[0].y-bounds[1].y)<=2&&Math.abs(bounds[0].y-bounds[2].y)<=2,"Remove icon aligned with inputs");
 await page.getByText("₵31.00",{exact:true}).waitFor();
 // Full field, including its left edge, opens the custom calendar.
 await page.locator("#po-expected").click({position:{x:8,y:12}});
 const calendar=page.locator('[data-slot="calendar"]');await calendar.waitFor();
 const chosen=calendar.locator('button[data-day]:not([disabled])').filter({hasText:/^15$/}).first();
 await chosen.click();
 const display=(await page.locator("#po-expected").innerText()).trim();
 assert.match(display,/^15-\d{2}-\d{4}$/);
 await calendar.waitFor({state:"hidden"});
 for(const width of [390,768,1280]){
  await page.setViewportSize({width,height:900});
  const modal=page.locator('[data-slot="dialog-content"]').first();
  const b=await modal.boundingBox();assert.ok(b&&b.x>=-1&&b.x+b.width<=width+1,"Purchase dialog stays within viewport");
  assert.ok(await page.locator("#po-variant-0").isVisible());
 }
 await page.getByRole("button",{name:"Remove line 1"}).click();
 assert.ok((await page.locator("#po-variant-0").innerText()).includes("WATER-01"),"Row identity and chosen label survive removal");
 assert.equal(await page.locator("#po-qty-0").inputValue(),"2");
 await page.getByRole("button",{name:"Save purchase order",exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('[data-slot="dialog-content"]'));
 assert.equal(writes.length,1);
 assert.deepEqual(writes[0].lines,[{variantId:"synthetic-water",quantity:"2",unitCostMinor:300}]);
 assert.equal(writes[0].supplierId,suppliers[0].id);
 assert.equal(writes[0].expectedOn,display.split("-").reverse().join("-"));
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log("PURCHASE_FORM_BROWSER_PASS remote independent searches, aligned controls, whole-field calendar, Ghana format, mobile geometry and unchanged ISO payload");
}finally{await browser.close();}
