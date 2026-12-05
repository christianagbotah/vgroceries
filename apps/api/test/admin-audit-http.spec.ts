import {after,before,test} from "node:test";
import assert from "node:assert/strict";
import type {INestApplication} from "@nestjs/common";
import {createApplication} from "../src/bootstrap";
import {readConfig} from "../src/config";
import {Database} from "../src/database/database";
import {hashPassword} from "../src/identity/crypto";
let app:INestApplication,db:Database,base:string,admin:Record<string,string>,customer:Record<string,string>;
const origin="http://localhost:3000",password="Synthetic audit acceptance password 2026!";
async function request(path:string,headers:Record<string,string>={}){
 const r=await fetch(base+"/api/v1"+path,{headers});return {status:r.status,cache:r.headers.get("cache-control"),body:await r.json() as any};
}
before(async()=>{
 assert.equal(new URL(process.env.DATABASE_URL!).pathname,"/variety_foundation_test");
 app=await createApplication(readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:origin,API_STOCK_LOCATION_ID:"loc_accra",API_INSECURE_COOKIES:"true",STOCK_ADJUSTMENTS_ENABLED:"true",SUPPLIER_HANDOVER_ENABLED:"true",SUPPLIER_PAYABLE_POSTING_ENABLED:"true"}));
 await app.listen(0,"127.0.0.1");base=await app.getUrl();db=app.get(Database);
 const passwordHash=await hashPassword(password);
 for(const [id,role] of [["audit-test-admin","admin"],["audit-test-customer","customer"]] as const)
  await db.user.upsert({where:{id},create:{id,email:id+"@example.test",name:id,role,passwordHash,active:true},update:{passwordHash,active:true,role}});
 async function login(id:string){const r=await fetch(base+"/api/v1/auth/sessions",{method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify({email:id+"@example.test",password,client:"native"})});assert.equal(r.status,201);return {authorization:"Bearer "+(await r.json()).data.accessToken};}
 admin=await login("audit-test-admin");customer=await login("audit-test-customer");
 await db.auditEvent.createMany({data:Array.from({length:51},(_,i)=>({id:"audit-synthetic-"+String(i).padStart(2,"0"),actorId:"audit-test-admin",entityId:"audit-test-entity",requestId:"audit-synthetic-request",action:"synthetic.audit.acceptance",details:{secret:"SYNTHETIC-PRIVATE-DATA",phone:"synthetic-phone"},createdAt:new Date("2026-01-01T00:00:00.000Z")}))});
});
after(async()=>{await app?.close()});
test("audit history requires administrator authority, bounded pages and minimal projection",async()=>{
 const path="/admin/audit?q=synthetic.audit.acceptance";
 assert.equal((await request(path)).status,401);
 assert.equal((await request(path,customer)).status,403);
 assert.equal((await request(path+"&page=0",admin)).status,400);
 assert.equal((await request(path+"&page=1001",admin)).status,400);
 assert.equal((await request(path+"&unexpected=true",admin)).status,400);
 const first=await request(path,admin);assert.equal(first.status,200,JSON.stringify(first.body));
 assert.ok(first.cache?.includes("no-store"));
 assert.equal(first.body.data.rows.length,50);assert.equal(first.body.data.hasNext,true);
 assert.deepEqual(Object.keys(first.body.data.rows[0]).sort(),["action","actorId","atLabel","entityId","id"]);
 assert.equal(JSON.stringify(first.body).includes("SYNTHETIC-PRIVATE-DATA"),false);
 const second=await request(path+"&page=2",admin);assert.equal(second.body.data.rows.length,1);assert.equal(second.body.data.hasNext,false);
 assert.equal(new Set([...first.body.data.rows,...second.body.data.rows].map(r=>r.id)).size,51);
 const missing=await request("/admin/audit?q=synthetic-no-such-audit",admin);assert.deepEqual(missing.body.data.rows,[]);
});

test("operational reports require admin authority, bounded UTC dates and a real order cohort",async()=>{
 const route="/admin/reports",q="?from=2001-04-05&to=2001-04-05";
 assert.equal((await request(route+q)).status,401);
 assert.equal((await request(route+q,customer)).status,403);
 for(const query of ["","?from=2001-02-30&to=2001-03-01","?from=2001-04-06&to=2001-04-05","?from=2001-01-01&to=2002-01-01",q+"&currency=USD"])
   assert.equal((await request(route+query,admin)).status,400);
 for(const [suffix,paymentStatus,fulfilmentStatus,createdAt,totalMinor] of [
 ["paid","succeeded","confirmed","2001-04-05T12:00:00Z",1250],
 ["unpaid","pending","awaiting_confirmation","2001-04-05T23:59:59Z",500],
 ["cancelled","succeeded","cancelled","2001-04-05T10:00:00Z",2000],
 ["outside","succeeded","confirmed","2001-04-06T00:00:00Z",3000],
 ] as const)await db.order.create({data:{id:"report-order-"+suffix,reference:"SYNTHETIC-REPORT-"+suffix,customerUserId:"audit-test-customer",customerName:"Synthetic report customer",customerPhone:"0000000000",fulfilment:"delivery",paymentMethod:"mobile_money",paymentStatus,fulfilmentStatus,deliveryStatus:"unassigned",subtotalMinor:totalMinor,totalMinor,verificationKeyVersion:1,verificationCodeHash:"a".repeat(64),createdAt:new Date(createdAt)}});
 const result=await request(route+q,admin);assert.equal(result.status,200,JSON.stringify(result.body));
 assert.deepEqual(result.body.data.salesByDay,[{date:"2001-04-05",onlineMinor:1250,posMinor:0,orders:2}]);
 assert.equal(result.body.data.reportScope.currency,"GHS");
 assert.equal(result.body.data.reportScope.country,"GH");
 assert.equal(JSON.stringify(result.body).includes("Synthetic report customer"),false);
});

