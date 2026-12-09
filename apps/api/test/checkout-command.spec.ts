import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { INestApplication } from "@nestjs/common";
import { createApplication } from "../src/bootstrap";
import { Database } from "../src/database/database";
import { commerceTestPassword, seedCommerceFixtures } from "./commerce-fixtures";

let app: INestApplication; let db: Database; let base: string;
const collectionBody = (quantity="1") => ({lines:[{variantId:"var-rice",quantity}],customerName:"Ama",customerPhone:"+233241111111",fulfilment:"collection",paymentMethod:"cash_counter"});
async function post(path:string,body:unknown,headers:Record<string,string>={}) { const r=await fetch(base+"/api/v1"+path,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)}); return {r,body:await r.json()}; }
async function native(email:string){ const x=await post("/auth/sessions",{email,password:commerceTestPassword,client:"native"},{origin:"http://localhost:3000"}); assert.equal(x.r.status,201); return x.body.data.accessToken as string; }
async function guest(){ const q=await post("/checkout/quote",{lines:[{variantId:"var-rice",quantity:"1"}]}); assert.equal(q.r.status,200); const cookies=(q.r.headers as any).getSetCookie?.()??[q.r.headers.get("set-cookie")]; const cookie=cookies.filter(Boolean).map((x:string)=>x.split(";")[0]).join("; "); const csrf=/vg_guest_csrf=([^;]+)/.exec(cookie)?.[1]; assert.ok(csrf); return {cookie,csrf}; }
async function complete(body:any,key:string,headers:Record<string,string>={}) { return post("/checkout/complete",body,{origin:"http://localhost:3000","idempotency-key":key,...headers}); }
before(async()=>{app=await createApplication();await app.listen(0,"127.0.0.1");base=await app.getUrl();db=app.get(Database);}); beforeEach(async()=>{await seedCommerceFixtures(db);}); after(async()=>{await app.close();});

test("first guest complete bootstraps capability but creates no commerce state",async()=>{const x=await complete(collectionBody(),"guest-first-1"); assert.equal(x.r.status,403); assert.match(x.r.headers.get("set-cookie")??"",/vg_guest=/); assert.deepEqual(await Promise.all([db.order.count(),db.reservation.count(),db.deliverySlotBooking.count(),db.idempotency.count()]),[0,0,0,0]);});

test("guest checkout atomically snapshots lines reserves stock and replays without secret persistence",async()=>{const g=await guest(); const h={cookie:g.cookie,"x-csrf-token":g.csrf}; const x=await complete(collectionBody("1.005"),"guest-replay-1",h); assert.equal(x.r.status,201); assert.match(x.body.data.verificationCode,/^[0-9A-HJKMNP-TV-Z]{10}$/); const order=await db.order.findUniqueOrThrow({where:{id:x.body.data.orderId},include:{lines:true}}); assert.equal(order.guestSessionId!==null,true); assert.equal(order.subtotalMinor,200); assert.equal(order.paymentStatus,"unpaid"); assert.equal(order.lines[0].unitPriceMinor,199); const holds=await db.reservation.findMany({where:{claimId:order.id,state:"active"}}); assert.ok(holds.length>=1); assert.equal(new Set(holds.map(r=>r.expiresAt.toISOString())).size,1); const replay=await complete(collectionBody("1.005"),"guest-replay-1",h); assert.equal(replay.r.status,201); assert.deepEqual(replay.body.data,x.body.data); assert.equal(await db.order.count(),1); const idem=await db.idempotency.findFirstOrThrow(); const persisted=JSON.stringify(idem.outcome); assert.ok(!persisted.includes(x.body.data.verificationCode)); assert.ok(!persisted.includes(g.csrf)); const changed=await complete(collectionBody("2"),"guest-replay-1",h); assert.equal(changed.r.status,409);});

