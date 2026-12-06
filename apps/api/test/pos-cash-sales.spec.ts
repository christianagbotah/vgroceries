import {after,before,beforeEach,test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import type {INestApplication} from "@nestjs/common";
import {createApplication} from "../src/bootstrap";
import {readConfig} from "../src/config";
import {Database} from "../src/database/database";
import {CashierTillsService} from "../src/cashier-tills/cashier-tills.service";
import {PosTillReconciliationService} from "../src/cashier-tills/pos-till-reconciliation.service";
import {PosHoldsService} from "../src/cashier-tills/pos-holds.service";
import {PosCashSalesService} from "../src/cashier-tills/pos-cash-sales.service";
import {CheckoutQuoteService} from "../src/orders/checkout-quote.service";
import {StockDepletionService} from "../src/inventory/stock-depletion.service";
import {commerceTestPassword,seedCommerceFixtures} from "./commerce-fixtures";

let app:INestApplication,db:Database,tills:CashierTillsService,
  holds:PosHoldsService,sales:PosCashSalesService,base:string;
let seq=0;
const config=(salesOn=true,ttl=2)=>readConfig({
  DATABASE_URL:process.env.DATABASE_URL!,
  WEB_ORIGINS:"http://localhost:3000",
  API_STOCK_LOCATION_ID:"loc_accra",
  API_INSECURE_COOKIES:"true",
  POS_TILL_FOUNDATION_ENABLED:"true",
  POS_QUOTE_ENABLED:"true",
  POS_STOCK_HOLDS_ENABLED:"true",
  POS_CASH_SALES_ENABLED:salesOn?"true":"false",
  POS_STOCK_HOLD_TTL_SECONDS:String(ttl),
  COMMERCE_LOCATION_ID:"loc_accra",
  CHECKOUT_PAYMENT_HOLD_MINUTES:"15",
  CHECKOUT_OFFLINE_HOLD_MINUTES:"1440",
  GUEST_CHECKOUT_TTL_MINUTES:"1440",
  ORDER_VERIFICATION_ACTIVE_VERSION:"1",
  ORDER_VERIFICATION_KEYS:JSON.stringify({"1":"11".repeat(32)}),
});
const cart=[{variantId:"var-rice",quantity:"2"},
  {variantId:"var-salt",quantity:"1"}];
async function open(){
  seq++;
  return tills.open("admin-commerce",`cash-till-open-${seq}`,`open-${seq}`,{
    locationId:"loc_accra",tillCode:`CASH-${seq}`,openingFloatMinor:1000,
  });
}
async function held(){
  const till=await open();
  const hold=await holds.create("admin-commerce",`cash-hold-${seq}`,`held-${seq}`,{
    tillSessionId:till.id,lines:cart,
  });
  return {till,hold};
}
async function token(email:string){
  const r=await fetch(base+"/api/v1/auth/sessions",{
    method:"POST",headers:{
      "content-type":"application/json",origin:"http://localhost:3000",
    },body:JSON.stringify({email,password:commerceTestPassword,client:"native"}),
  });
  assert.equal(r.status,201);
  return (await r.json()).data.accessToken as string;
}
async function api(method:"GET"|"POST",path:string,auth?:string,body?:unknown,key="sale-key-001"){
  const r=await fetch(base+"/api/v1"+path,{method,headers:{
    ...(auth?{authorization:"Bearer "+auth}:{}),
    ...(method==="POST"?{
      "content-type":"application/json","idempotency-key":key,
    }:{}),
  },...(method==="POST"?{body:JSON.stringify(body)}:{})});
  return {status:r.status,payload:await r.json()};
}
const request=(id:string,cash=600)=>({
  holdId:id,cashReceivedMinor:cash,cashCountConfirmed:true as const,
  goodsHandedOver:true as const,
  handoverNote:"Physically counted customer cash and handed over all products",
});
async function untouched(){
  return {
    orders:await db.order.count(),
    payments:await db.paymentAttempt.count(),
    refunds:await db.refund.count(),
    cashMovements:await db.cashierTillMovement.count(),
  };
}
before(async()=>{
  if(!new URL(process.env.DATABASE_URL!).pathname.endsWith("variety_foundation_test"))
    throw Error("POS cash tests require isolated PostgreSQL foundation database");
  app=await createApplication(config());
  await app.listen(0,"127.0.0.1");base=await app.getUrl();
  db=app.get(Database);tills=app.get(CashierTillsService);
  holds=app.get(PosHoldsService);sales=app.get(PosCashSalesService);
});
beforeEach(async()=>{await seedCommerceFixtures(db);});
after(async()=>{await app?.close();});

test("one counted cash sale atomically depletes reserved goods and updates till balance",async()=>{
  const {till,hold}=await held(),before=await untouched();
  const admin=await token("admin-commerce@example.test");
  const result=await api("POST","/admin/pos/cash-sales",admin,request(hold.id),
    "cash-sale-ok-001");
  assert.equal(result.status,200,JSON.stringify(result.payload));
  const sale=result.payload.data;
  assert.match(sale.reference,/^VG-POS-[A-Z0-9]{12}$/);
  assert.equal(sale.subtotalMinor,523);
  assert.equal(sale.cashReceivedMinor,600);
  assert.equal(sale.changeGivenMinor,77);
  assert.equal(sale.paymentMethod,"cash");
  assert.equal(sale.taxInvoiceIssued,false);
  assert.equal(sale.electronicPaymentVerified,false);
  assert.equal(sale.goodsHandedOver,true);
  assert.equal(sale.stockDepletionId.length>0,true);
  assert.equal(await db.posCashSale.count(),1);
  assert.equal(await db.posCashReceiptLine.count({where:{saleId:sale.id}}),2);
  assert.equal(await db.stockDepletion.count({where:{
    claimType:"pos_draft",claimId:hold.id,kind:"pos_handover",
  }}),1);
  assert.equal(await db.reservation.count({where:{
    claimType:"pos_draft",claimId:hold.id,state:"consumed",
  }}),2);
  const storedHold=await holds.detail(hold.id);
  assert.equal(storedHold.status,"consumed");
  assert.equal(storedHold.stockReserved,false);
  assert.equal(storedHold.cashSaleRecorded,true);
  assert.equal(storedHold.goodsHandedOver,true);
  const quote=await app.get(CheckoutQuoteService).quote({lines:cart});
  assert.equal(quote.lines.find(l=>l.variantId==="var-rice")!.available,"16");
  assert.equal(quote.lines.find(l=>l.variantId==="var-salt")!.available,"9");
  const shift=await tills.detail(till.id);
  assert.equal(shift.expectedDrawerOnlyMinor,1000);
  assert.equal(shift.cashSalesMinor,523);
  assert.equal(shift.expectedDrawerCashMinor,1523);
  assert.equal(shift.includesSales,true);
  assert.deepEqual(await untouched(),before);
  const repeat=await api("POST","/admin/pos/cash-sales",admin,
    request(hold.id),"cash-sale-ok-001");
  assert.equal(repeat.status,200);
  assert.equal(repeat.payload.data.id,sale.id);
  assert.equal((await api("POST","/admin/pos/cash-sales",admin,
    request(hold.id,700),"cash-sale-ok-001")).status,409);
  assert.equal((await api("POST","/admin/pos/cash-sales",admin,
    request(hold.id),"cash-sale-retry-different-key")).status,409);
  await assert.rejects(()=>holds.release("admin-commerce",hold.id,
    "release-sold","release",{
      note:"Try to release an already completed stock sale",
    }),(e:any)=>e?.getStatus?.()===409);
  const receipt=await api("GET",`/admin/pos/cash-sales/${sale.id}`,admin);
  assert.equal(receipt.status,200);
  assert.equal(receipt.payload.data.reference,sale.reference);
  const reportDate=new Date().toISOString().slice(0,10);
  const operational=await api("GET","/admin/reports?from="+reportDate+"&to="+reportDate,admin);
  assert.equal(operational.status,200,JSON.stringify(operational.payload));
  assert.equal(operational.payload.data.salesByDay[0].posMinor,sale.subtotalMinor);
  assert.ok(operational.payload.data.topProducts.some((row:{revenueMinor:number})=>row.revenueMinor>0));
  // Authenticated cash and till records must not enter shared/browser caches.
  for(const path of [
    "/admin/pos/cash-sales",
    "/admin/pos/cash-sales/history?limit=25",
    `/admin/pos/cash-sales/${sale.id}`,
    "/admin/pos/tills",
    `/admin/pos/tills/${till.id}`,
    `/admin/pos/tills/${till.id}/reconciliation`,
  ]){
    const privateResponse=await fetch(base+"/api/v1"+path,{
      headers:{authorization:"Bearer "+admin},
    });
    assert.equal(privateResponse.status,200,path);
    assert.match(privateResponse.headers.get("cache-control")??"",/private/i,path);
    assert.match(privateResponse.headers.get("cache-control")??"",/no-store/i,path);
  }
  const printResponse=await fetch(
    base+`/api/v1/admin/pos/cash-sales/${sale.id}/print`,{
      headers:{authorization:"Bearer "+admin},
    });
  assert.equal(printResponse.status,200);
  assert.match(printResponse.headers.get("content-type")??"",/text\/html/);
  assert.match(printResponse.headers.get("cache-control")??"",/no-store/);
  const html=await printResponse.text();
  assert.match(html,/Variety Groceries/i);
  assert.match(html,/Fixture Rice/);
  assert.match(html,/₵5\.23/);
  assert.match(html,/₵6\.00/);
  assert.match(html,/₵0\.77/);
  assert.match(html,/NOT A TAX INVOICE/);
  assert.equal((await api("GET","/admin/pos/cash-sales",admin)).status,200);
  const historyRoute="/admin/pos/cash-sales/history";
  const beforeHistory=await db.stockDepletion.count();
  const history=await api("GET",historyRoute+"?limit=1",admin);
  assert.equal(history.status,200);
  assert.equal(history.payload.data.sales[0].id,sale.id);
  assert.equal(history.payload.data.hasMore,false);
  assert.equal(history.payload.data.nextCursor,null);
  assert.equal((await api("GET",historyRoute)).status,401);
  const historyCustomer=await token("customer-a@example.test");
  assert.equal((await api("GET",historyRoute,historyCustomer)).status,403);
  for(const query of ["?limit=51","?limit=0","?unexpected=foo","?cursor=invalid!"])
    assert.equal((await api("GET",historyRoute+query,admin)).status,400);
  assert.equal(await db.stockDepletion.count(),beforeHistory);
  // A safe deposit may exceed the opening float when completed sales fund it.
  // Drawer-only subtotal is not a cash balance and may therefore be negative.
  const drop={kind:"drop" as const,amountMinor:1200,note:"Verified cash drop to the safe"};
  const movement=await tills.move("admin-commerce",till.id,
    "cash-sale-drop-001","drop",drop);
  assert.equal(movement.expectedDrawerOnlyMinor,-200);
  assert.equal(movement.expectedDrawerCashMinor,323);
  assert.equal(movement.cashSalesMinor,523);
  const dropReplay=await tills.move("admin-commerce",till.id,
    "cash-sale-drop-001","drop-replay",drop);
  assert.deepEqual(dropReplay,movement);
  assert.equal(await db.cashierTillMovement.count({where:{sessionId:till.id}}),1);
  const reread=await tills.detail(till.id);
  assert.equal(reread.expectedDrawerOnlyMinor,-200);
  assert.equal(reread.expectedDrawerCashMinor,323);
  await assert.rejects(()=>tills.move("admin-commerce",till.id,
    "cash-sale-overdraw-001","overdraw",{...drop,amountMinor:324}),
    (e:any)=>e?.getStatus?.()===409);
  const closing=await tills.close("admin-commerce",till.id,
    "cash-sale-close-001","close",{
      countedCashMinor:323,note:"Counted all cash including completed POS sale",
    });
  assert.equal(closing.closingExpectedMinor,323);
  assert.equal(closing.expectedDrawerOnlyMinor,-200);
  assert.equal(closing.closingDifferenceMinor,0);
  const reconciled=await app.get(PosTillReconciliationService).preview(till.id);
  assert.equal(reconciled.cashSalesCount,1);
  assert.equal(reconciled.cashSalesMinor,523);
  assert.equal(reconciled.openingFloatMinor,1000);
  assert.equal(reconciled.manualCashDropsMinor,1200);
  assert.equal(reconciled.expectedDrawerCashMinor,323);
  assert.equal(reconciled.actualCountedCashMinor,323);
  assert.equal(reconciled.closingMatchesLedger,true);
  assert.equal(reconciled.recentCashSales[0]?.reference,sale.reference);
  assert.equal(reconciled.electronicPaymentsReconciled,false);
  assert.equal(reconciled.refundsReconciled,false);
});

test("unauthorised, fabricated tender, missing attestation and insufficient cash are rejected",async()=>{
  const {hold}=await held(),before=await untouched();
  const admin=await token("admin-commerce@example.test");
  const customer=await token("customer-a@example.test");
  const url="/admin/pos/cash-sales";
  assert.equal((await api("GET",url)).status,401);
  assert.equal((await api("GET",url,customer)).status,403);
  assert.equal((await api("POST",url,customer,request(hold.id),
    "cash-unauthorized")).status,403);
  assert.equal((await api("POST",url,admin,{
    ...request(hold.id),paymentMethod:"mobile_money",
  },"cash-fabricated-method")).status,400);
  assert.equal((await api("POST",url,admin,{
    ...request(hold.id),cashCountConfirmed:false,
  },"cash-unattested")).status,400);
  assert.equal((await api("POST",url,admin,{
    ...request(hold.id),goodsHandedOver:false,
  },"cash-no-handover")).status,400);
  assert.equal((await api("POST",url,admin,{
    ...request(hold.id),changeGivenMinor:0,
  },"cash-forged-change")).status,400);
  const underpaid=await api("POST",url,admin,request(hold.id,522),
    "cash-underpay");
  assert.equal(underpaid.status,422,JSON.stringify(underpaid.payload));
  assert.equal(await db.stockDepletion.count(),0);
  assert.equal(await db.posCashSale.count(),0);
  assert.deepEqual(await untouched(),before);
  const off=new PosCashSalesService(db,config(false),
    app.get(StockDepletionService));
  await assert.rejects(()=>off.complete("admin-commerce","disabled","req",
    request(hold.id)),(e:any)=>e?.getStatus?.()===503);
});

test("price changes or expired reservations veto sale before money and stock change",async()=>{
  const {hold}=await held();
  const old=await db.variant.findUniqueOrThrow({where:{id:"var-rice"}});
  await db.variant.update({where:{id:"var-rice"},data:{
    priceMinor:old.priceMinor+1,
  }});
  await assert.rejects(()=>sales.complete("admin-commerce","changed-price","req",
    request(hold.id)),(e:any)=>e?.getStatus?.()===409);
  assert.equal(await db.posCashSale.count(),0);
  assert.equal(await db.stockDepletion.count(),0);
  await db.variant.update({where:{id:"var-rice"},data:{
    priceMinor:old.priceMinor,
  }});
  const {hold:another}=await held();
  await new Promise(resolve=>setTimeout(resolve,2300));
  await assert.rejects(()=>sales.complete("admin-commerce","expired-sale","req",
    request(another.id)),(e:any)=>e?.getStatus?.()===409);
  assert.equal(await db.posCashSale.count(),0);
  assert.equal(await db.stockDepletion.count(),0);
});

test("same held cart cannot be sold twice concurrently with different keys",async()=>{
  const {hold}=await held();
  const responses=await Promise.allSettled([
    sales.complete("admin-commerce","race-cash-a","race-a",request(hold.id)),
    sales.complete("admin-commerce","race-cash-b","race-b",request(hold.id)),
  ]);
  assert.equal(responses.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(await db.posCashSale.count(),1);
  assert.equal(await db.stockDepletion.count({where:{claimType:"pos_draft"}}),1);
});

test("SQL rejects false sales, altered receipt amounts and stock depletion without cash evidence",async()=>{
  const {hold}=await held();
  await assert.rejects(()=>db.posCashSale.create({data:{
    id:randomUUID(),reference:"VG-POS-FAKE12345678",
    holdId:hold.id,tillSessionId:hold.tillSessionId,
    locationId:"loc_accra",soldByUserId:"admin-commerce",
    stockDepletionId:randomUUID(),
    subtotalMinor:523,cashReceivedMinor:600,changeGivenMinor:77,
    handoverNote:"Forged cash-sale record without depleted stock",
    cashCountConfirmed:true,goodsHandedOver:true,
  }}));
  const sale=await sales.complete("admin-commerce","db-real-sale","req",
    request(hold.id));
  await assert.rejects(()=>db.posCashSale.update({
    where:{id:sale.id},data:{subtotalMinor:100},
  }));
  await assert.rejects(()=>db.posCashSale.delete({where:{id:sale.id}}));
  const savedLine=await db.posCashReceiptLine.findFirstOrThrow({
    where:{saleId:sale.id},
  });
  await assert.rejects(()=>db.posCashReceiptLine.update({
    where:{id:savedLine.id},data:{productName:"Forged rename"},
  }));
  await assert.rejects(()=>db.posCashReceiptLine.delete({
    where:{id:savedLine.id},
  }));
  await assert.rejects(()=>db.posStockHold.update({
    where:{id:hold.id},data:{status:"released",releasedAt:new Date(),
      releaseNote:"Forged return to stock after completed cash sale"},
  }));
  await assert.rejects(()=>db.cashierTillSession.update({
    where:{id:hold.tillSessionId},
    data:{status:"closed",closedAt:new Date(),closedByUserId:"admin-commerce",
      closingCountedMinor:1000,closingExpectedMinor:1000,
      closingDifferenceMinor:0,closeNote:"False cash count excluding real sale"},
  }));
});

test("reprints preserve sale-time item names and escape hostile catalog markup",async()=>{
  const oldName='<img src=x onerror="alert(1)">';
  const oldVariant='<script>alert("receipt")</script>';
  await db.product.update({where:{id:"product-rice"},data:{name:oldName}});
  await db.variant.update({where:{id:"var-rice"},data:{name:oldVariant}});
  const {hold}=await held();
  const sale=await sales.complete("admin-commerce","receipt-snapshot-001",
    "print-request",request(hold.id));
  await db.product.update({where:{id:"product-rice"},data:{
    name:"Changed product name after sale",
  }});
  await db.variant.update({where:{id:"var-rice"},data:{
    name:"Changed variant name after sale",
  }});
  const html=await sales.printReceipt(sale.id);
  assert.ok(html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
  assert.ok(html.includes("&lt;script&gt;alert(&quot;receipt&quot;)&lt;/script&gt;"));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes("Changed product name after sale"));
  assert.ok(!html.includes("Changed variant name after sale"));
  const customer=await token("customer-a@example.test");
  const unauthorized=await fetch(
    base+`/api/v1/admin/pos/cash-sales/${sale.id}/print`,{
      headers:{authorization:"Bearer "+customer},
    });
  assert.equal(unauthorized.status,403);
  const admin=await token("admin-commerce@example.test");
  const missing=await fetch(
    base+`/api/v1/admin/pos/cash-sales/${randomUUID()}/print`,{
      headers:{authorization:"Bearer "+admin},
    });
  assert.equal(missing.status,404);
});

test("legacy cash sale remains an anonymous walk-in with immutable default identity",async()=>{
  const {hold}=await held();
  const admin=await token("admin-commerce@example.test");
  const result=await api("POST","/admin/pos/cash-sales",admin,request(hold.id),"pos-customer-default-walk-in");
  assert.equal(result.status,200,JSON.stringify(result.payload));
  assert.equal(result.payload.data.customerMode,"walk_in");
  assert.equal(result.payload.data.customerUserId,null);
  assert.equal(result.payload.data.customerName,"Walk-in Customer");
  const stored=await db.posCashSale.findUniqueOrThrow({where:{id:result.payload.data.id}});
  assert.equal(stored.customerMode,"walk_in");
  assert.equal(stored.customerUserId,null);
  assert.equal(stored.customerPhone,null);
  assert.match(await sales.printReceipt(stored.id),/Walk-in Customer/);
});

test("cash sale binds active registered customer using server identity before consuming stock",async()=>{
  const {hold}=await held();
  const admin=await token("admin-commerce@example.test");
  const before=await db.stockDepletion.count();
  const rejected=await api("POST","/admin/pos/cash-sales",admin,{
    ...request(hold.id),customerMode:"existing",customerUserId:"admin-commerce",
  },"pos-customer-invalid-role");
  assert.equal(rejected.status,422,JSON.stringify(rejected.payload));
  assert.equal(await db.posCashSale.count(),0);
  assert.equal(await db.stockDepletion.count(),before);
  const ok=await api("POST","/admin/pos/cash-sales",admin,{
    ...request(hold.id),customerMode:"existing",customerUserId:"customer-a",
  },"pos-customer-existing-authorised");
  assert.equal(ok.status,200,JSON.stringify(ok.payload));
  const sale=ok.payload.data;
  assert.equal(sale.customerMode,"existing");
  assert.equal(sale.customerUserId,"customer-a");
  assert.equal(sale.customerName,"Ama Customer");
  const saved=await db.posCashSale.findUniqueOrThrow({where:{id:sale.id}});
  assert.equal(saved.customerMode,"existing");
  assert.equal(saved.customerUserId,"customer-a");
  assert.equal(saved.customerName,"Ama Customer");
  assert.match(await sales.printReceipt(sale.id),/Customer<\/span><span>Ama Customer/);
  assert.equal(await db.stockDepletion.count({where:{claimType:"pos_draft"}}),1);
  const replay=await api("POST","/admin/pos/cash-sales",admin,{
    ...request(hold.id),customerMode:"existing",customerUserId:"customer-a",
  },"pos-customer-existing-authorised");
  assert.equal(replay.status,200);
  assert.equal(replay.payload.data.id,sale.id);
  assert.equal(await db.posCashSale.count(),1);
});

test("named walk-in preserves escaped receipt name but never creates account",async()=>{
  const {hold}=await held();
  const admin=await token("admin-commerce@example.test");
  const before=await db.user.count();
  const name="  Ama <script>alert(1)</script>  ";
  const result=await api("POST","/admin/pos/cash-sales",admin,{
    ...request(hold.id),customerMode:"named",customerName:name,
  },"pos-customer-named-walkin");
  assert.equal(result.status,200,JSON.stringify(result.payload));
  const sale=result.payload.data;
  assert.equal(sale.customerMode,"named");
  assert.equal(sale.customerUserId,null);
  assert.equal(sale.customerName,name.trim());
  assert.equal(await db.user.count(),before);
  const saved=await db.posCashSale.findUniqueOrThrow({where:{id:sale.id}});
  assert.equal(saved.customerMode,"named");
  assert.equal(saved.customerUserId,null);
  assert.equal(saved.customerPhone,null);
  const html=await sales.printReceipt(sale.id);
  assert.match(html,/Ama &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.ok(!html.includes("<script>alert(1)</script>"));
});

test("rejects mismatched customer identity modes and supplied customer phone before handover",async()=>{
  const {hold}=await held();
  const admin=await token("admin-commerce@example.test");
  const invalid=[
    {customerMode:"existing"},
    {customerMode:"named"},
    {customerMode:"walk_in",customerUserId:"customer-a"},
    {customerMode:"existing",customerUserId:"customer-a",customerName:"Fake Identity"},
    {customerMode:"named",customerName:"A"},
    {customerMode:"walk_in",customerName:"Fake Name"},
    {customerPhone:"+233241234567"},
  ];
  for(let i=0;i<invalid.length;i++){
    const result=await api("POST","/admin/pos/cash-sales",admin,{
      ...request(hold.id),...invalid[i],
    },"pos-invalid-customer-mode-"+i);
    assert.equal(result.status,400,JSON.stringify(result.payload));
  }
  assert.equal(await db.posCashSale.count(),0);
  assert.equal(await db.stockDepletion.count({where:{claimType:"pos_draft"}}),0);
});

test("new POS receipts preserve sale-time company identity and never use renamed current profile",async()=>{
 const original=await db.businessProfile.findUniqueOrThrow({where:{id:"main"}});
 try{
  await db.businessProfile.update({where:{id:"main"},data:{businessName:"Adom & <Retail>",address:"Fixture address",supportPhone:"+233241111111",supportEmail:"shop@example.test",receiptFooter:"Thank you <customer>"}});
  const {hold}=await held();
  const sale=await sales.complete("admin-commerce","merchant-snapshot-001","merchant-print",request(hold.id));
  await db.businessProfile.update({where:{id:"main"},data:{businessName:"Renamed company",receiptFooter:"New footer"}});
  const html=await sales.printReceipt(sale.id);
  assert.ok(html.includes("Adom &amp; &lt;Retail&gt;"));
  assert.ok(html.includes("Thank you &lt;customer&gt;"));
  assert.ok(html.includes("shop@example.test"));
  assert.ok(!html.includes("Renamed company"));
  assert.ok(!html.includes("New footer"));
  assert.ok(!html.includes("VARIETY GROCERIES"));
  await assert.rejects(()=>db.posCashSale.update({where:{id:sale.id},data:{merchantSnapshot:{businessName:"Changed"}}}));
 }finally{
  const {id:_,updatedAt:__,...fields}=original;
  await db.businessProfile.update({where:{id:"main"},data:fields});
 }
});
