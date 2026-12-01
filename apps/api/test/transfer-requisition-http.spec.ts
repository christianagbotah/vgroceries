import {before,after,test} from "node:test";
import assert from "node:assert/strict";
import type {INestApplication} from "@nestjs/common";
import {createApplication} from "../src/bootstrap";
import {readConfig} from "../src/config";
import {AllocationService} from "../src/inventory/allocation.service";
import {Database} from "../src/database/database";
import {hashPassword} from "../src/identity/crypto";
import {seedCommerceFixtures,commerceTestPassword} from "./commerce-fixtures";
let app:INestApplication, db:Database, base:string;
const oldTransferFlag=process.env.INTERNAL_TRANSFERS_ENABLED;
const route="/inventory/transfer-requisitions";
async function call(path:string, method="GET", body?:unknown, token?:string, key?:string){
 const r=await fetch(base+"/api/v1"+path,{method,headers:{...(body===undefined?{}:{"content-type":"application/json"}),...(token?{authorization:"Bearer "+token}:{}),...(key?{"idempotency-key":key}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:r.status,payload:await r.json()};
}
// Reuse each fixture actor's real authenticated session throughout this suite.
// Repeated logins from one loopback IP otherwise exhaust the production login throttle.
const actorTokens=new Map<string,string>();
async function login(id:string){
 const existing=actorTokens.get(id);
 if(existing)return existing;
 const r=await call("/auth/sessions","POST",{email:id+"@example.test",password:commerceTestPassword,client:"native"});
 assert.equal(r.status,201,JSON.stringify(r.payload));
 const token=r.payload.data.accessToken as string;
 assert.ok(token);
 actorTokens.set(id,token);
 return token;
}
before(async()=>{
 if(new URL(process.env.DATABASE_URL!).pathname!=="/variety_foundation_test")throw Error("Requires disposable foundation database");
 process.env.INTERNAL_TRANSFERS_ENABLED="true";
 app=await createApplication(readConfig({DATABASE_URL:process.env.DATABASE_URL!,WEB_ORIGINS:"http://localhost:3000",API_STOCK_LOCATION_ID:"loc_accra",API_INSECURE_COOKIES:"true"}));
 await app.listen(0,"127.0.0.1");base=await app.getUrl();db=app.get(Database);
 await seedCommerceFixtures(db);
 await db.location.createMany({data:[{id:"loc_b",name:"Branch B"},{id:"loc_c",name:"Branch C"}]});
 const passwordHash=await hashPassword(commerceTestPassword);
 await db.user.create({data:{id:"admin-close",email:"admin-close@example.test",name:"Independent closer",role:"admin",passwordHash}});
 await db.user.create({data:{id:"finance-review",email:"finance-review@example.test",name:"Independent accounting reviewer",role:"admin",passwordHash}});
 for(const [id,locationId] of [["requester","loc_accra"],["source","loc_b"],["other","loc_c"]]){
  await db.user.create({data:{id,email:id+"@example.test",name:id,role:"inventory_manager",passwordHash,locations:{create:{locationId}}}});
 }
});
after(async()=>{await app?.close();if(oldTransferFlag===undefined)delete process.env.INTERNAL_TRANSFERS_ENABLED;else process.env.INTERNAL_TRANSFERS_ENABLED=oldTransferFlag;});
test("head office selects source; requests and decisions are durable, scoped and stock-neutral",async()=>{
 const a=await login("requester"), b=await login("source"), c=await login("other"), admin=await login("admin-commerce");
 const input={destinationId:"loc_accra",note:"Replenish stock",lines:[{variantId:"var-rice",quantity:"2.500"}]};
 const original=await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}});
 assert.equal((await call(route,"POST",input,b,"wrong-scope-1")).status,403);
 assert.equal((await call(route,"POST",{...input,sourceId:"loc_b"},a,"forged-source")).status,400);
 assert.equal((await call(route,"POST",input,a)).status,400);
 const created=await call(route,"POST",input,a,"transfer-request-1");
 assert.equal(created.status,201,JSON.stringify(created.payload));
 const id=created.payload.data.id;
 assert.equal(created.payload.data.status,"requested");
 assert.equal(created.payload.data.sourceId,null);
 const replay=await call(route,"POST",{...input,lines:[{variantId:"var-rice",quantity:"2.5"}]},a,"transfer-request-1");
 assert.equal(replay.payload.data.id,id);
 assert.equal((await call(route,"POST",{...input,note:"different"},a,"transfer-request-1")).status,409);
 assert.equal((await call(route,"GET",undefined,b)).payload.data.items.length,0);
 assert.equal((await call(route,"GET",undefined,c)).payload.data.items.length,0);
 const decision={action:"authorize",version:1,sourceId:"loc_b",note:"Head office approved"};
 assert.equal((await call(route+"/"+id+"/decision","POST",decision,a)).status,403);
 assert.equal((await call(route+"/"+id+"/decision","POST",{...decision,sourceId:"loc_accra"},admin)).status,409);
 assert.equal((await call(route+"/"+id+"/decision","POST",{...decision,sourceId:"loc_inactive"},admin)).status,409);
 const approved=await call(route+"/"+id+"/decision","POST",decision,admin);
 assert.equal(approved.status,200,JSON.stringify(approved.payload));
 assert.equal(approved.payload.data.status,"authorized");
 assert.equal(approved.payload.data.stockReserved,false);
 assert.equal(approved.payload.data.stockMoved,false);
 assert.equal(approved.payload.data.financialPostingCreated,false);
 assert.equal((await call(route+"/"+id+"/decision","POST",decision,admin)).status,200);
 assert.equal((await call(route+"/"+id+"/decision","POST",{...decision,sourceId:"loc_c"},admin)).status,409);
 assert.equal((await call(route,"GET",undefined,b)).payload.data.items[0].id,id);
 assert.equal((await call(route,"GET",undefined,c)).payload.data.items.length,0);
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString(),original.quantity.toString());
 assert.equal(await db.reservation.count(),0);
 assert.equal(await db.stockMovement.count(),0);
 assert.equal(await db.auditEvent.count({where:{entityId:id,action:"transfer.requested"}}),1);
 assert.equal(await db.auditEvent.count({where:{entityId:id,action:"transfer.authorized"}}),1);
});

test("transfer holds share sale availability, reject unknown cost, replay once and release only the transfer",async()=>{
 const a=await login("requester"), b=await login("source"), admin=await login("admin-commerce");
 const id=(await db.internalTransferRequest.findFirstOrThrow({where:{status:"authorized"}})).id;
 const reserve=route+"/"+id+"/reserve";
 await db.stockPosition.create({data:{id:"branch-b-rice",variantId:"var-rice",locationId:"loc_b",safetyStock:"1",lots:{create:{id:"branch-b-lot",lotNumber:"B-RICE",quantity:"10"}}}});
 assert.equal((await call(reserve,"POST",{version:2},a)).status,404);
 assert.equal((await call(reserve,"POST",{version:2},b)).status,409);
 assert.equal((await db.internalTransferRequest.findUniqueOrThrow({where:{id}})).status,"authorized");
 await db.stockLot.update({where:{id:"branch-b-lot"},data:{unitCostMinor:2500}});
 const allocator=app.get(AllocationService);
 const saleInput={claimType:"order" as const,claimId:"synthetic-existing-order",locationId:"loc_b",expiresAt:new Date(Date.now()+3600000),actorId:"admin-commerce",requestId:"synthetic-order-reservation",lines:[{claimLineId:"sale-line",variantId:"var-rice",quantity:"6"}]};
 await db.$transaction(tx=>allocator.create(tx,saleInput));
 const accepted=await call(reserve,"POST",{version:2},b);
 assert.equal(accepted.status,200,JSON.stringify(accepted.payload));
 assert.equal(accepted.payload.data.status,"reserved");
 assert.equal(accepted.payload.data.reservationStatus,"active");
 assert.equal(accepted.payload.data.stockReserved,true);
 assert.equal(accepted.payload.data.stockMoved,false);
 assert.equal(accepted.payload.data.financialPostingCreated,false);
 assert.equal((await call(reserve,"POST",{version:2},b)).status,200);
 assert.equal(await db.reservation.count({where:{claimType:"internal_transfer",claimId:id}}),1);
 const overview=await call("/inventory/overview?locationId=loc_b","GET",undefined,b);
 assert.equal(overview.status,200);
 assert.equal(overview.payload.data.rows.find((x:{variantId:string})=>x.variantId==="var-rice").availableToSell,"0.5");
 await assert.rejects(db.$transaction(tx=>allocator.create(tx,{...saleInput,claimId:"synthetic-overbooking",lines:[{claimLineId:"overbooking-line",variantId:"var-rice",quantity:"1"}]})));
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"branch-b-lot"}})).quantity.toString(),"10");
 const cancel=route+"/"+id+"/cancel-reservation";
 assert.equal((await call(cancel,"POST",{version:3,note:"No longer required"},b)).status,403);
 const cancelled=await call(cancel,"POST",{version:3,note:"No longer required"},admin);
 assert.equal(cancelled.status,200,JSON.stringify(cancelled.payload));
 assert.equal(cancelled.payload.data.status,"cancelled");
 assert.equal(cancelled.payload.data.stockReserved,false);
 assert.equal((await call(cancel,"POST",{version:3,note:"No longer required"},admin)).status,200);
 assert.equal((await db.reservation.findFirstOrThrow({where:{claimType:"internal_transfer",claimId:id}})).state,"released");
 assert.equal((await db.reservation.findFirstOrThrow({where:{claimType:"order",claimId:saleInput.claimId}})).state,"active");
 assert.equal(await db.stockMovement.count(),0);
 assert.equal(await db.auditEvent.count({where:{entityId:id,action:"transfer.reserved"}}),1);
 assert.equal(await db.auditEvent.count({where:{entityId:id,action:"transfer.cancelled"}}),1);
});