test("authenticated delivery checkout owns address books slot and preserves policy/status dimensions",async()=>{const token=await native("customer-a@example.test"); const body={lines:[{variantId:"var-rice",quantity:"6"}],customerName:"Ama",customerPhone:"+233241111111",customerId:"customer-a",fulfilment:"delivery",zoneId:"zone-required",slotId:"slot-future",addressId:"address-a",paymentMethod:"cash_on_delivery"}; const x=await complete(body,"customer-delivery-1",{authorization:"Bearer "+token}); assert.equal(x.r.status,201); assert.equal(x.body.data.paymentRequired,false); const order=await db.order.findUniqueOrThrow({where:{id:x.body.data.orderId},include:{deliveryAddress:true,slotBooking:true}}); assert.equal(order.customerUserId,"customer-a"); assert.equal(order.customerEmail,"customer-a@example.test"); assert.equal(order.deliveryAddress?.street,"A Street"); assert.equal(order.slotBooking?.state,"active"); assert.equal(order.paymentStatus,"unpaid"); assert.equal(await db.shipment.count({where:{orderId:order.id}}),0); assert.equal(await db.auditEvent.count({where:{entityId:order.id}})>=3,true); assert.equal(await db.outboxEvent.count({where:{aggregateId:order.id}})>=3,true);});


test("checkout snapshots explicit contact email and never fabricates one for a phone-only customer",async()=>{
  const token=await native("customer-a@example.test"); const auth={authorization:"Bearer "+token};
  const explicit=await complete({...collectionBody(),customerEmail:"  Checkout.Contact@Example.test  "},"customer-email-explicit",auth);
  assert.equal(explicit.r.status,201);
  assert.equal((await db.order.findUniqueOrThrow({where:{id:explicit.body.data.orderId}})).customerEmail,"checkout.contact@example.test");
  await db.user.update({where:{id:"customer-a"},data:{email:null,phone:"+233241111111"}});
  const phoneOnly=await complete({...collectionBody(),customerPhone:"+233241111111"},"customer-email-phone-only",auth);
  assert.equal(phoneOnly.r.status,201);
  assert.equal((await db.order.findUniqueOrThrow({where:{id:phoneOnly.body.data.orderId}})).customerEmail,null);
});

test("checkout rejects forged ownership and invalid fulfilment payment slot policy without partial effects",async()=>{const token=await native("customer-a@example.test"); const auth={authorization:"Bearer "+token}; const cases:[any,number][]=[
[{...collectionBody(),customerId:"customer-b"},403],
[{...collectionBody(),fulfilment:"delivery",paymentMethod:"cash_counter",zoneId:"zone-required",slotId:"slot-future",addressId:"address-a"},400],
[{...collectionBody(),paymentMethod:"cash_on_delivery"},400],
[{...collectionBody(),fulfilment:"delivery",paymentMethod:"mobile_money",zoneId:"zone-required",addressId:"address-a"},400],
[{...collectionBody(),fulfilment:"delivery",paymentMethod:"mobile_money",zoneId:"zone-none",slotId:"slot-future",addressId:"address-a"},400],
[{...collectionBody(),fulfilment:"delivery",paymentMethod:"mobile_money",zoneId:"zone-optional",addressId:"address-b"},403],
]; let i=0; for(const [body,status] of cases){const x=await complete(body,"invalid-case-"+(i++),auth);assert.equal(x.r.status,status);} assert.equal(await db.order.count(),0); assert.equal(await db.reservation.count(),0); assert.equal(await db.idempotency.count(),0);});

test("two customer scopes racing final stock produce exactly one durable order",async()=>{await db.stockLot.update({where:{id:"lot-salt"},data:{quantity:"1"}}); const [a,b]=await Promise.all([native("customer-a@example.test"),native("customer-b@example.test")]); const body=(name:string)=>({lines:[{variantId:"var-salt",quantity:"1"}],customerName:name,customerPhone:"+233241111111",fulfilment:"collection",paymentMethod:"cash_counter"}); const rs=await Promise.all([complete(body("A"),"final-stock-a",{authorization:"Bearer "+a}),complete(body("B"),"final-stock-b",{authorization:"Bearer "+b})]); assert.deepEqual(rs.map(x=>x.r.status).sort(),[201,409]); assert.equal(await db.order.count(),1); assert.equal(await db.reservation.count({where:{state:"active"}}),1);});

