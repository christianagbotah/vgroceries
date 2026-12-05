import { after,before,beforeEach,test } from "node:test";
import assert from "node:assert/strict";
import type { INestApplication } from "@nestjs/common";
import { createApplication } from "../src/bootstrap";
import { Database } from "../src/database/database";
import { readConfig } from "../src/config";
import {customerDestinationFingerprint} from "../src/notifications/customer-message-crypto";
import { commerceTestPassword,seedCommerceFixtures } from "./commerce-fixtures";
let app:INestApplication,second:INestApplication,db:Database; let base:string,secondBase:string;
async function post(url:string,path:string,body:any,headers:Record<string,string>={}){const r=await fetch(url+"/api/v1"+path,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});return{r,body:await r.json()};}
async function get(url:string,path:string,headers:Record<string,string>={}){const r=await fetch(url+"/api/v1"+path,{headers});return{r,body:await r.json()};}
async function native(email:string){const x=await post(base,"/auth/sessions",{email,password:commerceTestPassword,client:"native"},{origin:"http://localhost:3000"});assert.equal(x.r.status,201);return x.body.data.accessToken as string;}
async function guest(){const q=await post(base,"/checkout/quote",{lines:[{variantId:"var-rice",quantity:"1"}]});const cookies=(q.r.headers as any).getSetCookie?.()??[q.r.headers.get("set-cookie")];const cookie=cookies.filter(Boolean).map((x:string)=>x.split(";")[0]).join("; ");const match=/vg_guest_csrf=([^;]+)/.exec(cookie);assert.ok(match);const csrf=match[1];return{cookie,csrf};}
async function complete(headers:Record<string,string>,key:string,name="Ama"){return post(base,"/checkout/complete",{lines:[{variantId:"var-rice",quantity:"1"}],customerName:name,customerPhone:"+233241111111",fulfilment:"collection",paymentMethod:"cash_counter"},{origin:"http://localhost:3000","idempotency-key":key,...headers});}
before(async()=>{app=await createApplication();second=await createApplication();await app.listen(0,"127.0.0.1");await second.listen(0,"127.0.0.1");base=await app.getUrl();secondBase=await second.getUrl();db=app.get(Database);}); beforeEach(async()=>{await seedCommerceFixtures(db);}); after(async()=>{await second.close();await app.close();});

test("guest and customer order status is owner-only and guessed ids reveal nothing",async()=>{const ga=await guest();const a=await complete({cookie:ga.cookie,"x-csrf-token":ga.csrf},"guest-a-read");const gb=await guest();assert.equal((await get(base,"/orders/"+a.body.data.orderId,{cookie:gb.cookie})).r.status,404);assert.equal((await get(base,"/orders/"+a.body.data.orderId)).r.status,401);const ta=await native("customer-a@example.test"),tb=await native("customer-b@example.test");const ca=await complete({authorization:"Bearer "+ta},"customer-a-read");assert.equal((await get(base,"/orders/"+ca.body.data.orderId,{authorization:"Bearer "+tb})).r.status,404);assert.equal((await get(base,"/orders/not-a-real-order",{authorization:"Bearer "+ta})).r.status,404);});

test("customer list is bounded to authenticated owner and compatibility customerId cannot grant authority",async()=>{const a=await native("customer-a@example.test"),b=await native("customer-b@example.test");await complete({authorization:"Bearer "+a},"list-a-001");await complete({authorization:"Bearer "+b},"list-b-001","Kojo");const own=await get(base,"/account/orders?customerId=customer-a&page=1&perPage=10",{authorization:"Bearer "+a});assert.equal(own.r.status,200);assert.equal(own.body.data.length,1);assert.equal(own.body.data[0].lineCount,1);assert.equal((await get(base,"/account/orders?customerId=customer-b",{authorization:"Bearer "+a})).r.status,403);const admin=await native("admin-commerce@example.test");assert.equal((await get(base,"/account/orders",{authorization:"Bearer "+admin})).r.status,403);});

test("public projection never exposes stock lots verification secrets or fabricated subsystems",async()=>{const a=await native("customer-a@example.test");const x=await complete({authorization:"Bearer "+a},"projection-a");const r=await get(base,"/orders/"+x.body.data.orderId,{authorization:"Bearer "+a});assert.equal(r.r.status,200);assert.equal(r.body.data.verificationCode,undefined);assert.deepEqual(r.body.data.paymentAttempts,[]);assert.deepEqual(r.body.data.returns,[]);assert.deepEqual(r.body.data.notes,[]);assert.equal(r.body.data.job,undefined);assert.deepEqual(r.body.data.lines[0].allocations,[]);const text=JSON.stringify(r.body.data);assert.ok(!text.includes("lot-rice"));assert.ok(!text.includes("verificationCodeHash"));assert.ok(!text.includes("AuditEvent"));});

test("expired guest capability immediately loses order ownership",async()=>{const g=await guest();const x=await complete({cookie:g.cookie,"x-csrf-token":g.csrf},"guest-expire");const order=await db.order.findUniqueOrThrow({where:{id:x.body.data.orderId}});await db.guestCheckoutSession.update({where:{id:order.guestSessionId!},data:{expiresAt:new Date(0)}});assert.equal((await get(base,"/orders/"+order.id,{cookie:g.cookie})).r.status,401);});

