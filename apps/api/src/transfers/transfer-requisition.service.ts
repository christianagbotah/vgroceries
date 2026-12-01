import {Injectable} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {Database} from "../database/database";
import {ApiProblem} from "../http/errors";
import type {AuthRequest} from "../identity/identity.service";
import {tokenHash} from "../identity/crypto";
import {StockDepletionService} from "../inventory/stock-depletion.service";
import {dispatchCarryingValue} from "./transfer-valuation";
import {AllocationService} from "../inventory/allocation.service";
import {normalizeAllocationQuantity} from "../inventory/allocation.values";
import {mayActOnTransfer,type TransferActor} from "./transfer-policy";
import {previewTransferReceipt} from "./transfer-receipt-preview";
import {planTransferDiscrepancy,mayResolveLocatedMissing,type DiscrepancyKind} from "./transfer-discrepancy-policy";
import {transferCustodyJournalWorkspaceSchema,type TransferCustodyJournalCommand} from "@variety/contracts";
import {transferEventWorkspaceSchema,type TransferEventCommand} from "@variety/contracts";
import {transferJournalReportSchema,type TransferJournalReportQuery} from "@variety/contracts";
import {transferCustodyWorkspaceSchema,type TransferCustodyCommand} from "@variety/contracts";
import {planFinalTransferDisposition} from "./transfer-disposition-policy";
import {internalTransferListSchema,reconcileTransferCarryingValues,transferJournalLineSchema,transferJournalWorkspaceSchema,type TransferJournalCommand} from "@variety/contracts";
import {planClosedTransferJournal,reverseTransferJournal,validateTransferAccountMapping,type ApprovedTransferPeriod,type TransferJournalLine} from "./transfer-journal-policy";
import type {TransferRequestInput,TransferDecisionInput,TransferReceiptInput,TransferCloseInput,TransferDiscrepancyCommand} from "./transfer-requisition.schemas";