test("multi-line stock failure and order outbox failure roll back the whole checkout transaction",async()=>{const token=await native("customer-a@example.test"); const auth={authorization:"Bearer "+token}; const bad={...collectionBody(),lines:[{variantId:"var-rice",quantity:"1"},{variantId:"var-salt",quantity:"99"}]}; const a=await complete(bad,"rollback-stock",auth); assert.equal(a.r.status,409); assert.deepEqual(await Promise.all([db.order.count(),db.reservation.count(),db.idempotency.count()]),[0,0,0]); await db.$executeRawUnsafe(`CREATE FUNCTION reject_order_created() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.type='order.created' THEN RAISE EXCEPTION 'order outbox fault'; END IF; RETURN NEW; END; $$`); await db.$executeRawUnsafe(`CREATE TRIGGER reject_order_created BEFORE INSERT ON "OutboxEvent" FOR EACH ROW EXECUTE FUNCTION reject_order_created()`); try { const b=await complete(collectionBody(),"rollback-outbox",auth); assert.equal(b.r.status,500); assert.deepEqual(await Promise.all([db.order.count(),db.reservation.count(),db.idempotency.count()]),[0,0,0]); } finally { await db.$executeRawUnsafe(`DROP TRIGGER reject_order_created ON "OutboxEvent"`); await db.$executeRawUnsafe(`DROP FUNCTION reject_order_created()`); }});

test("same actor and key races replay one order while key scopes remain independent",async()=>{const a=await native("customer-a@example.test"); const body=collectionBody(); const h={authorization:"Bearer "+a}; const rs=await Promise.all([complete(body,"same-key-race",h),complete(body,"same-key-race",h)]); assert.deepEqual(rs.map(x=>x.r.status),[201,201]); assert.deepEqual(rs[0].body.data,rs[1].body.data); assert.equal(await db.order.count(),1); const b=await native("customer-b@example.test"); const other=await complete({...body,customerName:"Kojo"},"same-key-race",{authorization:"Bearer "+b}); assert.equal(other.r.status,201); assert.equal(await db.order.count(),2);});

test("REST replay header is authoritative and valid electronic delivery policies fail closed without a provider",async()=>{const token=await native("customer-a@example.test"); const auth={authorization:"Bearer "+token}; const mismatch=await post("/checkout/complete",{...collectionBody(),idempotencyKey:"body-key-123"},{origin:"http://localhost:3000","idempotency-key":"header-key-123",...auth}); assert.equal(mismatch.r.status,409); for(const [zone,address,key] of [["zone-optional","address-a","optional-no-slot"],["zone-none","address-a","none-no-slot"]] as const){const x=await complete({...collectionBody(),fulfilment:"delivery",paymentMethod:"mobile_money",zoneId:zone,addressId:address},key,auth); assert.equal(x.r.status,503); assert.equal(x.body.error.code,"UNAVAILABLE");} assert.equal(await db.order.count(),0);});

test("order audit failure rolls back order lines holds and replay record",async()=>{const token=await native("customer-a@example.test"); await db.$executeRawUnsafe(`CREATE FUNCTION reject_order_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='order.created' THEN RAISE EXCEPTION 'order audit fault'; END IF; RETURN NEW; END; $$`); await db.$executeRawUnsafe(`CREATE TRIGGER reject_order_audit BEFORE INSERT ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION reject_order_audit()`); try {const x=await complete(collectionBody(),"rollback-audit",{authorization:"Bearer "+token}); assert.equal(x.r.status,500); assert.deepEqual(await Promise.all([db.order.count(),db.orderLine.count(),db.reservation.count(),db.idempotency.count()]),[0,0,0,0]);} finally {await db.$executeRawUnsafe(`DROP TRIGGER reject_order_audit ON "AuditEvent"`); await db.$executeRawUnsafe(`DROP FUNCTION reject_order_audit()`);} });