test("tracking accepts reference plus code while wrong reference and code are indistinguishable and secret-free",async()=>{const a=await native("customer-a@example.test");const x=await complete({authorization:"Bearer "+a},"track-good");const good=await post(base,"/orders/track",{reference:x.body.data.reference,code:x.body.data.verificationCode});assert.equal(good.r.status,200);assert.equal(good.body.data.id,x.body.data.orderId);const wrong1=await post(base,"/orders/track",{reference:"VG-NOT-THERE",code:"0000000000"});const wrong2=await post(base,"/orders/track",{reference:x.body.data.reference,code:"0000000000"});assert.equal(wrong1.r.status,403);assert.equal(wrong2.r.status,403);assert.deepEqual(wrong1.body.error,wrong2.body.error);const stored=JSON.stringify(await db.trackingThrottle.findMany())+JSON.stringify(await db.auditEvent.findMany({where:{action:"security.order_track_failed"}}));assert.ok(!stored.includes("0000000000"));assert.ok(!stored.includes(x.body.data.verificationCode));});

test("tracking failure limit is durable across API instances",async()=>{for(let i=0;i<5;i++){const x=await post(i%2?secondBase:base,"/orders/track",{reference:"VG-RATE-LIMIT",code:"0000000000"});assert.equal(x.r.status,403);}const blocked=await post(secondBase,"/orders/track",{reference:"VG-RATE-LIMIT",code:"0000000000"});assert.equal(blocked.r.status,429);const audit=await db.auditEvent.findMany({where:{action:"security.order_track_failed"}});assert.ok(audit.some((x:any)=>(x.details as any)?.outcome==="rate_limited"));assert.ok(!JSON.stringify(audit).includes("0000000000"));});

test("orders created under retained verification key remain trackable after active-key rotation",async()=>{const a=await native("customer-a@example.test");const x=await complete({authorization:"Bearer "+a},"rotation-order");const e={...process.env,ORDER_VERIFICATION_ACTIVE_VERSION:"2",ORDER_VERIFICATION_KEYS:JSON.stringify({1:"11".repeat(32),2:"22".repeat(32)})};const rotated=await createApplication(readConfig(e));await rotated.listen(0,"127.0.0.1");try{const u=await rotated.getUrl();const tracked=await post(u,"/orders/track",{reference:x.body.data.reference,code:x.body.data.verificationCode});assert.equal(tracked.r.status,200);}finally{await rotated.close();}});

test("customer account summary/profile are session-owned and expose persisted account identity",async()=>{assert.equal((await get(base,"/account/summary")).r.status,401);const admin=await native("admin-commerce@example.test");assert.equal((await get(base,"/account/summary",{authorization:"Bearer "+admin})).r.status,403);const token=await native("customer-a@example.test");const summary=await get(base,"/account/summary",{authorization:"Bearer "+token});assert.equal(summary.r.status,200);assert.equal(summary.body.data.customer.id,"customer-a");assert.equal(summary.body.data.customer.phone,"+233241111111");assert.equal(summary.body.data.addresses[0].ghanaPostGps,"GA-123-4567");assert.equal(summary.body.data.returnsCount,0);const profile=await get(base,"/account/profile",{authorization:"Bearer "+token});assert.equal(profile.r.status,200);assert.equal(profile.body.data.customer.email,"customer-a@example.test");});

test("customer profile update persists normalized identity and rejects conflicts",async()=>{const token=await native("customer-a@example.test");const h={authorization:"Bearer "+token,origin:"http://localhost:3000"};const updated=await post(base,"/account/profile",{name:"  Ama Mensah  ",phone:"+233 24 999 0000",email:"AMA.NEW@EXAMPLE.TEST"},h);assert.equal(updated.r.status,200);assert.equal(updated.body.data.customer.name,"Ama Mensah");assert.equal(updated.body.data.customer.phone,"+233249990000");assert.equal(updated.body.data.customer.email,"ama.new@example.test");const reread=await get(base,"/account/profile",{authorization:"Bearer "+token});assert.equal(reread.body.data.customer.phone,"+233249990000");assert.equal(await db.auditEvent.count({where:{actorId:"customer-a",action:"account.profile_updated"}}),1);assert.equal(await db.outboxEvent.count({where:{aggregateId:"customer-a",type:"account.profile_updated"}}),1);const bad=await post(base,"/account/profile",{name:"A",phone:"1",email:"bad"},h);assert.equal(bad.r.status,400);const conflict=await post(base,"/account/profile",{name:"Ama",phone:"+233241111111",email:"customer-b@example.test"},h);assert.equal(conflict.r.status,409);});