test("supplier master persists, normalizes codes, rejects other roles and stale writes, and protects contact metadata",async()=>{
 const route="/admin/suppliers",input={code:" synthetic-supplier ",name:"Synthetic supplier",phone:"0000000000",email:"supplier@example.test",notes:"Synthetic private note",isActive:true};
 async function save(path:string,body:unknown,key:string,headers:Record<string,string>){
   const r=await fetch(base+"/api/v1"+path,{method:"POST",headers:{...headers,"content-type":"application/json","idempotency-key":key},body:JSON.stringify(body)});
   return {status:r.status,body:await r.json() as any};
 }
 assert.equal((await request(route)).status,401);
 assert.equal((await request(route,customer)).status,403);
 assert.equal((await save(route,input,"supplier-unauthorized",customer)).status,403);
 assert.equal((await save(route,{...input,actorId:"spoof"},"supplier-extra-fields",admin)).status,400);
 const created=await save(route,input,"supplier-create-001",admin);assert.equal(created.status,201,JSON.stringify(created.body));
 const {id,version}=created.body.data;assert.equal(version,1);
 const replay=await save(route,input,"supplier-create-001",admin);assert.deepEqual(replay.body.data,created.body.data);
 assert.equal((await save(route,{...input,name:"Different supplier"},"supplier-create-001",admin)).status,409);
 assert.equal((await save(route,input,"supplier-create-002",admin)).status,409);
 const list=await request(route+"?q=SYNTHETIC-SUPPLIER&status=active",admin);
 assert.equal(list.status,200,JSON.stringify(list.body));assert.equal(list.body.data.rows.length,1);assert.equal(list.body.data.rows[0].code,"SYNTHETIC-SUPPLIER");
 const {code:unused,...fields}=input;assert.ok(unused);
 const update={...fields,version:1,isActive:false};
 const responses=await Promise.all([save(route+"/"+id+"/update",update,"supplier-update-001",admin),save(route+"/"+id+"/update",update,"supplier-update-002",admin)]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
 const archived=await request(route+"?q=SYNTHETIC-SUPPLIER&status=inactive",admin);
 assert.equal(archived.body.data.rows[0].version,2);assert.equal(archived.body.data.rows[0].isActive,false);
 assert.equal((await request(route+"?q=SYNTHETIC-SUPPLIER&status=active",admin)).body.data.rows.length,0);
 const audit=await db.auditEvent.findMany({where:{entityId:id}});assert.equal(audit.length,2);
 assert.ok(!JSON.stringify(audit).includes(input.email)&&!JSON.stringify(audit).includes(input.notes));
 assert.equal((await request(route+"?page=1001",admin)).status,400);
 assert.equal((await request(route+"?unexpected=1",admin)).status,400);
});

test("purchase drafts use exact cedi costs, idempotency, location authority and independent approval without stock movement",async()=>{
 const route="/admin/purchases";
 const supplier=await db.procurementSupplier.create({data:{code:"PO-SYNTHETIC",name:"Synthetic PO supplier",phone:"0000000000",isActive:true}});
 await db.location.upsert({where:{id:"loc_accra"},create:{id:"loc_accra",name:"Accra",active:true},update:{active:true}});
 await db.category.create({data:{id:"po-test-category",slug:"synthetic-po",name:"Synthetic PO category"}});
 await db.product.create({data:{id:"po-test-product",slug:"synthetic-po-product",name:"Synthetic PO product",categoryId:"po-test-category",published:false,tags:[],variants:{create:[{id:"po-test-weight",sku:"PO-WEIGHT",name:"Weighted",unit:"kg",priceMinor:100},{id:"po-test-piece",sku:"PO-PIECE",name:"Piece",unit:"piece",priceMinor:100}]}}});
 const passwordHash=await hashPassword(password);
 for(const id of ["po-test-maker","po-test-unassigned","po-test-other"])
   await db.user.create({data:{id,email:id+"@example.test",name:id,passwordHash,role:"inventory_manager",active:true}});
 for(const id of ["po-test-maker","po-test-other"])await db.userLocation.create({data:{userId:id,locationId:"loc_accra"}});
 async function login(id:string){const r=await fetch(base+"/api/v1/auth/sessions",{method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify({email:id+"@example.test",password,client:"native"})});assert.equal(r.status,201);return {authorization:"Bearer "+(await r.json()).data.accessToken};}
 const maker=await login("po-test-maker"),unassigned=await login("po-test-unassigned"),other=await login("po-test-other");
 const input={supplierId:supplier.id,expectedOn:null,note:"Synthetic purchase draft",lines:[{variantId:"po-test-weight",quantity:"1.005",unitCostMinor:100},{variantId:"po-test-piece",quantity:"2",unitCostMinor:199}]};
 async function save(path:string,body:unknown,key:string,headers:Record<string,string>){
   const r=await fetch(base+"/api/v1"+path,{method:"POST",headers:{...headers,"content-type":"application/json","idempotency-key":key},body:JSON.stringify(body)});return {status:r.status,body:await r.json() as any};
 }
 assert.equal((await request(route)).status,401);
 assert.equal((await request(route,customer)).status,403);
 assert.equal((await request(route,unassigned)).status,403);
 assert.equal((await request(route+"?locationId=loc_inactive",maker)).status,400);
 const options=await request(route+"/options?supplierQ=PO-SYNTHETIC&variantQ=PO-",maker);
 assert.equal(options.status,200,JSON.stringify(options.body));
 assert.deepEqual(options.body.data.suppliers,[{id:supplier.id,code:supplier.code,name:supplier.name}]);
 assert.equal(options.body.data.variants.length,2);
 // Use the variant created by this test, not a fixture from a different suite.
 // Include the foreign lot in the initial baseline for later exact stock comparisons.
 await db.location.create({data:{id:"loc_stocktake_foreign",name:"Foreign stocktake branch",active:true}});
 await db.stockPosition.create({data:{id:"pos_stocktake_foreign",variantId:"po-test-weight",locationId:"loc_stocktake_foreign",lots:{create:{id:"lot_stocktake_foreign",lotNumber:"FOREIGN-COUNT-LOT",quantity:"3"}}}});
 const snapshot=async()=>({stock:await db.stockLot.count(),movements:await db.stockMovement.count(),receipts:await db.stockReceipt.count(),orders:await db.order.count()});
 const before=await snapshot();
 assert.equal((await save(route,{...input,lines:[{variantId:"po-test-piece",quantity:"1.5",unitCostMinor:100}]},"po-fractional-piece",maker)).status,400);
 assert.equal((await save(route,{...input,lines:[input.lines[0],input.lines[0]]},"po-duplicate-variant",maker)).status,400);
 const created=await save(route,input,"po-create-unique-001",maker);assert.equal(created.status,201,JSON.stringify(created.body));const id=created.body.data.id;
 assert.deepEqual((await save(route,input,"po-create-unique-001",maker)).body.data,created.body.data);
 assert.equal((await save(route,{...input,note:"changed"},"po-create-unique-001",maker)).status,409);
 const read=await request(route+"?q="+encodeURIComponent(created.body.data.reference),maker);
 assert.equal(read.status,200);assert.equal(read.body.data.rows[0].totalMinor,499);assert.equal(read.body.data.rows[0].currency,"GHS");
 const update={...input,version:1,note:"Updated draft"};
 assert.equal((await save(route+"/"+id+"/update",update,"po-other-edit",other)).status,403);
 assert.equal((await save(route+"/"+id+"/update",update,"po-maker-edit",maker)).status,201);
 assert.equal((await save(route+"/"+id+"/update",update,"po-stale-edit",maker)).status,409);
 const actions=route+"/"+id+"/actions";
 assert.equal((await save(actions,{version:2,action:"submit",note:"Review requested"},"po-maker-submit",maker)).status,201);
 assert.equal((await save(actions,{version:3,action:"approve",note:"Approve"},"po-maker-self-approve",maker)).status,403);
 assert.equal((await save(actions,{version:3,action:"approve",note:"Approve"},"po-other-manager-approve",other)).status,403);
 assert.equal((await save(route+"/"+id+"/update",{...update,version:3},"po-after-submit-edit",maker)).status,409);
 const approval={version:3,action:"approve",note:"Independent approval"};
 const results=await Promise.all([save(actions,approval,"po-approve-one",admin),save(actions,approval,"po-approve-two",admin)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
 const approved=await request(route+"?q="+encodeURIComponent(created.body.data.reference)+"&status=approved",admin);
 assert.equal(approved.body.data.rows[0].status,"approved");assert.equal(approved.body.data.rows[0].version,4);assert.equal(approved.body.data.rows[0].totalMinor,499);
 assert.equal(approved.body.data.rows[0].submissionNote,"Review requested");assert.equal(approved.body.data.rows[0].canEdit,false);assert.equal(approved.body.data.rows[0].canDecide,false);
 assert.equal((await db.auditEvent.findMany({where:{entityId:id}})).length,4);
 assert.deepEqual(await snapshot(),before,"Approval cannot create stock, receipts, sales or stock movements");
 assert.equal(approved.body.data.rows[0].transmission,null);
 assert.equal(approved.body.data.rows[0].canRecordSent,true);
 const sentAt=new Date().toISOString();
 const transmission={version:4,action:"record_sent",note:"Synthetic dispatch evidence",channel:"email",reference:"TEST-EXTERNAL-REF",sentAt,confirmedSent:true};
 assert.equal((await save(actions,transmission,"po-sent-maker",maker)).status,403);
 assert.equal((await save(actions,{...transmission,confirmedSent:false},"po-sent-unconfirmed",admin)).status,400);
 assert.equal((await save(actions,{...transmission,sentAt:"2099-01-01T00:00:00.000Z"},"po-sent-future",admin)).status,400);
 assert.equal((await save(actions,{...transmission,sentAt:"2000-01-01T00:00:00.000Z"},"po-sent-before-approval",admin)).status,400);
 const recorded=await save(actions,transmission,"po-sent-001",admin);
 assert.equal(recorded.status,201,JSON.stringify(recorded.body));assert.equal(recorded.body.data.version,5);
 assert.deepEqual((await save(actions,transmission,"po-sent-001",admin)).body.data,recorded.body.data);
 assert.equal((await save(actions,{...transmission,version:5},"po-sent-duplicate",admin)).status,409);
 const final=await request(route+"?q="+encodeURIComponent(created.body.data.reference),admin);
 assert.equal(final.body.data.rows[0].transmission.reference,"TEST-EXTERNAL-REF");
 assert.equal(final.body.data.rows[0].canRecordSent,false);
 assert.equal(await db.procurementPurchaseTransmission.count({where:{orderId:id}}),1);
 assert.equal((await db.auditEvent.findMany({where:{entityId:id}})).length,5);
 assert.deepEqual(await snapshot(),before,"Transmission evidence cannot mutate stock or sales");
 const receive="/inventory/receive-purchase",today=new Date().toISOString().slice(0,10);
 const first={orderId:id,version:5,deliveryReference:"TEST-DELIVERY-ONE",note:"Physical inspection complete",inspected:true,lines:[{variantId:"po-test-weight",quantity:"0.505",lotNumber:"TEST-LOT-A",expiryDate:today,quarantine:false}]};
 assert.equal((await save(receive,first,"receive-po-customer",customer)).status,403);
 assert.equal((await save(receive,first,"receive-po-other-location",unassigned)).status,403);
 assert.equal((await save(receive,{...first,inspected:false},"receive-po-not-inspected",maker)).status,400);
 assert.equal((await save(receive,{...first,lines:[{...first.lines[0],quantity:"1.006"}]},"receive-po-excess",maker)).status,409);
 assert.deepEqual(await snapshot(),before);
 const receipt=await save(receive,first,"receive-po-first",maker);assert.equal(receipt.status,201,JSON.stringify(receipt.body));
 assert.equal(receipt.body.data.receivingStatus,"partial");assert.equal(receipt.body.data.quarantinedLots,1);
 assert.deepEqual((await save(receive,first,"receive-po-first",maker)).body.data,receipt.body.data);
 assert.equal((await save(receive,{...first,note:"Changed"},"receive-po-first",maker)).status,409);
 assert.equal((await save(receive,{...first,version:6},"receive-po-duplicate-reference",maker)).status,409);
 const lot=await db.stockLot.findFirstOrThrow({where:{receiptId:receipt.body.data.receiptId}});
 assert.equal(lot.quantity.toString(),"0.505");assert.equal(lot.unitCostMinor,100);assert.equal(lot.quarantined,true);
 const partial=await request(route+"?q="+encodeURIComponent(created.body.data.reference),maker);
 assert.equal(partial.body.data.rows[0].receivingStatus,"partial");
 const weight=partial.body.data.rows[0].lines.find((l:{variantId:string})=>l.variantId==="po-test-weight");
 assert.equal(weight.receivedQuantity,"0.505");assert.equal(weight.remainingQuantity,"0.5");
 const finalReceipt={...first,version:6,deliveryReference:"TEST-DELIVERY-TWO",lines:[{...first.lines[0],quantity:"0.5",lotNumber:"TEST-LOT-B",expiryDate:null},{variantId:"po-test-piece",quantity:"2",lotNumber:"TEST-LOT-C",expiryDate:null,quarantine:false}]};
 const races=await Promise.all([save(receive,finalReceipt,"receive-po-final-one",maker),save(receive,{...finalReceipt,deliveryReference:"TEST-DELIVERY-THREE"},"receive-po-final-two",maker)]);
 assert.deepEqual(races.map(r=>r.status).sort(),[201,409]);
 const finished=await request(route+"?q="+encodeURIComponent(created.body.data.reference),admin);
 assert.equal(finished.body.data.rows[0].receivingStatus,"complete");assert.equal(finished.body.data.rows[0].canReceive,false);
 assert.ok(finished.body.data.rows[0].lines.every((l:{remainingQuantity:string})=>l.remainingQuantity==="0"));
 assert.equal(await db.procurementMatchedReceipt.count({where:{orderId:id}}),2);
 assert.equal(await db.procurementMatchedReceiptLine.count({where:{purchaseLine:{orderId:id}}}),3);
 const after=await snapshot();assert.equal(after.stock,before.stock+3);assert.equal(after.receipts,before.receipts+2);assert.equal(after.movements,before.movements+3);assert.equal(after.orders,before.orders);
 const history=route+"/receipts";
 assert.equal((await request(history)).status,401);
 assert.equal((await request(history,customer)).status,403);
 assert.equal((await request(history,unassigned)).status,403);
 assert.equal((await request(history+"?page=0",maker)).status,400);
 assert.equal((await request(history+"?locationId=loc_inactive",maker)).status,400);
 assert.equal((await request(history+"?orderId=00000000-0000-4000-8000-000000000000",maker)).status,404);
 const records=await request(history+"?orderId="+id,maker);assert.equal(records.status,200,JSON.stringify(records.body));
 assert.equal(records.body.data.rows.length,2);
 assert.equal(records.body.data.orderId,id);
 const original=records.body.data.rows.find((r:{deliveryReference:string})=>r.deliveryReference==="TEST-DELIVERY-ONE");
 assert.equal(original.stockReceiptId,receipt.body.data.receiptId);
 assert.equal(original.lines[0].stockLotId,lot.id);
 assert.equal(original.lines[0].quantity,"0.505");
 assert.equal(original.lines[0].quarantinedAtReceipt,true);
 assert.equal(original.lines[0].unitCostMinor,100);
 assert.equal(original.lines[0].currentLot.quantity,"0.505");
 assert.equal(original.lines[0].currentLot.activeReservedQuantity,"0");
 assert.equal(original.lines[0].currentLot.quarantined,true);
 assert.ok(Number.isFinite(Date.parse(records.body.data.observedAt)));
 const liveClaim=await db.reservation.create({data:{positionId:lot.positionId,lotId:lot.id,claimType:"order",claimId:"receipt-review-synthetic",claimLineId:"receipt-review-line",quantity:"0.1",expiresAt:new Date(Date.now()+600000)}});
 const claimed=await request(history+"?q=TEST-LOT-A",maker);
 assert.equal(claimed.body.data.rows[0].lines[0].currentLot.activeReservedQuantity,"0.1");
 await db.reservation.update({where:{id:liveClaim.id},data:{expiresAt:new Date(Date.now()-1000)}});
 const expiredClaim=await request(history+"?q=TEST-LOT-A",maker);
 assert.equal(expiredClaim.body.data.rows[0].lines[0].currentLot.activeReservedQuantity,"0");
 // Remove only this disposable fixture so the existing exact stock snapshot stays comparable.
 await db.reservation.delete({where:{id:liveClaim.id}});

 assert.equal(original.orderReference,created.body.data.reference);
 assert.equal((await request(history+"?q=TEST-LOT-A",maker)).body.data.rows.length,1);
 assert.equal((await request(history+"?orderId="+id+"&page=2",maker)).body.data.rows.length,0);
 assert.deepEqual(await snapshot(),after,"Reading immutable receipt history must not change stock");
 const invoicePath=history+"/"+original.id+"/invoice",invoiceDate=new Date().toISOString().slice(0,10);
 const invoiceInput={reference:"INVOICE-SYNTHETIC-001",issuedOn:invoiceDate,dueOn:invoiceDate,amountMinor:51,note:"Verified synthetic supplier invoice",confirmedSupplierInvoice:true};
 assert.equal(original.matchedInvoiceMinor,51);
 assert.equal(original.canRecordInvoice,false);
 assert.equal((await save(invoicePath,invoiceInput,"invoice-not-admin",maker)).status,403);
 assert.equal((await save(invoicePath,{...invoiceInput,amountMinor:52},"invoice-mismatch",admin)).status,409);
 assert.equal((await save(invoicePath,{...invoiceInput,issuedOn:"2099-01-01"},"invoice-future",admin)).status,400);
 assert.equal((await save(invoicePath,{...invoiceInput,confirmedSupplierInvoice:false},"invoice-not-confirmed",admin)).status,400);
 const invoice=await save(invoicePath,invoiceInput,"invoice-matched",admin);assert.equal(invoice.status,201,JSON.stringify(invoice.body));
 assert.deepEqual((await save(invoicePath,invoiceInput,"invoice-matched",admin)).body.data,invoice.body.data);
 assert.equal((await save(invoicePath,{...invoiceInput,reference:"INVOICE-SYNTHETIC-002"},"invoice-duplicate-receipt",admin)).status,409);
 const invoiceView=await request(history+"?orderId="+id,admin);
 const invoiceRow=invoiceView.body.data.rows.find((r:{id:string})=>r.id===original.id);
 assert.equal(invoiceRow.invoiceEvidence.amountMinor,51);assert.equal(invoiceRow.canRecordInvoice,false);
 assert.deepEqual(await snapshot(),after,"Supplier invoice evidence must not change stock");

 const returns=route+"/returns",returnInput={receiptLineId:original.lines[0].id,quantity:"0.1",reason:"expired",note:"Synthetic physical inspection",confirmedPhysicalInspection:true};
 assert.equal((await request(returns)).status,401);
 assert.equal((await request(returns,customer)).status,403);
 assert.equal((await save(returns,{...returnInput,quantity:"0.506"},"supplier-return-over",maker)).status,409);
 assert.equal((await save(returns,{...returnInput,confirmedPhysicalInspection:false},"supplier-return-unconfirmed",maker)).status,400);
 const proposalReturn=await save(returns,returnInput,"supplier-return-one",maker);assert.equal(proposalReturn.status,201,JSON.stringify(proposalReturn.body));
 assert.deepEqual((await save(returns,returnInput,"supplier-return-one",maker)).body.data,proposalReturn.body.data);
 assert.equal((await save(returns,returnInput,"supplier-return-duplicate",maker)).status,409);
 const returnAction=returns+"/"+proposalReturn.body.data.id+"/actions";
 assert.equal((await save(returnAction,{version:1,action:"approve",note:"Self review"},"supplier-return-self",maker)).status,403);
 const heldForReturn=await db.reservation.create({data:{positionId:lot.positionId,lotId:lot.id,claimType:"order",claimId:"synthetic-return-claim",claimLineId:"synthetic-return-line",quantity:"0.505",expiresAt:new Date(Date.now()+600000)}});
 assert.equal((await save(returnAction,{version:1,action:"approve",note:"Independent review"},"supplier-return-held",admin)).status,409);
 await db.reservation.delete({where:{id:heldForReturn.id}});
 assert.equal((await save(returnAction,{version:1,action:"approve",note:"Independent review"},"supplier-return-approved",admin)).status,201);
 const returnRows=await request(returns+"?q="+encodeURIComponent(proposalReturn.body.data.reference),maker);
 assert.equal(returnRows.body.data.rows[0].status,"approved");assert.equal(returnRows.body.data.rows[0].estimatedMinor,10);
 assert.deepEqual(await snapshot(),after,"Supplier return request and approval must not change stock");

 const stocktakes="/inventory/verified-stocktakes", countInput={lotIds:[lot.id],note:"Synthetic physical count"};
 // An Accra manager must neither discover nor count a real foreign-branch lot.
 const foreignOptions=await request(stocktakes+"/lots?q=FOREIGN-COUNT-LOT",maker);
 assert.equal(foreignOptions.status,200);
 assert.deepEqual(foreignOptions.body.data.rows,[]);
 const countEvidenceBefore=await db.physicalStocktake.count();
 const foreignAttempt=await save(stocktakes,{lotIds:["lot_stocktake_foreign"],note:"Cross-branch count attempt"},"stocktake-foreign-branch",maker);
 assert.equal(foreignAttempt.status,404,JSON.stringify(foreignAttempt.body));
 assert.equal(await db.physicalStocktake.count(),countEvidenceBefore);
 assert.equal(await db.physicalStocktakeLine.count({where:{lotId:"lot_stocktake_foreign"}}),0);
 assert.equal(await db.idempotency.count({where:{actorId:"po-test-maker",key:"stocktake-foreign-branch"}}),0);
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot_stocktake_foreign"}})).quantity.toString(),"3");
 assert.deepEqual(await snapshot(),after,"Denied foreign count must not mutate stock or commerce history");
 assert.equal((await request(stocktakes)).status,401);
 assert.equal((await request(stocktakes,customer)).status,403);
 assert.equal((await request(stocktakes,unassigned)).status,403);
 assert.equal((await request(stocktakes+"?locationId=loc_inactive",maker)).status,400);
 const countLots=await request(stocktakes+"/lots?q=TEST-LOT-A",maker);assert.equal(countLots.status,200);assert.equal(countLots.body.data.rows[0].lotId,lot.id);
 const opened=await save(stocktakes,countInput,"stocktake-open-one",maker);assert.equal(opened.status,201,JSON.stringify(opened.body));
 const countId=opened.body.data.id, act=stocktakes+"/"+countId+"/actions";
 assert.deepEqual((await save(stocktakes,countInput,"stocktake-open-one",maker)).body.data,opened.body.data);
 assert.equal((await save(stocktakes,countInput,"stocktake-overlap",other)).status,409);
 assert.equal((await save(stocktakes,{...countInput,lotIds:[lot.id,lot.id]},"stocktake-duplicates",maker)).status,400);
 const submit={version:1,action:"submit",note:"Counted physical stock",confirmedCount:true,counts:[{lotId:lot.id,quantity:"0.500"}]};
 assert.equal((await save(act,submit,"stocktake-other-submit",other)).status,403);
 assert.equal((await save(act,{...submit,confirmedCount:false},"stocktake-unconfirmed",maker)).status,400);
 assert.equal((await save(act,{...submit,counts:[{lotId:"not-a-selected-lot",quantity:"1"}]},"stocktake-wrong-lot",maker)).status,400);
 assert.equal((await save(act,submit,"stocktake-submit-one",maker)).status,201);
 assert.equal((await save(act,{version:2,action:"review",note:"Self review"},"stocktake-self-review",maker)).status,403);
 const countRead=await request(stocktakes+"?q="+encodeURIComponent(opened.body.data.reference),admin);
 assert.equal(countRead.body.data.rows[0].lines[0].expectedQty,"0.505");
 assert.equal(countRead.body.data.rows[0].lines[0].countedQty,"0.5");
 assert.equal(countRead.body.data.rows[0].lines[0].variance,"-0.005");
 assert.equal(countRead.body.data.rows[0].canReview,true);
 const reviews=await Promise.all([save(act,{version:2,action:"review",note:"Independent evidence review"},"stocktake-review-one",admin),save(act,{version:2,action:"review",note:"Independent evidence review"},"stocktake-review-two",admin)]);
 assert.deepEqual(reviews.map(r=>r.status).sort(),[201,409]);
 assert.deepEqual(await snapshot(),after,"Review cannot modify stock or create receipt/movement entries");
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:lot.id}})).quantity.toString(),"0.505");
 const another=await save(stocktakes,countInput,"stocktake-open-two",maker);assert.equal(another.status,201);
 const secondAct=stocktakes+"/"+another.body.data.id+"/actions";
 await db.stockLot.update({where:{id:lot.id},data:{quantity:"0.504"}});
 assert.equal((await save(secondAct,submit,"stocktake-stale-baseline",maker)).status,409);
 await db.stockLot.update({where:{id:lot.id},data:{quantity:"0.505"}});
 assert.equal((await save(secondAct,{version:1,action:"cancel",note:"Recount needed"},"stocktake-cancel-two",maker)).status,201);
 assert.deepEqual(await snapshot(),after);
 assert.equal((await db.auditEvent.findMany({where:{entityId:countId}})).length,3);
 // Held lots cannot be converted into sellable-stock adjustments.
 assert.equal((await save(stocktakes+"/"+countId+"/corrections",{version:3,lotId:lot.id,note:"Unsafe count correction"},"held-correction",maker)).status,409);
 const piece=await db.stockLot.findFirstOrThrow({where:{lotNumber:"TEST-LOT-C"}});
 const weightLot=await db.stockLot.findFirstOrThrow({where:{lotNumber:"TEST-LOT-B"}});
 async function reviewedCount(lotId:string,quantity:string,suffix:string){
  const opened=await save(stocktakes,{lotIds:[lotId],note:"Verified synthetic lot count"},"correction-open-"+suffix,maker);assert.equal(opened.status,201,JSON.stringify(opened.body));
  const path=stocktakes+"/"+opened.body.data.id;
  assert.equal((await save(path+"/actions",{version:1,action:"submit",note:"Physical count witnessed",confirmedCount:true,counts:[{lotId,quantity}]},"correction-submit-"+suffix,maker)).status,201);
  assert.equal((await save(path+"/actions",{version:2,action:"review",note:"Independent review complete"},"correction-review-"+suffix,admin)).status,201);
  return {path,id:opened.body.data.id,reference:opened.body.data.reference};
 }
 const reviewed=await reviewedCount(piece.id,"1","piece");
 const correctionInput={version:3,lotId:piece.id,note:"Reviewed count shows one missing unit"};
 assert.equal((await save(reviewed.path+"/corrections",correctionInput,"correction-not-maker",other)).status,403);
 const proposal=await save(reviewed.path+"/corrections",correctionInput,"correction-proposal-piece",maker);assert.equal(proposal.status,201,JSON.stringify(proposal.body));
 const adjustmentId=proposal.body.data.adjustmentId;
 assert.equal(proposal.body.data.version,4);
 assert.deepEqual((await save(reviewed.path+"/corrections",correctionInput,"correction-proposal-piece",maker)).body.data,proposal.body.data);
 assert.equal((await save(reviewed.path+"/corrections",{...correctionInput,version:4},"correction-duplicate-piece",maker)).status,409);
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:piece.id}})).quantity.toString(),"2");
 const pending=await db.stockAdjustment.findUniqueOrThrow({where:{id:adjustmentId}});
 assert.equal(pending.status,"pending_approval");assert.equal(pending.delta.toString(),"-1");
 const view=await request(stocktakes+"?q="+encodeURIComponent(reviewed.reference),maker);
 assert.equal(view.body.data.rows[0].lines[0].correction.adjustmentId,adjustmentId);
 assert.equal(view.body.data.rows[0].lines[0].canRequestCorrection,false);
 const decide="/inventory/adjustments/decide",decision={adjustmentId,decision:"approve"};
 assert.equal((await save(decide,decision,"correction-self-approve",maker)).status,403);
 const hold=await db.reservation.create({data:{positionId:piece.positionId,lotId:piece.id,claimType:"order",claimId:"synthetic-count-claim",claimLineId:"synthetic-count-line",quantity:"2",expiresAt:new Date(Date.now()+600000)}});
 assert.equal((await save(decide,decision,"correction-reserved-approve",admin)).status,409);
 await db.reservation.update({where:{id:hold.id},data:{expiresAt:new Date(Date.now()-1000)}});
 const applied=await save(decide,decision,"correction-approved-piece",admin);assert.equal(applied.status,201,JSON.stringify(applied.body));
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:piece.id}})).quantity.toString(),"1");
 const stale=await reviewedCount(weightLot.id,"0.6","weight");
 const staleProposal=await save(stale.path+"/corrections",{version:3,lotId:weightLot.id,note:"Reviewed physical weight discrepancy"},"correction-proposal-weight",maker);assert.equal(staleProposal.status,201,JSON.stringify(staleProposal.body));
 // Even a net-zero intervening movement invalidates the reviewed evidence.
 assert.ok(weightLot.receiptId);
 await db.stockMovement.createMany({data:[{lotId:weightLot.id,receiptId:weightLot.receiptId,delta:"0.1",resultingQty:"0.6",actorId:"audit-test-admin",reason:"adjustment"},{lotId:weightLot.id,receiptId:weightLot.receiptId,delta:"-0.1",resultingQty:"0.5",actorId:"audit-test-admin",reason:"adjustment"}]});
 const staleId=staleProposal.body.data.adjustmentId;
 assert.equal((await save(decide,{adjustmentId:staleId,decision:"approve"},"correction-stale-approve",admin)).status,409);
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:weightLot.id}})).quantity.toString(),"0.5");
 assert.equal((await save(decide,{adjustmentId:staleId,decision:"reject"},"correction-stale-reject",admin)).status,201);
 assert.equal(await db.physicalStocktakeCorrection.count(),2);
 const handover=returns+"/"+proposalReturn.body.data.id+"/handover";
 const handoverInput={version:2,custodyReference:"SIGNED-SYNTHETIC-001",handedOverAt:new Date().toISOString(),note:"Synthetic witnessed supplier handover",confirmedHandover:true};
 assert.equal((await save(handover,handoverInput,"handover-admin-forbidden",admin)).status,403);
 assert.equal((await save(handover,{...handoverInput,confirmedHandover:false},"handover-no-confirm",maker)).status,400);
 const claim=await db.reservation.create({data:{positionId:lot.positionId,lotId:lot.id,claimType:"order",claimId:"handover-synthetic-claim",claimLineId:"handover-synthetic-line",quantity:"0.505",expiresAt:new Date(Date.now()+600000)}});
 assert.equal((await save(handover,handoverInput,"handover-held",maker)).status,409);
 await db.reservation.update({where:{id:claim.id},data:{expiresAt:new Date(Date.now()-1000)}});
 const beforeHandover=await snapshot(), appliedHandover=await save(handover,handoverInput,"handover-once",maker);
 assert.equal(appliedHandover.status,201,JSON.stringify(appliedHandover.body));
 assert.equal(appliedHandover.body.data.status,"handed_over");
 assert.deepEqual((await save(handover,handoverInput,"handover-once",maker)).body.data,appliedHandover.body.data);
 assert.equal((await save(handover,handoverInput,"handover-duplicate",maker)).status,409);
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:lot.id}})).quantity.toString(),"0.405");
 assert.equal(await db.procurementSupplierHandover.count({where:{returnId:proposalReturn.body.data.id}}),1);
 assert.deepEqual(await snapshot(),{...beforeHandover,movements:beforeHandover.movements+1,receipts:beforeHandover.receipts+1});
 const completedReturn=await request(returns+"?q="+encodeURIComponent(proposalReturn.body.data.reference),maker);
 assert.equal(completedReturn.body.data.rows[0].handover.custodyReference,handoverInput.custodyReference);
 assert.equal((await save(returns,{...returnInput,quantity:"0.406"},"handover-original-limit",maker)).status,409);
 const secondReturn=await save(returns,{...returnInput,quantity:"0.1"},"handover-second-request",maker);assert.equal(secondReturn.status,201);
 const credits=returns+"/"+proposalReturn.body.data.id+"/credit-notes";
 const creditInput={version:3,reference:"CREDIT-SYNTHETIC-001",issuedOn:new Date().toISOString().slice(0,10),amountMinor:6,note:"Verified synthetic supplier document",confirmedSupplierDocument:true};
 const beforeCredit=await snapshot();
 assert.equal((await save(credits,creditInput,"credit-not-admin",maker)).status,403);
 assert.equal((await save(returns+"/"+secondReturn.body.data.id+"/credit-notes",{...creditInput,version:1},"credit-uncompleted",admin)).status,409);
 assert.equal((await save(credits,{...creditInput,issuedOn:"2099-01-01"},"credit-future",admin)).status,400);
 const credit=await save(credits,creditInput,"credit-one",admin);assert.equal(credit.status,201,JSON.stringify(credit.body));
 assert.deepEqual((await save(credits,creditInput,"credit-one",admin)).body.data,credit.body.data);
 assert.equal((await save(credits,{...creditInput,version:4,reference:"credit-synthetic-001"},"credit-duplicate",admin)).status,409);
 assert.equal((await save(credits,{...creditInput,version:4,reference:"CREDIT-SYNTHETIC-002",amountMinor:5},"credit-over",admin)).status,409);
 assert.equal((await save(credits,{...creditInput,version:4,reference:"CREDIT-SYNTHETIC-002",amountMinor:4},"credit-balance",admin)).status,201);
 const creditView=await request(returns+"?q="+encodeURIComponent(proposalReturn.body.data.reference),admin);
 assert.equal(creditView.body.data.rows[0].creditedMinor,10);
 assert.equal(creditView.body.data.rows[0].creditNotes.length,2);
 assert.equal(creditView.body.data.rows[0].canRecordCredit,false);
 assert.deepEqual(await snapshot(),beforeCredit,"Credit evidence must not mutate stock or orders");
 const documents=route+"/documents";
 assert.equal((await request(documents)).status,401);
 assert.equal((await request(documents,maker)).status,403);
 assert.equal((await request(documents,customer)).status,403);
 assert.equal((await request(documents+"?page=0",admin)).status,400);
 assert.equal((await request(documents+"?locationId=loc_inactive",admin)).status,400);
 const register=await request(documents+"?q=INVOICE-SYNTHETIC-001",admin);
 assert.equal(register.status,200,JSON.stringify(register.body));
 assert.equal(register.body.data.rows.length,1);
 const doc=register.body.data.rows[0];assert.equal(doc.invoiceMinor,51);assert.equal(doc.creditEvidenceMinor,"10");assert.equal(doc.creditDocumentCount,2);assert.equal(doc.receiptId,original.id);assert.equal(doc.documentAgeDays,0);assert.equal(doc.dueDatePassed,false);
 assert.equal((await request(documents+"?q=INVOICE-SYNTHETIC-001&page=2",admin)).body.data.rows.length,0);
 assert.equal((await request(documents+"?q=%25",admin)).body.data.rows.length,0);
 assert.deepEqual(await snapshot(),beforeCredit,"Read-only supplier document reconciliation must not mutate stock or orders");





});