test("checkout fails closed when the configured commerce stock location becomes inactive",async()=>{
  const token=await native("customer-a@example.test"); await db.location.update({where:{id:"loc_accra"},data:{active:false}});
  const x=await complete(collectionBody(),"closed-location",{authorization:"Bearer "+token});
  assert.equal(x.r.status,503); assert.equal(x.body.error.code,"UNAVAILABLE");
  assert.deepEqual(await Promise.all([db.order.count(),db.reservation.count(),db.idempotency.count()]),[0,0,0]);
});


test("order SMS opt-in is atomic, replay-safe and never inferred from a phone number", async () => {
  const g = await guest();
  const h = {cookie:g.cookie,"x-csrf-token":g.csrf};
  const input = {...collectionBody(), customerPhone:"0241111111", smsUpdatesOptIn:true};
  const result = await complete(input,"order-sms-optin-001",h);
  assert.equal(result.r.status,201);
  const id = result.body.data.orderId;
  const consent = await db.orderSmsConsent.findUniqueOrThrow({where:{orderId:id}});
  assert.equal(consent.policyVersion,"order-sms-v1");
  assert.equal((await db.order.findUniqueOrThrow({where:{id}})).customerPhone,"+233241111111");
  const { customerDestinationFingerprint } = await import("../src/notifications/customer-message-crypto");
  assert.equal(consent.recipientFingerprint,customerDestinationFingerprint("+233241111111"));
  assert.equal(consent.revokedAt,null);
  const event = await db.outboxEvent.findFirstOrThrow({where:{aggregateId:id,type:"order.created"}});
  assert.ok(consent.recordedAt.getTime() <= event.createdAt.getTime());
  const replay = await complete({...input,customerPhone:"+233241111111"},"order-sms-optin-001",h);
  assert.equal(replay.r.status,201);
  assert.deepEqual(replay.body.data,result.body.data);
  const changed = await complete({...input,smsUpdatesOptIn:false},"order-sms-optin-001",h);
  assert.equal(changed.r.status,409);
  for (const [key,body] of [
    ["order-sms-optout-001",{...collectionBody(),smsUpdatesOptIn:false}],
    ["order-sms-absent-001",collectionBody()],
  ] as const) {
    const created = await complete(body,key,h);
    assert.equal(created.r.status,201);
    assert.equal(await db.orderSmsConsent.findUnique({where:{orderId:created.body.data.orderId}}),null);
  }
  assert.equal(await db.orderSmsConsent.count(),1);
});

test("stock withdrawal after a successful quote reports exact named quantities and rolls back the order",async()=>{
 const g=await guest();const h={cookie:g.cookie,"x-csrf-token":g.csrf};
 const body={...collectionBody(),lines:[{variantId:"var-salt",quantity:"5"}]};
 const quote=await post("/checkout/quote",{lines:body.lines},h);assert.equal(quote.body.data.ok,true);
 await db.stockLot.update({where:{id:"lot-salt"},data:{quantity:"3"}});
 const rejected=await complete(body,"stale-stock-five",h);assert.equal(rejected.r.status,409);
 assert.equal(rejected.body.error.code,"OUT_OF_STOCK");
 assert.deepEqual(rejected.body.error.details.conflicts,[{variantId:"var-salt",requested:"5",available:"3",productName:"Fixture Salt",variantName:"Salt pack"}]);
 assert.deepEqual(await Promise.all([db.order.count(),db.reservation.count(),db.idempotency.count()]),[0,0,0]);
 const corrected=await complete({...body,lines:[{variantId:"var-salt",quantity:"3"}]},"corrected-stock-three",h);
 assert.equal(corrected.r.status,201);assert.equal(await db.order.count(),1);
});