test("dispatch consumes exact authorized holds once and preserves original cost in transit without destination receipt",async()=>{
 const a=await login("requester"), b=await login("source"), admin=await login("admin-commerce");
 const request=await call(route,"POST",{destinationId:"loc_accra",note:"Dispatch test",lines:[{variantId:"var-rice",quantity:"2.5"}]},a,"dispatch-request-1");
 assert.equal(request.status,201);
 const id=request.payload.data.id;
 assert.equal((await call(route+"/"+id+"/decision","POST",{action:"authorize",version:1,sourceId:"loc_b",note:"Authorized"},admin)).status,200);
 const dispatch=route+"/"+id+"/dispatch", body={version:3,handoverReference:"TEST-HANDOVER-1"};
 assert.equal((await call(dispatch,"POST",body,b)).status,409);
 assert.equal((await call(route+"/"+id+"/reserve","POST",{version:2},b)).status,200);
 assert.equal((await call(dispatch,"POST",body,a)).status,404);
 const dest=await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}});
 const sent=await call(dispatch,"POST",body,b);
 assert.equal(sent.status,200,JSON.stringify(sent.payload));
 const view=sent.payload.data;
 assert.equal(view.status,"in_transit");
 assert.equal(view.reservationStatus,"consumed");
 assert.equal(view.stockMoved,true);
 assert.equal(view.financialPostingCreated,false);
 assert.equal(view.dispatch.totalValueMinor,"6250");
 assert.equal(view.dispatch.lots[0].quantity,"2.5");
 assert.equal(view.dispatch.lots[0].unitCostMinor,2500);
 assert.equal(view.dispatch.lots[0].lotNumber,"B-RICE");
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"branch-b-lot"}})).quantity.toString(),"7.5");
 assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"lot-rice"}})).quantity.toString(),dest.quantity.toString());
 assert.equal((await call(dispatch,"POST",body,b)).payload.data.dispatch.id,view.dispatch.id);
 assert.equal((await call(dispatch,"POST",{...body,handoverReference:"DIFFERENT"},b)).status,409);
 assert.equal((await call(route+"/"+id+"/cancel-reservation","POST",{version:3,note:"Cannot undo dispatch"},admin)).status,409);
 assert.equal(await db.stockDepletion.count({where:{claimType:"internal_transfer",claimId:id}}),1);
 assert.equal(await db.internalTransferDispatch.count({where:{transferId:id}}),1);
 assert.equal(await db.auditEvent.count({where:{entityId:id,action:"transfer.dispatched"}}),1);
 assert.equal((await db.reservation.findFirstOrThrow({where:{claimType:"order",claimId:"synthetic-existing-order"}})).state,"active");
});

test("transfer selection options respect current staff location scope and bound product search",async()=>{
 const a=await login("requester"),admin=await login("admin-commerce");
 const scoped=await call(route+"/options","GET",undefined,a);
 assert.equal(scoped.status,200,JSON.stringify(scoped.payload));
 assert.equal(scoped.payload.data.role,"inventory_manager");
 assert.deepEqual(scoped.payload.data.locations.map((l:{id:string})=>l.id),["loc_accra"]);
 const all=await call(route+"/options","GET",undefined,admin);
 assert.equal(all.status,200);
 assert.equal(all.payload.data.locations.some((l:{id:string})=>l.id==="loc_b"),true);
 assert.equal(all.payload.data.locations.some((l:{id:string})=>l.id==="loc_inactive"),false);
 const search=await call(route+"/options?q=rice","GET",undefined,a);
 assert.equal(search.status,200);
 assert.equal(search.payload.data.variants.some((v:{id:string})=>v.id==="var-rice"),true);
 assert.equal((await call(route+"/options?q="+("x".repeat(101)),"GET",undefined,a)).status,400);
 assert.equal((await call(route+"/options")).status,401);
});

test("database rejects backward transitions and alteration of authorized transfer history",async()=>{
 const row=await db.internalTransferRequest.findFirstOrThrow({where:{status:"in_transit"},include:{lines:true}});
 await assert.rejects(db.internalTransferRequest.update({where:{id:row.id},data:{note:"changed original requisition"}}));
 await assert.rejects(db.internalTransferRequest.update({where:{id:row.id},data:{status:"reserved",version:3}}));
 await assert.rejects(db.internalTransferRequest.update({where:{id:row.id},data:{sourceId:"loc_c"}}));
 await assert.rejects(db.internalTransferRequestLine.update({where:{id:row.lines[0].id},data:{quantity:"999"}}));
 await assert.rejects(db.internalTransferRequestLine.delete({where:{id:row.lines[0].id}}));
 const after=await db.internalTransferRequest.findUniqueOrThrow({where:{id:row.id},include:{lines:true}});
 assert.equal(after.status,"in_transit");
 assert.equal(after.version,4);
 assert.equal(after.note,row.note);
 assert.equal(after.sourceId,row.sourceId);
 assert.equal(after.lines[0].quantity.toString(),row.lines[0].quantity.toString());
});


test("disabled transfer authority refuses reads and writes even for administrators",async()=>{
 const admin=await login("admin-commerce");
 const before=await db.internalTransferRequest.count();
 process.env.INTERNAL_TRANSFERS_ENABLED="false";
 try{
  assert.equal((await call(route,"GET",undefined,admin)).status,503);
  assert.equal((await call(route+"/options","GET",undefined,admin)).status,503);
  assert.equal((await call(route,"POST",{destinationId:"loc_accra",note:"Fixture",lines:[{variantId:"var-rice",quantity:"1"}]},admin,"disabled-fixture")).status,503);
  assert.equal(await db.internalTransferRequest.count(),before);
 }finally{process.env.INTERNAL_TRANSFERS_ENABLED="true";}
});

