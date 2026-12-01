import { after,before,beforeEach,test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { createApplication } from "../src/bootstrap";
import { readConfig } from "../src/config";
import { Database } from "../src/database/database";
import { ShipmentCollectionService } from "../src/logistics/shipment-collection.service";
import { NotificationService } from "../src/notifications/notification.service";
import { PickupAttendanceService } from "../src/logistics/pickup-attendance.service";
import { PickupAppointmentService, candidatePickupSlots } from "../src/logistics/pickup-appointment.service";
import { VerificationCodeService } from "../src/orders/verification-code.service";
import { commerceTestPassword,seedCommerceFixtures } from "./commerce-fixtures";
import type { CheckoutPrincipal } from "../src/commerce-identity/checkout-principal.service";
let app:INestApplication,db:Database,appointment:PickupAppointmentService,collection:ShipmentCollectionService,
  inbox:NotificationService,attendance:PickupAttendanceService,
  verification:VerificationCodeService,base:string;
const env=()=>readConfig({
  DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:"http://localhost:3000",
  API_STOCK_LOCATION_ID:"loc_accra",API_INSECURE_COOKIES:"true",
  COMMERCE_LOCATION_ID:"loc_accra",CHECKOUT_PAYMENT_HOLD_MINUTES:"15",
  CHECKOUT_OFFLINE_HOLD_MINUTES:"1440",GUEST_CHECKOUT_TTL_MINUTES:"1440",
  ORDER_VERIFICATION_ACTIVE_VERSION:"1",ORDER_VERIFICATION_KEYS:JSON.stringify({1:"11".repeat(32)}),
  LOGISTICS_SHIPMENT_EXECUTION_ENABLED:"true",LOGISTICS_CUSTOMER_PICKUP_ENABLED:"true",
  PICKUP_INAPP_REMINDERS_ENABLED:"true",PICKUP_ATTENDANCE_ENABLED:"true",
});
const owner:CheckoutPrincipal={kind:"customer",userId:"customer-a",actorId:"customer-a",actorScope:"customer:customer-a"};
const other:CheckoutPrincipal={kind:"customer",userId:"customer-b",actorId:"customer-b",actorScope:"customer:customer-b"};
const policy=(active=true)=>({
  active,serviceDays:[1,2,3,4,5,6,7],opensAt:"08:00",closesAt:"20:00",
  slotMinutes:30 as const,capacity:1,minLeadMinutes:30,maxDaysAhead:7,
});
async function fixture(tag: string) {
  const source = await db.logisticsNode.create({
    data: { code: `COLL_SRC_${tag}`, name: "Collection source", publicName: "Collection source", kind: "fulfilment_center", active: true },
  });
  const terminal = await db.logisticsNode.create({
    data: { code: `COLL_END_${tag}`, name: "Pickup centre", publicName: "Kumasi collection point", kind: "pickup_point", active: true, customerVisible: true, pickupFeeMinor:1000 },
  });
  const lane = await db.logisticsLane.create({ data: {
    originNodeId: source.id, destinationNodeId: terminal.id, mode: "linehaul",
    typicalMinutes: 90, priority: 0, serviceDays: [], active: true,
  } });
  const workflow = await db.deliveryWorkflowTemplate.create({ data: { name: `Pickup receipt ${tag}`, description: "Verified pickup receipt fixture", active: true } });
  const version = await db.deliveryWorkflowVersion.create({ data: {
    templateId: workflow.id, versionNumber: 1, status: "draft", revision: 1,
    createdBy: "admin-commerce", publishedBy: "admin-commerce", publishedAt: new Date(),
    stages: { create: [
      { stageKey: "placed", eventKind: "order_placed", customerTitleTemplate: "Order placed", adminLabel: "Order placed", customerVisible: true, sortOrder: 1, exceptionSeverity: "info", notificationsAllowed: false },
      { stageKey: "collected", eventKind: "customer_collected", customerTitleTemplate: "Collected", adminLabel: "Collected", customerVisible: true, sortOrder: 2, exceptionSeverity: "info", notificationsAllowed: false },
    ] },
  } });
  await db.deliveryWorkflowVersion.update({ where: { id: version.id }, data: { status: "published" } });
  const route = await db.deliveryRouteRule.create({ data: {
    name: `Pickup receipt route ${tag}`, originNodeId: source.id, deliveryZoneId: "zone-required",
    fulfilment: "delivery", destinationKind: "pickup_point", finalPickupNodeId: terminal.id,
    workflowVersionId: version.id, active: true, priority: 10, createdBy: "admin-commerce",
  } });
  const orderId = randomUUID();
  const code = verification.codeFor(orderId, 1);
  const handled = new Date(Date.now() - 5 * 60 * 1000);
  const order = await db.order.create({ data: {
    id: orderId, reference: `VG-COLL-${tag}`, customerUserId: "customer-a",
    customerName: "Ama Mensah", customerPhone: "+233241111111",
    fulfilment: "delivery", zoneId: "zone-required", paymentMethod: "mobile_money",
    paymentStatus: "succeeded", fulfilmentStatus: "dispatched", deliveryStatus: "unassigned",
    subtotalMinor: 2500, deliveryFeeMinor: 1000, totalMinor: 3500,
    verificationKeyVersion: 1, verificationCodeHash: verification.digestFor(orderId, code, 1),
    stockConsumedAt: handled,
    fulfilmentRun: { create: { locationId: "loc_accra", confirmedAt: handled,
      packedAt: handled, handedOverAt: handled, handedOverBy: "admin-commerce",
      handoverKind: "dispatch" } },
  } });
  const shipment = await db.shipment.create({ data: {
    orderId, sequence: 1, workflowVersionId: version.id, routeRuleId: route.id,
    status: "ready_for_pickup", originNodeId: source.id, destinationKind: "pickup_point",
    finalPickupNodeId: terminal.id, currentNodeId: terminal.id, custody: "node_staff",
    activatedAt: handled, version: 2,
  } });
  await db.orderPickupSnapshot.create({data:{orderId,nodeId:terminal.id,name:terminal.publicName,
    feeBasis:"centre_pickup",feeMinor:1000}});
  const s1 = await db.shipmentStop.create({ data: {
    shipmentId: shipment.id, routeRevision: 1, position: 1, nodeId: source.id,
    nodeCode: source.code, nodePublicName: source.publicName, nodeKind: source.kind,
    nodeKindLabel: source.kindLabel, terminalRole: "transit",
  } });
  const s2 = await db.shipmentStop.create({ data: {
    shipmentId: shipment.id, routeRevision: 1, position: 2, nodeId: terminal.id,
    nodeCode: terminal.code, nodePublicName: terminal.publicName, nodeKind: terminal.kind,
    nodeKindLabel: terminal.kindLabel, terminalRole: "customer_pickup",
  } });
  await db.shipmentLeg.create({ data: {
    shipmentId: shipment.id, routeRevision: 1, position: 1,
    originStopId: s1.id, destinationStopId: s2.id, laneId: lane.id, mode: lane.mode,
    typicalMinutes: lane.typicalMinutes, status: "arrived",
    departedAt: new Date(handled.getTime() + 30000), arrivedAt: new Date(handled.getTime() + 60000),
  } });
  return { source, terminal, order, shipment, code };
}
async function ready(tag:string,active=true){
 const x=await fixture(tag);
 await appointment.savePolicy(x.terminal.id,"admin-commerce",`policy-${tag}`,policy(active),`req-${tag}`);
 return x;
}
async function auth(email:string){
 const r=await fetch(base+"/api/v1/auth/sessions",{method:"POST",
   headers:{"content-type":"application/json",origin:"http://localhost:3000"},
   body:JSON.stringify({email,password:commerceTestPassword,client:"native"})});
 const json=await r.json();
 assert.equal(r.status,201,JSON.stringify(json));
 return json.data.accessToken as string;
}
async function request(method:"GET"|"POST",path:string,token:string,body?:unknown,key="appt-key-001"){
 const r=await fetch(base+"/api/v1"+path,{method,
   headers:{authorization:`Bearer ${token}`,...(method==="POST"?{
      "content-type":"application/json","idempotency-key":key,
    }:{})},...(method==="POST"?{body:JSON.stringify(body)}:{})});
 return {status:r.status,body:await r.json()};
}
before(async()=>{
 if(!new URL(process.env.DATABASE_URL!).pathname.endsWith("variety_foundation_test"))
  throw Error("Require a separate PostgreSQL test database.");
 app=await createApplication(env());await app.listen(0,"127.0.0.1");
 base=await app.getUrl();db=app.get(Database);
 appointment=app.get(PickupAppointmentService);collection=app.get(ShipmentCollectionService);
 inbox=app.get(NotificationService);attendance=app.get(PickupAttendanceService);
 verification=app.get(VerificationCodeService);
});
beforeEach(async()=>{await seedCommerceFixtures(db);});
after(async()=>{await app?.close();});
test("only admin can save a valid centre policy and replay does not duplicate actions",async()=>{
 const x=await fixture("POLICY");
 const a=await auth("admin-commerce@example.test"),c=await auth("customer-a@example.test");
 const path=`/admin/logistics/nodes/${x.terminal.id}/pickup-appointment-policy`;
 assert.equal((await request("POST",path,c,policy(),"policy-unauthorised")).status,403);
 assert.equal((await request("POST",path,a,{...policy(),serviceDays:[1,1]},"policy-invalid-days")).status,400);
 const created=await request("POST",path,a,policy(),"policy-created-1");
 assert.equal(created.status,200,JSON.stringify(created.body));
 assert.equal(created.body.data.capacity,1);
 const replay=await request("POST",path,a,policy(),"policy-created-1");
 assert.deepEqual(replay.body.data,created.body.data);
 assert.equal((await request("POST",path,a,{...policy(),capacity:2},"policy-created-1")).status,409);
 assert.equal((await request("GET",path,a)).body.data.active,true);
 assert.equal((await request("POST",`/admin/logistics/nodes/${x.source.id}/pickup-appointment-policy`,
  a,policy(),"policy-source-1")).status,422);
 assert.equal(await db.pickupAppointmentPolicy.count(),1);
});
test("appointment availability is owner-only and never appears before real pickup readiness",async()=>{
 const x=await ready("OWNER");
 await assert.rejects(()=>appointment.options(x.order.id,other),(e:any)=>e?.getStatus?.()===404);
 const a=await auth("admin-commerce@example.test"),c=await auth("customer-a@example.test");
 assert.equal((await request("GET",`/orders/${x.order.id}/pickup-appointments`,a)).status,403);
 const response=await request("GET",`/orders/${x.order.id}/pickup-appointments`,c);
 assert.equal(response.status,200,JSON.stringify(response.body));
 assert.equal(response.body.data.ready,true);
 assert.ok(response.body.data.slots.length>0);
 await db.shipment.update({where:{id:x.shipment.id},data:{status:"at_node"}});
 assert.equal((await appointment.options(x.order.id,owner)).ready,false);
 await assert.rejects(()=>appointment.change(x.order.id,owner,"not-ready",
   {kind:"book",startsAt:response.body.data.slots[0].startsAt},"req-not-ready"),
   (e:any)=>e?.getStatus?.()===422);
 assert.equal(await db.pickupAppointment.count(),0);
});
test("booking, changing, cancelling and replay never mutate payment, stock or delivery",async()=>{
 const x=await ready("LIFECYCLE");
 const slots=(await appointment.options(x.order.id,owner)).slots;
 const first=slots[0]!,next=slots[1]!;
 const before=(await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString();
 const booked=await appointment.change(x.order.id,owner,"book-life-1",
   {kind:"book",startsAt:first.startsAt},"req-book-1");
 assert.equal(booked.appointment.startsAt,first.startsAt);
 assert.deepEqual(await appointment.change(x.order.id,owner,"book-life-1",
   {kind:"book",startsAt:first.startsAt},"req-book-1"),booked);
 await assert.rejects(()=>appointment.change(x.order.id,owner,"book-life-1",
   {kind:"book",startsAt:next.startsAt},"req-key-conflict"),(e:any)=>e?.getStatus?.()===409);
 const changed=await appointment.change(x.order.id,owner,"book-life-2",
   {kind:"book",startsAt:next.startsAt},"req-book-2");
 assert.equal(changed.appointment.startsAt,next.startsAt);
 const cancelled=await appointment.change(x.order.id,owner,"cancel-life-1",{kind:"cancel"},"req-cancel");
 assert.equal(cancelled.appointment.status,"cancelled");
 assert.deepEqual(await appointment.change(x.order.id,owner,"cancel-life-1",{kind:"cancel"},"req-cancel"),cancelled);
 assert.equal(await db.pickupAppointment.count({where:{orderId:x.order.id}}),1);
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString(),before);
 assert.equal(await db.paymentAttempt.count({where:{orderId:x.order.id}}),0);
 assert.equal(await db.deliveryJob.count({where:{orderId:x.order.id}}),0);
 assert.equal(await db.orderEvent.count({where:{orderId:x.order.id,action:"pickup.appointment_booked"}}),2);
 assert.equal(await db.orderEvent.count({where:{orderId:x.order.id,action:"pickup.appointment_cancelled"}}),1);
});
async function anotherCustomerAtCentre(x:Awaited<ReturnType<typeof fixture>>,tag:string) {
 const id=randomUUID(),at=new Date(Date.now()-5*60*1000),code=verification.codeFor(id,1);
 await db.order.create({data:{
   id,reference:`VG-APPT-${tag}`,customerUserId:"customer-b",
   customerName:"Kojo Customer",customerPhone:"+233242222222",
   fulfilment:"delivery",zoneId:"zone-required",paymentMethod:"mobile_money",
   paymentStatus:"succeeded",fulfilmentStatus:"dispatched",deliveryStatus:"unassigned",
   subtotalMinor:2500,deliveryFeeMinor:1000,totalMinor:3500,
   verificationKeyVersion:1,verificationCodeHash:verification.digestFor(id,code,1),
   stockConsumedAt:at,fulfilmentRun:{create:{locationId:"loc_accra",
      confirmedAt:at,packedAt:at,handedOverAt:at,handedOverBy:"admin-commerce",handoverKind:"dispatch"}},
 }});
 await db.shipment.create({data:{
   orderId:id,sequence:1,workflowVersionId:x.shipment.workflowVersionId,
   routeRuleId:x.shipment.routeRuleId,status:"ready_for_pickup",
   originNodeId:x.source.id,destinationKind:"pickup_point",finalPickupNodeId:x.terminal.id,
   currentNodeId:x.terminal.id,custody:"node_staff",activatedAt:at,version:2,
 }});
 await db.orderPickupSnapshot.create({data:{
   orderId:id,nodeId:x.terminal.id,name:x.terminal.publicName,
   feeBasis:"centre_pickup",feeMinor:1000,
 }});
 return id;
}
test("schedule policy cannot silently displace a booked customer or change payment and stock",async()=>{
 const x=await ready("POLICY-KEEP");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 const weekday=new Date(slot.startsAt).getUTCDay()||7;
 const first=await appointment.change(x.order.id,owner,"policy-keep-book",
   {kind:"book",startsAt:slot.startsAt},"req-policy-keep-book");
 const before=(await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString();
 const original=await appointment.policy(x.terminal.id);
 const edit={...policy(),serviceDays:policy().serviceDays.filter(day=>day!==weekday)};
 const refusal=(e:any)=>e?.getStatus?.()===409 &&
   e?.getResponse?.()?.code==="PICKUP_POLICY_CONFLICTS_WITH_BOOKINGS";
 await assert.rejects(()=>appointment.savePolicy(x.terminal.id,"admin-commerce","policy-keep-conflict",
   edit,"req-policy-keep-conflict"),refusal);
 assert.deepEqual(await appointment.policy(x.terminal.id),original);
 assert.equal(await db.auditEvent.count({where:{entityId:x.terminal.id,action:"pickup.appointment.policy_saved"}}),1);
 assert.equal((await db.pickupAppointment.findUniqueOrThrow({where:{orderId:x.order.id}})).startsAt.toISOString(),slot.startsAt);
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString(),before);
 assert.equal(await db.paymentAttempt.count({where:{orderId:x.order.id}}),0);
 // A temporary switch-off does not delete, shorten or silently cancel the visit.
 const disabled=await appointment.savePolicy(x.terminal.id,"admin-commerce","policy-keep-disable",
   policy(false),"req-policy-keep-disable");
 assert.equal(disabled.active,false);
 assert.deepEqual((await appointment.options(x.order.id,owner)).appointment?.startsAt,first.appointment.startsAt);
 await appointment.change(x.order.id,owner,"policy-keep-cancel",
   {kind:"cancel"},"req-policy-keep-cancel");
 const corrected=await appointment.savePolicy(x.terminal.id,"admin-commerce","policy-keep-corrected",
   edit,"req-policy-keep-corrected");
 assert.deepEqual(corrected.serviceDays,edit.serviceDays);
});

test("policy capacity cannot shrink below committed appointments on the same time slot",async()=>{
 const x=await ready("POLICY-CAP");
 await appointment.savePolicy(x.terminal.id,"admin-commerce","policy-cap-two",
   {...policy(),capacity:2},"req-policy-cap-two");
 const secondId=await anotherCustomerAtCentre(x,"POLICY-CAP");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 await appointment.change(x.order.id,owner,"cap-policy-first",
   {kind:"book",startsAt:slot.startsAt},"req-cap-policy-first");
 await appointment.change(secondId,other,"cap-policy-second",
   {kind:"book",startsAt:slot.startsAt},"req-cap-policy-second");
 await assert.rejects(()=>appointment.savePolicy(x.terminal.id,"admin-commerce","cap-policy-shrink",
   policy(),"req-cap-policy-shrink"),(e:any)=>e?.getResponse?.()?.code==="PICKUP_POLICY_CONFLICTS_WITH_BOOKINGS");
 assert.equal((await appointment.policy(x.terminal.id))?.capacity,2);
 await appointment.change(secondId,other,"cap-policy-cancel",
   {kind:"cancel"},"req-cap-policy-cancel");
 assert.equal((await appointment.savePolicy(x.terminal.id,"admin-commerce","cap-policy-shrink-after",
   policy(),"req-cap-policy-shrink-after")).capacity,1);
});

test("booking and conflicting schedule change serialize without an invalid customer booking",async()=>{
 const x=await ready("POLICY-RACE");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 const day=new Date(slot.startsAt).getUTCDay()||7;
 const edit={...policy(),serviceDays:policy().serviceDays.filter(d=>d!==day)};
 const results=await Promise.allSettled([
   appointment.change(x.order.id,owner,"policy-race-book",
     {kind:"book",startsAt:slot.startsAt},"req-policy-race-book"),
   appointment.savePolicy(x.terminal.id,"admin-commerce","policy-race-change",
     edit,"req-policy-race-change"),
 ]);
 assert.equal(results.filter(r=>r.status==="fulfilled").length,1,JSON.stringify(results));
 const saved=await appointment.policy(x.terminal.id);
 const booked=await db.pickupAppointment.findUnique({where:{orderId:x.order.id}});
 assert.ok(!(booked?.status==="booked"&&!saved?.serviceDays.includes(day)));
});

test("concurrent customers cannot oversell the final place at a collection centre",async()=>{
 const x=await ready("CAPACITY");
 const secondId=await anotherCustomerAtCentre(x,"CAPACITY");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 const results=await Promise.allSettled([
   appointment.change(x.order.id,owner,"capacity-one",{kind:"book",startsAt:slot.startsAt},"req-cap-1"),
   appointment.change(secondId,other,"capacity-two",{kind:"book",startsAt:slot.startsAt},"req-cap-2"),
 ]);
 assert.equal(results.filter(r=>r.status==="fulfilled").length,1,JSON.stringify(results));
 assert.equal(await db.pickupAppointment.count({where:{nodeId:x.terminal.id,status:"booked",
   startsAt:new Date(slot.startsAt)}}),1);
 assert.equal((await appointment.options(x.order.id,owner)).slots
   .find(s=>s.startsAt===slot.startsAt)?.available,0);
});
test("centre shutdown blocks new bookings but permits existing customer cancellations",async()=>{
 const x=await ready("SHUTDOWN");
 const start=(await appointment.options(x.order.id,owner)).slots[0]!.startsAt;
 await appointment.change(x.order.id,owner,"shutdown-book",{kind:"book",startsAt:start},"req-shut-book");
 await appointment.savePolicy(x.terminal.id,"admin-commerce","shutdown-policy",
   policy(false),"req-shut-policy");
 const options=await appointment.options(x.order.id,owner);
 assert.equal(options.enabled,false);
 assert.equal(options.appointment?.status,"booked");
 await assert.rejects(()=>appointment.change(x.order.id,owner,"shutdown-new",
   {kind:"book",startsAt:start},"req-shut-new"),(e:any)=>e?.getStatus?.()===422);
 const cancelled=await appointment.change(x.order.id,owner,"shutdown-cancel",{kind:"cancel"},"req-shut-cancel");
 assert.equal(cancelled.appointment.status,"cancelled");
});
test("verified physical collection completes an appointment with no second stock deduction",async()=>{
 const x=await ready("HANDOVER");
 const start=(await appointment.options(x.order.id,owner)).slots[0]!.startsAt;
 await appointment.change(x.order.id,owner,"handover-book",{kind:"book",startsAt:start},"req-handover-book");
 const stock=(await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString();
 const result=await collection.collect(x.shipment.id,"admin-commerce","handover-verified",
   {verificationCode:x.code,receiverName:"Ama Mensah",identityCheck:"recipient_photo_id_checked"},
   "req-handover-verified");
 assert.equal(result.status,"completed");
 const booked=await db.pickupAppointment.findUniqueOrThrow({where:{orderId:x.order.id}});
 assert.equal(booked.status,"completed");
 assert.equal(booked.completedAt?.toISOString(),result.collectedAt);
 assert.equal(await db.shipmentCollectionReceipt.count({where:{shipmentId:x.shipment.id}}),1);
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString(),stock);
 await assert.rejects(()=>db.pickupAppointment.update({where:{orderId:x.order.id},
   data:{status:"booked",completedAt:null}}));
});
test("SQL rejects fake completed appointments and orders booked at the wrong centre",async()=>{
 const x=await ready("SQL");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 const data={orderId:x.order.id,startsAt:new Date(slot.startsAt),endsAt:new Date(slot.endsAt)};
 await assert.rejects(()=>db.pickupAppointment.create({data:{
   ...data,nodeId:x.source.id,status:"booked",
 }}));
 await assert.rejects(()=>db.pickupAppointment.create({data:{
   ...data,nodeId:x.terminal.id,status:"completed",completedAt:new Date(),
 }}));
 assert.equal(await db.pickupAppointment.count(),0);
});
test("weekday windows exclude the past, closed days and dates beyond booking horizon",()=>{
 const now=new Date("2026-11-08T21:00:00.000Z");
 const slots=candidatePickupSlots({...policy(),nodeId:"test-centre",serviceDays:[1],opensAt:"09:00",closesAt:"11:00",
   maxDaysAhead:3},now);
 assert.ok(slots.length>0);
 assert.ok(slots.every(s=>s.startsAt.getUTCDay()===1));
 assert.ok(slots.every(s=>s.startsAt.getTime()>=now.getTime()+30*60000));
 assert.ok(slots.every(s=>s.endsAt.getUTCHours()<=11));
});
test("unpaid, refunded and inactive pickup centres never offer appointment times",async()=>{
 const x=await ready("BLOCKERS");
 const starts=(await appointment.options(x.order.id,owner)).slots[0]!.startsAt;
 await db.order.update({where:{id:x.order.id},data:{paymentStatus:"pending"}});
 assert.equal((await appointment.options(x.order.id,owner)).ready,false);
 await assert.rejects(()=>appointment.change(x.order.id,owner,"not-paid",
   {kind:"book",startsAt:starts},"req-not-paid"),(e:any)=>e?.getStatus?.()===422);
 await db.order.update({where:{id:x.order.id},data:{paymentStatus:"succeeded"}});
 const attempt=await db.paymentAttempt.create({data:{
   orderId:x.order.id,provider:"fake",method:"mobile_money",
   merchantReference:"VG-APPT-REFUND-TEST",status:"succeeded",
   initiationState:"accepted",settlementState:"unsettled",amountMinor:3500,
 }});
 await db.refund.create({data:{
   orderId:x.order.id,paymentAttemptId:attempt.id,provider:"fake",method:"mobile_money",
   amountMinor:500,sourceType:"customer_cancellation",reason:"Under review",
   requestedBy:"customer-a",status:"awaiting_approval",
 }});
 assert.equal((await appointment.options(x.order.id,owner)).ready,false);
 await assert.rejects(()=>appointment.change(x.order.id,owner,"refund-block",
   {kind:"book",startsAt:starts},"req-refund-block"),(e:any)=>e?.getStatus?.()===422);
 const y=await ready("HIDDEN");
 await db.logisticsNode.update({where:{id:y.terminal.id},data:{customerVisible:false}});
 assert.equal((await appointment.options(y.order.id,owner)).ready,false);
 assert.equal(await db.pickupAppointment.count(),0);
});
test("global release flags keep customer appointment availability and booking off",async()=>{
 const x=await ready("GATES");
 const gated=new PickupAppointmentService(db,{...env(),customerPickupEnabled:false});
 const options=await gated.options(x.order.id,owner);
 assert.equal(options.enabled,false);
 assert.equal(options.slots.length,0);
 await assert.rejects(()=>gated.change(x.order.id,owner,"flags-off",
   {kind:"book",startsAt:new Date(Date.now()+86400_000).toISOString()},"req-flagged"),
   (e:any)=>e?.getStatus?.()===503);
});

test("admin-only centre holiday closures support validated replay-safe closure and reopening",async()=>{
 const x=await ready("HOLIDAY");
 const a=await auth("admin-commerce@example.test"),c=await auth("customer-a@example.test");
 const date=(await appointment.options(x.order.id,owner)).slots[0]!.startsAt.slice(0,10);
 const path=`/admin/logistics/nodes/${x.terminal.id}/pickup-closures`;
 assert.equal((await request("GET",path,c)).status,403);
 assert.equal((await request("POST",path,c,{date,closed:true,reason:"National holiday"},"holiday-role")).status,403);
 assert.equal((await request("POST",path,a,{date,closed:true,reason:"x"},"holiday-invalid")).status,400);
 const closed=await request("POST",path,a,{date,closed:true,reason:"National holiday"},"holiday-save");
 assert.equal(closed.status,200,JSON.stringify(closed.body));
 assert.deepEqual({date:closed.body.data.date,closed:closed.body.data.closed,reason:closed.body.data.reason},
   {date,closed:true,reason:"National holiday"});
 const replay=await request("POST",path,a,{date,closed:true,reason:"National holiday"},"holiday-save");
 assert.equal(replay.status,200);
 assert.deepEqual(replay.body.data,closed.body.data);
 const conflict=await request("POST",path,a,{date,closed:true,reason:"Different event"},"holiday-save");
 assert.equal(conflict.status,409);
 const list=await request("GET",path,a);
 assert.equal(list.status,200);
 assert.ok(list.body.data.some((r:any)=>r.date===date&&r.closed===true));
 assert.equal(await db.pickupCentreClosure.count({where:{nodeId:x.terminal.id}}),1);
 const reopening=await request("POST",path,a,{date,closed:false,reason:null},"holiday-reopen");
 assert.equal(reopening.status,200,JSON.stringify(reopening.body));
 assert.equal(reopening.body.data.closed,false);
 assert.equal(reopening.body.data.reason,null);
 assert.equal(await db.pickupCentreClosure.count({where:{nodeId:x.terminal.id}}),1);
 assert.equal(await db.auditEvent.count({where:{entityId:x.terminal.id,action:"pickup.centre.closure_saved"}}),2);
});
test("a closed pickup date disappears from availability, reopening restores slots without new stock writes",async()=>{
 const x=await ready("SLOTS-CLOSED");
 const all=(await appointment.options(x.order.id,owner)).slots;
 const date=all[0]!.startsAt.slice(0,10);
 const after=all.find(s=>s.startsAt.slice(0,10)!==date)!;
 assert.ok(after);
 const before=(await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString();
 await appointment.saveClosure(x.terminal.id,"admin-commerce","calendar-date-one",
   {date,closed:true,reason:"Annual inventory count"},"calendar-date-req");
 const closed=await appointment.options(x.order.id,owner);
 assert.equal(closed.ready,true);
 assert.ok(closed.slots.length>0);
 assert.ok(closed.slots.every(slot=>slot.startsAt.slice(0,10)!==date));
 assert.ok(closed.slots.some(slot=>slot.startsAt===after.startsAt));
 await assert.rejects(()=>appointment.change(x.order.id,owner,"holiday-book",
   {kind:"book",startsAt:all[0]!.startsAt},"holiday-book-req"),
   (e:any)=>e?.getStatus?.()===422);
 await assert.rejects(()=>db.pickupAppointment.create({data:{
   orderId:x.order.id,nodeId:x.terminal.id,status:"booked",
   startsAt:new Date(all[0]!.startsAt),endsAt:new Date(all[0]!.endsAt),
 }}));
 assert.equal(await db.pickupAppointment.count({where:{orderId:x.order.id}}),0);
 await appointment.saveClosure(x.terminal.id,"admin-commerce","calendar-reopen",
   {date,closed:false,reason:null},"calendar-reopen-req");
 assert.ok((await appointment.options(x.order.id,owner)).slots.some(slot=>slot.startsAt===all[0]!.startsAt));
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString(),before);
 assert.equal(await db.paymentAttempt.count({where:{orderId:x.order.id}}),0);
});
test("existing bookings stop closure, preserving customer visit and inventory",async()=>{
 const x=await ready("HAS-BOOKING");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 const date=slot.startsAt.slice(0,10);
 const before=(await db.order.findUniqueOrThrow({where:{id:x.order.id}})).totalMinor;
 await appointment.change(x.order.id,owner,"save-first",
   {kind:"book",startsAt:slot.startsAt},"save-first-req");
 await assert.rejects(()=>appointment.saveClosure(x.terminal.id,"admin-commerce","close-booked",
   {date,closed:true,reason:"Unexpected maintenance"},"close-booked-req"),
   (e:any)=>e?.getStatus?.()===409&&e?.getResponse?.()?.code==="PICKUP_CLOSURE_HAS_BOOKINGS");
 await assert.rejects(()=>db.pickupCentreClosure.create({data:{
   nodeId:x.terminal.id,date:new Date(date+"T00:00:00Z"),closed:true,
   reason:"Direct SQL closure",updatedBy:"admin-commerce",
 }}));
 assert.equal(await db.pickupCentreClosure.count({where:{nodeId:x.terminal.id}}),0);
 assert.equal((await db.pickupAppointment.findUniqueOrThrow({where:{orderId:x.order.id}})).status,"booked");
 assert.equal((await db.order.findUniqueOrThrow({where:{id:x.order.id}})).totalMinor,before);
 await appointment.change(x.order.id,owner,"cancel-first",{kind:"cancel"},"cancel-first-req");
 const row=await appointment.saveClosure(x.terminal.id,"admin-commerce","close-after-cancel",
   {date,closed:true,reason:"Unexpected maintenance"},"close-after-cancel-req");
 assert.equal(row.closed,true);
});
test("simultaneous booking and calendar closure cannot both succeed for the same centre day",async()=>{
 const x=await ready("RACE-CLOSURE");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 const date=slot.startsAt.slice(0,10);
 const results=await Promise.allSettled([
   appointment.change(x.order.id,owner,"race-book-1",
     {kind:"book",startsAt:slot.startsAt},"race-book-req"),
   appointment.saveClosure(x.terminal.id,"admin-commerce","race-close-1",
     {date,closed:true,reason:"Urgent facility maintenance"},"race-close-req"),
 ]);
 assert.equal(results.filter(r=>r.status==="fulfilled").length,1,JSON.stringify(results));
 const booking=await db.pickupAppointment.findUnique({where:{orderId:x.order.id}});
 const closure=await db.pickupCentreClosure.findUnique({where:{nodeId_date:{
   nodeId:x.terminal.id,date:new Date(date+"T00:00:00Z"),
 }}});
 assert.ok(!(booking?.status==="booked"&&closure?.closed));
});
test("closure dates are bounded, cannot be added to a non-pickup node, and SQL rejects forged records",async()=>{
 const x=await ready("CLOSURE-GUARD");
 const tomorrow=new Date(Date.now()+86400_000).toISOString().slice(0,10);
 const past=new Date(Date.now()-86400_000).toISOString().slice(0,10);
 await assert.rejects(()=>appointment.saveClosure(x.terminal.id,"admin-commerce","invalid-past",
   {date:past,closed:true,reason:"Already passed"},"invalid-past-req"),(e:any)=>e?.getStatus?.()===422);
 await assert.rejects(()=>appointment.saveClosure(x.source.id,"admin-commerce","wrong-node",
   {date:tomorrow,closed:true,reason:"Wrong kind"},"wrong-node-req"),(e:any)=>e?.getStatus?.()===422);
 await assert.rejects(()=>db.pickupCentreClosure.create({data:{
   nodeId:x.source.id,date:new Date(tomorrow+"T00:00:00Z"),closed:true,reason:"Bad node",updatedBy:"admin-commerce",
 }}));
 await assert.rejects(()=>db.pickupCentreClosure.create({data:{
   nodeId:x.terminal.id,date:new Date(past+"T00:00:00Z"),closed:true,reason:"Past day",updatedBy:"admin-commerce",
 }}));
 assert.equal(await db.pickupCentreClosure.count(),0);
});

test("direct SQL closure and booking race serialize without leaving a booked closed day",async()=>{
 const x=await ready("SQL-RACE");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 const date=slot.startsAt.slice(0,10);
 const results=await Promise.allSettled([
   db.pickupAppointment.create({data:{
     orderId:x.order.id,nodeId:x.terminal.id,status:"booked",
     startsAt:new Date(slot.startsAt),endsAt:new Date(slot.endsAt),
   }}),
   db.pickupCentreClosure.create({data:{
     nodeId:x.terminal.id,date:new Date(date+"T00:00:00Z"),
     closed:true,reason:"Direct SQL race test",updatedBy:"admin-commerce",
   }}),
 ]);
 assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
 const closure=await db.pickupCentreClosure.findUnique({where:{nodeId_date:{
   nodeId:x.terminal.id,date:new Date(date+"T00:00:00Z"),
 }}});
 const booking=await db.pickupAppointment.findUnique({where:{orderId:x.order.id}});
 assert.ok(!(closure?.closed&&booking?.status==="booked"));
});

test("in-app pickup reminder stages once and projects to the owned customer inbox",async()=>{
 const x=await ready("REMINDER_INBOX");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 await appointment.change(x.order.id,owner,"reminder-book",
   {kind:"book",startsAt:slot.startsAt},"req-reminder-book");
 const now=new Date(Date.parse(slot.startsAt)-30*60_000);
 const first=await inbox.stagePickupAppointmentReminders(100,now);
 assert.equal(first.disabled,false);
 assert.equal(first.queued,1);
 assert.equal((await inbox.stagePickupAppointmentReminders(100,now)).queued,0);
 await inbox.projectBatch(100);
 const messages=await db.notification.findMany({where:{
   orderId:x.order.id,title:"Collection appointment coming up",
 }});
 assert.equal(messages.length,1);
 assert.equal(messages[0]?.recipientUserId,"customer-a");
 assert.ok(messages[0]?.body.includes("in-app reminder"));
 assert.equal(await db.paymentAttempt.count({where:{orderId:x.order.id}}),0);
});

test("a cancelled or rescheduled pickup cannot deliver an obsolete reminder",async()=>{
 const x=await ready("REMINDER_STALE");
 const slots=(await appointment.options(x.order.id,owner)).slots;
 await appointment.change(x.order.id,owner,"stale-original",
   {kind:"book",startsAt:slots[0]!.startsAt},"req-stale-original");
 assert.equal((await inbox.stagePickupAppointmentReminders(100,
   new Date(Date.parse(slots[0]!.startsAt)-30*60_000))).queued,1);
 await appointment.change(x.order.id,owner,"stale-rebook",
   {kind:"book",startsAt:slots[1]!.startsAt},"req-stale-rebook");
 assert.equal((await inbox.stagePickupAppointmentReminders(100,
   new Date(Date.parse(slots[1]!.startsAt)-30*60_000))).queued,1);
 await inbox.projectBatch(100);
 assert.equal(await db.notification.count({where:{
   orderId:x.order.id,title:"Collection appointment coming up",
 }}),1);
 assert.equal(await db.notificationOutboxReceipt.count({where:{
   outcome:"no_recipient",sourceEvent:{type:"pickup.appointment_reminder"},
 }}),1);
 await appointment.change(x.order.id,owner,"stale-cancel",{kind:"cancel"},"req-stale-cancel");
 assert.equal((await inbox.stagePickupAppointmentReminders(100,
   new Date(Date.parse(slots[1]!.startsAt)-30*60_000))).queued,0);
});

test("pickup reminders suppress unpaid, collected and inactive-customer appointments",async()=>{
 const x=await ready("REMINDER_BLOCKED");
 const start=(await appointment.options(x.order.id,owner)).slots[0]!.startsAt;
 await appointment.change(x.order.id,owner,"blocked-book",
   {kind:"book",startsAt:start},"req-blocked-book");
 const now=new Date(Date.parse(start)-30*60_000);
 await db.order.update({where:{id:x.order.id},data:{paymentStatus:"pending"}});
 assert.equal((await inbox.stagePickupAppointmentReminders(100,now)).queued,0);
 await db.order.update({where:{id:x.order.id},data:{paymentStatus:"succeeded"}});
 await db.user.update({where:{id:"customer-a"},data:{active:false}});
 assert.equal((await inbox.stagePickupAppointmentReminders(100,now)).queued,0);
 await db.user.update({where:{id:"customer-a"},data:{active:true}});
 assert.equal((await inbox.stagePickupAppointmentReminders(100,now)).queued,1);
 await collection.collect(x.shipment.id,"admin-commerce","blocked-collect",
   {verificationCode:x.code,receiverName:"Ama Mensah",identityCheck:"recipient_photo_id_checked"},
   "req-blocked-collect");
 await inbox.projectBatch(100);
 assert.equal(await db.notification.count({where:{
   orderId:x.order.id,title:"Collection appointment coming up",
 }}),0);
});

test("pickup reminders never notify from inactive centres, including after staging",async()=>{
 const x=await ready("REMINDER_CENTER_GATE");
 const start=(await appointment.options(x.order.id,owner)).slots[0]!.startsAt;
 await appointment.change(x.order.id,owner,"centre-reminder-book",
   {kind:"book",startsAt:start},"req-centre-reminder-book");
 const now=new Date(Date.parse(start)-30*60_000);
 await db.logisticsNode.update({where:{id:x.terminal.id},data:{active:false}});
 assert.equal((await inbox.stagePickupAppointmentReminders(100,now)).queued,0);
 await db.logisticsNode.update({where:{id:x.terminal.id},data:{active:true}});
 assert.equal((await inbox.stagePickupAppointmentReminders(100,now)).queued,1);
 await db.logisticsNode.update({where:{id:x.terminal.id},data:{customerVisible:false}});
 await inbox.projectBatch(100);
 assert.equal(await db.notification.count({where:{
   orderId:x.order.id,title:"Collection appointment coming up",
 }}),0);
 const source=await db.outboxEvent.findFirstOrThrow({where:{
   aggregateId:x.order.id,type:"pickup.appointment_reminder",
 }});
 assert.equal((await db.notificationOutboxReceipt.findUniqueOrThrow({where:{
   sourceEventId:source.id,
 }})).outcome,"no_recipient");
 assert.equal(await db.shipmentCollectionReceipt.count({where:{shipmentId:x.shipment.id}}),0);
 assert.equal(await db.paymentAttempt.count({where:{orderId:x.order.id}}),0);
});

test("late and missed observations are immutable, exactly once, without order, cash or stock changes",async()=>{
  const x=await ready("ATTEND_AUDIT");
  const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
  await appointment.change(x.order.id,owner,"attendance-book",
    {kind:"book",startsAt:slot.startsAt},"req-attendance-book");
  const booking=await attendance.context(x.order.id);
  assert.ok(booking.appointment);
  const expectedBooking={bookedAt:booking.appointment.bookedAt,startsAt:booking.appointment.startsAt,endsAt:booking.appointment.endsAt};
  const command=(observation:import("@variety/contracts").PickupAttendanceInput)=>({expectedBooking,observation});
  const start=new Date(slot.startsAt),end=new Date(slot.endsAt);
  const stock=(await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString();
  await assert.rejects(()=>attendance.record(x.order.id,"admin-commerce","too-early",
    command({kind:"missed_window",reason:"customer_not_present"}),"req-too-early",new Date(start.getTime()+1000)),
    (e:any)=>e?.getStatus?.()===422&&e?.getResponse?.()?.code==="PICKUP_ATTENDANCE_TOO_EARLY");
  const input={kind:"late_arrival" as const,reason:"customer_arrived_after_start" as const,
    note:"Customer checked in after appointment start."};
  const late=await attendance.record(x.order.id,"admin-commerce","attendance-late-1",command(input),
    "req-attendance-late-1",new Date(start.getTime()+60_000));
  assert.equal(late.kind,"late_arrival");
  assert.deepEqual(await attendance.record(x.order.id,"admin-commerce","attendance-late-1",command(input),
    "req-attendance-late-1",new Date(start.getTime()+120_000)),late);
  await assert.rejects(()=>attendance.record(x.order.id,"admin-commerce","attendance-late-2",
    command({kind:"late_arrival",reason:"centre_delay"}),"req-attendance-late-2",new Date(start.getTime()+120_000)),
    (e:any)=>e?.getStatus?.()===409);
  const missed=await attendance.record(x.order.id,"admin-commerce","attendance-missed-1",
    command({kind:"missed_window",reason:"customer_not_present"}),"req-attendance-missed-1",
    new Date(end.getTime()+60_000));
  assert.equal(missed.kind,"missed_window");
  assert.equal((await attendance.list(x.order.id)).length,2);
  assert.equal(await db.pickupAttendanceRecord.count({where:{orderId:x.order.id}}),2);
  assert.equal(await db.orderEvent.count({where:{orderId:x.order.id,customerSafe:false,
    action:{startsWith:"pickup.attendance."}}}),2);
  assert.equal((await db.pickupAppointment.findUniqueOrThrow({where:{orderId:x.order.id}})).status,"booked");
  assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString(),stock);
  assert.equal(await db.paymentAttempt.count({where:{orderId:x.order.id}}),0);
  assert.equal(await db.refund.count({where:{orderId:x.order.id}}),0);
  assert.equal(await db.shipmentCollectionReceipt.count({where:{shipmentId:x.shipment.id}}),0);
  await assert.rejects(()=>db.pickupAttendanceRecord.update({where:{id:missed.id},data:{reason:"other"}}));
  await assert.rejects(()=>db.pickupAttendanceRecord.delete({where:{id:late.id}}));
});

test("pickup attendance is admin-only and rejects invalid reasons and premature no-shows",async()=>{
  const x=await ready("ATTEND_ACCESS");
  const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
  await appointment.change(x.order.id,owner,"attendance-access-book",
    {kind:"book",startsAt:slot.startsAt},"req-attendance-access-book");
  const booking=await attendance.context(x.order.id);
  assert.ok(booking.appointment);
  const expectedBooking={bookedAt:booking.appointment.bookedAt,startsAt:booking.appointment.startsAt,endsAt:booking.appointment.endsAt};
  const path=`/admin/logistics/orders/${x.order.id}/pickup-attendance`;
  const a=await auth("admin-commerce@example.test"),c=await auth("customer-a@example.test");
  assert.equal((await request("GET",path,c)).status,403);
  assert.equal((await request("POST",path,c,
    {expectedBooking,observation:{kind:"missed_window",reason:"customer_not_present"}},"attendance-forged")).status,403);
  assert.equal((await request("POST",path,a,
    {expectedBooking,observation:{kind:"late_arrival",reason:"customer_not_present"}},"attendance-invalid")).status,400);
  assert.equal((await request("POST",path,a,
    {expectedBooking,observation:{kind:"missed_window",reason:"customer_not_present"}},"attendance-early")).status,422);
  const log=await request("GET",path,a);
  assert.equal(log.status,200);assert.deepEqual(log.body.data,[]);
  assert.equal(await db.pickupAttendanceRecord.count(),0);
});

test("cancelled and unpaid appointments cannot be marked as missed",async()=>{
  const x=await ready("ATTEND_INELIGIBLE");
  const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
  await appointment.change(x.order.id,owner,"attendance-guard-book",
    {kind:"book",startsAt:slot.startsAt},"req-attendance-guard-book");
  const booking=await attendance.context(x.order.id);
  assert.ok(booking.appointment);
  const expectedBooking={bookedAt:booking.appointment.bookedAt,startsAt:booking.appointment.startsAt,endsAt:booking.appointment.endsAt};
  const command={expectedBooking,observation:{kind:"missed_window" as const,reason:"customer_not_present" as const}};
  const lateTime=new Date(Date.parse(slot.endsAt)+60_000);
  await db.order.update({where:{id:x.order.id},data:{paymentStatus:"pending"}});
  await assert.rejects(()=>attendance.record(x.order.id,"admin-commerce","attendance-unpaid",
    command,"req-attendance-unpaid",lateTime),
    (e:any)=>e?.getStatus?.()===422);
  await db.order.update({where:{id:x.order.id},data:{paymentStatus:"succeeded"}});
  await appointment.change(x.order.id,owner,"attendance-guard-cancel",{kind:"cancel"},"req-attendance-guard-cancel");
  await assert.rejects(()=>attendance.record(x.order.id,"admin-commerce","attendance-cancelled",
    command,"req-attendance-cancelled",lateTime),
    (e:any)=>e?.getStatus?.()===422);
  assert.equal(await db.pickupAttendanceRecord.count(),0);
});

test("pickup attendance context is private, server-derived and cannot grant mutation",async()=>{
 const x=await ready("ATTEND_CONTEXT");
 const slot=(await appointment.options(x.order.id,owner)).slots[0]!;
 await appointment.change(x.order.id,owner,"context-book",
   {kind:"book",startsAt:slot.startsAt},"req-context-book");
 const path=`/admin/logistics/orders/${x.order.id}/pickup-attendance/context`;
 const admin=await auth("admin-commerce@example.test");
 const customer=await auth("customer-a@example.test");
 assert.equal((await request("GET",path,customer)).status,403);
 const first=await request("GET",path,admin);
 assert.equal(first.status,200);
 assert.equal(first.body.data.enabled,true);
 assert.equal(first.body.data.appointment.status,"booked");
 assert.equal(first.body.data.appointment.startsAt,slot.startsAt);
 assert.equal(first.body.data.canRecordLateArrival,false);
 assert.equal(first.body.data.canRecordMissedWindow,false);
 assert.equal(await db.pickupAttendanceRecord.count(),0);
 await db.order.update({where:{id:x.order.id},data:{paymentStatus:"pending"}});
 const unpaid=await request("GET",path,admin);
 assert.equal(unpaid.status,200);
 assert.equal(unpaid.body.data.enabled,true);
 assert.equal(unpaid.body.data.canRecordLateArrival,false);
 assert.equal(unpaid.body.data.canRecordMissedWindow,false);
 assert.equal(await db.pickupAttendanceRecord.count(),0);
});

test("pickup attendance is bound to the reviewed booking; replay cannot observe a replacement booking",async()=>{
 const x=await ready("ATTEND_BOOKING_BINDING");
 const slots=(await appointment.options(x.order.id,owner)).slots;
 assert.ok(slots.length>=2);
 await appointment.change(x.order.id,owner,"binding-original",{kind:"book",startsAt:slots[0]!.startsAt},"req-binding-original");
 const previous=await attendance.context(x.order.id);
 assert.ok(previous.appointment);
 const expectedBooking={bookedAt:previous.appointment.bookedAt,startsAt:previous.appointment.startsAt,endsAt:previous.appointment.endsAt};
 const command={expectedBooking,observation:{kind:"late_arrival" as const,reason:"customer_arrived_after_start" as const}};
 const admin=await auth("admin-commerce@example.test");
 const path=`/admin/logistics/orders/${x.order.id}/pickup-attendance`;
 const missing=await request("POST",path,admin,command.observation,"binding-missing");
 assert.equal(missing.status,400);
 const observed=await attendance.record(x.order.id,"admin-commerce","binding-committed",command,"req-binding-committed",new Date(Date.parse(expectedBooking.startsAt)+1000));
 await appointment.change(x.order.id,owner,"binding-replacement",{kind:"book",startsAt:slots[1]!.startsAt},"req-binding-replacement");
 const replacement=await attendance.context(x.order.id);
 assert.ok(replacement.appointment);
 assert.notEqual(replacement.appointment.startsAt,expectedBooking.startsAt);
 const stale=await request("POST",path,admin,command,"binding-stale");
 assert.equal(stale.status,409);
 assert.equal(stale.body.error.code,"PICKUP_ATTENDANCE_BOOKING_CHANGED");
 const replay=await attendance.record(x.order.id,"admin-commerce","binding-committed",command,"req-binding-replay");
 assert.deepEqual(replay,observed);
 const next={...command,expectedBooking:{bookedAt:replacement.appointment.bookedAt,startsAt:replacement.appointment.startsAt,endsAt:replacement.appointment.endsAt}};
 await assert.rejects(()=>attendance.record(x.order.id,"admin-commerce","binding-committed",next,"req-binding-conflict"),
   (e:any)=>e?.getStatus?.()===409&&e?.getResponse?.()?.code==="IDEMPOTENCY_CONFLICT");
 const fresh=await attendance.record(x.order.id,"admin-commerce","binding-fresh",next,"req-binding-fresh",new Date(Date.parse(next.expectedBooking.startsAt)+1000));
 assert.equal(fresh.startsAt,next.expectedBooking.startsAt);
 assert.equal(await db.pickupAttendanceRecord.count({where:{orderId:x.order.id}}),2);
 assert.equal(await db.shipmentCollectionReceipt.count({where:{shipmentId:x.shipment.id}}),0);
 assert.equal(await db.paymentAttempt.count({where:{orderId:x.order.id}}),0);
 assert.equal(await db.refund.count({where:{orderId:x.order.id}}),0);
});