test("checkout captures immutable server-owned Ghana currency and source location",async()=>{
 const g=await guest();const h={cookie:g.cookie,"x-csrf-token":g.csrf};
 const created=await complete(collectionBody(),"market-snapshot-1",h);
 assert.equal(created.r.status,201);
 const id=created.body.data.orderId;
 const row=await db.order.findUniqueOrThrow({where:{id}});
 assert.equal(row.marketCountry,"GH");
 assert.equal(row.currency,"GHS");
 assert.equal(row.sourceLocationId,"loc_accra");
 for(const data of [{currency:"NGN"},{marketCountry:"NG"},{sourceLocationId:"loc_inactive"}])
  await assert.rejects(()=>db.order.update({where:{id},data}));
 const same=await db.order.findUniqueOrThrow({where:{id}});
 assert.equal(same.currency,"GHS");
 assert.equal(same.sourceLocationId,"loc_accra");
 const forged=await complete({...collectionBody(),currency:"NGN",sourceLocationId:"loc_inactive"},"market-forged-1",h);
 assert.equal(forged.r.status,400);
 assert.equal(await db.order.count(),1);
});

test("controlled product withdrawal preserves stock, blocks open checkout and replays exact evidence",async()=>{
 const old=process.env.CATALOGUE_WITHDRAWAL_ENABLED;
 const admin=await native("admin-commerce@example.test"),customer=await native("customer-a@example.test");
 const auth={authorization:"Bearer "+customer},staff={authorization:"Bearer "+admin};
 const payload=(id:string,name:string)=>({action:"withdraw",expectedPublished:true,expectedProductName:name,expectedVariantIds:[id],confirmedWithdrawal:true,note:"Reviewed synthetic product withdrawal"});
 const save=(productId:string,body:unknown,key:string,headers=staff)=>post("/admin/catalog/products/"+productId+"/setup",body,{...headers,"idempotency-key":key});
 try{
  process.env.CATALOGUE_WITHDRAWAL_ENABLED="false";
  const salt=payload("var-salt","Fixture Salt"),rice=payload("var-rice","Fixture Rice");
  assert.equal((await save("product-salt",salt,"withdraw-disabled")).r.status,503);
  process.env.CATALOGUE_WITHDRAWAL_ENABLED="true";
  assert.equal((await save("product-salt",salt,"withdraw-customer",auth)).r.status,403);
  assert.equal((await save("product-salt",{...salt,expectedProductName:"Stale"},"withdraw-stale")).r.status,409);
  const created=await complete(collectionBody(),"withdraw-open-order",auth);assert.equal(created.r.status,201);
  assert.equal((await save("product-rice",rice,"withdraw-open-rice")).r.status,409);
  const original=await db.stockLot.findUniqueOrThrow({where:{id:"lot-salt"}});
  const before=await db.reservation.count();
  const first=await save("product-salt",salt,"withdraw-salt-1");assert.equal(first.r.status,201,JSON.stringify(first.body));
  assert.deepEqual(first.body.data,{productId:"product-salt",published:false});
  assert.deepEqual((await save("product-salt",salt,"withdraw-salt-1")).body.data,first.body.data);
  assert.equal((await save("product-salt",{...salt,note:"Different synthetic reason"},"withdraw-salt-1")).r.status,409);
  assert.equal((await db.variant.findUniqueOrThrow({where:{id:"var-salt"}})).active,true);
  assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot-salt"}})).quantity.toString(),original.quantity.toString());
  assert.equal(await db.reservation.count(),before);
  assert.equal(await db.auditEvent.count({where:{entityId:"product-salt",action:"catalog.product.withdrawn"}}),1);
  assert.equal((await complete({...collectionBody(),lines:[{variantId:"var-salt",quantity:"1"}]},"withdrawn-checkout",auth)).r.status,404);
  assert.deepEqual((await complete(collectionBody(),"withdraw-open-order",auth)).body.data,created.body.data);
 }finally{if(old===undefined)delete process.env.CATALOGUE_WITHDRAWAL_ENABLED;else process.env.CATALOGUE_WITHDRAWAL_ENABLED=old;}
});