test("destination receipts are scoped, idempotent, partial and conserve original dispatched value",async()=>{
 const a=await login("requester"),b=await login("source"),admin=await login("admin-commerce");
 const row=await db.internalTransferRequest.findFirstOrThrow({where:{status:"in_transit"},include:{dispatch:{include:{lots:true}}}});
 const lot=row.dispatch!.lots[0],url=route+"/"+row.id+"/receive";
 const evidence={inspectionNote:"Synthetic independent physical inspection",confirmedPhysicalInspection:true};
 const first={...evidence,receiptReference:"RECEIPT-1",lines:[{dispatchLotId:lot.id,quantity:"1"}]};
 const old=process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED;
 process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED="false";
 try{
  assert.equal((await call(url,"POST",first,a,"receive-1")).status,503);
  process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED="true";
  assert.equal((await call(url,"POST",first,b,"receive-1")).status,404);
  assert.equal((await call(url,"POST",{...first,lines:[{...first.lines[0],unitCostMinor:1}]},a,"receive-1")).status,400);
  assert.equal((await call(url,"POST",{...first,confirmedPhysicalInspection:false},a,"receive-unconfirmed")).status,400);
  const one=await call(url,"POST",first,a,"receive-1");
  assert.equal(one.status,200,JSON.stringify(one.payload));
  assert.equal(one.payload.data.lines[0].valueMinor,"2500");
  assert.equal((await call(url,"POST",first,a,"receive-1")).payload.data.id,one.payload.data.id);
  assert.equal((await call(url,"POST",{...first,receiptReference:"receipt-1"},a,"duplicate-reference")).status,409);
  const partial=(await call(route,"GET",undefined,a)).payload.data.items.find((r:{id:string})=>r.id===row.id);assert.equal(partial.receiptProgress.state,"partial");
  const closeUrl=route+"/"+row.id+"/close",closeBody={version:4,closeReference:"RECONCILED-1",reviewNote:"Synthetic independent reconciliation",confirmedReconciliation:true};
  const oldClose=process.env.INTERNAL_TRANSFER_CLOSE_ENABLED;
  process.env.INTERNAL_TRANSFER_CLOSE_ENABLED="false";
  try{
   assert.equal((await call(closeUrl,"POST",closeBody,admin,"transfer-close-1")).status,503);
   process.env.INTERNAL_TRANSFER_CLOSE_ENABLED="true";
   assert.equal((await call(closeUrl,"POST",closeBody,a,"transfer-close-1")).status,403);
   assert.equal((await call(closeUrl,"POST",closeBody,admin,"transfer-close-1")).status,409);
  }finally{if(oldClose===undefined)delete process.env.INTERNAL_TRANSFER_CLOSE_ENABLED;else process.env.INTERNAL_TRANSFER_CLOSE_ENABLED=oldClose;}
  assert.equal((await call(url,"POST",{...first,receiptReference:"DIFFERENT"},a,"receive-1")).status,409);
  assert.equal((await call(url,"POST",{...evidence,receiptReference:"OVER",lines:[{dispatchLotId:lot.id,quantity:"2"}]},a,"receive-over")).status,409);
  const discrepancyUrl=route+"/"+row.id+"/discrepancies";
  const oldDiscrepancies=process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED;
  const observation={action:"observe",dispatchLotId:lot.id,kind:"missing",quantity:"1.5",reference:"MISSING-1",note:"Synthetic missing units inspection",confirmed:true};
  let observationId="";
  try{
   process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED="false";
   assert.equal((await call(discrepancyUrl,"POST",observation,a,"discrepancy-1")).status,503);
   process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED="true";
   assert.equal((await call(discrepancyUrl,"POST",observation,b,"discrepancy-1")).status,404);
   assert.equal((await call(discrepancyUrl,"POST",{...observation,quantity:"2"},a,"discrepancy-1")).status,409);
   const observed=await call(discrepancyUrl,"POST",observation,a,"discrepancy-1");
   assert.equal(observed.status,200,JSON.stringify(observed.payload));observationId=observed.payload.data.items[0].id;
   assert.equal(observed.payload.data.items[0].observedValueMinor,"3750");
   assert.equal((await call(discrepancyUrl,"POST",observation,a,"discrepancy-1")).payload.data.items[0].id,observationId);
   assert.equal((await call(discrepancyUrl,"POST",{...observation,reference:"MISSING-2"},a,"discrepancy-2")).status,409);
   assert.equal((await call(discrepancyUrl,"GET",undefined,await login("other"))).status,404);
   const resolution={action:"resolve_missing",discrepancyId:observationId,reference:"FOUND-1",note:"Synthetic independent receipt check",confirmed:true};
   assert.equal((await call(discrepancyUrl,"POST",resolution,admin,"resolution-1")).status,409);
   await assert.rejects(db.internalTransferDiscrepancy.update({where:{id:observationId},data:{note:"Altered"}}));
  }finally{if(oldDiscrepancies===undefined)delete process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED;else process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED=oldDiscrepancies;}
  const final=await Promise.all([call(url,"POST",{...evidence,receiptReference:"FINAL",lines:[{dispatchLotId:lot.id,quantity:"1.5"}]},a,"receive-2"),call(url,"POST",{...evidence,receiptReference:"FINAL",lines:[{dispatchLotId:lot.id,quantity:"1.5"}]},a,"receive-2")]);
  assert.ok(final.every(r=>r.status===200),JSON.stringify(final));
  assert.equal(final[0].payload.data.id,final[1].payload.data.id);
  const fully=(await call(route,"GET",undefined,a)).payload.data.items.find((r:{id:string})=>r.id===row.id);assert.equal(fully.receiptProgress.state,"fully_received_pending_close");assert.equal(fully.receiptProgress.outstandingValueMinor,"0");
  const ledger=await db.internalTransferReceiptLine.findMany({where:{dispatchLotId:lot.id},include:{destinationLot:{include:{position:true}}}});
  assert.equal(ledger.length,2);
  assert.equal(ledger.reduce((sum,l)=>sum+l.valueMinor,0n),6250n);
  assert.equal(ledger.reduce((sum,l)=>sum+Number(l.quantity),0),2.5);
  assert.ok(ledger.every(l=>l.destinationLot.position.locationId==="loc_accra"&&l.destinationLot.lotNumber==="B-RICE"&&l.destinationLot.unitCostMinor===2500));
  assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:"branch-b-lot"}})).quantity.toString(),"7.5");
  assert.equal(await db.stockMovement.count({where:{reason:"internal_transfer_receipt"}}),2);
  await assert.rejects(db.internalTransferReceiptLine.update({where:{id:ledger[0].id},data:{valueMinor:0n}}));
  process.env.INTERNAL_TRANSFER_CLOSE_ENABLED="true";
  try{
   assert.equal((await call(closeUrl,"POST",{...closeBody,confirmedReconciliation:false},admin,"transfer-close-1")).status,400);
   assert.equal((await call(closeUrl,"POST",closeBody,admin,"transfer-close-1")).status,409);
   await assert.rejects(db.internalTransferClosure.create({data:{transferId:row.id,closedBy:"admin-commerce",requestKey:"invalid-close",requestHash:"synthetic",closeReference:"INVALID",reviewNote:"Synthetic bypass attempt",acceptedValueMinor:6250n,receiptCount:2}}));
   process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED="true";
   try{
    const resolution={action:"resolve_missing",discrepancyId:observationId,reference:"FOUND-1",note:"Synthetic independent receipt check",confirmed:true};
    assert.equal((await call(discrepancyUrl,"POST",resolution,a,"resolution-1")).status,403);
    const resolved=await call(discrepancyUrl,"POST",resolution,admin,"resolution-1");
    assert.equal(resolved.status,200,JSON.stringify(resolved.payload));
    assert.equal(resolved.payload.data.items[0].resolution.acceptedAtResolution,"2.5");
    assert.equal((await call(discrepancyUrl,"POST",resolution,admin,"resolution-1")).payload.data.items[0].resolution.id,resolved.payload.data.items[0].resolution.id);
    assert.equal(await db.internalTransferDiscrepancyResolution.count({where:{discrepancyId:observationId}}),1);
    assert.equal(await db.stockMovement.count({where:{reason:"internal_transfer_receipt"}}),2);
   }finally{if(oldDiscrepancies===undefined)delete process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED;else process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED=oldDiscrepancies;}
   const results=await Promise.all([call(closeUrl,"POST",closeBody,admin,"transfer-close-1"),call(closeUrl,"POST",closeBody,admin,"transfer-close-1")]);
   assert.ok(results.every(r=>r.status===200),JSON.stringify(results));
   assert.equal(results[0].payload.data.closure.id,results[1].payload.data.closure.id);
   assert.equal(results[0].payload.data.receiptProgress.state,"closed");
   assert.equal(results[0].payload.data.closure.acceptedValueMinor,"6250");
   assert.equal(results[0].payload.data.closure.receiptCount,2);
   assert.equal(results[0].payload.data.financialPostingCreated,false);
   assert.equal((await call(closeUrl,"POST",{...closeBody,reviewNote:"Different evidence"},admin,"transfer-close-1")).status,409);
   assert.equal((await call(closeUrl,"POST",closeBody,admin,"transfer-close-2")).status,409);
   assert.equal((await call(url,"POST",first,a,"receive-1")).payload.data.id,one.payload.data.id);
   assert.equal((await call(url,"POST",{...first,receiptReference:"AFTER-CLOSE"},a,"after-close")).status,409);
   assert.equal(await db.internalTransferClosure.count({where:{transferId:row.id}}),1);
   assert.equal(await db.auditEvent.count({where:{entityId:row.id,action:"transfer.closed"}}),1);
   assert.equal(await db.stockMovement.count({where:{reason:"internal_transfer_receipt"}}),2);
   await assert.rejects(db.internalTransferClosure.update({where:{transferId:row.id},data:{reviewNote:"Altered"}}));
  }finally{if(oldClose===undefined)delete process.env.INTERNAL_TRANSFER_CLOSE_ENABLED;else process.env.INTERNAL_TRANSFER_CLOSE_ENABLED=oldClose;}
 }finally{if(old===undefined)delete process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED;else process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED=old;}
});


