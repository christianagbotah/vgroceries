import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { INestApplication } from "@nestjs/common";
import { createApplication } from "../src/bootstrap";
import { readConfig } from "../src/config";
import { Database } from "../src/database/database";
import { commerceTestPassword, seedCommerceFixtures } from "./commerce-fixtures";
let app:INestApplication,db:Database,base:string;
const config=()=>readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:"http://localhost:3000",API_STOCK_LOCATION_ID:"loc_accra",API_INSECURE_COOKIES:"true",COMMERCE_LOCATION_ID:"loc_accra",CHECKOUT_PAYMENT_HOLD_MINUTES:"15",CHECKOUT_OFFLINE_HOLD_MINUTES:"1440",GUEST_CHECKOUT_TTL_MINUTES:"1440",ORDER_VERIFICATION_ACTIVE_VERSION:"1",ORDER_VERIFICATION_KEYS:JSON.stringify({1:"11".repeat(32)})});
async function request(method:string,path:string,input?:{token?:string;key?:string;body?:unknown}){const headers:Record<string,string>={};if(input?.token)headers.authorization=`Bearer ${input.token}`;if(input?.key)headers["idempotency-key"]=input.key;if(input&&Object.hasOwn(input,"body"))headers["content-type"]="application/json";const response=await fetch(`${base}/api/v1${path}`,{method,headers,body:input&&Object.hasOwn(input,"body")?JSON.stringify(input.body):undefined});return{response,body:await response.json()};}
async function native(email:string){const response=await fetch(`${base}/api/v1/auth/sessions`,{method:"POST",headers:{"content-type":"application/json",origin:"http://localhost:3000"},body:JSON.stringify({email,password:commerceTestPassword,client:"native"})});assert.equal(response.status,201);return(await response.json()).data.accessToken as string;}
async function rider(id:string){const hash=(await db.user.findUniqueOrThrow({where:{id:"customer-a"}})).passwordHash;const user=await db.user.create({data:{email:`rider-http-${id}@example.test`,name:`Rider HTTP ${id}`,passwordHash:hash,role:"rider"}});const profile=await db.riderProfile.create({data:{userId:user.id,phone:"+233241234580",kind:"in_house",vehicle:"motorcycle",availabilityState:"available",lastAvailabilityChangedAt:new Date()}});return{user,profile};}
async function job(ref:string,profileId:string){const consumed=new Date();const order=await db.order.create({data:{reference:ref,customerUserId:"customer-a",customerName:"Ama",customerPhone:"+233241111111",fulfilment:"delivery",zoneId:"zone-required",paymentMethod:"cash_on_delivery",paymentStatus:"unpaid",fulfilmentStatus:"dispatched",deliveryStatus:"assigned",subtotalMinor:1000,deliveryFeeMinor:100,totalMinor:1100,verificationKeyVersion:1,verificationCodeHash:"2".repeat(64),stockConsumedAt:consumed,deliveryAddress:{create:{label:"Drop",recipientName:"Ama",phone:"+233241111111",locality:"Accra",street:"Rider HTTP Street"}},lines:{create:{variantId:"var-rice",productId:"product-rice",productName:"Fixture Rice",variantName:"Weighted rice",unit:"kg",quantity:"1",unitPriceMinor:199,lineTotalMinor:199}}}});await db.fulfilmentRun.create({data:{orderId:order.id,locationId:"loc_accra",handedOverBy:"admin-commerce",handedOverAt:consumed,handoverKind:"dispatch"}});return db.deliveryJob.create({data:{orderId:order.id,assignmentKind:"rider",riderProfileId:profileId,status:"assigned",custodyState:"dispatch",assignedBy:"admin-commerce",assignedAt:new Date()}});}
before(async()=>{app=await createApplication(config());await app.listen(0,"127.0.0.1");base=await app.getUrl();db=app.get(Database);});beforeEach(async()=>seedCommerceFixtures(db));after(async()=>app.close());