test("new checkout racing publication withdrawal either reserves first or fails closed",async()=>{
 const old=process.env.CATALOGUE_WITHDRAWAL_ENABLED;
 const admin=await native("admin-commerce@example.test"),customer=await native("customer-a@example.test");
 try{
  process.env.CATALOGUE_WITHDRAWAL_ENABLED="true";
  const [withdrawal,checkout]=await Promise.all([
   post("/admin/catalog/products/product-rice/setup",{action:"withdraw",expectedPublished:true,expectedProductName:"Fixture Rice",expectedVariantIds:["var-rice"],confirmedWithdrawal:true,note:"Reviewed synthetic race withdrawal"},{authorization:"Bearer "+admin,"idempotency-key":"withdraw-race-1"}),
   complete(collectionBody(),"checkout-withdraw-race",{authorization:"Bearer "+customer}),
  ]);
  const product=await db.product.findUniqueOrThrow({where:{id:"product-rice"}});
  if(withdrawal.r.status===201){assert.equal(checkout.r.status,404);assert.equal(product.published,false);assert.equal(await db.order.count(),0);assert.equal(await db.reservation.count(),0);}
  else{assert.equal(withdrawal.r.status,409,JSON.stringify(withdrawal.body));assert.equal(checkout.r.status,201,JSON.stringify(checkout.body));assert.equal(product.published,true);assert.equal(await db.order.count(),1);assert.ok(await db.reservation.count()>0);}
 }finally{if(old===undefined)delete process.env.CATALOGUE_WITHDRAWAL_ENABLED;else process.env.CATALOGUE_WITHDRAWAL_ENABLED=old;}
});

test("operational evidence is administrator-only, counts expired claims and redacts external delivery evidence",async()=>{
 const token=await native("customer-a@example.test"),admin=await native("admin-commerce@example.test");
 const auth={authorization:"Bearer "+token},staff={authorization:"Bearer "+admin};
 const created=await complete(collectionBody(),"operational-evidence-order",auth);assert.equal(created.r.status,201);
 const id=created.body.data.orderId;
 // Fixture only: expire the existing claim without changing its active state.
 await db.reservation.updateMany({where:{claimId:id},data:{expiresAt:new Date(Date.now()-60000)}});
 const before=await db.reservation.count({where:{claimId:id,state:"active"}});
 assert.ok(before>0);
 const statuses=[["sending","accepted_awaiting_delivery"],["sending","provider_outcome_unknown"],["sending","attempt_started"],["suppressed","dispatch_evidence_invalid"]] as const;
 const fixtureIds=statuses.map((_,i)=>"operational-evidence-message-"+i);
 await db.customerMessageDelivery.createMany({data:statuses.map(([status,lastErrorCode],i)=>({id:fixtureIds[i],sourceEventId:fixtureIds[i],channel:"sms",recipientFingerprint:"synthetic-private-fingerprint-"+i,recipientEncrypted:"synthetic-private-recipient-"+i,templateKey:"synthetic-template",status,attempts:status==="sending"?1:0,lastErrorCode,providerMessageId:i===0?"synthetic-private-provider":null}))});
 const get=async(headers:Record<string,string>={})=>{const r=await fetch(base+"/api/v1/admin/reports/operational-evidence",{headers});return {r,body:await r.json()};};
 assert.equal((await get()).r.status,401);assert.equal((await get(auth)).r.status,403);
 const result=await get(staff);assert.equal(result.r.status,200,JSON.stringify(result.body));
 const data=result.body.data;
 assert.equal(data.scope,"connected_database_current");
 assert.ok(data.expiredClaims.reservationRows>=before);
 assert.ok(data.expiredClaims.otherOrders>=1);
 const sms=data.messages.find((x:any)=>x.channel==="sms");
 assert.ok(sms.acceptedAwaitingDelivery>=1&&sms.outcomeUnknown>=1&&sms.attemptStarted>=1&&sms.suppressed>=1);
 assert.equal(sms.total,sms.pending+sms.acceptedAwaitingDelivery+sms.outcomeUnknown+sms.attemptStarted+sms.otherSending+sms.delivered+sms.failed+sms.suppressed);
 assert.doesNotMatch(JSON.stringify(data),/synthetic-private|recipientEncrypted|providerMessageId/);
 assert.equal(await db.reservation.count({where:{claimId:id,state:"active"} }),before);
 assert.equal(await db.customerMessageDelivery.count({where:{id:{in:fixtureIds}}}),4);
});