test("damaged observed goods cannot enter saleable stock or be resolved as located missing stock",async()=>{
 const a=await login("requester"),b=await login("source"),admin=await login("admin-commerce");
 const request=await call(route,"POST",{destinationId:"loc_accra",note:"Disputed goods fixture",lines:[{variantId:"var-rice",quantity:"0.5"}]},a,"disputed-transfer-1");
 assert.equal(request.status,201,JSON.stringify(request.payload));
 const id=request.payload.data.id;
 assert.equal((await call(route+"/"+id+"/decision","POST",{action:"authorize",version:1,sourceId:"loc_b",note:"Authorized"},admin)).status,200);
 assert.equal((await call(route+"/"+id+"/reserve","POST",{version:2},b)).status,200);
 const dispatched=await call(route+"/"+id+"/dispatch","POST",{version:3,handoverReference:"DISPUTED-HANDOVER"},b);
 assert.equal(dispatched.status,200,JSON.stringify(dispatched.payload));
 const lot=dispatched.payload.data.dispatch.lots[0].id;
 const u=route+"/"+id+"/discrepancies";
 const oldD=process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED,oldR=process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED,oldP=process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED,oldC=process.env.INTERNAL_TRANSFER_CLOSE_ENABLED;
 process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED="true";process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED="true";
 try{
  const body={action:"observe",dispatchLotId:lot,kind:"damaged",quantity:"0.5",reference:"DAMAGED-1",note:"Synthetic visibly damaged lot",confirmed:true};
  assert.equal((await call(u,"POST",{...body,kind:"expired"},a,"damage-invalid-expiry")).status,409);
  const observed=await call(u,"POST",body,a,"damage-observation-1");
  assert.equal(observed.status,200,JSON.stringify(observed.payload));
  const observation=observed.payload.data.items[0];
  assert.equal(observation.observedValueMinor,"1250");
  const movements=await db.stockMovement.count();
  const r=await call(route+"/"+id+"/receive","POST",{receiptReference:"UNSAFE-RECEIPT",inspectionNote:"Synthetic receipt attempt",confirmedPhysicalInspection:true,lines:[{dispatchLotId:lot,quantity:"0.5"}]},a,"damage-receipt-1");
  assert.equal(r.status,409,JSON.stringify(r.payload));
  assert.equal((await call(u,"POST",{action:"resolve_missing",discrepancyId:observation.id,reference:"UNSAFE-RESOLUTION",note:"Synthetic invalid resolution",confirmed:true},admin,"damage-resolution-1")).status,409);
  assert.equal(await db.stockMovement.count(),movements);
  assert.equal(await db.internalTransferReceipt.count({where:{transferId:id}}),0);
  assert.equal(await db.internalTransferDiscrepancyResolution.count({where:{discrepancyId:observation.id}}),0);
  const disposition={action:"request_disposition",discrepancyId:observation.id,kind:"quarantine",reference:"QUARANTINE-REQUEST",note:"Synthetic signed physical custody evidence",confirmed:true};
  process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED="false";
  assert.equal((await call(u,"POST",disposition,a,"quarantine-request-1")).status,503);
  process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED="true";
  assert.equal((await call(u,"POST",disposition,b,"quarantine-request-1")).status,404);
  assert.equal((await call(u,"POST",{...disposition,kind:"loss"},a,"quarantine-request-1")).status,409);
  const requested=await call(u,"POST",disposition,a,"quarantine-request-1");
  assert.equal(requested.status,200,JSON.stringify(requested.payload));
  const p=requested.payload.data.items[0].dispositionRequests[0];
  assert.equal(p.quantity,"0.5");assert.equal(p.valueMinor,"1250");
  assert.equal((await call(u,"POST",disposition,a,"quarantine-request-1")).payload.data.items[0].dispositionRequests[0].id,p.id);
  assert.equal((await call(u,"POST",disposition,a,"quarantine-request-2")).status,409);
  const decision={action:"decide_disposition",requestId:p.id,outcome:"approved",reference:"QUARANTINE-CHECK",note:"Synthetic independent physical custody verification",confirmed:true};
  assert.equal((await call(u,"POST",decision,a,"quarantine-decision-1")).status,403);
  const rejected=await call(u,"POST",{...decision,outcome:"rejected"},admin,"quarantine-reject-1");
  assert.equal(rejected.status,200,JSON.stringify(rejected.payload));
  assert.equal(await db.stockMovement.count(),movements);
  const retried=await call(u,"POST",{...disposition,reference:"QUARANTINE-REQUEST-2"},a,"quarantine-request-2");
  assert.equal(retried.status,200,JSON.stringify(retried.payload));
  const p2=retried.payload.data.items[0].dispositionRequests.find((x:{decision:unknown})=>!x.decision);
  const approvals=await Promise.all([call(u,"POST",{...decision,requestId:p2.id},admin,"quarantine-approve-2"),call(u,"POST",{...decision,requestId:p2.id},admin,"quarantine-approve-2")]);
  assert.ok(approvals.every(x=>x.status===200),JSON.stringify(approvals));
  const approved=approvals[0].payload.data.items[0].dispositionRequests.find((x:{id:string})=>x.id===p2.id).decision;
  assert.equal(approved.outcome,"approved");assert.ok(approved.quarantineLotId);
  const held=await db.stockLot.findUniqueOrThrow({where:{id:approved.quarantineLotId},include:{position:true}});
  assert.equal(held.quarantined,true);assert.equal(held.quantity.toString(),"0.5");assert.equal(held.position.locationId,"loc_accra");assert.equal(held.unitCostMinor,2500);
  assert.equal(await db.stockMovement.count(),movements+1);
  assert.equal(await db.stockMovement.count({where:{lotId:held.id,reason:"internal_transfer_quarantine"}}),1);
  await assert.rejects(db.stockLot.update({where:{id:held.id},data:{quarantined:false}}));
  await assert.rejects(db.internalTransferDispositionDecision.update({where:{id:approved.id},data:{note:"Altered"}}));
  const progress=(await call(route,"GET",undefined,a)).payload.data.items.find((x:{id:string})=>x.id===id).receiptProgress;
  assert.equal(progress.state,"fully_accounted_pending_close");assert.equal(progress.quarantinedValueMinor,"1250");assert.equal(progress.acceptedValueMinor,"0");
  assert.equal(progress.outstandingValueMinor,"0");
  process.env.INTERNAL_TRANSFER_CLOSE_ENABLED="true";
  const close={version:4,closeReference:"QUARANTINE-CLOSURE",reviewNote:"Synthetic separate disposition closure review",confirmedReconciliation:true};
  assert.equal((await call(route+"/"+id+"/close","POST",close,admin,"quarantine-close-1")).status,403);
  const closed=await call(route+"/"+id+"/close","POST",close,await login("admin-close"),"quarantine-close-1");
  assert.equal(closed.status,200,JSON.stringify(closed.payload));assert.equal(closed.payload.data.closure.receiptCount,0);
  assert.equal(closed.payload.data.closure.dispositionCount,1);assert.equal(closed.payload.data.closure.quarantinedValueMinor,"1250");
  assert.equal(closed.payload.data.financialPostingCreated,false);
 }finally{
  if(oldD===undefined)delete process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED;else process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED=oldD;
  if(oldR===undefined)delete process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED;else process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED=oldR;
  if(oldP===undefined)delete process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED;else process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED=oldP;
  if(oldC===undefined)delete process.env.INTERNAL_TRANSFER_CLOSE_ENABLED;else process.env.INTERNAL_TRANSFER_CLOSE_ENABLED=oldC;
 }
});