test("rider HTTP derives identity from session and exposes the ten-path self-service surface",async()=>{const own=await rider("own"),foreignRider=await rider("foreign");const ownJob=await job("VG-RIDER-HTTP-OWN",own.profile.id);const foreignJob=await job("VG-RIDER-HTTP-FOREIGN",foreignRider.profile.id);const riderToken=await native(own.user.email!),admin=await native("admin-commerce@example.test");assert.equal((await request("GET","/rider/me")).response.status,401);assert.equal((await request("GET","/rider/me",{token:admin})).response.status,403);const me=await request("GET","/rider/me",{token:riderToken});assert.equal(me.response.status,200);assert.equal(me.body.data.riderProfileId,own.profile.id);assert.equal((await request("GET","/rider/jobs",{token:riderToken})).body.data.jobs.length,1);assert.equal((await request("GET",`/rider/jobs/${foreignJob.id}`,{token:riderToken})).response.status,404);assert.equal((await request("GET",`/rider/jobs/${ownJob.id}`,{token:riderToken})).response.status,200);assert.equal((await request("PUT","/rider/me/availability",{token:riderToken,body:{availability:"offline"}})).response.status,400);assert.equal((await request("PUT","/rider/me/availability",{token:riderToken,key:"rider-http-availability-001",body:{availability:"available"}})).response.status,200);assert.equal((await request("POST",`/rider/jobs/${ownJob.id}/notes`,{token:riderToken,key:"rider-http-note-001",body:{note:"At dispatch desk"}})).response.status,200);assert.equal((await request("POST",`/rider/jobs/${ownJob.id}/accept`,{token:riderToken,key:"rider-http-forged-001",body:{riderId:foreignRider.profile.id}})).response.status,400);assert.equal((await request("POST",`/rider/jobs/${ownJob.id}/accept`,{token:riderToken,key:"rider-http-accept-001",body:{}})).response.status,200);assert.equal((await request("POST",`/rider/jobs/${ownJob.id}/pickup`,{token:riderToken,key:"rider-http-pickup-001",body:{note:"sealed"}})).response.status,200);assert.equal((await request("POST",`/rider/jobs/${ownJob.id}/out-for-delivery`,{token:riderToken,key:"rider-http-out-001",body:{}})).response.status,200);const delivered=await request("POST",`/rider/jobs/${ownJob.id}/deliver`,{token:riderToken,key:"rider-http-deliver-001",body:{proof:{method:"signature",reference:"sig-http"}}});assert.equal(delivered.response.status,200);assert.equal((await db.order.findUniqueOrThrow({where:{id:ownJob.orderId}})).paymentStatus,"unpaid");const history=await request("GET","/rider/jobs?scope=history",{token:riderToken});assert.equal(history.response.status,200);assert.equal(history.body.data.jobs.some((x:any)=>x.jobId===ownJob.id),true);const failJob=await job("VG-RIDER-HTTP-FAIL",own.profile.id);assert.equal((await request("POST",`/rider/jobs/${failJob.id}/accept`,{token:riderToken,key:"rider-http-accept-002",body:{}})).response.status,200);const failed=await request("POST",`/rider/jobs/${failJob.id}/fail`,{token:riderToken,key:"rider-http-fail-001",body:{reason:"customer_unavailable",note:"no answer"}});assert.equal(failed.response.status,200);assert.equal(failed.body.data.deliveryStatus,"failed");});

