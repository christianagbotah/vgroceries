import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { INestApplication } from "@nestjs/common";
import { createApplication } from "../src/bootstrap";
import { Database } from "../src/database/database";
import { ApiProblem } from "../src/http/errors";
import { DeliveryConfigService } from "../src/delivery-config/delivery-config.service";
import {DeliverySlotAdminService} from "../src/delivery-config/delivery-slot-admin.service";
import { seedCommerceFixtures,commerceTestPassword } from "./commerce-fixtures";
import { readConfig } from "../src/config";

let app: INestApplication;
let second: INestApplication;
let db: Database;
let secondDb: Database;
let delivery: DeliveryConfigService;
let secondDelivery: DeliveryConfigService;
let base: string;
const config = () => readConfig({
  DATABASE_URL: process.env.DATABASE_URL!, WEB_ORIGINS: "http://localhost:3000",
  API_STOCK_LOCATION_ID: "loc_accra", API_INSECURE_COOKIES: "true",
  COMMERCE_LOCATION_ID: "loc_accra", CHECKOUT_PAYMENT_HOLD_MINUTES: "15",
  CHECKOUT_OFFLINE_HOLD_MINUTES: "1440", GUEST_CHECKOUT_TTL_MINUTES: "1440",
  ORDER_VERIFICATION_ACTIVE_VERSION: "1", ORDER_VERIFICATION_KEYS: JSON.stringify({1:"11".repeat(32)}),
});
const orderData = (reference: string) => ({
  reference, customerUserId: "customer-a", customerName: "Ama", customerPhone: "+233241111111",
  fulfilment: "delivery", zoneId: "zone-required", paymentMethod: "mobile_money", paymentStatus: "pending",
  fulfilmentStatus: "awaiting_confirmation", deliveryStatus: "unassigned", subtotalMinor: 1000, discountMinor: 0,
  deliveryFeeMinor: 1200, totalMinor: 2200, verificationKeyVersion: 1, verificationCodeHash: "a".repeat(64),
});
async function createOrder(reference: string) { return db.order.create({ data: orderData(reference) }); }
async function expectProblem(p: Promise<unknown>, status: number, code: string) {
  await assert.rejects(p, (e: unknown) => {
    assert.ok(e instanceof ApiProblem); assert.equal(e.getStatus(), status);
    assert.equal((e.getResponse() as {code:string}).code, code); return true;
  });
}
before(async () => {
  app = await createApplication(config()); second = await createApplication(config());
  await app.listen(0, "127.0.0.1"); base = await app.getUrl();
  db = app.get(Database); secondDb = second.get(Database);
  await seedCommerceFixtures(db);
  delivery = app.get(DeliveryConfigService); secondDelivery = second.get(DeliveryConfigService);
});
after(async () => { await second?.close(); await app?.close(); });

test("public zones hide inactive configuration and expose slot/COD policy", async () => {
  const rows = await delivery.listZones();
  assert.deepEqual(rows.map((x) => x.id), ["zone-none", "zone-optional", "zone-required"]);
  const required = rows.find((x) => x.id === "zone-required")!;
  assert.equal(required.slotPolicy, "required"); assert.equal(required.codEnabled, true);
  const http = await fetch(base + "/api/v1/checkout/zones");
  assert.equal(http.status, 200); assert.equal((await http.json()).data.length, 3);
});

test("public slots show only active future capacity and derive booked count", async () => {
  const order = await createOrder("VG-SLOT-LIST");
  await db.$transaction((tx) => delivery.lockAndBookSlot(tx, {
    orderId: order.id, zoneId: "zone-required", slotId: "slot-future", now: new Date(),
  }, { actorId: "customer-a", requestId: "req-slot-list" }));
  const rows = await delivery.listSlots("zone-required");
  assert.ok(rows.some((x) => x.id === "slot-future" && x.booked === 1));
  assert.ok(rows.some((x) => x.id === "slot-final" && x.booked === 0));
  assert.ok(!rows.some((x) => x.id === "slot-past" || x.id === "slot-inactive"));
  for (const row of rows) { assert.match(row.date, /^\d{4}-\d{2}-\d{2}$/); assert.match(row.window, /^\d{2}:\d{2}–\d{2}:\d{2}$/); }
});