test("final missing-stock loss after partial physical receipt reconciles value without admitting nonexistent stock",async()=>{
 const a=await login("requester"),b=await login("source"),admin=await login("admin-commerce"),closer=await login("admin-close");
 await db.stockLot.create({data:{id:"branch-b-loss-fixture",positionId:"branch-b-rice",lotNumber:"B-LOSS",expiryDate:new Date("2099-01-01T00:00:00Z"),quantity:"2",unitCostMinor:333}});
 const request=await call(route,"POST",{destinationId:"loc_accra",note:"Missing stock fixture",lines:[{variantId:"var-rice",quantity:"1.5"}]},a,"missing-transfer-2");
 assert.equal(request.status,201,JSON.stringify(request.payload));const id=request.payload.data.id;
 assert.equal((await call(route+"/"+id+"/decision","POST",{action:"authorize",version:1,sourceId:"loc_b",note:"Authorized"},admin)).status,200);
 assert.equal((await call(route+"/"+id+"/reserve","POST",{version:2},b)).status,200);
 const dispatched=await call(route+"/"+id+"/dispatch","POST",{version:3,handoverReference:"LOSS-HANDOVER"},b);
 assert.equal(dispatched.status,200,JSON.stringify(dispatched.payload));assert.equal(dispatched.payload.data.dispatch.lots.length,1);
 const lot=dispatched.payload.data.dispatch.lots[0],u=route+"/"+id+"/discrepancies",total=BigInt(dispatched.payload.data.dispatch.totalValueMinor);
 const old={d:process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED,r:process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED,p:process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED,c:process.env.INTERNAL_TRANSFER_CLOSE_ENABLED};
 process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED="true";process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED="true";process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED="true";process.env.INTERNAL_TRANSFER_CLOSE_ENABLED="true";
 try{
  const observed=await call(u,"POST",{action:"observe",dispatchLotId:lot.id,kind:"missing",quantity:"1.5",reference:"LOSS-OBS",note:"Synthetic initial missing-stock observation",confirmed:true},a,"loss-observe-1");
  assert.equal(observed.status,200,JSON.stringify(observed.payload));
  const observation=observed.payload.data.items[0];
  const receipt=await call(route+"/"+id+"/receive","POST",{receiptReference:"LOCATED-PART",inspectionNote:"Synthetic located partial receipt",confirmedPhysicalInspection:true,lines:[{dispatchLotId:lot.id,quantity:"0.5"}]},a,"loss-partial-receipt");
  assert.equal(receipt.status,200,JSON.stringify(receipt.payload));const accepted=BigInt(receipt.payload.data.lines[0].valueMinor);
  const req=await call(u,"POST",{action:"request_disposition",discrepancyId:observation.id,kind:"loss",reference:"LOSS-DOCUMENT",note:"Synthetic witnessed final missing stock after search",confirmed:true},a,"loss-request-1");
  assert.equal(req.status,200,JSON.stringify(req.payload));const p=req.payload.data.items[0].dispositionRequests[0];assert.equal(p.quantity,"1");assert.equal(BigInt(p.valueMinor),total-accepted);
  const movements=await db.stockMovement.count();const lots=await db.stockLot.count();
  assert.equal((await call(route+"/"+id+"/receive","POST",{receiptReference:"PENDING-LOSS",inspectionNote:"Synthetic pending loss receipt attempt",confirmedPhysicalInspection:true,lines:[{dispatchLotId:lot.id,quantity:"0.5"}]},a,"loss-pending-receipt")).status,409);
  const approved=await call(u,"POST",{action:"decide_disposition",requestId:p.id,outcome:"approved",reference:"LOSS-CHECK",note:"Synthetic independent verified missing-stock loss",confirmed:true},admin,"loss-approval-1");
  assert.equal(approved.status,200,JSON.stringify(approved.payload));assert.equal(approved.payload.data.items[0].dispositionRequests[0].decision.quarantineLotId,null);
  assert.equal(approved.payload.data.stockMovementCreated,false);assert.equal(await db.stockMovement.count(),movements);assert.equal(await db.stockLot.count(),lots);
  const closed=await call(route+"/"+id+"/close","POST",{version:4,closeReference:"LOSS-CLOSURE",reviewNote:"Synthetic independent loss reconciliation",confirmedReconciliation:true},closer,"loss-close-1");
  assert.equal(closed.status,200,JSON.stringify(closed.payload));assert.equal(BigInt(closed.payload.data.closure.acceptedValueMinor),accepted);assert.equal(BigInt(closed.payload.data.closure.lossValueMinor),total-accepted);assert.equal(closed.payload.data.closure.dispositionCount,1);assert.equal(closed.payload.data.financialPostingCreated,false);
 }finally{for(const [key,val] of [["INTERNAL_TRANSFER_DISCREPANCIES_ENABLED",old.d],["INTERNAL_TRANSFER_RECEIPTS_ENABLED",old.r],["INTERNAL_TRANSFER_DISPOSITIONS_ENABLED",old.p],["INTERNAL_TRANSFER_CLOSE_ENABLED",old.c]] as const){if(val===undefined)delete process.env[key];else process.env[key]=val;}}
});

test("closed transfer accounting is balanced, independently approved, immutable and reverses original account lines",async()=>{
 const a=await login("requester"),maker=await login("admin-commerce"),reviewer=await login("finance-review");
 const closed=await db.internalTransferClosure.findFirst({where:{quarantinedValueMinor:{gt:0n}},include:{transfer:{include:{dispatch:true}}}});
 assert.ok(closed?.transfer.dispatch);
 const id=closed.transferId,url=route+"/"+id+"/journal",day=closed.closedAt.toISOString().slice(0,10);
 const from=closed.transfer.dispatch.dispatchedAt.toISOString().slice(0,10),to=day;
 const old=process.env.INTERNAL_TRANSFER_JOURNALS_ENABLED;
 const evidence={reference:"ACCOUNTING-TEST",note:"Synthetic independent accounting evidence",confirmed:true};
 const mapping={action:"submit_period",from,to,accounts:{sourceInventory:"TEST-S",destinationInventory:"TEST-D",quarantineInventory:"TEST-Q",inventoryLoss:"TEST-L",inventoryRounding:"TEST-R"},...evidence};
 try{
  process.env.INTERNAL_TRANSFER_JOURNALS_ENABLED="false";
  assert.equal((await call(url,"GET",undefined,a)).status,403);
  assert.equal((await call(url,"POST",mapping,maker,"journal-period-1")).status,503);
  process.env.INTERNAL_TRANSFER_JOURNALS_ENABLED="true";
  const submitted=await call(url,"POST",mapping,maker,"journal-period-1");assert.equal(submitted.status,200,JSON.stringify(submitted.payload));
  const p=submitted.payload.data.periods[0];assert.equal(p.decision,null);
  assert.equal((await call(url,"POST",mapping,maker,"journal-period-1")).payload.data.periods[0].id,p.id);
  assert.equal((await call(url,"POST",mapping,maker,"journal-period-2")).status,409);
  const approve={action:"decide_period",periodId:p.id,outcome:"approved",...evidence};
  assert.equal((await call(url,"POST",approve,maker,"journal-policy-approve")).status,403);
  const approved=await call(url,"POST",approve,reviewer,"journal-policy-approve");assert.equal(approved.status,200,JSON.stringify(approved.payload));
  const post={action:"submit_journal",periodId:p.id,postingOn:day,...evidence};
  const moves=await db.stockMovement.count();
  const request=await call(url,"POST",post,maker,"journal-post-request");assert.equal(request.status,200,JSON.stringify(request.payload));
  const j=request.payload.data.journals[0];assert.equal(j.totalMinor,closed.quarantinedValueMinor.toString());assert.equal(j.lines.length,2);
  assert.equal((await call(url,"POST",post,maker,"journal-post-request")).payload.data.journals[0].id,j.id);
  const decide={action:"decide_journal",journalId:j.id,outcome:"approved",...evidence};
  assert.equal((await call(url,"POST",decide,maker,"journal-post-review")).status,403);
  assert.equal((await call(url,"POST",{action:"close_period",periodId:p.id,...evidence},reviewer,"journal-period-close")).status,409);
  const posted=await call(url,"POST",decide,reviewer,"journal-post-review");assert.equal(posted.status,200,JSON.stringify(posted.payload));assert.equal(posted.payload.data.journals[0].decision.outcome,"approved");
  assert.equal((await call(url,"POST",post,maker,"journal-post-duplicate")).status,409);
  const admission=await db.internalTransferDispositionDecision.findFirstOrThrow({where:{outcome:"approved",request:{kind:"quarantine",discrepancy:{transferId:id}}},include:{request:true}});
  const allocation=await db.$queryRaw<Array<{admission_id:string;admission_kind:string;quarantine_account:string;allocated:string}>>`SELECT admission_id,admission_kind,quarantine_account,allocated_minor::text AS allocated FROM transfer_quarantine_admission_evidence(${admission.id})`;
  assert.deepEqual(allocation,[{admission_id:j.id,admission_kind:"aggregate",quarantine_account:"TEST-Q",allocated:(admission.request.valueMinor-admission.request.roundingMinor).toString()}]);
  await assert.rejects(db.transferJournalRequest.update({where:{id:j.id},data:{note:"Tampered"}}));
  const reverse=await call(url,"POST",{action:"submit_reversal",periodId:p.id,originalId:j.id,postingOn:day,...evidence},maker,"journal-reverse-request");
  assert.equal(reverse.status,200,JSON.stringify(reverse.payload));
  const r=reverse.payload.data.journals.find((x:{kind:string})=>x.kind==="reversal");assert.deepEqual(r.lines,j.lines.map((l:{debitMinor:string;creditMinor:string})=>({...l,debitMinor:l.creditMinor,creditMinor:l.debitMinor})));
  const reversed=await call(url,"POST",{...decide,journalId:r.id},reviewer,"journal-reverse-review");assert.equal(reversed.status,200,JSON.stringify(reversed.payload));
  assert.deepEqual(await db.$queryRaw`SELECT * FROM transfer_quarantine_admission_evidence(${admission.id})`,[]);
  assert.equal((await call(url,"POST",{action:"submit_reversal",periodId:p.id,originalId:j.id,postingOn:day,...evidence},maker,"journal-reverse-duplicate")).status,409);
  assert.equal((await call(url,"POST",{action:"close_period",periodId:p.id,...evidence},reviewer,"journal-period-close")).status,200);
  assert.equal((await call(url,"POST",post,maker,"journal-after-close")).status,409);
  assert.equal((await call(url,"GET",undefined,reviewer)).payload.data.journals.length,2);
  assert.equal(await db.stockMovement.count(),moves);
  assert.equal(reversed.payload.data.externalPostingCreated,false);assert.equal(reversed.payload.data.fundsMoved,false);
 }finally{if(old===undefined)delete process.env.INTERNAL_TRANSFER_JOURNALS_ENABLED;else process.env.INTERNAL_TRANSFER_JOURNALS_ENABLED=old;}
});