test("customer profile can clear optional email and cannot claim another customer phone",async()=>{const token=await native("customer-a@example.test");const h={authorization:"Bearer "+token,origin:"http://localhost:3000"};await db.user.update({where:{id:"customer-b"},data:{phone:"+233242222222"}});const cleared=await post(base,"/account/profile",{name:"Ama",phone:"024 999 0000",email:""},h);assert.equal(cleared.r.status,200);assert.equal(cleared.body.data.customer.phone,"+233249990000");assert.equal(cleared.body.data.customer.email,undefined);assert.equal((await db.user.findUniqueOrThrow({where:{id:"customer-a"}})).email,null);const conflict=await post(base,"/account/profile",{name:"Ama",phone:"024 222 2222"},h);assert.equal(conflict.r.status,409);});

test("web customer account restores CSRF from session lookup and requires it for profile mutation",async()=>{const login=await post(base,"/auth/sessions",{email:"customer-a@example.test",password:commerceTestPassword,client:"web"},{origin:"http://localhost:3000"});assert.equal(login.r.status,201);const cookies=(login.r.headers as any).getSetCookie?.()??[login.r.headers.get("set-cookie")];const cookie=cookies.filter(Boolean).map((x:string)=>x.split(";")[0]).join("; ");assert.ok(cookie.includes("vg_session="));const me=await get(base,"/auth/me",{cookie,origin:"http://localhost:3000"});assert.equal(me.r.status,200);assert.equal(me.body.data.actor.role,"customer");assert.match(me.body.data.csrfToken,/^[a-f0-9]{64}$/);const missing=await post(base,"/account/profile",{name:"Ama Web",phone:"+233241111111",email:"customer-a@example.test"},{cookie,origin:"http://localhost:3000"});assert.equal(missing.r.status,403);const updated=await post(base,"/account/profile",{name:"Ama Web",phone:"+233241111111",email:"customer-a@example.test"},{cookie,origin:"http://localhost:3000","x-csrf-token":me.body.data.csrfToken});assert.equal(updated.r.status,200);assert.equal(updated.body.data.customer.name,"Ama Web");});

test("order payment refresh and notification preferences reject foreign customer and guest principals",async()=>{
 const a=await native("customer-a@example.test"),b=await native("customer-b@example.test");
 const owner={authorization:"Bearer "+a},other={authorization:"Bearer "+b};
 const ga=await guest(),gb=await guest();
 const guestOwner={cookie:ga.cookie,"x-csrf-token":ga.csrf,origin:"http://localhost:3000"};
 const guestOther={cookie:gb.cookie,"x-csrf-token":gb.csrf,origin:"http://localhost:3000"};
 const customerOrder=await complete(owner,"owner-boundary-customer");
 const guestOrder=await complete(guestOwner,"owner-boundary-guest");
 for(const order of [customerOrder,guestOrder])assert.equal(order.r.status,201,JSON.stringify(order.body));
 for(const [orderId,authorized,foreign] of [
  [customerOrder.body.data.orderId as string,owner,[other,guestOther]],
  [guestOrder.body.data.orderId as string,guestOwner,[guestOther,other]],
 ] as const){
  const path="/orders/"+orderId;
  const email="owner-boundary@example.test",phone="+233241111111";
  await db.order.update({where:{id:orderId},data:{customerEmail:email}});
  await db.orderEmailConsent.create({data:{orderId,recipientFingerprint:customerDestinationFingerprint(email),policyVersion:"order-email-v1"}});
  await db.orderSmsConsent.create({data:{orderId,recipientFingerprint:customerDestinationFingerprint(phone),policyVersion:"order-sms-v1"}});
  const snapshot=async()=>({
   order:await db.order.findUniqueOrThrow({where:{id:orderId},include:{emailConsent:true,smsConsent:true}}),
   paymentAttempts:await db.paymentAttempt.count({where:{orderId}}),
   challenges:await db.customerOtpChallenge.count({where:{userId:orderId}}),
   events:await db.orderEvent.count({where:{orderId}}),
   audit:await db.auditEvent.count({where:{entityId:orderId}}),
   outbox:await db.outboxEvent.count({where:{aggregateId:orderId}}),
  });
  const before=await snapshot();
  for(const attacker of foreign){
   for(const channel of ["email","sms"]){
    const preference=path+"/"+channel+"-updates";
    assert.equal((await get(base,preference,attacker)).r.status,404);
    assert.equal((await post(base,preference,{action:"revoke"},attacker)).r.status,404);
   }
   assert.equal((await post(base,path,{},attacker)).r.status,404);
   assert.deepEqual(await snapshot(),before,"Foreign principal must not mutate order, consent, payment or notification evidence");
  }
  assert.equal((await get(base,path+"/email-updates",authorized)).body.data.state,"verification_required");
  assert.equal((await get(base,path+"/sms-updates",authorized)).body.data.state,"requested");
  assert.equal((await post(base,path+"/email-updates",{action:"revoke"},authorized)).r.status,200);
  assert.equal((await post(base,path+"/sms-updates",{action:"revoke"},authorized)).r.status,200);
  assert.equal((await get(base,path+"/email-updates",authorized)).body.data.state,"revoked");
  assert.equal((await get(base,path+"/sms-updates",authorized)).body.data.state,"revoked");
 }
});