test("slot booking rejects zone mismatch inactive and past slots without effects", async () => {
  for (const [slotId, zoneId] of [["slot-final","zone-optional"],["slot-inactive","zone-required"],["slot-past","zone-required"]] as const) {
    const order = await createOrder("VG-REJECT-" + slotId);
    await expectProblem(db.$transaction((tx) => delivery.lockAndBookSlot(tx, {
      orderId: order.id, zoneId, slotId, now: new Date(),
    }, { actorId: "customer-a", requestId: "req-"+slotId })), 400, "VALIDATION_FAILED");
    assert.equal(await db.deliverySlotBooking.count({ where: { orderId: order.id } }), 0);
  }
});

test("two independent clients cannot both book the final slot", async () => {
  const a = await createOrder("VG-RACE-A"), b = await createOrder("VG-RACE-B");
  const attempt = (database: Database, service: DeliveryConfigService, orderId: string) =>
    database.$transaction((tx) => service.lockAndBookSlot(tx, {
      orderId, zoneId: "zone-required", slotId: "slot-final", now: new Date(),
    }, { actorId: "customer-a", requestId: "req-race-"+orderId }));
  const results = await Promise.allSettled([attempt(db, delivery, a.id), attempt(secondDb, secondDelivery, b.id)]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  const loser = results.find((x) => x.status === "rejected") as PromiseRejectedResult;
  assert.ok(loser.reason instanceof ApiProblem); assert.equal(loser.reason.getStatus(), 409);
  assert.equal((loser.reason.getResponse() as {code:string}).code, "CONFLICT");
  assert.equal(await db.deliverySlotBooking.count({ where: { slotId: "slot-final", state: "active" } }), 1);
});

test("release changes active booking once and emits events only once", async () => {
  const booking = await db.deliverySlotBooking.findFirstOrThrow({ where: { slotId: "slot-future", state: "active" } });
  const changed = await db.$transaction((tx) => delivery.releaseBooking(tx, booking.orderId, { actorId: "customer-a", requestId: "req-release" }));
  assert.equal(changed, 1);
  assert.equal(await db.$transaction((tx) => delivery.releaseBooking(tx, booking.orderId, { actorId: "customer-a", requestId: "req-release-2" })), 0);
  assert.equal(await db.auditEvent.count({ where: { action: "delivery.slot_released", entityId: booking.orderId } }), 1);
  assert.equal(await db.outboxEvent.count({ where: { type: "delivery.slot_released", aggregateId: booking.orderId } }), 1);
});

test("explicit approved slot administration is default-off, replay-safe, non-overlapping and preserves bookings",async()=>{
 const admin=app.get(DeliverySlotAdminService),admin2=second.get(DeliverySlotAdminService);
 const old=process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED;
 const now=new Date(),day=new Date(now.getTime()+10*86400000).toISOString().slice(0,10);
 const body={action:"schedule",zoneId:"zone-required",startsAt:day+"T09:00:00Z",endsAt:day+"T11:00:00Z",capacity:2,note:"Synthetic approved capacity only",confirmedCapacity:true};
 try{
  process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED="false";
  assert.equal((await admin.workspace("admin-commerce","zone-required")).commandsEnabled,false);
  await expectProblem(admin.command("admin-commerce","req-schedule","slot-schedule-1",body),503,"FEATURE_DISABLED");
  await expectProblem(admin.workspace("customer-a","zone-required"),403,"FORBIDDEN");
  process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED="true";
  await expectProblem(admin.command("customer-a","req-schedule","slot-schedule-1",body),403,"FORBIDDEN");
  await expectProblem(admin.command("admin-commerce","req-schedule","slot-no-policy",{...body,zoneId:"zone-none"}),409,"CONFLICT");
  await expectProblem(admin.command("admin-commerce","req-schedule","slot-unverified-hours",{...body,startsAt:day+"T06:00:00Z"}),409,"CONFLICT");
  const created=await admin.command("admin-commerce","req-schedule","slot-schedule-1",body);
  assert.deepEqual(await admin.command("admin-commerce","req-schedule","slot-schedule-1",body),created);
  await expectProblem(admin.command("admin-commerce","req-schedule","slot-schedule-1",{...body,capacity:3}),409,"IDEMPOTENCY_CONFLICT");
  await expectProblem(admin.command("admin-commerce","req-schedule","slot-overlap-1",{...body,startsAt:day+"T10:00:00Z",endsAt:day+"T12:00:00Z"}),409,"CONFLICT");
  const races=await Promise.allSettled([admin.command("admin-commerce","req-race","slot-schedule-race-1",{...body,startsAt:day+"T12:00:00Z",endsAt:day+"T14:00:00Z"}),admin2.command("admin-commerce","req-race","slot-schedule-race-2",{...body,startsAt:day+"T13:00:00Z",endsAt:day+"T15:00:00Z"})]);
  assert.equal(races.filter(r=>r.status==="fulfilled").length,1);
  assert.ok((await delivery.listSlots("zone-required")).some(s=>s.id===created.slotId));
  const order=await createOrder("VG-SCHEDULE-BOOKED");
  await db.$transaction(tx=>delivery.lockAndBookSlot(tx,{orderId:order.id,zoneId:"zone-required",slotId:created.slotId,now:new Date()},{actorId:"customer-a",requestId:"req-schedule-booked"}));
  const retire={action:"retire",zoneId:"zone-required",slotId:created.slotId,expectedCapacity:2,note:"Synthetic approved retirement",confirmedCapacity:true};
  await expectProblem(admin.command("admin-commerce","req-retire","slot-retire-1",retire),409,"CONFLICT");
  await db.$transaction(tx=>delivery.releaseBooking(tx,order.id,{actorId:"customer-a",requestId:"req-schedule-release"}));
  const retired=await admin.command("admin-commerce","req-retire","slot-retire-1",retire);
  assert.equal(retired.active,false);assert.deepEqual(await admin.command("admin-commerce","req-retire","slot-retire-1",retire),retired);
  assert.ok(!(await delivery.listSlots("zone-required")).some(s=>s.id===created.slotId));
  assert.equal(await db.auditEvent.count({where:{entityId:created.slotId,action:{in:["delivery.slot.schedule","delivery.slot.retire"]}}}),2);
  assert.equal(await db.deliverySlotBooking.count({where:{slotId:created.slotId,state:"released"}}),1);
 }finally{if(old===undefined)delete process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED;else process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED=old;}
});

test("delivery scheduling HTTP requires real admin, matching zone and default-off authority",async()=>{
 const route="/api/v1/admin/delivery-schedules/zone-required";
 const call=async(path:string,method="GET",body?:unknown,token?:string,key?:string)=>{
  const r=await fetch(base+path,{method,headers:{...(body===undefined?{}:{"content-type":"application/json"}),...(token?{authorization:"Bearer "+token}:{}),...(key?{"idempotency-key":key}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:r.status,headers:r.headers,payload:await r.json()};
 };
 const login=async(id:string)=>{const r=await call("/api/v1/auth/sessions","POST",{email:id+"@example.test",password:commerceTestPassword,client:"native"});assert.equal(r.status,201);return r.payload.data.accessToken as string;};
 const admin=await login("admin-commerce"),customer=await login("customer-a"),old=process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED;
 const day=new Date(Date.now()+20*86400000).toISOString().slice(0,10),input={action:"schedule",zoneId:"zone-required",startsAt:day+"T09:00:00Z",endsAt:day+"T11:00:00Z",capacity:2,note:"Synthetic HTTP capacity evidence",confirmedCapacity:true};
 try{
  process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED="false";
  assert.equal((await call(route)).status,401);assert.equal((await call(route,"GET",undefined,customer)).status,403);
  const w=await call(route+"?page=1","GET",undefined,admin);assert.equal(w.status,200);assert.equal(w.payload.data.commandsEnabled,false);assert.equal(w.headers.get("cache-control"),"private, no-store");
  assert.equal((await call(route,"POST",input,admin,"slot-http-1")).status,503);
  process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED="true";
  assert.equal((await call(route,"POST",input,admin)).status,400);
  assert.equal((await call(route,"POST",{...input,zoneId:"zone-optional"},admin,"slot-http-2")).status,400);
  assert.equal((await call(route,"POST",input,customer,"slot-http-2")).status,403);
  const r=await call(route,"POST",input,admin,"slot-http-3");assert.equal(r.status,200,JSON.stringify(r.payload));assert.equal(r.payload.data.active,true);
  assert.deepEqual((await call(route,"POST",input,admin,"slot-http-3")).payload.data,r.payload.data);
  assert.equal((await call(route,"POST",{...input,capacity:3},admin,"slot-http-3")).status,409);
 }finally{if(old===undefined)delete process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED;else process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED=old;}
});