test("accepted checkout prices reject stale product and delivery totals without partial order state", async () => {
  const token = await native("customer-a@example.test");
  const auth = { authorization: "Bearer " + token };
  const body = { ...collectionBody("1"), expectedPrice: { subtotalMinor: 199, deliveryFeeMinor: 0 } };
  await db.variant.update({ where: { id: "var-rice" }, data: { priceMinor: 249 } });
  const stale = await complete(body, "price-stale-product-001", auth);
  assert.equal(stale.r.status, 409);
  assert.equal(stale.body.error.code, "CHECKOUT_PRICE_CHANGED");
  assert.deepEqual(stale.body.error.details, { subtotalMinor: 249, deliveryFeeMinor: 0, totalMinor: 249 });
  const zone = await db.deliveryZone.findUniqueOrThrow({ where: { id: "zone-required" } });
  const delivery = { ...collectionBody("6"), fulfilment: "delivery", zoneId: zone.id,
    slotId: "slot-future", addressId: "address-a", paymentMethod: "cash_on_delivery",
    expectedPrice: { subtotalMinor: 1494, deliveryFeeMinor: zone.feeMinor } };
  await db.deliveryZone.update({ where: { id: zone.id }, data: { feeMinor: zone.feeMinor + 100 } });
  const staleDelivery = await complete(delivery, "price-stale-delivery-001", auth);
  assert.equal(staleDelivery.r.status, 409);
  assert.equal(staleDelivery.body.error.code, "CHECKOUT_PRICE_CHANGED");
  assert.deepEqual(staleDelivery.body.error.details, { subtotalMinor: 1494, deliveryFeeMinor: zone.feeMinor + 100, totalMinor: 1594 + zone.feeMinor });
  assert.deepEqual(await Promise.all([db.order.count(), db.reservation.count(), db.deliverySlotBooking.count(), db.paymentAttempt.count(), db.idempotency.count()]), [0, 0, 0, 0, 0]);
  const accepted = { ...body, expectedPrice: { subtotalMinor: 249, deliveryFeeMinor: 0 } };
  const created = await complete(accepted, "price-accepted-product-001", auth);
  assert.equal(created.r.status, 201);
  await db.variant.update({ where: { id: "var-rice" }, data: { priceMinor: 299 } });
  const replay = await complete(accepted, "price-accepted-product-001", auth);
  assert.equal(replay.r.status, 201);
  assert.deepEqual(replay.body.data, created.body.data);
  const changed = await complete({ ...accepted, expectedPrice: { subtotalMinor: 299, deliveryFeeMinor: 0 } }, "price-accepted-product-001", auth);
  assert.equal(changed.r.status, 409);
  assert.equal(changed.body.error.code, "IDEMPOTENCY_CONFLICT");
  assert.equal(await db.order.count(), 1);
  assert.equal((await db.order.findUniqueOrThrow({ where: { id: created.body.data.orderId } })).totalMinor, 249);
});