test("supplier accounting policy requires actual distinct account mappings and independent approval",async()=>{
 const path="/admin/purchases/accounting-policy";
 const reviewerId="audit-policy-reviewer";
 await db.user.upsert({where:{id:reviewerId},create:{id:reviewerId,email:reviewerId+"@example.test",name:"Synthetic independent reviewer",role:"admin",passwordHash:await hashPassword(password),active:true},update:{active:true,role:"admin"}});
 const session=await fetch(base+"/api/v1/auth/sessions",{method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify({email:reviewerId+"@example.test",password,client:"native"})});assert.equal(session.status,201);
 const reviewer={authorization:"Bearer "+(await session.json()).data.accessToken};
 async function save(body:unknown,key:string,headers:Record<string,string>){const r=await fetch(base+"/api/v1"+path,{method:"POST",headers:{...headers,"content-type":"application/json",origin,"idempotency-key":key},body:JSON.stringify(body)});return {status:r.status,body:await r.json() as any};}
 const input={action:"submit",from:"2002-01-01",to:"2002-01-31",purchaseClearing:"SYNTH-PC",supplierPayable:"SYNTH-AP",returnClearing:"SYNTH-RC",bank:"SYNTH-BANK",cash:"SYNTH-CASH",note:"Synthetic approved accounting map",confirmedAccountMapping:true};
 assert.equal((await request(path)).status,401);
 assert.equal((await request(path,customer)).status,403);
 assert.equal((await save(input,"policy-customer",customer)).status,403);
 assert.equal((await save({...input,cash:input.bank},"policy-duplicate-account",admin)).status,400);
 assert.equal((await save({...input,to:"2004-01-01"},"policy-too-long",admin)).status,400);
 const created=await save(input,"policy-first",admin);assert.equal(created.status,201,JSON.stringify(created.body));
 assert.deepEqual((await save(input,"policy-first",admin)).body.data,created.body.data);
 assert.equal((await save({...input,from:"2002-01-15",to:"2002-02-15"},"policy-overlap",admin)).status,409);
 const approve={id:created.body.data.id,action:"approve",version:1,note:"Independent review"};
 assert.equal((await save(approve,"policy-self",admin)).status,403);
 assert.equal((await save(approve,"policy-independent",reviewer)).status,201);
 const open=await request(path+"?q=SYNTH-AP",admin);assert.equal(open.status,200);assert.equal(open.body.data.rows[0].status,"open");assert.equal(open.body.data.rows[0].canClose,false);
 const close={id:created.body.data.id,action:"close",version:2,note:"Synthetic period closure"};
 assert.equal((await save(close,"policy-self-close",admin)).status,403);
 assert.equal((await save(close,"policy-close",reviewer)).status,201);
 assert.equal((await save(close,"policy-close-again",reviewer)).status,409);
 assert.equal((await save(input,"policy-reopen",admin)).status,409);
 const row=await db.procurementPayablePeriod.findUniqueOrThrow({where:{id:created.body.data.id}});assert.equal(row.status,"closed");assert.equal(row.version,3);
});