test("post-closure custody disposal retains immutable original admission and creates one exact movement",async()=>{
 const a=await login("requester"),source=await login("source"),admin=await login("admin-commerce"),reviewer=await login("finance-review");
 const x=await db.internalTransferDispositionDecision.findFirstOrThrow({where:{outcome:"approved",request:{discrepancy:{kind:"damaged"}}},include:{request:{include:{discrepancy:true}},quarantineLot:true}});
 assert.ok(x.quarantineLot);const lotId=x.quarantineLot.id,id=x.request.discrepancy.transferId,url=route+"/"+id+"/custody";
 const old=process.env.INTERNAL_TRANSFER_CUSTODY_ENABLED;
 const evidence={reference:"DISPOSAL-TEST",note:"Synthetic witnessed disposal evidence",confirmed:true};
 const request={action:"request",dispositionId:x.id,resolution:"dispose",...evidence};
 try{
  process.env.INTERNAL_TRANSFER_CUSTODY_ENABLED="false";
  assert.equal((await call(url,"GET",undefined,source)).status,404);
  assert.equal((await call(url,"POST",request,a,"custody-dispose-1")).status,503);
  process.env.INTERNAL_TRANSFER_CUSTODY_ENABLED="true";
  assert.equal((await call(url,"POST",{...request,resolution:"release"},a,"custody-release-no")).status,409);
  const count=await db.stockMovement.count(),lots=await db.stockLot.count(),journals=await db.transferJournalRequest.count();
  const req=await call(url,"POST",request,a,"custody-dispose-1");assert.equal(req.status,200,JSON.stringify(req.payload));
  const q=req.payload.data.items[0].requests[0];assert.equal(q.quantity,"0.5");
  assert.equal((await call(url,"POST",request,a,"custody-dispose-1")).payload.data.items[0].requests[0].id,q.id);
  assert.equal((await call(url,"POST",request,a,"custody-dispose-2")).status,409);
  const decision={action:"decide",requestId:q.id,outcome:"approved",...evidence};
  assert.equal((await call(url,"POST",decision,admin,"custody-approve-1")).status,403);
  assert.equal((await call(url,"POST",decision,a,"custody-approve-1")).status,403);
  await assert.rejects(db.stockLot.update({where:{id:lotId},data:{quantity:0}}));
  const results=await Promise.all([call(url,"POST",decision,reviewer,"custody-approve-1"),call(url,"POST",decision,reviewer,"custody-approve-1")]);assert.ok(results.every(r=>r.status===200),JSON.stringify(results));
  const result=results[0].payload.data;assert.equal(result.items[0].heldQuantity,"0");assert.equal(result.items[0].requests[0].decision.releaseLotId,null);
  assert.equal(result.financialPostingCreated,false);assert.equal(await db.stockMovement.count(),count+1);assert.equal(await db.stockLot.count(),lots);assert.equal(await db.transferJournalRequest.count(),journals);
  assert.equal((await db.stockLot.findUniqueOrThrow({where:{id:lotId}})).quarantined,true);
  assert.equal(await db.stockMovement.count({where:{lotId,reason:"internal_transfer_quarantine"}}),1);
  assert.equal(await db.stockMovement.count({where:{lotId,reason:"transfer_custody_dispose"}}),1);
  assert.equal((await db.internalTransferClosure.findUniqueOrThrow({where:{transferId:id}})).quarantinedValueMinor,x.request.valueMinor);
  await assert.rejects(db.stockLot.update({where:{id:lotId},data:{quarantined:false}}));
  await assert.rejects(db.transferCustodyDecision.update({where:{id:result.items[0].requests[0].decision.id},data:{note:"Tampered"}}));
 }finally{if(old===undefined)delete process.env.INTERNAL_TRANSFER_CUSTODY_ENABLED;else process.env.INTERNAL_TRANSFER_CUSTODY_ENABLED=old;}
});
test("verified quantity mismatch release creates linked fresh saleable lot without altering admission or original value",async()=>{
 const a=await login("requester"),source=await login("other"),admin=await login("admin-commerce"),closer=await login("admin-close"),reviewer=await login("finance-review");
 const pos=await db.stockPosition.create({data:{variantId:"var-rice",locationId:"loc_c"}});
 await db.stockLot.create({data:{positionId:pos.id,lotNumber:"C-CUSTODY-TEST",expiryDate:new Date("2099-01-01T00:00:00Z"),quantity:"1",unitCostMinor:333}});
 const created=await call(route,"POST",{destinationId:"loc_accra",note:"Synthetic mismatch fixture",lines:[{variantId:"var-rice",quantity:"1"}]},a,"custody-mismatch-transfer");
 assert.equal(created.status,201,JSON.stringify(created.payload));const id=created.payload.data.id;
 assert.equal((await call(route+"/"+id+"/decision","POST",{action:"authorize",version:1,sourceId:"loc_c",note:"Authorized"},admin)).status,200);
 assert.equal((await call(route+"/"+id+"/reserve","POST",{version:2},source)).status,200);
 const dispatch=await call(route+"/"+id+"/dispatch","POST",{version:3,handoverReference:"C-MISMATCH"},source);
 assert.equal(dispatch.status,200,JSON.stringify(dispatch.payload));const lot=dispatch.payload.data.dispatch.lots[0],u=route+"/"+id+"/discrepancies",url=route+"/"+id+"/custody";
 const keys=["INTERNAL_TRANSFER_DISCREPANCIES_ENABLED","INTERNAL_TRANSFER_DISPOSITIONS_ENABLED","INTERNAL_TRANSFER_CLOSE_ENABLED","INTERNAL_TRANSFER_CUSTODY_ENABLED"] as const,old=keys.map(k=>process.env[k]);
 keys.forEach(k=>process.env[k]="true");
 const evidence={reference:"MISMATCH-CHECK",note:"Synthetic verified physical identity and safe handling",confirmed:true};
 try{
  const obs=await call(u,"POST",{action:"observe",dispatchLotId:lot.id,kind:"quantity_mismatch",quantity:"1",...evidence},a,"custody-obs-2");assert.equal(obs.status,200,JSON.stringify(obs.payload));
  const req=await call(u,"POST",{action:"request_disposition",discrepancyId:obs.payload.data.items[0].id,kind:"quarantine",...evidence},a,"custody-q-2");assert.equal(req.status,200,JSON.stringify(req.payload));
  const dec=await call(u,"POST",{action:"decide_disposition",requestId:req.payload.data.items[0].dispositionRequests[0].id,outcome:"approved",...evidence},admin,"custody-q-approve-2");assert.equal(dec.status,200,JSON.stringify(dec.payload));
  const d=dec.payload.data.items[0].dispositionRequests[0].decision,request={action:"request",dispositionId:d.id,resolution:"release",...evidence};
  assert.equal((await call(url,"POST",request,a,"custody-release-2")).status,409);
  const closed=await call(route+"/"+id+"/close","POST",{version:4,closeReference:"MISMATCH-CLOSE",reviewNote:"Synthetic separate custody closure",confirmedReconciliation:true},closer,"custody-close-2");assert.equal(closed.status,200,JSON.stringify(closed.payload));
  const pending=await call(url,"POST",request,a,"custody-release-2");assert.equal(pending.status,200,JSON.stringify(pending.payload));assert.equal(pending.payload.data.items[0].releaseEligible,true);
  const q=pending.payload.data.items[0].requests[0],count=await db.stockMovement.count();
  const decision={action:"decide",requestId:q.id,outcome:"approved",...evidence};
  const approved=await call(url,"POST",decision,reviewer,"custody-release-approve-2");assert.equal(approved.status,200,JSON.stringify(approved.payload));
  const result=approved.payload.data.items[0],released=await db.stockLot.findUniqueOrThrow({where:{id:result.requests[0].decision.releaseLotId}}),held=await db.stockLot.findUniqueOrThrow({where:{id:d.quarantineLotId}});
  assert.equal(result.heldQuantity,"0");assert.equal(released.quantity.toString(),"1");assert.equal(released.quarantined,false);assert.equal(held.quarantined,true);assert.equal(released.lotNumber,held.lotNumber);assert.equal(released.unitCostMinor,held.unitCostMinor);assert.equal(released.positionId,held.positionId);assert.deepEqual(released.expiryDate,held.expiryDate);assert.equal(await db.stockMovement.count(),count+2);
  assert.equal((await call(url,"POST",decision,reviewer,"custody-release-approve-2")).status,200);
  assert.equal(await db.stockMovement.count(),count+2);assert.equal((await call(url,"POST",request,a,"custody-release-new")).status,409);
 }finally{keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});}
});