test("every rider job command rejects foreign ownership without writing delivery or financial evidence",async()=>{
  const actor=await rider("boundary-actor"),owner=await rider("boundary-owner");
  const foreignJob=await job("VG-RIDER-HTTP-BOUNDARY",owner.profile.id);
  const token=await native(actor.user.email!),ownerToken=await native(owner.user.email!);
  const snapshot=async()=>({
    job:await db.deliveryJob.findUniqueOrThrow({where:{id:foreignJob.id},include:{events:true,proof:true,codCashDeclaration:true}}),
    order:await db.order.findUniqueOrThrow({where:{id:foreignJob.orderId}}),
    orderEvents:await db.orderEvent.count({where:{orderId:foreignJob.orderId}}),
    audit:await db.auditEvent.count({where:{actorId:actor.user.id}}),
    replay:await db.idempotency.count({where:{actorId:actor.user.id}}),
    outbox:await db.outboxEvent.count({where:{aggregateId:{in:[foreignJob.id,foreignJob.orderId]}}}),
  });
  const commands=[
    ["accept",{}],
    ["pickup",{note:"sealed"}],
    ["out-for-delivery",{}],
    ["deliver",{proof:{method:"signature",reference:"sig-foreign-http"}}],
    ["fail",{reason:"customer_unavailable",note:"no answer"}],
    ["notes",{note:"Foreign job note"}],
  ] as const;
  const baseline=await snapshot();
  for(const [action,body] of commands){
    const denied=await request("POST",`/rider/jobs/${foreignJob.id}/${action}`,{token,key:`foreign-boundary-${action}`,body});
    assert.equal(denied.response.status,404,`${action}: ${JSON.stringify(denied.body)}`);
    assert.deepEqual(await snapshot(),baseline,`Denied ${action} must not write evidence`);
  }
  // Drive the actual owner through the lifecycle so history privacy is tested
  // against a genuinely completed delivery, not an empty list.
  for(const [action,body] of commands.slice(0,4)){
    const result=await request("POST",`/rider/jobs/${foreignJob.id}/${action}`,{token:ownerToken,key:`owner-boundary-${action}`,body});
    assert.equal(result.response.status,200,`${action}: ${JSON.stringify(result.body)}`);
  }
  const ownHistory=await request("GET","/rider/jobs?scope=history",{token:ownerToken});
  assert.equal(ownHistory.response.status,200);
  assert.equal(ownHistory.body.data.jobs.some((x:any)=>x.jobId===foreignJob.id),true);
  const foreignHistory=await request("GET","/rider/jobs?scope=history",{token});
  assert.equal(foreignHistory.response.status,200);
  assert.equal(foreignHistory.body.data.jobs.some((x:any)=>x.jobId===foreignJob.id),false);
  assert.equal((await request("GET",`/rider/jobs/${foreignJob.id}`,{token})).response.status,404);
});

test("unassignment and reassignment revoke previously authorized rider command replays",async()=>{
  const original=await rider("replay-original"),replacement=await rider("replay-replacement");
  const assigned=await job("VG-RIDER-REPLAY-REVOCATION",original.profile.id);
  const token=await native(original.user.email!),newToken=await native(replacement.user.email!),admin=await native("admin-commerce@example.test");
  const path="/rider/jobs/"+assigned.id+"/notes";
  const key="rider-replay-revocation-001",body={note:"At dispatch desk"};
  const first=await request("POST",path,{token,key,body});assert.equal(first.response.status,200);
  const retry=await request("POST",path,{token,key,body});assert.equal(retry.response.status,200);assert.deepEqual(retry.body.data,first.body.data);
  const snapshot=async()=>({
    job:await db.deliveryJob.findUniqueOrThrow({where:{id:assigned.id},include:{events:true,proof:true}}),
    order:await db.order.findUniqueOrThrow({where:{id:assigned.orderId}}),
    audit:await db.auditEvent.count({where:{actorId:original.user.id}}),
    replay:await db.idempotency.count({where:{actorId:original.user.id}}),
    outbox:await db.outboxEvent.count({where:{aggregateId:{in:[assigned.id,assigned.orderId]}}}),
  });
  const unassigned=await request("POST","/admin/dispatch/jobs/"+assigned.id+"/unassign",{token:admin,key:"replay-admin-unassign-001",body:{}});
  assert.equal(unassigned.response.status,200,JSON.stringify(unassigned.body));
  assert.equal((await db.deliveryJob.findUniqueOrThrow({where:{id:assigned.id}})).riderProfileId,original.profile.id);
  const before=await snapshot();
  assert.equal((await request("POST",path,{token,key,body})).response.status,404);
  assert.equal((await request("POST",path,{token,key:"revoked-fresh-note-001",body})).response.status,404);
  assert.deepEqual(await snapshot(),before);
  const reassigned=await request("POST","/admin/dispatch/jobs/"+assigned.id+"/reassign",{token:admin,key:"replay-admin-reassign-001",body:{riderProfileId:replacement.profile.id}});
  assert.equal(reassigned.response.status,200,JSON.stringify(reassigned.body));
  const after=await snapshot();
  assert.equal((await request("POST",path,{token,key,body})).response.status,404);
  assert.deepEqual(await snapshot(),after);
  assert.equal((await request("POST",path,{token:newToken,key,body})).response.status,200);
});