test("supplier payable postings are source-bound, independently approved and reversible without stock mutation",async()=>{
 const invoice=await db.procurementSupplierInvoice.findFirstOrThrow({where:{reference:"INVOICE-SYNTHETIC-001"}});
 const credit=await db.procurementSupplierCreditNote.findFirstOrThrow({where:{reference:"CREDIT-SYNTHETIC-001"}});
 const reviewerSession=await fetch(base+"/api/v1/auth/sessions",{method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify({email:"audit-policy-reviewer@example.test",password,client:"native"})});assert.equal(reviewerSession.status,201);
 const reviewer={authorization:"Bearer "+(await reviewerSession.json()).data.accessToken};
 const path="/admin/purchases/documents/"+invoice.id+"/postings",policy="/admin/purchases/accounting-policy",today=new Date().toISOString().slice(0,10);
 async function save(path:string,body:unknown,key:string,headers:Record<string,string>){const r=await fetch(base+"/api/v1"+path,{method:"POST",headers:{...headers,"content-type":"application/json",origin,"idempotency-key":key},body:JSON.stringify(body)});return {status:r.status,body:await r.json() as any};}
 const policyInput={action:"submit",from:today,to:today,purchaseClearing:"SYNTH-CLEAR",supplierPayable:"SYNTH-PAYABLE",returnClearing:"SYNTH-RETURN",bank:"SYNTH-BANK",cash:"SYNTH-CASH",note:"Synthetic same day posting policy",confirmedAccountMapping:true};
 const proposedPolicy=await save(policy,policyInput,"journal-policy",admin);assert.equal(proposedPolicy.status,201,JSON.stringify(proposedPolicy.body));
 const policyId=proposedPolicy.body.data.id;
 assert.equal((await save(policy,{action:"approve",id:policyId,version:1,note:"Independent period review"},"journal-policy-approve",reviewer)).status,201);
 const before={lots:await db.stockLot.count(),movements:await db.stockMovement.count(),orders:await db.order.count()};
 assert.equal((await request(path)).status,401);assert.equal((await request(path,customer)).status,403);
 const invoiceInput={action:"invoice",postingOn:today,note:"Verified synthetic source invoice"};
 const created=await save(path,invoiceInput,"journal-invoice",admin);assert.equal(created.status,201,JSON.stringify(created.body));
 const id=created.body.data.id;
 assert.deepEqual((await save(path,invoiceInput,"journal-invoice",admin)).body.data,created.body.data);
 assert.equal((await save(path,invoiceInput,"journal-invoice-duplicate",admin)).status,409);
 const approval={action:"approve",id,version:1,note:"Independent financial review"};
 assert.equal((await save(path,approval,"journal-invoice-self",admin)).status,403);
 assert.equal((await save(policy,{action:"close",id:policyId,version:2,note:"Pending posting closure"},"journal-close-pending",reviewer)).status,409);
 let view=await request(path,admin);assert.equal(view.body.data.invoicePosted,false);assert.equal(view.body.data.balanceMinor,0);
 const posted=await save(path,approval,"journal-invoice-approve",reviewer);assert.equal(posted.status,201,JSON.stringify(posted.body));
 assert.deepEqual((await save(path,approval,"journal-invoice-approve",reviewer)).body.data,posted.body.data);
 view=await request(path,admin);assert.equal(view.body.data.balanceMinor,invoice.amountMinor);assert.equal(view.body.data.rows[0].debitCode,"SYNTH-CLEAR");
 const creditRequest=await save(path,{action:"credit",postingOn:today,creditNoteId:credit.id,note:"Verified synthetic credit document"},"journal-credit",admin);assert.equal(creditRequest.status,201,JSON.stringify(creditRequest.body));
 assert.equal((await save(path,{action:"approve",id:creditRequest.body.data.id,version:1,note:"Independent credit review"},"journal-credit-approve",reviewer)).status,201);
 const payment={action:"payment",postingOn:today,paymentOn:today,paymentReference:"SYNTH-PAYMENT-001",settlementAccount:"bank",amountMinor:10,note:"Verified synthetic completed bank payment",confirmedActualPayment:true};
 assert.equal((await save(path,{...payment,amountMinor:invoice.amountMinor},"journal-overpayment",admin)).status,409);
 const paymentRequest=await save(path,payment,"journal-payment",admin);assert.equal(paymentRequest.status,201,JSON.stringify(paymentRequest.body));
 const paymentId=paymentRequest.body.data.id;
 assert.equal((await save(path,{action:"approve",id:paymentId,version:1,note:"Independent payment review"},"journal-payment-approve",reviewer)).status,201);
 view=await request(path,admin);assert.equal(view.body.data.balanceMinor,invoice.amountMinor-credit.amountMinor-10);
 const reverse=await save(path,{action:"reversal",postingOn:today,reversalOfId:paymentId,note:"Verified synthetic reversal evidence"},"journal-reversal",admin);assert.equal(reverse.status,201,JSON.stringify(reverse.body));
 assert.equal((await save(path,{action:"approve",id:reverse.body.data.id,version:1,note:"Independent reversal review"},"journal-reversal-approve",reviewer)).status,201);
 view=await request(path,admin);assert.equal(view.body.data.balanceMinor,invoice.amountMinor-credit.amountMinor);
 const postedRow=await db.procurementPayablePosting.findUniqueOrThrow({where:{id:paymentId}});assert.equal(postedRow.amountMinor,10);assert.equal(postedRow.status,"posted");
 await assert.rejects(db.procurementPayablePosting.update({where:{id:paymentId},data:{amountMinor:11}}));
 assert.equal((await save(policy,{action:"close",id:policyId,version:2,note:"Reviewed period closure"},"journal-close",reviewer)).status,201);
 view=await request(path,admin);assert.equal(view.body.data.balanceMinor,invoice.amountMinor-credit.amountMinor);
 assert.deepEqual({lots:await db.stockLot.count(),movements:await db.stockMovement.count(),orders:await db.order.count()},before);
});