test("accounting report is admin-only, scoped and includes approved reversals",async()=>{
 const admin=await login("admin-commerce"),staff=await login("requester"),url=route+"/accounting-report";
 const day=new Date().toISOString().slice(0,10),q="?from="+day+"&to="+day;
 assert.equal((await call(url+q,"GET",undefined,staff)).status,403);
 assert.equal((await call(url+"?from=2020-01-01&to=2026-12-01","GET",undefined,admin)).status,400);
 assert.equal((await call(url+q+"&sourceId=loc_accra&destinationId=loc_accra","GET",undefined,admin)).status,400);
 const report=await call(url+q+"&sourceId=loc_b&destinationId=loc_accra","GET",undefined,admin);
 assert.equal(report.status,200,JSON.stringify(report.payload));
 const r=report.payload.data;assert.equal(r.items.length,2);assert.equal(r.debitMinor,"2500");assert.equal(r.creditMinor,"2500");assert.equal(r.externalPostingCreated,false);
 assert.deepEqual(new Set(r.items.map((j:{kind:string})=>j.kind)),new Set(["original","reversal"]));
 assert.ok(r.items.every((j:{sourceId:string;destinationId:string})=>j.sourceId==="loc_b"&&j.destinationId==="loc_accra"));
 const empty=await call(url+q+"&sourceId=loc_c","GET",undefined,admin);assert.equal(empty.status,200,JSON.stringify(empty.payload));assert.equal(empty.payload.data.items.length,0);
});