const include={closure:true,discrepancies:{where:{resolution:{is:null},dispositionRequests:{none:{decision:{is:{outcome:"approved"}}}}},select:{id:true}},lines:{orderBy:{variantId:"asc" as const}},dispatch:{include:{lots:{include:{depletionLine:true,approvedDisposition:{include:{request:{include:{discrepancy:{select:{observedBy:true}}}}}}},orderBy:{id:"asc" as const}}}}};
const deny=()=>new ApiProblem(403,"FORBIDDEN","Transfer location or action not permitted.");
const conflict=()=>new ApiProblem(409,"CONFLICT","Transfer request changed or conflicts with an earlier request.");
const missing=()=>new ApiProblem(404,"NOT_FOUND","Transfer request not found.");
type TransferRow=Prisma.InternalTransferRequestGetPayload<{include:typeof include}>;
type ReceiptTotal={dispatchLotId:string;_sum:{quantity:Prisma.Decimal|null;valueMinor:bigint|null;roundingMinor:bigint|null}};
function receiptProgress(r:TransferRow,totals:ReceiptTotal[]){
 if(!r.dispatch)return null;
 const lots=r.dispatch.lots.map(l=>{
  const prior=totals.find(p=>p.dispatchLotId===l.id),quantity=prior?._sum.quantity??new Prisma.Decimal(0),value=prior?._sum.valueMinor??0n;
  const disposition=l.approvedDisposition?.request,disposedQuantity=disposition?.quantity??new Prisma.Decimal(0),disposedValue=disposition?.valueMinor??0n;
  const remaining=l.depletionLine.quantity.minus(quantity).minus(disposedQuantity),outstanding=l.valueMinor-value-disposedValue;
  if(quantity.lt(0)||remaining.lt(0)||value<0n||outstanding<0n||(disposition&&(!remaining.eq(0)||outstanding!==0n||!disposition.acceptedQuantity.eq(quantity)||disposition.acceptedValueMinor!==value)))throw conflict();
  return {dispatchLotId:l.id,acceptedQuantity:quantity.toString(),remainingQuantity:remaining.toString(),acceptedValueMinor:value.toString(),outstandingValueMinor:outstanding.toString(),quarantinedQuantity:disposition?.kind==="quarantine"?disposedQuantity.toString():"0",lostQuantity:disposition?.kind==="loss"?disposedQuantity.toString():"0",quarantinedValueMinor:disposition?.kind==="quarantine"?disposedValue.toString():"0",lossValueMinor:disposition?.kind==="loss"?disposedValue.toString():"0",receiptRoundingMinor:(prior?._sum.roundingMinor??0n).toString(),quarantineRoundingMinor:disposition?.kind==="quarantine"?disposition.roundingMinor.toString():"0"};
 });
 const acceptedValueMinor=lots.reduce((sum,l)=>sum+BigInt(l.acceptedValueMinor),0n),outstandingValueMinor=lots.reduce((sum,l)=>sum+BigInt(l.outstandingValueMinor),0n);
 const quarantinedValueMinor=lots.reduce((sum,l)=>sum+BigInt(l.quarantinedValueMinor),0n),lossValueMinor=lots.reduce((sum,l)=>sum+BigInt(l.lossValueMinor),0n);
 const dispositionCount=r.dispatch.lots.filter(l=>l.approvedDisposition).length;
 if(acceptedValueMinor+quarantinedValueMinor+lossValueMinor+outstandingValueMinor!==r.dispatch.totalValueMinor)throw conflict();
 return {state:r.closure?"closed":lots.every(l=>l.remainingQuantity==="0")?(dispositionCount?"fully_accounted_pending_close":"fully_received_pending_close"):lots.some(l=>l.acceptedQuantity!=="0"||l.quarantinedQuantity!=="0"||l.lostQuantity!=="0")?"partial":"not_received",acceptedValueMinor:acceptedValueMinor.toString(),outstandingValueMinor:outstandingValueMinor.toString(),quarantinedValueMinor:quarantinedValueMinor.toString(),lossValueMinor:lossValueMinor.toString(),dispositionCount,lots};
}
const project=(r:TransferRow,covered=false,now=new Date(),totals:ReceiptTotal[]=[])=>({
 id:r.id,destinationId:r.destinationId,sourceId:r.sourceId,status:r.status,version:r.version,
 requestedBy:r.requestedBy,note:r.note,decidedBy:r.decidedBy,decisionNote:r.decisionNote,
 createdAt:r.createdAt.toISOString(),decidedAt:r.decidedAt?.toISOString()??null,
 lines:r.lines.map(l=>({id:l.id,variantId:l.variantId,quantity:l.quantity.toString()})),
 reservedBy:r.reservedBy,reservedAt:r.reservedAt?.toISOString()??null,
 reservationExpiresAt:r.reservationExpiresAt?.toISOString()??null,
 cancelledBy:r.cancelledBy,cancelledAt:r.cancelledAt?.toISOString()??null,cancellationNote:r.cancellationNote,
 dispatch:r.dispatch?{id:r.dispatch.id,dispatchedAt:r.dispatch.dispatchedAt.toISOString(),dispatchedBy:r.dispatch.dispatchedBy,handoverReference:r.dispatch.handoverReference,currency:r.dispatch.currency,totalValueMinor:r.dispatch.totalValueMinor.toString(),lots:r.dispatch.lots.map(l=>({id:l.id,lotId:l.depletionLine.lotId,variantId:l.depletionLine.variantId,quantity:l.depletionLine.quantity.toString(),lotNumber:l.lotNumber,expiryDate:l.expiryDate?.toISOString().slice(0,10)??null,unitCostMinor:l.unitCostMinor,valueMinor:l.valueMinor.toString()}))}:null,
 receiptCommandsEnabled:process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED==="true"&&!r.closure,receiptProgress:receiptProgress(r,totals),
 closureCommandsEnabled:process.env.INTERNAL_TRANSFER_CLOSE_ENABLED==="true"&&!r.closure&&!r.discrepancies.length,
 closure:r.closure?{id:r.closure.id,closedBy:r.closure.closedBy,closeReference:r.closure.closeReference,reviewNote:r.closure.reviewNote,acceptedValueMinor:r.closure.acceptedValueMinor.toString(),receiptCount:r.closure.receiptCount,quarantinedValueMinor:r.closure.quarantinedValueMinor.toString(),lossValueMinor:r.closure.lossValueMinor.toString(),dispositionCount:r.closure.dispositionCount,closedAt:r.closure.closedAt.toISOString()}:null,
 reservationStatus:r.status==="in_transit"?"consumed":r.status==="cancelled"?"released":r.status!=="reserved"?"none":!r.reservationExpiresAt||r.reservationExpiresAt<=now?"expired":covered?"active":"inconsistent",
 stockReserved:r.status==="reserved"&&covered&&!!r.reservationExpiresAt&&r.reservationExpiresAt>now,stockMoved:r.status==="in_transit"&&!!r.dispatch,financialPostingCreated:false,
});
@Injectable()
export class TransferRequisitionService{
 constructor(private readonly db:Database,private readonly allocation:AllocationService,private readonly depletion:StockDepletionService){}
 private async views(tx:Prisma.TransactionClient,rows:TransferRow[]){
  const now=new Date();
  const ids=rows.filter(r=>r.status==="reserved"&&r.reservationExpiresAt&&r.reservationExpiresAt>now).map(r=>r.id);
  const holds=ids.length?await tx.reservation.findMany({where:{claimType:"internal_transfer",claimId:{in:ids},state:"active",expiresAt:{gt:now}},select:{claimId:true,claimLineId:true,quantity:true,expiresAt:true,position:{select:{locationId:true,variantId:true}}}}):[];
  const dispatchIds=rows.flatMap(r=>r.dispatch?.lots.map(l=>l.id)??[]);
  const receipts=dispatchIds.length?await tx.internalTransferReceiptLine.groupBy({by:["dispatchLotId"],where:{dispatchLotId:{in:dispatchIds}},_sum:{quantity:true,valueMinor:true,roundingMinor:true}}):[];
  return rows.map(row=>{
   const matching=holds.filter(h=>h.claimId===row.id);
   const valid=row.lines.length>0&&matching.every(h=>h.position.locationId===row.sourceId&&h.expiresAt.getTime()===row.reservationExpiresAt?.getTime()&&row.lines.some(l=>l.id===h.claimLineId&&l.variantId===h.position.variantId))&&row.lines.every(l=>matching.filter(h=>h.claimLineId===l.id).reduce((sum,h)=>sum.plus(h.quantity),new Prisma.Decimal(0)).eq(l.quantity));
   return project(row,valid,now,receipts);
  });
 }
 // The same user-row lock as staff reassignment serializes grant changes.
 private async actor(tx:Prisma.TransactionClient,req:AuthRequest):Promise<TransferActor>{
  if(process.env.INTERNAL_TRANSFERS_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Branch transfers are not enabled.");
  await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM "User" WHERE id=${req.actor.id} FOR UPDATE`;
  const user=await tx.user.findUnique({where:{id:req.actor.id},select:{id:true,role:true,active:true,locations:{where:{location:{active:true}},select:{locationId:true}}}});
  const session=await tx.session.findUnique({where:{id:req.sessionId},select:{userId:true,revokedAt:true,expiresAt:true,accessExpiresAt:true}});
  const now=new Date();
  if(!user?.active||!session||session.userId!==user.id||session.revokedAt||session.expiresAt<=now||(req.channel==="native"&&(!session.accessExpiresAt||session.accessExpiresAt<=now))||!["admin","inventory_manager"].includes(user.role))throw deny();
  return {id:user.id,role:user.role,locationIds:user.locations.map(l=>l.locationId)};
 }
 async list(req:AuthRequest){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   const where:Prisma.InternalTransferRequestWhereInput=actor.role==="admin"?{}:{OR:[{destinationId:{in:[...actor.locationIds]}},{sourceId:{in:[...actor.locationIds]}}]};
   const rows=await tx.internalTransferRequest.findMany({where,include,orderBy:[{createdAt:"desc"},{id:"desc"}],take:101});
   return {items:await this.views(tx,rows.slice(0,100)),capped:rows.length>100};
  });
 }
 async options(req:AuthRequest,q:string){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   const [locations,variants]=await Promise.all([
    tx.location.findMany({where:{active:true,...(actor.role==="admin"?{}:{id:{in:[...actor.locationIds]}})},select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}],take:101}),
    tx.variant.findMany({where:{active:true,...(q?{OR:[{name:{contains:q,mode:"insensitive"}},{sku:{contains:q,mode:"insensitive"}},{product:{name:{contains:q,mode:"insensitive"}}}]}:{})},select:{id:true,name:true,sku:true,unit:true,product:{select:{name:true}}},orderBy:[{name:"asc"},{id:"asc"}],take:101}),
   ]);
   return {role:actor.role,locations:locations.slice(0,100),locationsCapped:locations.length>100,variants:variants.slice(0,100).map(v=>({id:v.id,name:v.name,sku:v.sku,unit:v.unit,productName:v.product.name})),variantsCapped:variants.length>100};
  });
 }
 async request(req:AuthRequest,input:TransferRequestInput,key:string){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   const destination=await tx.location.findUnique({where:{id:input.destinationId},select:{active:true}});
   if(!mayActOnTransfer(actor,"request",{state:null,destinationId:input.destinationId,destinationActive:destination?.active===true,sourceId:null,sourceActive:false,authorizedBy:null,dispatchedBy:null,requestedBy:null}))throw deny();
   const lines=input.lines.map(l=>({variantId:l.variantId,quantity:new Prisma.Decimal(l.quantity).toString()})).sort((a,b)=>a.variantId.localeCompare(b.variantId));
   const requestHash=tokenHash(JSON.stringify({destinationId:input.destinationId,note:input.note,lines}));
   const old=await tx.internalTransferRequest.findUnique({where:{requestedBy_requestKey:{requestedBy:actor.id,requestKey:key}},include});
   if(old){if(old.requestHash!==requestHash)throw conflict();return (await this.views(tx,[old]))[0];}
   const variants=await tx.variant.findMany({where:{id:{in:lines.map(l=>l.variantId)},active:true},select:{id:true,unit:true}});
   for(const line of lines){
    const variant=variants.find(v=>v.id===line.variantId);
    if(!variant)throw new ApiProblem(400,"VALIDATION_FAILED","Select active product variants.");
    normalizeAllocationQuantity(line.quantity,variant.unit);
   }
   const row=await tx.internalTransferRequest.create({data:{destinationId:input.destinationId,requestedBy:actor.id,requestKey:key,requestHash,note:input.note,lines:{create:lines}},include});
   await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.requested",entityId:row.id,details:{destinationId:row.destinationId,lineCount:lines.length}}});
   return (await this.views(tx,[row]))[0];
  });
 }
 async decide(req:AuthRequest,id:string,input:TransferDecisionInput){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   if(actor.role!=="admin")throw deny();
   await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`;
   const row=await tx.internalTransferRequest.findUnique({where:{id},include});
   if(!row)throw missing();
   const sourceId=input.action==="authorize"?input.sourceId:null;
   const next=input.action==="authorize"?"authorized":"rejected";
   if(row.status===next&&row.decidedBy===actor.id&&row.sourceId===sourceId&&row.decisionNote===input.note)return (await this.views(tx,[row]))[0];
   if(row.version!==input.version||row.status!=="requested")throw conflict();
   const destination=await tx.location.findUnique({where:{id:row.destinationId},select:{active:true}});
   const source=sourceId?await tx.location.findUnique({where:{id:sourceId},select:{active:true}}):null;
   if(!mayActOnTransfer(actor,input.action,{state:"requested",destinationId:row.destinationId,destinationActive:destination?.active===true,sourceId,sourceActive:source?.active===true,authorizedBy:null,dispatchedBy:null,requestedBy:row.requestedBy}))throw conflict();
   const updated=await tx.internalTransferRequest.update({where:{id},data:{status:next,sourceId,decidedBy:actor.id,decisionNote:input.note,decidedAt:new Date(),version:{increment:1}},include});
   await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer."+next,entityId:id,details:{destinationId:row.destinationId,sourceId,version:updated.version}}});
   return project(updated);
  });
 }
 async reserve(req:AuthRequest,id:string){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`;
   const row=await tx.internalTransferRequest.findUnique({where:{id},include});
   if(!row||!row.sourceId||!row.decidedBy)throw missing();
   if(actor.role!=="admin"&&!actor.locationIds.includes(row.sourceId))throw missing();
   const [source,destination]=await Promise.all([tx.location.findUnique({where:{id:row.sourceId}}),tx.location.findUnique({where:{id:row.destinationId}})]);
   if(!source?.active||!destination?.active)throw conflict();
   if(row.status==="reserved"){
    const view=(await this.views(tx,[row]))[0];
    if(!view.stockReserved)throw new ApiProblem(409,"RESERVATION_LOST","Transfer hold expired or is incomplete. Head office must cancel and issue a new requisition.");
    return view;
   }
   if(row.version!==2||row.status!=="authorized"||!mayActOnTransfer(actor,"reserve",{state:"authorized",destinationId:row.destinationId,sourceId:row.sourceId,destinationActive:true,sourceActive:true,authorizedBy:row.decidedBy,dispatchedBy:null,requestedBy:row.requestedBy}))throw conflict();
   const now=new Date(),expiresAt=new Date(now.getTime()+24*60*60*1000);
   // State and allocation commit together. Failed allocation rolls back both.
   const updated=await tx.internalTransferRequest.update({where:{id},data:{status:"reserved",version:3,reservedBy:actor.id,reservedAt:now,reservationExpiresAt:expiresAt},include});
   const allocations=await this.allocation.create(tx,{claimType:"internal_transfer",claimId:id,locationId:row.sourceId,expiresAt,actorId:actor.id,requestId:req.requestId,lines:row.lines.map(l=>({claimLineId:l.id,variantId:l.variantId,quantity:l.quantity.toString()}))});
   await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.reserved",entityId:id,details:{sourceId:row.sourceId,expiresAt:expiresAt.toISOString(),reservationIds:allocations.map(a=>a.reservationId)}}});
   return (await this.views(tx,[updated]))[0];
  });
 }
 async cancelReservation(req:AuthRequest,id:string,note:string){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   if(actor.role!=="admin")throw deny();
   await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`;
   const row=await tx.internalTransferRequest.findUnique({where:{id},include});
   if(!row)throw missing();
   if(row.status==="cancelled"&&row.cancelledBy===actor.id&&row.cancellationNote===note)return (await this.views(tx,[row]))[0];
   if(row.status!=="reserved"||row.version!==3)throw conflict();
   const released=await this.allocation.release(tx,"internal_transfer",id,{actorId:actor.id,requestId:req.requestId});
   const updated=await tx.internalTransferRequest.update({where:{id},data:{status:"cancelled",version:4,cancelledBy:actor.id,cancelledAt:new Date(),cancellationNote:note},include});
   await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.cancelled",entityId:id,details:{releasedReservations:released,note}}});
   return project(updated);
  });
 }

 async dispatch(req:AuthRequest,id:string,handoverReference:string){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`;
   const row=await tx.internalTransferRequest.findUnique({where:{id},include});
   if(!row||!row.sourceId||!row.decidedBy)throw missing();
   if(actor.role!=="admin"&&!actor.locationIds.includes(row.sourceId))throw missing();
   if(row.status==="in_transit"&&row.dispatch?.handoverReference===handoverReference)return (await this.views(tx,[row]))[0];
   if(row.status!=="reserved"||row.version!==3||!row.reservationExpiresAt||row.reservationExpiresAt<=new Date())throw conflict();
   const [source,destination]=await Promise.all([tx.location.findUnique({where:{id:row.sourceId}}),tx.location.findUnique({where:{id:row.destinationId}})]);
   if(!mayActOnTransfer(actor,"dispatch",{state:"reserved",destinationId:row.destinationId,sourceId:row.sourceId,destinationActive:destination?.active===true,sourceActive:source?.active===true,authorizedBy:row.decidedBy,dispatchedBy:null,requestedBy:row.requestedBy}))throw conflict();
   const result=await this.depletion.consumeClaim(tx,{claimType:"internal_transfer",claimId:id,locationId:row.sourceId,kind:"transfer_dispatch",actorId:actor.id,requestId:req.requestId,lines:row.lines.map(l=>({claimLineId:l.id,variantId:l.variantId,quantity:l.quantity.toString()}))});
   const lines=await tx.stockDepletionLine.findMany({where:{depletionId:result.depletionId},include:{lot:true},orderBy:{id:"asc"}});
   if(!lines.length||result.replayed)throw conflict();
   const lots=lines.map(l=>{
    if(l.lot.unitCostMinor===null||l.lot.unitCostMinor<0)throw new ApiProblem(409,"CONFLICT","Original lot cost must be known before dispatch.");
    return {depletionLineId:l.id,lotNumber:l.lot.lotNumber,expiryDate:l.lot.expiryDate,unitCostMinor:l.lot.unitCostMinor,valueMinor:dispatchCarryingValue(l.lotQuantityBefore.toString(),l.lotQuantityAfter.toString(),l.lot.unitCostMinor)};
   });
   const totalValueMinor=lots.reduce((sum,l)=>sum+l.valueMinor,0n);
   if(totalValueMinor>9223372036854775807n)throw new ApiProblem(409,"CONFLICT","Transfer value exceeds ledger capacity.");
   await tx.internalTransferDispatch.create({data:{transferId:id,depletionId:result.depletionId,dispatchedBy:actor.id,handoverReference,totalValueMinor,lots:{create:lots}}});
   const updated=await tx.internalTransferRequest.update({where:{id},data:{status:"in_transit",version:4},include});
   await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.dispatched",entityId:id,details:{sourceId:row.sourceId,destinationId:row.destinationId,depletionId:result.depletionId,totalValueMinor:totalValueMinor.toString(),currency:"GHS"}}});
   return project(updated);
  });
 }


 /** Accept inspected, unexpired goods at the authorized destination. The
  * transfer remains in_transit until the independent close workflow exists. */
 async receive(req:AuthRequest,id:string,input:TransferReceiptInput,key:string){
  if(process.env.INTERNAL_TRANSFER_RECEIPTS_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Transfer receipts are not enabled.");
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   await tx.$queryRaw`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`;
   const row=await tx.internalTransferRequest.findUnique({where:{id},include});
   if(!row||!row.dispatch||!row.sourceId||!row.decidedBy)throw missing();
   if(actor.role!=="admin"&&!actor.locationIds.includes(row.destinationId))throw missing();
   if(row.dispatch.dispatchedBy===actor.id)throw deny();
   for(const locationId of [row.sourceId,row.destinationId].sort())await tx.$queryRaw`SELECT id FROM "Location" WHERE id=${locationId} FOR SHARE`;
   const [source,destination]=await Promise.all([tx.location.findUnique({where:{id:row.sourceId}}),tx.location.findUnique({where:{id:row.destinationId}})]);
   if(!mayActOnTransfer(actor,"receive",{state:row.status==="in_transit"?"in_transit":null,destinationId:row.destinationId,sourceId:row.sourceId,destinationActive:destination?.active===true,sourceActive:source?.active===true,authorizedBy:row.decidedBy,dispatchedBy:row.dispatch.dispatchedBy,requestedBy:row.requestedBy}))throw conflict();
   const lines=input.lines.map(l=>({dispatchLotId:l.dispatchLotId,quantity:new Prisma.Decimal(l.quantity).toString()})).sort((a,b)=>a.dispatchLotId.localeCompare(b.dispatchLotId));
   const requestHash=tokenHash(JSON.stringify({receiptReference:input.receiptReference,inspectionNote:input.inspectionNote,lines}));
   const projectReceipt=(r:{id:string;receiptReference:string;inspectionNote:string;receivedBy:string;createdAt:Date;lines:Array<{dispatchLotId:string;destinationLotId:string;quantity:Prisma.Decimal;valueMinor:bigint;roundingMinor:bigint}>})=>({
    id:r.id,transferId:id,receiptReference:r.receiptReference,inspectionNote:r.inspectionNote,receivedBy:r.receivedBy,createdAt:r.createdAt.toISOString(),lines:r.lines.map(l=>({dispatchLotId:l.dispatchLotId,destinationLotId:l.destinationLotId,quantity:l.quantity.toString(),valueMinor:l.valueMinor.toString(),roundingMinor:l.roundingMinor.toString()})),financialPostingCreated:false,
   });
   const old=await tx.internalTransferReceipt.findUnique({where:{transferId_requestKey:{transferId:id,requestKey:key}},include:{lines:{orderBy:{dispatchLotId:"asc"}}}});
   if(old){if(old.requestHash!==requestHash||old.receivedBy!==actor.id)throw conflict();return projectReceipt(old);}
   if(row.closure)throw conflict();
   const disputes=await tx.internalTransferDiscrepancy.findMany({where:{transferId:id,dispatchLotId:{in:lines.map(l=>l.dispatchLotId)},resolution:{is:null}},include:{dispositionRequests:{include:{decision:true}}}});
   if(row.dispatch.lots.some(l=>l.approvedDisposition&&lines.some(x=>x.dispatchLotId===l.id))||disputes.some(o=>o.dispositionRequests.some(p=>!p.decision||p.decision.outcome==="approved")))throw new ApiProblem(409,"CONFLICT","Pending or final disposition prevents further receipt.");
   if(await tx.internalTransferReceipt.findFirst({where:{transferId:id,receiptReference:{equals:input.receiptReference,mode:"insensitive"}},select:{id:true}}))throw conflict();
   const variantIds=[...new Set(row.dispatch.lots.map(l=>l.depletionLine.variantId))].sort();
   for(const variantId of variantIds)await tx.$queryRaw`SELECT id FROM "Variant" WHERE id=${variantId} FOR SHARE`;
   const variants=await tx.variant.findMany({where:{id:{in:variantIds}},select:{id:true,unit:true,active:true}});
   const prior=await tx.internalTransferReceiptLine.groupBy({by:["dispatchLotId"],where:{dispatchLotId:{in:row.dispatch.lots.map(l=>l.id)}},_sum:{quantity:true,valueMinor:true}});
   const facts=row.dispatch.lots.map(l=>{
    const v=variants.find(v=>v.id===l.depletionLine.variantId);
    if(!v)throw conflict();
    const p=prior.find(p=>p.dispatchLotId===l.id);
    return {id:l.id,variantId:v.id,unit:v.unit,lotNumber:l.lotNumber,expiryDate:l.expiryDate?.toISOString().slice(0,10)??null,dispatchedQuantity:l.depletionLine.quantity.toString(),dispatchedValueMinor:l.valueMinor.toString(),unitCostMinor:l.unitCostMinor,previouslyAcceptedQuantity:p?._sum.quantity?.toString()??"0",previouslyAcceptedValueMinor:p?._sum.valueMinor?.toString()??"0"};
   });
   let preview;
   try{preview=previewTransferReceipt(facts,lines,new Date().toISOString().slice(0,10));}catch{throw new ApiProblem(409,"CONFLICT","Receipt quantities or original valuation do not reconcile.");}
   const accepted=preview.items.filter(l=>l.receiptQuantity!=="0");
   if(accepted.some(l=>disputes.some(o=>o.dispatchLotId===l.dispatchLotId&&o.kind!=="missing"&&new Prisma.Decimal(l.outstandingQuantity).lt(o.quantity))))throw new ApiProblem(409,"CONFLICT","Disputed goods require separate custody disposition before saleable receipt.");
   if(accepted.some(l=>l.requiresExpiryQuarantine||!variants.find(v=>v.id===l.variantId)?.active))throw new ApiProblem(409,"CONFLICT","Expired or inactive goods require a separate quarantine or discrepancy workflow.");
   // Stable destination position lock order, compatible with allocation.
   const positions=new Map<string,string>();
   for(const variantId of [...new Set(accepted.map(l=>l.variantId))].sort()){
    const p=await tx.stockPosition.upsert({where:{variantId_locationId:{variantId,locationId:row.destinationId}},update:{},create:{variantId,locationId:row.destinationId}});
    await tx.$queryRaw`SELECT id FROM "StockPosition" WHERE id=${p.id} FOR UPDATE`;
    positions.set(variantId,p.id);
   }
   const stockReceipt=await tx.stockReceipt.create({data:{receivedBy:actor.id,note:"Internal transfer receipt; not supplier purchase."}});
   const receipt=await tx.internalTransferReceipt.create({data:{transferId:id,stockReceiptId:stockReceipt.id,receivedBy:actor.id,requestKey:key,requestHash,receiptReference:input.receiptReference,inspectionNote:input.inspectionNote}});
   for(const l of accepted){
    const lot=await tx.stockLot.create({data:{positionId:positions.get(l.variantId)!,receiptId:stockReceipt.id,lotNumber:l.lotNumber,expiryDate:l.expiryDate?new Date(l.expiryDate+"T00:00:00.000Z"):null,quantity:l.receiptQuantity,unitCostMinor:l.unitCostMinor,kind:"regular",quarantined:false}});
    await tx.stockMovement.create({data:{lotId:lot.id,receiptId:stockReceipt.id,delta:l.receiptQuantity,resultingQty:l.receiptQuantity,actorId:actor.id,reason:"internal_transfer_receipt"}});
    await tx.internalTransferReceiptLine.create({data:{receiptId:receipt.id,dispatchLotId:l.dispatchLotId,destinationLotId:lot.id,quantity:l.receiptQuantity,valueMinor:BigInt(l.receiptValueMinor),roundingMinor:BigInt(l.roundingMinor)}});
   }
   await tx.outboxEvent.create({data:{type:"inventory.transfer_received",aggregateId:id,payload:{receiptId:receipt.id,destinationId:row.destinationId,acceptedLotCount:accepted.length}}});
   await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.received",entityId:id,details:{receiptId:receipt.id,receiptValueMinor:preview.receiptValueMinor,outstandingValueMinor:(BigInt(preview.outstandingValueMinor)-row.dispatch.lots.reduce((sum,l)=>sum+(l.approvedDisposition?.request.valueMinor??0n),0n)).toString()}}});
   const saved=await tx.internalTransferReceipt.findUniqueOrThrow({where:{id:receipt.id},include:{lines:{orderBy:{dispatchLotId:"asc"}}}});
   return projectReceipt(saved);
  },{timeout:20000});
 }

 private async discrepancyRegister(tx:Prisma.TransactionClient,row:TransferRow){
  const entries=await tx.internalTransferDiscrepancy.findMany({where:{transferId:row.id},include:{resolution:true,dispositionRequests:{include:{decision:true},orderBy:[{requestedAt:"desc"},{id:"desc"}]}},orderBy:[{observedAt:"desc"},{id:"desc"}],take:101});
  if(entries.length>100)throw conflict();
  return {transferId:row.id,commandsEnabled:process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED==="true"&&!row.closure&&row.status==="in_transit",dispositionCommandsEnabled:process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED==="true"&&process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED==="true"&&!row.closure&&row.status==="in_transit",items:entries.map(o=>({
   id:o.id,dispatchLotId:o.dispatchLotId,kind:o.kind,quantity:o.quantity.toString(),acceptedAtObservation:o.acceptedAtObservation.toString(),observedValueMinor:o.observedValueMinor.toString(),observedBy:o.observedBy,reference:o.reference,note:o.note,observedAt:o.observedAt.toISOString(),
   resolution:o.resolution?{id:o.resolution.id,reviewedBy:o.resolution.reviewedBy,reference:o.resolution.reference,note:o.resolution.note,acceptedAtResolution:o.resolution.acceptedAtResolution.toString(),resolvedAt:o.resolution.resolvedAt.toISOString()}:null,
   dispositionRequests:o.dispositionRequests.map(p=>({id:p.id,kind:p.kind,quantity:p.quantity.toString(),acceptedQuantity:p.acceptedQuantity.toString(),valueMinor:p.valueMinor.toString(),roundingMinor:p.roundingMinor.toString(),requestedBy:p.requestedBy,reference:p.reference,note:p.note,requestedAt:p.requestedAt.toISOString(),decision:p.decision?{id:p.decision.id,outcome:p.decision.outcome,reviewedBy:p.decision.reviewedBy,reference:p.decision.reference,note:p.decision.note,decidedAt:p.decision.decidedAt.toISOString(),quarantineLotId:p.decision.quarantineLotId}:null})),
  })),stockMovementCreated:entries.some(o=>o.dispositionRequests.some(p=>p.decision?.outcome==="approved"&&p.kind==="quarantine")),financialPostingCreated:false};
 }
 async discrepancies(req:AuthRequest,id:string){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   const row=await tx.internalTransferRequest.findUnique({where:{id},include});
   if(!row||(actor.role!=="admin"&&!actor.locationIds.includes(row.destinationId)&&(!row.sourceId||!actor.locationIds.includes(row.sourceId))))throw missing();
   return this.discrepancyRegister(tx,row);
  });
 }
 async discrepancyCommand(req:AuthRequest,id:string,input:TransferDiscrepancyCommand,key:string){
  if(process.env.INTERNAL_TRANSFER_DISCREPANCIES_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Transfer discrepancy commands are not enabled.");
  if((input.action==="request_disposition"||input.action==="decide_disposition")&&process.env.INTERNAL_TRANSFER_DISPOSITIONS_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Transfer disposition commands are not enabled.");
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   await tx.$queryRaw`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`;
   const row=await tx.internalTransferRequest.findUnique({where:{id},include});
   if(!row||!row.dispatch||row.status!=="in_transit")throw missing();
   const dispatch=row.dispatch;
   if(input.action==="request_disposition"||input.action==="decide_disposition"){
    await this.dispositionCommand(tx,row,actor,req,input,key);
    return this.discrepancyRegister(tx,row);
   }
   if(input.action==="observe"){
    if(actor.role!=="admin"&&!actor.locationIds.includes(row.destinationId))throw missing();
    if(dispatch.dispatchedBy===actor.id)throw deny();
    const hash=tokenHash(JSON.stringify({...input,quantity:new Prisma.Decimal(input.quantity).toString()}));
    const replay=await tx.internalTransferDiscrepancy.findUnique({where:{transferId_requestKey:{transferId:id,requestKey:key}}});
    if(replay){if(replay.observedBy!==actor.id||replay.requestHash!==hash)throw conflict();return this.discrepancyRegister(tx,row);}
    if(row.closure||dispatch.lots.some(l=>l.id===input.dispatchLotId&&l.approvedDisposition)||await tx.internalTransferDiscrepancy.count({where:{transferId:id}})>=100)throw conflict();
    const dest=await tx.location.findUnique({where:{id:row.destinationId},select:{active:true}});
    if(!dest?.active)throw conflict();
    if(await tx.internalTransferDiscrepancy.findFirst({where:{transferId:id,reference:{equals:input.reference,mode:"insensitive"}},select:{id:true}}))throw conflict();
    const pending=await tx.internalTransferDiscrepancy.findMany({where:{transferId:id,resolution:{is:null}},select:{dispatchLotId:true}});
    const variants=await tx.variant.findMany({where:{id:{in:dispatch.lots.map(l=>l.depletionLine.variantId)}},select:{id:true,unit:true}});
    const prior=await tx.internalTransferReceiptLine.groupBy({by:["dispatchLotId"],where:{dispatchLotId:{in:dispatch.lots.map(l=>l.id)}},_sum:{quantity:true,valueMinor:true}});
    const facts=dispatch.lots.map(l=>{
     const v=variants.find(v=>v.id===l.depletionLine.variantId);if(!v)throw conflict();
     const p=prior.find(p=>p.dispatchLotId===l.id);
     return {id:l.id,variantId:v.id,unit:v.unit,lotNumber:l.lotNumber,expiryDate:l.expiryDate?.toISOString().slice(0,10)??null,dispatchedQuantity:l.depletionLine.quantity.toString(),dispatchedValueMinor:l.valueMinor.toString(),unitCostMinor:l.unitCostMinor,previouslyAcceptedQuantity:p?._sum.quantity?.toString()??"0",previouslyAcceptedValueMinor:p?._sum.valueMinor?.toString()??"0"};
    });
    let plan;
    try{plan=planTransferDiscrepancy(facts,[input],pending.map(p=>p.dispatchLotId),new Date().toISOString().slice(0,10));}catch{throw new ApiProblem(409,"CONFLICT","Discrepancy exceeds or conflicts with original outstanding evidence.");}
    const item=plan.items[0];
    const saved=await tx.internalTransferDiscrepancy.create({data:{transferId:id,dispatchLotId:item.dispatchLotId,kind:item.kind,quantity:item.quantity,acceptedAtObservation:item.acceptedAtObservation,observedValueMinor:BigInt(item.observedCarryingValueMinor),observedBy:actor.id,reference:input.reference,note:input.note,requestKey:key,requestHash:hash}});
    await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.discrepancy_observed",entityId:id,details:{discrepancyId:saved.id,kind:saved.kind,observedValueMinor:item.observedCarryingValueMinor}}});
   }else{
    if(actor.role!=="admin")throw deny();
    const o=await tx.internalTransferDiscrepancy.findFirst({where:{id:input.discrepancyId,transferId:id},include:{resolution:true,dispositionRequests:{include:{decision:true}}}});
    if(!o)throw missing();
    const hash=tokenHash(JSON.stringify(input));
    if(o.resolution){if(o.resolution.reviewedBy!==actor.id||o.resolution.requestKey!==key||o.resolution.requestHash!==hash)throw conflict();return this.discrepancyRegister(tx,row);}
    if(row.closure||o.dispositionRequests.some(p=>!p.decision||p.decision.outcome==="approved"))throw conflict();
    const lot=dispatch.lots.find(l=>l.id===o.dispatchLotId);if(!lot)throw conflict();
    const receipts=await tx.internalTransferReceiptLine.findMany({where:{dispatchLotId:lot.id},select:{quantity:true,receipt:{select:{receivedBy:true,createdAt:true}}}});
    const total=receipts.reduce((sum,l)=>sum.plus(l.quantity),new Prisma.Decimal(0));
    const later=receipts.filter(l=>l.receipt.createdAt>o.observedAt);
    if(later.reduce((sum,l)=>sum.plus(l.quantity),new Prisma.Decimal(0)).lt(o.quantity)||!mayResolveLocatedMissing({kind:o.kind as DiscrepancyKind,quantity:o.quantity.toString(),acceptedAtObservation:o.acceptedAtObservation.toString(),dispatchedQuantity:lot.depletionLine.quantity.toString(),acceptedNow:total.toString(),observerId:o.observedBy,dispatcherId:dispatch.dispatchedBy,reviewerId:actor.id,laterReceiptActorIds:later.map(l=>l.receipt.receivedBy)}))throw new ApiProblem(409,"CONFLICT","Missing-stock resolution requires sufficient later physical receipts and an independent reviewer.");
    await tx.internalTransferDiscrepancyResolution.create({data:{discrepancyId:o.id,reviewedBy:actor.id,reference:input.reference,note:input.note,requestKey:key,requestHash:hash,acceptedAtResolution:total}});
    await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.discrepancy_resolved",entityId:id,details:{discrepancyId:o.id,acceptedAtResolution:total.toString()}}});
   }
   return this.discrepancyRegister(tx,row);
  },{timeout:20000});
 }

 private async dispositionCommand(tx:Prisma.TransactionClient,row:TransferRow,actor:TransferActor,req:AuthRequest,input:Extract<TransferDiscrepancyCommand,{action:"request_disposition"|"decide_disposition"}>,key:string){
  const dispatch=row.dispatch;if(!dispatch)throw conflict();
  const hash=tokenHash(JSON.stringify(input));
  if(input.action==="request_disposition"){
   if(actor.role!=="admin"&&!actor.locationIds.includes(row.destinationId))throw missing();
   if(actor.id===dispatch.dispatchedBy)throw deny();
   const o=await tx.internalTransferDiscrepancy.findFirst({where:{id:input.discrepancyId,transferId:row.id},include:{resolution:true,dispositionRequests:{include:{decision:true}}}});
   if(!o)throw missing();
   const replay=o.dispositionRequests.find(p=>p.requestKey===key);
   if(replay){if(replay.requestedBy!==actor.id||replay.requestHash!==hash)throw conflict();return;}
   if(row.closure||o.resolution||o.dispositionRequests.length>=20||o.dispositionRequests.some(p=>!p.decision||p.decision.outcome==="approved"))throw conflict();
   const lot=dispatch.lots.find(l=>l.id===o.dispatchLotId);if(!lot||lot.approvedDisposition)throw conflict();
   const dest=await tx.location.findUnique({where:{id:row.destinationId},select:{active:true}});if(!dest?.active)throw conflict();
   const prior=await tx.internalTransferReceiptLine.aggregate({where:{dispatchLotId:lot.id},_sum:{quantity:true,valueMinor:true}});
   const acceptedQuantity=prior._sum.quantity?.toString()??"0",acceptedValueMinor=prior._sum.valueMinor??0n;
   let plan;
   try{plan=planFinalTransferDisposition({kind:input.kind,observationKind:o.kind,observedQuantity:o.quantity.toString(),dispatchedQuantity:lot.depletionLine.quantity.toString(),acceptedQuantity,dispatchedValueMinor:lot.valueMinor,acceptedValueMinor,unitCostMinor:lot.unitCostMinor});}
   catch{throw new ApiProblem(409,"CONFLICT","Reconcile unaffected quantities and verify the exact final disputed lot before disposition.");}
   const created=await tx.internalTransferDispositionRequest.create({data:{discrepancyId:o.id,kind:input.kind,quantity:plan.quantity,acceptedQuantity:plan.acceptedQuantity,acceptedValueMinor,valueMinor:plan.valueMinor,roundingMinor:plan.roundingMinor,requestedBy:actor.id,reference:input.reference,note:input.note,requestKey:key,requestHash:hash}});
   await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.disposition_requested",entityId:row.id,details:{dispositionRequestId:created.id,kind:created.kind,quantity:created.quantity.toString(),valueMinor:created.valueMinor.toString()}}});
   return;
  }
  if(actor.role!=="admin")throw deny();
  const p=await tx.internalTransferDispositionRequest.findFirst({where:{id:input.requestId,discrepancy:{transferId:row.id}},include:{decision:true,discrepancy:{include:{resolution:true}}}});
  if(!p)throw missing();
  if(p.decision){if(p.decision.reviewedBy!==actor.id||p.decision.requestKey!==key||p.decision.requestHash!==hash)throw conflict();return;}
  if(actor.id===p.requestedBy||actor.id===p.discrepancy.observedBy||actor.id===dispatch.dispatchedBy)throw deny();
  if(row.closure||p.discrepancy.resolution)throw conflict();
  const lot=dispatch.lots.find(l=>l.id===p.discrepancy.dispatchLotId);if(!lot||lot.approvedDisposition)throw conflict();
  const receiptLines=await tx.internalTransferReceiptLine.findMany({where:{dispatchLotId:lot.id},select:{quantity:true,valueMinor:true,receipt:{select:{receivedBy:true}}}});
  if(receiptLines.some(l=>l.receipt.receivedBy===actor.id))throw deny();
  if(!receiptLines.reduce((q,l)=>q.plus(l.quantity),new Prisma.Decimal(0)).eq(p.acceptedQuantity)||receiptLines.reduce((v,l)=>v+l.valueMinor,0n)!==p.acceptedValueMinor)throw conflict();
  let stockReceiptId:string|null=null,quarantineLotId:string|null=null;
  if(input.outcome==="approved"&&p.kind==="quarantine"){
   await tx.$queryRaw`SELECT id FROM "Location" WHERE id=${row.destinationId} FOR SHARE`;
   const location=await tx.location.findUnique({where:{id:row.destinationId},select:{active:true}});if(!location?.active)throw conflict();
   const variantId=lot.depletionLine.variantId;
   await tx.$queryRaw`SELECT id FROM "Variant" WHERE id=${variantId} FOR SHARE`;
   const position=await tx.stockPosition.upsert({where:{variantId_locationId:{variantId,locationId:row.destinationId}},update:{},create:{variantId,locationId:row.destinationId}});
   await tx.$queryRaw`SELECT id FROM "StockPosition" WHERE id=${position.id} FOR UPDATE`;
   const receipt=await tx.stockReceipt.create({data:{receivedBy:actor.id,note:"Independently approved transfer quarantine custody; not saleable stock."}});
   const held=await tx.stockLot.create({data:{positionId:position.id,receiptId:receipt.id,lotNumber:lot.lotNumber,expiryDate:lot.expiryDate,quantity:p.quantity,unitCostMinor:lot.unitCostMinor,kind:"regular",quarantined:true}});
   await tx.stockMovement.create({data:{lotId:held.id,receiptId:receipt.id,delta:p.quantity,resultingQty:p.quantity,actorId:actor.id,reason:"internal_transfer_quarantine"}});
   stockReceiptId=receipt.id;quarantineLotId=held.id;
  }
  const decided=await tx.internalTransferDispositionDecision.create({data:{requestId:p.id,outcome:input.outcome,approvedDispatchLotId:input.outcome==="approved"?lot.id:null,stockReceiptId,quarantineLotId,reviewedBy:actor.id,reference:input.reference,note:input.note,requestKey:key,requestHash:hash}});
  await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.disposition_"+input.outcome,entityId:row.id,details:{dispositionRequestId:p.id,decisionId:decided.id,kind:p.kind,quantity:p.quantity.toString(),valueMinor:p.valueMinor.toString(),quarantineLotId,financialPostingCreated:false}}});
  if(quarantineLotId)await tx.outboxEvent.create({data:{type:"inventory.transfer_quarantined",aggregateId:row.id,payload:{quarantineLotId,destinationId:row.destinationId}}});
 }


 private async custodyScope(tx:Prisma.TransactionClient,req:AuthRequest,id:string){
  const actor=await this.actor(tx,req);
  await tx.$queryRaw`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`;
  const row=await tx.internalTransferRequest.findUnique({where:{id},include});
  if(!row?.dispatch||(actor.role!=="admin"&&!actor.locationIds.includes(row.destinationId)))throw missing();
  return {actor,row};
 }
 private async custodyRows(tx:Prisma.TransactionClient,id:string){
  return tx.internalTransferDispositionDecision.findMany({where:{outcome:"approved",quarantineLotId:{not:null},request:{kind:"quarantine",discrepancy:{transferId:id}}},
   include:{request:{include:{discrepancy:true}},quarantineLot:{include:{position:{include:{variant:true,location:true}}}},custodyRequests:{include:{decision:true},orderBy:[{requestedAt:"desc"},{id:"desc"}]}},orderBy:[{decidedAt:"asc"},{id:"asc"}],take:101});
 }
 private async custodyView(tx:Prisma.TransactionClient,ctx:Awaited<ReturnType<TransferRequisitionService["custodyScope"]>>){
  const rows=await this.custodyRows(tx,ctx.row.id),today=new Date().toISOString().slice(0,10);
  const raw={transferId:ctx.row.id,actorId:ctx.actor.id,commandsEnabled:process.env.INTERNAL_TRANSFER_CUSTODY_ENABLED==="true",closed:!!ctx.row.closure,financialPostingCreated:false,items:rows.map(x=>{
   const l=x.quarantineLot;if(!l)throw conflict();const r=x.request;
   return {dispositionId:x.id,lotId:l.id,lotNumber:l.lotNumber,expiryDate:l.expiryDate?.toISOString().slice(0,10)??null,kind:r.discrepancy.kind,quantity:r.quantity.toString(),heldQuantity:l.quantity.toString(),nominalValueMinor:(r.valueMinor-r.roundingMinor).toString(),originalValueMinor:r.valueMinor.toString(),releaseEligible:r.discrepancy.kind==="quantity_mismatch"&&!!l.expiryDate&&l.expiryDate.toISOString().slice(0,10)>today&&l.position.variant.active&&l.position.location.active&&l.quarantined&&l.quantity.eq(r.quantity),
    requests:x.custodyRequests.map(q=>({id:q.id,action:q.action,quantity:q.quantity.toString(),nominalValueMinor:q.nominalValueMinor.toString(),originalValueMinor:q.originalValueMinor.toString(),requestedBy:q.requestedBy,reference:q.reference,note:q.note,requestedAt:q.requestedAt.toISOString(),decision:q.decision?{id:q.decision.id,outcome:q.decision.outcome,reviewedBy:q.decision.reviewedBy,reference:q.decision.reference,note:q.decision.note,decidedAt:q.decision.decidedAt.toISOString(),releaseLotId:q.decision.releaseLotId}:null}))};
  })};
  const parsed=transferCustodyWorkspaceSchema.safeParse(raw);if(!parsed.success)throw conflict();return parsed.data;
 }
 async custody(req:AuthRequest,id:string){return this.db.$transaction(async tx=>this.custodyView(tx,await this.custodyScope(tx,req,id)),{timeout:20000});}
 async custodyCommand(req:AuthRequest,id:string,input:TransferCustodyCommand,key:string){
  if(process.env.INTERNAL_TRANSFER_CUSTODY_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Transfer custody commands are not enabled.");
  return this.db.$transaction(async tx=>{
   const ctx=await this.custodyScope(tx,req,id),{row,actor}=ctx;
   const hash=tokenHash(JSON.stringify(input)),base={reference:input.reference,note:input.note,requestKey:key,requestHash:hash};
   const items=await this.custodyRows(tx,id);
   const x=items.find(x=>input.action==="request"?x.id===input.dispositionId:x.custodyRequests.some(q=>q.id===input.requestId));
   if(!x||!x.quarantineLot)throw missing();
   const l=x.quarantineLot,r=x.request;
   if(input.action==="decide"&&actor.role!=="admin")throw deny();
   const replay=(p:{requestKey:string;requestHash:string},who:string)=>{if(p.requestKey!==key||p.requestHash!==hash||who!==actor.id)throw conflict();};
   const audit=async(entityId:string,action:string)=>tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.custody_"+action,entityId,details:{transferId:id,dispositionId:x.id,reference:input.reference,financialPostingCreated:false}}});
   const q=input.action==="decide"?x.custodyRequests.find(q=>q.id===input.requestId):null;
   if(input.action==="request"){
    const old=x.custodyRequests.find(q=>q.requestKey===key);
    if(old){replay(old,old.requestedBy);return this.custodyView(tx,ctx);}
   }else if(q?.decision){replay(q.decision,q.decision.reviewedBy);return this.custodyView(tx,ctx);}
   if(!row.closure||!l.position.location.active||!l.quarantined||l.kind!=="regular"||!l.quantity.eq(r.quantity)||l.quantity.lte(0))throw conflict();
   await tx.$queryRaw`SELECT 1::int FROM lock_transfer_custody(${x.id})`;
   const today=new Date().toISOString().slice(0,10);
   const releaseEligible=r.discrepancy.kind==="quantity_mismatch"&&l.position.variant.active&&!!l.expiryDate&&l.expiryDate.toISOString().slice(0,10)>today;
   if(await tx.reservation.findFirst({where:{lotId:l.id,state:"active",expiresAt:{gt:new Date()}},select:{id:true}}))throw conflict();
   if(input.action==="request"){
    if(x.custodyRequests.length>=20||x.custodyRequests.some(q=>!q.decision||q.decision.outcome==="approved")||(input.resolution==="release"&&!releaseEligible))throw conflict();
    const created=await tx.transferCustodyRequest.create({data:{dispositionId:x.id,action:input.resolution,quantity:l.quantity,nominalValueMinor:r.valueMinor-r.roundingMinor,originalValueMinor:r.valueMinor,requestedBy:actor.id,...base}});
    await audit(created.id,"requested");
   }else{
    if(!q||[q.requestedBy,r.discrepancy.observedBy,r.requestedBy,x.reviewedBy].includes(actor.id))throw deny();
    if(input.outcome==="approved"&&q.action==="release"&&!releaseEligible)throw conflict();
    let receiptId:string|null=null,releaseLotId:string|null=null;
    if(input.outcome==="approved"){
     const receipt=await tx.stockReceipt.create({data:{receivedBy:actor.id,note:"Verified post-closure quarantine custody "+q.action}});receiptId=receipt.id;
     if(q.action==="release"){
      const released=await tx.stockLot.create({data:{positionId:l.positionId,receiptId,lotNumber:l.lotNumber,expiryDate:l.expiryDate,unitCostMinor:l.unitCostMinor,quantity:q.quantity,kind:"regular",quarantined:false}});
      releaseLotId=released.id;
     }
    }
    const d=await tx.transferCustodyDecision.create({data:{requestId:q.id,outcome:input.outcome,approvedDispositionId:input.outcome==="approved"?x.id:null,receiptId,releaseLotId,reviewedBy:actor.id,...base}});
    if(receiptId){
     await tx.stockLot.update({where:{id:l.id},data:{quantity:"0"}});
     await tx.stockMovement.create({data:{lotId:l.id,receiptId,delta:q.quantity.neg(),resultingQty:"0",actorId:actor.id,reason:q.action==="release"?"transfer_custody_release_out":"transfer_custody_dispose"}});
     if(releaseLotId)await tx.stockMovement.create({data:{lotId:releaseLotId,receiptId,delta:q.quantity,resultingQty:q.quantity,actorId:actor.id,reason:"transfer_custody_release_in"}});
     await tx.outboxEvent.create({data:{type:"inventory.transfer_custody_resolved",aggregateId:id,payload:{dispositionId:x.id,lotId:l.id,releaseLotId,action:q.action}}});
    }
    await audit(d.id,input.outcome);
   }
   return this.custodyView(tx,ctx);
  },{timeout:20000});
 }

 async accountingReport(req:AuthRequest,scope:TransferJournalReportQuery){
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);if(actor.role!=="admin")throw deny();
   const where={postingOn:{gte:new Date(scope.from+"T00:00:00Z"),lte:new Date(scope.to+"T00:00:00Z")},decision:{is:{outcome:"approved"}},period:{...(scope.sourceId?{sourceId:scope.sourceId}:{}),...(scope.destinationId?{destinationId:scope.destinationId}:{})}};
   const legacy=await tx.transferJournalRequest.findMany({where,include:{decision:true,period:true},orderBy:[{postingOn:"asc"},{id:"asc"}],take:501});
   const events=await tx.transferEventJournalRequest.findMany({where,include:{decision:true,period:true},orderBy:[{postingOn:"asc"},{id:"asc"}],take:501});
   const custody=await tx.transferCustodyJournalRequest.findMany({where,include:{decision:true,period:true},orderBy:[{postingOn:"asc"},{id:"asc"}],take:501});
   if(legacy.length+events.length+custody.length>500)throw new ApiProblem(409,"CONFLICT","Narrow report filters to at most 500 approved journals across all accounting modes.");
   const rows=[...legacy,...events.map(r=>({...r,kind:r.kind==="reversal"?"event_reversal":"event"})),...custody.map(r=>({...r,kind:r.kind==="reversal"?"custody_reversal":"custody"}))].sort((a,b)=>a.postingOn.getTime()-b.postingOn.getTime()||a.id.localeCompare(b.id));
   const items=rows.map(r=>({journalId:r.id,transferId:r.transferId,periodId:r.periodId,sourceId:r.period.sourceId,destinationId:r.period.destinationId,kind:r.kind,reversalOfId:r.reversalOfId,postingOn:r.postingOn.toISOString().slice(0,10),approvedAt:r.decision?.decidedAt.toISOString(),reference:r.reference,totalMinor:r.totalMinor.toString(),lines:r.lines}));
   const total=rows.reduce((v,r)=>v+r.totalMinor,0n).toString();
   const parsed=transferJournalReportSchema.safeParse({scope,currency:"GHS",items,debitMinor:total,creditMinor:total,zeroValueCount:rows.filter(r=>r.totalMinor===0n).length,externalPostingCreated:false});
   if(!parsed.success)throw conflict();return parsed.data;
  },{timeout:20000,isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
 }

 private async eventSources(tx:Prisma.TransactionClient,id:string){
  return tx.$queryRaw<Array<{eventKey:string;kind:string;occurredAt:Date;postingOn:string;valueMinor:string;nominalMinor:string;roundingMinor:string;activeJournalId:string|null}>>`SELECT s.event_key AS "eventKey",s.event_kind AS kind,s.occurred_at AS "occurredAt",to_char(s.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS "postingOn",s.value_minor::text AS "valueMinor",s.nominal_minor::text AS "nominalMinor",s.rounding_minor::text AS "roundingMinor",a.journal_id AS "activeJournalId" FROM transfer_event_sources(${id}) s LEFT JOIN transfer_event_active(${id}) a ON a.event_key=s.event_key ORDER BY s.occurred_at,CASE WHEN s.event_kind='dispatch' THEN 0 ELSE 1 END,s.event_key LIMIT 501`;
 }
 private async eventView(tx:Prisma.TransactionClient,ctx:Awaited<ReturnType<TransferRequisitionService["journalScope"]>>){
  const {row,sourceId,destinationId,actor}=ctx;
  const sources=await this.eventSources(tx,row.id);
  const periods=await tx.transferAccountingPeriod.findMany({where:{sourceId,destinationId,inventoryInTransit:{not:null},decision:{is:{outcome:"approved"}},closure:{is:null}},orderBy:[{from:"asc"},{id:"asc"}],take:101});
  const journals=await tx.transferEventJournalRequest.findMany({where:{transferId:row.id},include:{decision:true},orderBy:[{requestedAt:"asc"},{id:"asc"}],take:501});
  const aggregateAccountingExists=!!await tx.transferJournalRequest.findFirst({where:{transferId:row.id,OR:[{decision:{is:null}},{decision:{is:{outcome:"approved"}}}]},select:{id:true}});
  if(sources.length>500||periods.length>100||journals.length>500)throw conflict();
  let physical=0n,posted=0n;
  const raw={transferId:row.id,actorId:actor.id,commandsEnabled:process.env.INTERNAL_TRANSFER_EVENT_JOURNALS_ENABLED==="true",closed:!!row.closure,aggregateAccountingExists,
   sources:sources.map(s=>{const delta=(s.kind==="dispatch"?1n:-1n)*BigInt(s.valueMinor);physical+=delta;if(s.activeJournalId)posted+=delta;return {...s,occurredAt:s.occurredAt.toISOString(),periodId:periods.find(p=>p.from.toISOString().slice(0,10)<=s.postingOn&&p.to.toISOString().slice(0,10)>=s.postingOn)?.id??null};}),
   periods:periods.map(p=>({id:p.id,from:p.from.toISOString().slice(0,10),to:p.to.toISOString().slice(0,10),clearingAccount:p.inventoryInTransit})),
   journals:journals.map(j=>({id:j.id,eventKey:j.eventKey,periodId:j.periodId,kind:j.kind,reversalOfId:j.reversalOfId,postingOn:j.postingOn.toISOString().slice(0,10),lines:j.lines,totalMinor:j.totalMinor.toString(),reference:j.reference,note:j.note,requestedBy:j.requestedBy,requestedAt:j.requestedAt.toISOString(),decision:j.decision?{id:j.decision.id,outcome:j.decision.outcome,reviewedBy:j.decision.reviewedBy,reference:j.decision.reference,note:j.decision.note,decidedAt:j.decision.decidedAt.toISOString()}:null})),
   physicalTransitMinor:physical.toString(),postedTransitMinor:posted.toString(),externalPostingCreated:false,fundsMoved:false};
  const parsed=transferEventWorkspaceSchema.safeParse(raw);if(!parsed.success)throw new ApiProblem(409,"CONFLICT","Event journal evidence cannot be reconciled.");return parsed.data;
 }
 async eventJournal(req:AuthRequest,id:string){
  return this.db.$transaction(async tx=>this.eventView(tx,await this.journalScope(tx,req,id)),{timeout:20000});
 }
 async eventJournalCommand(req:AuthRequest,id:string,input:TransferEventCommand,key:string){
  if(process.env.INTERNAL_TRANSFER_EVENT_JOURNALS_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Event journal commands are disabled.");
  try{return await this.db.$transaction(async tx=>{
   const ctx=await this.journalScope(tx,req,id),{actor,row,sourceId,destinationId}=ctx;
   const hash=tokenHash(JSON.stringify(input)),base={reference:input.reference,note:input.note,requestKey:key,requestHash:hash};
   const replay=(r:{requestKey:string;requestHash:string},who:string)=>{if(r.requestKey!==key||r.requestHash!==hash||who!==actor.id)throw conflict();};
   const audit=async(entityId:string,action:string)=>tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.event_accounting_"+action,entityId,details:{transferId:id,reference:input.reference,externalPostingCreated:false,fundsMoved:false}}});
   if(input.action==="decide"){
    const j=await tx.transferEventJournalRequest.findFirst({where:{id:input.journalId,transferId:id},include:{decision:true,period:{include:{closure:true,decision:true}}}});
    if(!j)throw missing();
    if(j.decision){replay(j.decision,j.decision.reviewedBy);return this.eventView(tx,ctx);}
    if(j.period.closure||j.period.decision?.outcome!=="approved")throw conflict();
    if([j.requestedBy,row.requestedBy,row.dispatch?.dispatchedBy,row.closure?.closedBy].includes(actor.id)
      ||await tx.internalTransferReceipt.findFirst({where:{transferId:id,receivedBy:actor.id},select:{id:true}})
      ||await tx.internalTransferDiscrepancy.findFirst({where:{transferId:id,OR:[{observedBy:actor.id},{resolution:{is:{reviewedBy:actor.id}}},{dispositionRequests:{some:{decision:{is:{outcome:"approved"}},OR:[{requestedBy:actor.id},{decision:{is:{reviewedBy:actor.id}}}]}}}]},select:{id:true}}))throw deny();
    if(input.outcome==="approved"&&j.reversalOfId)await this.ensureAdmissionReversible(tx,id,j.reversalOfId,"event");
    const d=await tx.transferEventJournalDecision.create({data:{requestId:j.id,outcome:input.outcome,reviewedBy:actor.id,...base}});await audit(d.id,input.action);
   }else{
    const old=await tx.transferEventJournalRequest.findUnique({where:{transferId_requestKey:{transferId:id,requestKey:key}}});
    if(old){replay(old,old.requestedBy);return this.eventView(tx,ctx);}
    if(await tx.transferJournalRequest.findFirst({where:{transferId:id,OR:[{decision:{is:null}},{decision:{is:{outcome:"approved"}}}]},select:{id:true}})||await tx.transferEventJournalRequest.findFirst({where:{transferId:id,decision:{is:null}},select:{id:true}})||await tx.transferEventJournalRequest.count({where:{transferId:id}})>=500)throw conflict();
    const period=await tx.transferAccountingPeriod.findFirst({where:{id:input.periodId,sourceId,destinationId,inventoryInTransit:{not:null},decision:{is:{outcome:"approved"}},closure:{is:null}}});
    if(!period)throw conflict();
    const sources=await this.eventSources(tx,id);
    let eventKey:string,postingOn:string,reversalOfId:string|null=null;
    if(input.action==="submit_event"){
     const next=sources.find(s=>!s.activeJournalId);if(!next||next.eventKey!==input.eventKey)throw conflict();eventKey=next.eventKey;postingOn=next.postingOn;
    }else{
     const latest=[...sources].reverse().find(s=>s.activeJournalId);
     if(!latest||latest.activeJournalId!==input.journalId)throw conflict();
     await this.ensureAdmissionReversible(tx,id,input.journalId,"event");
     eventKey=latest.eventKey;postingOn=input.postingOn;reversalOfId=input.journalId;
    }
    const plan=await tx.$queryRaw<Array<{expected_lines:Prisma.JsonValue;total_minor:string}>>`SELECT expected_lines,total_minor::text FROM transfer_event_plan(${id},${period.id},${eventKey},${reversalOfId}::text,${postingOn}::date)`;
    if(plan.length!==1||!Array.isArray(plan[0].expected_lines))throw conflict();
    const j=await tx.transferEventJournalRequest.create({data:{transferId:id,periodId:period.id,eventKey,kind:reversalOfId?"reversal":"event",reversalOfId,postingOn:new Date(postingOn+"T00:00:00Z"),lines:plan[0].expected_lines as Prisma.InputJsonValue,totalMinor:BigInt(plan[0].total_minor),requestedBy:actor.id,...base}});
    await audit(j.id,input.action);
   }
   return this.eventView(tx,ctx);
  },{timeout:20000});}catch(e){
   if(e instanceof Prisma.PrismaClientKnownRequestError&&((e.code==="P2010"&&String(e.meta?.code)==="23514")||e.code==="P2004"||e.code==="P2002"))throw conflict();
   throw e;
  }
 }

 private async custodyJournalView(tx:Prisma.TransactionClient,ctx:Awaited<ReturnType<TransferRequisitionService["journalScope"]>>){
  const {row,actor,sourceId,destinationId}=ctx;
  const sources=await tx.$queryRaw<Array<{custodyDecisionId:string;dispositionId:string;action:string;nominalMinor:string;resolvedOn:string;admissionId:string|null;admissionKind:string|null;quarantineAccount:string|null;activeJournalId:string|null}>>`SELECT d.id AS "custodyDecisionId",x.id AS "dispositionId",q.action,q."nominalValueMinor"::text AS "nominalMinor",to_char(d."decidedAt" AT TIME ZONE 'UTC','YYYY-MM-DD') AS "resolvedOn",a.admission_id AS "admissionId",a.admission_kind AS "admissionKind",a.quarantine_account AS "quarantineAccount",j.id AS "activeJournalId" FROM "TransferCustodyDecision" d JOIN "TransferCustodyRequest" q ON q.id=d."requestId" JOIN "InternalTransferDispositionDecision" x ON x.id=q."dispositionId" JOIN "InternalTransferDispositionRequest" z ON z.id=x."requestId" JOIN "InternalTransferDiscrepancy" o ON o.id=z."discrepancyId" LEFT JOIN LATERAL transfer_custody_accounting_source(d.id) a ON true LEFT JOIN LATERAL transfer_custody_journal_active(d.id) j ON true WHERE d.outcome='approved' AND o."transferId"=${row.id} ORDER BY d."decidedAt",d.id LIMIT 501`;
  const periods=await tx.transferAccountingPeriod.findMany({where:{sourceId,destinationId,decision:{is:{outcome:"approved"}},closure:{is:null}},orderBy:[{from:"asc"},{id:"asc"}],take:101});
  const journals=await tx.transferCustodyJournalRequest.findMany({where:{transferId:row.id},include:{decision:true},orderBy:[{requestedAt:"asc"},{id:"asc"}],take:501});
  const open=periods.map(p=>({id:p.id,from:p.from.toISOString().slice(0,10),to:p.to.toISOString().slice(0,10),quarantineAccount:p.quarantineInventory}));
  const parsed=transferCustodyJournalWorkspaceSchema.safeParse({transferId:row.id,actorId:actor.id,commandsEnabled:process.env.INTERNAL_TRANSFER_CUSTODY_JOURNALS_ENABLED==="true",sources:sources.map(({quarantineAccount,...s})=>({...s,periodId:open.find(p=>s.admissionId&&p.quarantineAccount===quarantineAccount&&p.from<=s.resolvedOn&&p.to>=s.resolvedOn)?.id??null})),periods:open,journals:journals.map(j=>({id:j.id,custodyDecisionId:j.custodyDecisionId,periodId:j.periodId,admissionId:j.admissionAggregateId??j.admissionEventId,admissionKind:j.admissionAggregateId?"aggregate":"event",kind:j.kind,reversalOfId:j.reversalOfId,postingOn:j.postingOn.toISOString().slice(0,10),lines:j.lines,totalMinor:j.totalMinor.toString(),reference:j.reference,note:j.note,requestedBy:j.requestedBy,requestedAt:j.requestedAt.toISOString(),decision:j.decision?{id:j.decision.id,outcome:j.decision.outcome,reviewedBy:j.decision.reviewedBy,reference:j.decision.reference,note:j.decision.note,decidedAt:j.decision.decidedAt.toISOString()}:null})),externalPostingCreated:false,fundsMoved:false});
  if(!parsed.success)throw new ApiProblem(409,"CONFLICT","Custody journal evidence could not be reconciled.");return parsed.data;
 }
 async custodyJournal(req:AuthRequest,id:string){return this.db.$transaction(async tx=>this.custodyJournalView(tx,await this.journalScope(tx,req,id)),{timeout:20000});}
 async custodyJournalCommand(req:AuthRequest,id:string,input:TransferCustodyJournalCommand,key:string){
  if(process.env.INTERNAL_TRANSFER_CUSTODY_JOURNALS_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Custody journal commands are disabled.");
  try{return await this.db.$transaction(async tx=>{
   const ctx=await this.journalScope(tx,req,id),{actor,row}=ctx;
   const hash=tokenHash(JSON.stringify(input)),base={reference:input.reference,note:input.note,requestKey:key,requestHash:hash};
   const replay=(r:{requestKey:string;requestHash:string},who:string)=>{if(r.requestKey!==key||r.requestHash!==hash||who!==actor.id)throw conflict();};
   const audit=async(entityId:string,action:string)=>tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.custody_accounting_"+action,entityId,details:{transferId:id,reference:input.reference,externalPostingCreated:false,fundsMoved:false}}});
   if(input.action==="decide"){
    const j=await tx.transferCustodyJournalRequest.findFirst({where:{id:input.journalId,transferId:id},include:{decision:true,period:{include:{closure:true,decision:true}},custodyDecision:{include:{request:true}}}});
    if(!j)throw missing();if(j.decision){replay(j.decision,j.decision.reviewedBy);return this.custodyJournalView(tx,ctx);}
    if(j.period.closure||j.period.decision?.outcome!=="approved")throw conflict();
    if([j.requestedBy,row.requestedBy,row.dispatch?.dispatchedBy,row.closure?.closedBy,j.custodyDecision.reviewedBy,j.custodyDecision.request.requestedBy].includes(actor.id)
      ||await tx.internalTransferReceipt.findFirst({where:{transferId:id,receivedBy:actor.id},select:{id:true}})
      ||await tx.internalTransferDiscrepancy.findFirst({where:{transferId:id,OR:[{observedBy:actor.id},{resolution:{is:{reviewedBy:actor.id}}},{dispositionRequests:{some:{decision:{is:{outcome:"approved"}},OR:[{requestedBy:actor.id},{decision:{is:{reviewedBy:actor.id}}}]}}}]},select:{id:true}}))throw deny();
    const d=await tx.transferCustodyJournalDecision.create({data:{requestId:j.id,outcome:input.outcome,reviewedBy:actor.id,...base}});await audit(d.id,input.action);
   }else{
    const old=await tx.transferCustodyJournalRequest.findUnique({where:{transferId_requestKey:{transferId:id,requestKey:key}}});
    if(old){replay(old,old.requestedBy);return this.custodyJournalView(tx,ctx);}
    const w=await this.custodyJournalView(tx,ctx);
    if(w.journals.some(j=>!j.decision)||w.journals.length>=500)throw conflict();
    const period=w.periods.find(p=>p.id===input.periodId);if(!period)throw conflict();
    let cid:string,posting:string,reverseId:string|null=null;
    if(input.action==="submit"){
     const s=w.sources.find(s=>s.custodyDecisionId===input.custodyDecisionId);
     if(!s?.admissionId||s.activeJournalId||s.periodId!==period.id)throw conflict();cid=s.custodyDecisionId;posting=s.resolvedOn;
    }else{
     const j=w.journals.find(j=>j.id===input.journalId),s=w.sources.find(s=>s.activeJournalId===input.journalId);
     if(!j||!s||j.totalMinor==="0"||input.postingOn<j.postingOn)throw conflict();cid=s.custodyDecisionId;posting=input.postingOn;reverseId=j.id;
    }
    if(posting<period.from||posting>period.to||posting>new Date().toISOString().slice(0,10))throw conflict();
    const plan=await tx.$queryRaw<Array<{admission_aggregate_id:string|null;admission_event_id:string|null;expected_lines:Prisma.JsonValue;total_minor:string}>>`SELECT admission_aggregate_id,admission_event_id,expected_lines,total_minor::text FROM transfer_custody_journal_plan(${id},${cid},${period.id},${reverseId}::text,${posting}::date)`;
    if(plan.length!==1||!Array.isArray(plan[0].expected_lines))throw conflict();
    const p=plan[0],j=await tx.transferCustodyJournalRequest.create({data:{transferId:id,custodyDecisionId:cid,periodId:period.id,admissionAggregateId:p.admission_aggregate_id,admissionEventId:p.admission_event_id,kind:reverseId?"reversal":"original",reversalOfId:reverseId,postingOn:new Date(posting+"T00:00:00Z"),lines:p.expected_lines as Prisma.InputJsonValue,totalMinor:BigInt(p.total_minor),requestedBy:actor.id,...base}});await audit(j.id,input.action);
   }
   return this.custodyJournalView(tx,ctx);
  },{timeout:20000});}catch(e){
   if(e instanceof Prisma.PrismaClientKnownRequestError&&((e.code==="P2010"&&String(e.meta?.code)==="23514")||e.code==="P2004"||e.code==="P2002"))throw conflict();
   throw e;
  }
 }
 private async ensureAdmissionReversible(tx:Prisma.TransactionClient,id:string,admissionId:string,mode:"aggregate"|"event"){
  const rows=await tx.$queryRaw<Array<{blocked:boolean}>>`SELECT EXISTS(SELECT 1 FROM "TransferCustodyJournalRequest" r LEFT JOIN "TransferCustodyJournalDecision" d ON d."requestId"=r.id WHERE r."transferId"=${id} AND (CASE WHEN ${mode}='aggregate' THEN r."admissionAggregateId" ELSE r."admissionEventId" END)=${admissionId} AND (d.id IS NULL OR (r.kind='original' AND d.outcome='approved' AND EXISTS(SELECT 1 FROM transfer_custody_journal_active(r."custodyDecisionId") a WHERE a.id=r.id)))) AS blocked`;
  if(rows[0]?.blocked)throw new ApiProblem(409,"CONFLICT","Reverse dependent custody recognition first.");
 }
 private async journalScope(tx:Prisma.TransactionClient,req:AuthRequest,id:string){
  const actor=await this.actor(tx,req);
  if(actor.role!=="admin")throw deny();
  const first=await tx.internalTransferRequest.findUnique({where:{id},select:{sourceId:true,destinationId:true}});
  if(!first?.sourceId)throw missing();
  const sourceId=first.sourceId,destinationId=first.destinationId;
  await tx.$executeRaw`SELECT transfer_accounting_lock(${sourceId},${destinationId})`;
  await tx.$queryRaw`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`;
  const row=await tx.internalTransferRequest.findUnique({where:{id},include});
  if(!row?.dispatch||row.sourceId!==sourceId||row.destinationId!==destinationId)throw missing();
  return {actor,row,sourceId,destinationId};
 }
 private journalAccounts(p:Prisma.TransferAccountingPeriodGetPayload<object>){
  return {sourceInventory:p.sourceInventory,destinationInventory:p.destinationInventory,quarantineInventory:p.quarantineInventory,inventoryLoss:p.inventoryLoss,inventoryRounding:p.inventoryRounding,...(p.inventoryInTransit?{inventoryInTransit:p.inventoryInTransit}:{})};
 }
 private async journalView(tx:Prisma.TransactionClient,ctx:Awaited<ReturnType<TransferRequisitionService["journalScope"]>>){
  const periods=await tx.transferAccountingPeriod.findMany({where:{sourceId:ctx.sourceId,destinationId:ctx.destinationId},include:{decision:true,closure:true},orderBy:[{from:"desc"},{id:"desc"}],take:101});
  const journals=await tx.transferJournalRequest.findMany({where:{transferId:ctx.row.id},include:{decision:true},orderBy:[{requestedAt:"desc"},{id:"desc"}],take:101});
  if(periods.length>100||journals.length>100)throw new ApiProblem(409,"CONFLICT","Accounting evidence exceeds the supported review limit.");
  const decision=(d:{id:string;outcome:string;reviewedBy:string;reference:string;note:string;decidedAt:Date}|null)=>d?{id:d.id,outcome:d.outcome,reviewedBy:d.reviewedBy,reference:d.reference,note:d.note,decidedAt:d.decidedAt.toISOString()}:null;
  const raw={transferId:ctx.row.id,sourceId:ctx.sourceId,destinationId:ctx.destinationId,actorId:ctx.actor.id,commandsEnabled:process.env.INTERNAL_TRANSFER_JOURNALS_ENABLED==="true",closed:!!ctx.row.closure,
   periods:periods.map(p=>({id:p.id,from:p.from.toISOString().slice(0,10),to:p.to.toISOString().slice(0,10),accounts:this.journalAccounts(p),reference:p.reference,note:p.note,requestedBy:p.requestedBy,requestedAt:p.requestedAt.toISOString(),decision:decision(p.decision),closure:p.closure?{id:p.closure.id,closedBy:p.closure.closedBy,reference:p.closure.reference,note:p.closure.note,closedAt:p.closure.closedAt.toISOString()}:null})),
   journals:journals.map(j=>({id:j.id,periodId:j.periodId,kind:j.kind,reversalOfId:j.reversalOfId,postingOn:j.postingOn.toISOString().slice(0,10),lines:j.lines,totalMinor:j.totalMinor.toString(),reference:j.reference,note:j.note,requestedBy:j.requestedBy,requestedAt:j.requestedAt.toISOString(),decision:decision(j.decision)})),
   externalPostingCreated:false,fundsMoved:false};
  const parsed=transferJournalWorkspaceSchema.safeParse(raw);
  if(!parsed.success)throw new ApiProblem(409,"CONFLICT","Stored journal evidence could not be reconciled.");
  return parsed.data;
 }
 async journal(req:AuthRequest,id:string){
  return this.db.$transaction(async tx=>this.journalView(tx,await this.journalScope(tx,req,id)),{timeout:20000});
 }
 async journalCommand(req:AuthRequest,id:string,input:TransferJournalCommand,key:string){
  if(process.env.INTERNAL_TRANSFER_JOURNALS_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Transfer journal commands are not enabled.");
  return this.db.$transaction(async tx=>{
   const ctx=await this.journalScope(tx,req,id),{actor,row,sourceId,destinationId}=ctx;
   const hash=tokenHash(JSON.stringify(input));
   const base={reference:input.reference,note:input.note,requestKey:key,requestHash:hash};
   const replay=(r:{requestKey:string;requestHash:string},who:string)=>{if(r.requestKey!==key||r.requestHash!==hash||who!==actor.id)throw conflict();};
   const audit=async(entityId:string,action:string)=>tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.accounting_"+action,entityId,details:{transferId:id,reference:input.reference,externalPostingCreated:false,fundsMoved:false}}});
   if(input.action==="submit_period"){
    const old=await tx.transferAccountingPeriod.findUnique({where:{sourceId_destinationId_requestKey:{sourceId,destinationId,requestKey:key}}});
    if(old){replay(old,old.requestedBy);return this.journalView(tx,ctx);}
    const from=new Date(input.from+"T00:00:00Z"),to=new Date(input.to+"T00:00:00Z");
    try{validateTransferAccountMapping(input.accounts);}catch{throw new ApiProblem(400,"VALIDATION_FAILED","Five distinct real chart account codes required.");}
    if(from>to||to.getTime()-from.getTime()>365*86400000)throw new ApiProblem(400,"VALIDATION_FAILED","Accounting period may not exceed 366 days.");
    if(await tx.transferAccountingPeriod.count({where:{sourceId,destinationId}})>=100||await tx.transferAccountingPeriod.findFirst({where:{sourceId,destinationId,from:{lte:to},to:{gte:from},OR:[{decision:{is:null}},{decision:{is:{outcome:"approved"}}}]}}))throw conflict();
    if(await tx.location.count({where:{id:{in:[sourceId,destinationId]},active:true}})!==2)throw conflict();
    const p=await tx.transferAccountingPeriod.create({data:{sourceId,destinationId,from,to,...input.accounts,...base,requestedBy:actor.id}});
    await audit(p.id,input.action);
   }else if(input.action==="decide_period"||input.action==="close_period"){
    const p=await tx.transferAccountingPeriod.findFirst({where:{id:input.periodId,sourceId,destinationId},include:{decision:true,closure:true}});
    if(!p)throw missing();
    if(input.action==="decide_period"){
     if(p.decision){replay(p.decision,p.decision.reviewedBy);return this.journalView(tx,ctx);}
     if(p.requestedBy===actor.id)throw deny();
     const d=await tx.transferAccountingDecision.create({data:{periodId:p.id,outcome:input.outcome,reviewedBy:actor.id,...base}});
     await audit(d.id,input.action);
    }else{
     if(p.closure){replay(p.closure,p.closure.closedBy);return this.journalView(tx,ctx);}
     if(p.requestedBy===actor.id)throw deny();
     if(p.decision?.outcome!=="approved"||await tx.transferJournalRequest.findFirst({where:{periodId:p.id,decision:{is:null}},select:{id:true}})||await tx.transferEventJournalRequest.findFirst({where:{periodId:p.id,decision:{is:null}},select:{id:true}}))throw conflict();
     if(p.inventoryInTransit){const blocked=await tx.$queryRaw<Array<{blocked:boolean}>>`SELECT EXISTS(SELECT 1 FROM "InternalTransferRequest" t CROSS JOIN LATERAL transfer_event_sources(t.id) s WHERE t."sourceId"=${sourceId} AND t."destinationId"=${destinationId} AND (s.occurred_at AT TIME ZONE 'UTC')::date BETWEEN ${p.from.toISOString().slice(0,10)}::date AND ${p.to.toISOString().slice(0,10)}::date AND NOT EXISTS(SELECT 1 FROM transfer_event_active(t.id) a WHERE a.event_key=s.event_key) AND NOT EXISTS(SELECT 1 FROM "TransferJournalRequest" r JOIN "TransferJournalDecision" d ON d."requestId"=r.id AND d.outcome='approved' WHERE r."transferId"=t.id AND r.kind='original' AND NOT EXISTS(SELECT 1 FROM "TransferJournalRequest" v JOIN "TransferJournalDecision" x ON x."requestId"=v.id AND x.outcome='approved' WHERE v."reversalOfId"=r.id))) AS blocked`;if(blocked[0]?.blocked||p.to.toISOString().slice(0,10)>=new Date().toISOString().slice(0,10))throw conflict();}
     const custodyBlocked=await tx.$queryRaw<Array<{blocked:boolean}>>`SELECT EXISTS(SELECT 1 FROM "TransferCustodyJournalRequest" r LEFT JOIN "TransferCustodyJournalDecision" d ON d."requestId"=r.id WHERE r."periodId"=${p.id} AND d.id IS NULL) OR EXISTS(SELECT 1 FROM "TransferCustodyDecision" d JOIN "TransferCustodyRequest" q ON q.id=d."requestId" JOIN "InternalTransferDispositionDecision" x ON x.id=q."dispositionId" JOIN "InternalTransferDispositionRequest" z ON z.id=x."requestId" JOIN "InternalTransferDiscrepancy" o ON o.id=z."discrepancyId" JOIN "InternalTransferRequest" t ON t.id=o."transferId" WHERE d.outcome='approved' AND t."sourceId"=${sourceId} AND t."destinationId"=${destinationId} AND (d."decidedAt" AT TIME ZONE 'UTC')::date BETWEEN ${p.from.toISOString().slice(0,10)}::date AND ${p.to.toISOString().slice(0,10)}::date AND NOT EXISTS(SELECT 1 FROM transfer_custody_journal_active(d.id))) AS blocked`;
     if(custodyBlocked[0]?.blocked)throw new ApiProblem(409,"CONFLICT","Pending or unrecognized custody accounting prevents period closure.");
     const c=await tx.transferAccountingClosure.create({data:{periodId:p.id,closedBy:actor.id,...base}});
     await audit(c.id,input.action);
    }
   }else if(input.action==="submit_journal"||input.action==="submit_reversal"){
    const old=await tx.transferJournalRequest.findUnique({where:{transferId_requestKey:{transferId:id,requestKey:key}}});
    if(old){replay(old,old.requestedBy);return this.journalView(tx,ctx);}
    const p=await tx.transferAccountingPeriod.findFirst({where:{id:input.periodId,sourceId,destinationId},include:{decision:true,closure:true}});
    if(!p||p.decision?.outcome!=="approved"||p.closure||!row.closure||!row.dispatch||row.discrepancies.length)throw conflict();
    const today=new Date().toISOString().slice(0,10),from=p.from.toISOString().slice(0,10),to=p.to.toISOString().slice(0,10);
    if(input.postingOn<from||input.postingOn>to||input.postingOn>today||await tx.transferJournalRequest.count({where:{transferId:id}})>=100||await tx.transferJournalRequest.findFirst({where:{transferId:id,decision:{is:null}},select:{id:true}}))throw conflict();
    let lines:TransferJournalLine[],totalMinor:bigint,reversalOfId:string|null=null;
    if(input.action==="submit_journal"){
     if(await tx.transferEventJournalRequest.findFirst({where:{transferId:id,OR:[{decision:{is:null}},{decision:{is:{outcome:"approved"}}}]},select:{id:true}}))throw conflict();
     if(await tx.transferJournalRequest.findFirst({where:{transferId:id,kind:"original",decision:{is:{outcome:"approved"}}},select:{id:true}}))throw conflict();
     const [view]=await this.views(tx,[row]);
     const parsed=internalTransferListSchema.safeParse({items:[view],capped:false});
     if(!parsed.success)throw conflict();
     try{
      const r=reconcileTransferCarryingValues(parsed.data.items[0]);
      if(!r.closed||!r.rounding)throw Error("Missing closed valuation evidence");
      const period:ApprovedTransferPeriod={id:p.id,sourceId,destinationId,from,to,status:"approved",accounts:this.journalAccounts(p),approvedBy:p.decision.reviewedBy,requestedBy:p.requestedBy};
      const plan=planClosedTransferJournal({...r,...r.rounding,dispatchedOn:row.dispatch.dispatchedAt.toISOString().slice(0,10),closedOn:row.closure.closedAt.toISOString().slice(0,10)},period,input.postingOn,today);
      lines=plan.lines;totalMinor=BigInt(plan.totalMinor);
     }catch(e){throw new ApiProblem(409,"CONFLICT",e instanceof Error?e.message:"Unreconciled journal evidence.");}
    }else{
     const original=await tx.transferJournalRequest.findFirst({where:{id:input.originalId,transferId:id,kind:"original",decision:{is:{outcome:"approved"}}}});
     if(!original||original.totalMinor===0n||original.postingOn.toISOString().slice(0,10)>input.postingOn||await tx.transferJournalRequest.findFirst({where:{reversalOfId:original.id,decision:{is:{outcome:"approved"}}},select:{id:true}}))throw conflict();
     await this.ensureAdmissionReversible(tx,id,original.id,"aggregate");
     if(!Array.isArray(original.lines))throw conflict();
     try{lines=reverseTransferJournal(original.lines.map(l=>transferJournalLineSchema.parse(l)));}catch{throw conflict();}
     totalMinor=original.totalMinor;reversalOfId=original.id;
    }
    const j=await tx.transferJournalRequest.create({data:{transferId:id,periodId:p.id,kind:input.action==="submit_journal"?"original":"reversal",reversalOfId,postingOn:new Date(input.postingOn+"T00:00:00Z"),lines:lines as unknown as Prisma.InputJsonValue,totalMinor,requestedBy:actor.id,...base}});
    await audit(j.id,input.action);
   }else{
    const j=await tx.transferJournalRequest.findFirst({where:{id:input.journalId,transferId:id},include:{decision:true,period:{include:{closure:true,decision:true}}}});
    if(!j)throw missing();
    if(j.decision){replay(j.decision,j.decision.reviewedBy);return this.journalView(tx,ctx);}
    if(j.period.closure||j.period.decision?.outcome!=="approved"||!row.closure||!row.dispatch)throw conflict();
    if([j.requestedBy,row.requestedBy,row.dispatch.dispatchedBy,row.closure.closedBy].includes(actor.id)
      ||await tx.internalTransferReceipt.findFirst({where:{transferId:id,receivedBy:actor.id},select:{id:true}})
      ||await tx.internalTransferDiscrepancy.findFirst({where:{transferId:id,OR:[{observedBy:actor.id},{resolution:{is:{reviewedBy:actor.id}}},{dispositionRequests:{some:{decision:{is:{outcome:"approved"}},OR:[{requestedBy:actor.id},{decision:{is:{reviewedBy:actor.id}}}]}}}]},select:{id:true}}))throw deny();
    if(input.outcome==="approved"&&j.reversalOfId)await this.ensureAdmissionReversible(tx,id,j.reversalOfId,"aggregate");
    const d=await tx.transferJournalDecision.create({data:{requestId:j.id,outcome:input.outcome,reviewedBy:actor.id,...base}});
    await audit(d.id,input.action);
   }
   return this.journalView(tx,ctx);
  },{timeout:20000});
 }

 /** Independent head-office close only after immutable receipt and disposition evidence reconciles. */
 async close(req:AuthRequest,id:string,input:TransferCloseInput,key:string){
  if(process.env.INTERNAL_TRANSFER_CLOSE_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Transfer closure is not enabled.");
  return this.db.$transaction(async tx=>{
   const actor=await this.actor(tx,req);
   if(actor.role!=="admin")throw deny();
   await tx.$queryRaw(Prisma.sql`SELECT id FROM "InternalTransferRequest" WHERE id=${id} FOR UPDATE`);
   const row=await tx.internalTransferRequest.findUnique({where:{id},include});
   if(!row||!row.dispatch||row.status!=="in_transit")throw missing();
   const hash=tokenHash(JSON.stringify(input));
   if(row.closure){
    if(row.closure.requestKey!==key||row.closure.requestHash!==hash||row.closure.closedBy!==actor.id)throw conflict();
    return (await this.views(tx,[row]))[0];
   }
   if(row.version!==input.version||actor.id===row.requestedBy||actor.id===row.dispatch.dispatchedBy)throw deny();
   if(row.discrepancies.length)throw new ApiProblem(409,"CONFLICT","Resolve all discrepancy evidence before closure.");
   const receipts=await tx.internalTransferReceipt.findMany({where:{transferId:id},select:{receivedBy:true}});
   if(receipts.some(r=>r.receivedBy===actor.id)||row.dispatch.lots.some(l=>l.approvedDisposition&&(l.approvedDisposition.reviewedBy===actor.id||l.approvedDisposition.request.requestedBy===actor.id||l.approvedDisposition.request.discrepancy.observedBy===actor.id)))throw deny();
   const [view]=await this.views(tx,[row]);const progress=view.receiptProgress;
   if(!progress||(!receipts.length&&!progress.dispositionCount)||!["fully_received_pending_close","fully_accounted_pending_close"].includes(progress.state)||progress.outstandingValueMinor!=="0"||progress.lots.some(l=>l.remainingQuantity!=="0"||l.outstandingValueMinor!=="0"))throw new ApiProblem(409,"CONFLICT","Unreconciled goods remain in transit. Resolve discrepancies before closure.");
   await tx.internalTransferClosure.create({data:{transferId:id,closedBy:actor.id,requestKey:key,requestHash:hash,closeReference:input.closeReference,reviewNote:input.reviewNote,acceptedValueMinor:BigInt(progress.acceptedValueMinor),quarantinedValueMinor:BigInt(progress.quarantinedValueMinor),lossValueMinor:BigInt(progress.lossValueMinor),receiptCount:receipts.length,dispositionCount:progress.dispositionCount}});
   await tx.auditEvent.create({data:{actorId:actor.id,requestId:req.requestId,action:"transfer.closed",entityId:id,details:{receiptCount:receipts.length,dispositionCount:progress.dispositionCount,acceptedValueMinor:progress.acceptedValueMinor,quarantinedValueMinor:progress.quarantinedValueMinor,lossValueMinor:progress.lossValueMinor,financialPostingCreated:false}}});
   return (await this.views(tx,[await tx.internalTransferRequest.findUniqueOrThrow({where:{id},include})]))[0];
  },{timeout:20000});
 }
}