test("event accounting recognizes immutable dispatch and disposition and reverses the last active source",async()=>{
 const maker=await login("admin-commerce"),reviewer=await login("finance-review"),staff=await login("requester");
 const t=await db.internalTransferRequest.findFirstOrThrow({where:{sourceId:"loc_c",destinationId:"loc_accra",closure:{isNot:null}},include:{dispatch:true}});
 const id=t.id,url=route+"/"+id+"/event-journal",legacy=route+"/"+id+"/journal",day=t.dispatch!.dispatchedAt.toISOString().slice(0,10);
 const keys=["INTERNAL_TRANSFER_JOURNALS_ENABLED","INTERNAL_TRANSFER_EVENT_JOURNALS_ENABLED","INTERNAL_TRANSFER_CUSTODY_JOURNALS_ENABLED"] as const,old=keys.map(k=>process.env[k]);
 const e={reference:"EVENT-TEST",note:"Synthetic independently checked accounting evidence",confirmed:true};
 try{
  process.env.INTERNAL_TRANSFER_JOURNALS_ENABLED="true";process.env.INTERNAL_TRANSFER_EVENT_JOURNALS_ENABLED="false";
  assert.equal((await call(url,"GET",undefined,staff)).status,403);
  const initial=await call(url,"GET",undefined,maker);assert.equal(initial.status,200,JSON.stringify(initial.payload));
  const sources=initial.payload.data.sources;assert.deepEqual(sources.map((s:{kind:string})=>s.kind),["dispatch","quarantine"]);
  assert.equal(initial.payload.data.physicalTransitMinor,"0");
  const period=await call(legacy,"POST",{action:"submit_period",from:day,to:day,accounts:{sourceInventory:"EV-S",destinationInventory:"EV-D",quarantineInventory:"EV-Q",inventoryLoss:"EV-L",inventoryRounding:"EV-R",inventoryInTransit:"EV-T"},...e},maker,"event-period-1");
  assert.equal(period.status,200,JSON.stringify(period.payload));const p=period.payload.data.periods[0];
  assert.equal(p.accounts.inventoryInTransit,"EV-T");
  const approved=await call(legacy,"POST",{action:"decide_period",periodId:p.id,outcome:"approved",...e},reviewer,"event-period-review");
  assert.equal(approved.status,200,JSON.stringify(approved.payload));
  const first={action:"submit_event",eventKey:sources[0].eventKey,periodId:p.id,...e},second={...first,eventKey:sources[1].eventKey};
  assert.equal((await call(url,"POST",first,maker,"event-dispatch-1")).status,503);
  process.env.INTERNAL_TRANSFER_EVENT_JOURNALS_ENABLED="true";
  assert.equal((await call(url,"POST",second,maker,"event-out-of-order")).status,409);
  const count=await db.stockMovement.count();
  const created=await call(url,"POST",first,maker,"event-dispatch-1");assert.equal(created.status,200,JSON.stringify(created.payload));const j=created.payload.data.journals[0];
  assert.equal(j.totalMinor,t.dispatch!.totalValueMinor.toString());
  assert.equal((await call(url,"POST",first,maker,"event-dispatch-1")).payload.data.journals[0].id,j.id);
  assert.equal((await call(url,"POST",second,maker,"event-pending-2")).status,409);
  assert.equal((await call(legacy,"POST",{action:"submit_journal",periodId:p.id,postingOn:day,...e},maker,"event-aggregate-no")).status,409);
  const decide={action:"decide",journalId:j.id,outcome:"approved",...e};
  assert.equal((await call(url,"POST",decide,maker,"event-review-1")).status,403);
  const posted=await call(url,"POST",decide,reviewer,"event-review-1");assert.equal(posted.status,200,JSON.stringify(posted.payload));assert.equal(posted.payload.data.postedTransitMinor,t.dispatch!.totalValueMinor.toString());
  const q=await call(url,"POST",second,maker,"event-disposition-1");assert.equal(q.status,200,JSON.stringify(q.payload));const k=q.payload.data.journals.find((x:{eventKey:string})=>x.eventKey===sources[1].eventKey);
  const done=await call(url,"POST",{...decide,journalId:k.id},reviewer,"event-review-2");assert.equal(done.status,200,JSON.stringify(done.payload));assert.equal(done.payload.data.postedTransitMinor,"0");
  const admissionId=sources[1].eventKey.slice("disposition:".length);
  const custody=await db.transferCustodyDecision.findUniqueOrThrow({where:{approvedDispositionId:admissionId},include:{request:true}});
  const custodySource=await db.$queryRaw<Array<{decision_id:string;admission_id:string;admission_kind:string;quarantine_account:string;action:string;allocated:string}>>`SELECT decision_id,admission_id,admission_kind,quarantine_account,action,allocated_minor::text AS allocated FROM transfer_custody_accounting_source(${custody.id})`;
  assert.deepEqual(custodySource,[{decision_id:custody.id,admission_id:k.id,admission_kind:"event",quarantine_account:"EV-Q",action:"release",allocated:custody.request.nominalValueMinor.toString()}]);
  assert.deepEqual(await db.$queryRaw`SELECT * FROM transfer_custody_accounting_source('unknown-custody')`,[]);
  const independentId="custody-finance-checker";
  await db.user.create({data:{id:independentId,email:independentId+"@example.test",name:"Independent custody accounting reviewer",role:"admin",passwordHash:await hashPassword(commerceTestPassword)}});
  const planned=await db.$queryRaw<Array<{admission_event_id:string;expected_lines:import("@prisma/client").Prisma.InputJsonValue;total_minor:string}>>`SELECT admission_event_id,expected_lines,total_minor::text FROM transfer_custody_journal_plan(${id},${custody.id},${p.id},NULL::text,${day}::date)`;
  assert.equal(planned.length,1);assert.equal(planned[0].admission_event_id,k.id);
  const baseCustody={transferId:id,custodyDecisionId:custody.id,periodId:p.id,admissionEventId:k.id,kind:"original",postingOn:new Date(day+"T00:00:00Z"),lines:planned[0].expected_lines,totalMinor:BigInt(planned[0].total_minor),reference:"CUSTODY-J",note:"Synthetic reviewed custody source",requestedBy:"admin-commerce",requestKey:"custody-journal-1",requestHash:"synthetic"};
  await assert.rejects(db.transferCustodyJournalRequest.create({data:{...baseCustody,totalMinor:baseCustody.totalMinor+1n}}));
  const custodyUrl=route+"/"+id+"/custody-journal";
  const command={action:"submit",custodyDecisionId:custody.id,periodId:p.id,...e};
  process.env.INTERNAL_TRANSFER_CUSTODY_JOURNALS_ENABLED="false";
  assert.equal((await call(custodyUrl,"GET",undefined,staff)).status,403);
  assert.equal((await call(custodyUrl,"POST",command,maker,"custody-journal-1")).status,503);
  process.env.INTERNAL_TRANSFER_CUSTODY_JOURNALS_ENABLED="true";
  const submitted=await call(custodyUrl,"POST",command,maker,"custody-journal-1");
  assert.equal(submitted.status,200,JSON.stringify(submitted.payload));
  const cj=submitted.payload.data.journals[0];
  assert.equal((await call(custodyUrl,"POST",command,maker,"custody-journal-1")).payload.data.journals[0].id,cj.id);
  assert.equal((await call(custodyUrl,"POST",command,maker,"custody-journal-2")).status,409);
  await assert.rejects(db.transferCustodyJournalRequest.create({data:{...baseCustody,requestKey:"custody-journal-2"}}));
  const cd={requestId:cj.id,outcome:"approved",reviewedBy:independentId,reference:"CUSTODY-J",note:"Synthetic independent approval",requestKey:"custody-review-1",requestHash:"synthetic"};
  await assert.rejects(db.transferCustodyJournalDecision.create({data:{...cd,reviewedBy:"finance-review"}}));
  const independent=await login(independentId),decision={action:"decide",journalId:cj.id,outcome:"approved",...e};
  assert.equal((await call(custodyUrl,"POST",decision,reviewer,"custody-review-1")).status,403);
  const approvedCustody=await call(custodyUrl,"POST",decision,independent,"custody-review-1");
  assert.equal(approvedCustody.status,200,JSON.stringify(approvedCustody.payload));
  assert.equal(approvedCustody.payload.data.sources[0].activeJournalId,cj.id);
  await assert.rejects(db.transferCustodyJournalRequest.update({where:{id:cj.id},data:{note:"Tampered"}}));
  assert.equal((await call(url,"POST",{action:"submit_reversal",journalId:k.id,periodId:p.id,postingOn:day,...e},maker,"custody-blocks-admission")).status,409);
  const reversedPlan=await db.$queryRaw<Array<{expected_lines:import("@prisma/client").Prisma.InputJsonValue;total_minor:string}>>`SELECT expected_lines,total_minor::text FROM transfer_custody_journal_plan(${id},${custody.id},${p.id},${cj.id},${day}::date)`;
  const revCustody=await call(custodyUrl,"POST",{action:"reverse",journalId:cj.id,periodId:p.id,postingOn:day,...e},maker,"custody-reversal-1");
  assert.equal(revCustody.status,200,JSON.stringify(revCustody.payload));
  const cr=revCustody.payload.data.journals.find((j:{kind:string})=>j.kind==="reversal");
  assert.deepEqual(cr.lines,reversedPlan[0].expected_lines);
  const reversedCustody=await call(custodyUrl,"POST",{...decision,journalId:cr.id},independent,"custody-reverse-review");
  assert.equal(reversedCustody.status,200,JSON.stringify(reversedCustody.payload));
  assert.deepEqual(await db.$queryRaw`SELECT id FROM transfer_custody_journal_active(${custody.id})`,[]);
  await assert.rejects(db.transferEventJournalRequest.update({where:{id:j.id},data:{note:"Tampered"}}));
  const reverse={action:"submit_reversal",journalId:k.id,periodId:p.id,postingOn:day,...e};
  assert.equal((await call(url,"POST",{...reverse,journalId:j.id},maker,"event-reverse-not-last")).status,409);
  const rev=await call(url,"POST",reverse,maker,"event-reverse-1");assert.equal(rev.status,200,JSON.stringify(rev.payload));const rr=rev.payload.data.journals.find((x:{kind:string})=>x.kind==="reversal");
  assert.deepEqual(rr.lines,k.lines.map((l:{debitMinor:string;creditMinor:string})=>({...l,debitMinor:l.creditMinor,creditMinor:l.debitMinor})));
  const reversed=await call(url,"POST",{...decide,journalId:rr.id},reviewer,"event-reverse-review");assert.equal(reversed.status,200,JSON.stringify(reversed.payload));assert.equal(reversed.payload.data.postedTransitMinor,t.dispatch!.totalValueMinor.toString());
  assert.deepEqual(await db.$queryRaw`SELECT * FROM transfer_custody_accounting_source(${custody.id})`,[]);
  assert.equal(await db.stockMovement.count(),count);assert.equal(reversed.payload.data.externalPostingCreated,false);
  assert.equal((await call(legacy,"POST",{action:"close_period",periodId:p.id,...e},reviewer,"event-close-too-early")).status,409);
 }finally{keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});}
});

test("combined accounting report includes approved event journals and reversals without omitting legacy journals",async()=>{
 const admin=await login("admin-commerce"),day=new Date().toISOString().slice(0,10);
 const response=await call(route+"/accounting-report?from="+day+"&to="+day+"&sourceId=loc_c&destinationId=loc_accra","GET",undefined,admin);
 assert.equal(response.status,200,JSON.stringify(response.payload));const r=response.payload.data;
 assert.equal(r.items.length,5);assert.equal(r.items.filter((j:{kind:string})=>j.kind==="event").length,2);assert.equal(r.items.filter((j:{kind:string})=>j.kind==="event_reversal").length,1);
 assert.equal(r.items.filter((j:{kind:string})=>j.kind==="custody").length,1);assert.equal(r.items.filter((j:{kind:string})=>j.kind==="custody_reversal").length,1);
 assert.equal(r.debitMinor,r.creditMinor);assert.equal(r.externalPostingCreated,false);
 const all=await call(route+"/accounting-report?from="+day+"&to="+day,"GET",undefined,admin);
 assert.equal(all.status,200,JSON.stringify(all.payload));assert.ok(all.payload.data.items.some((j:{kind:string})=>j.kind==="original"));assert.ok(all.payload.data.items.some((j:{kind:string})=>j.kind==="event"));
});
