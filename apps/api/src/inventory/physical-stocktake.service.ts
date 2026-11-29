import {Inject,Injectable} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import type {PhysicalStocktakeOpen,PhysicalStocktakeAction,PhysicalStocktakeStatus,PhysicalStocktakeOutcome,PhysicalStocktakePage,PhysicalCountOptions,PhysicalStocktakeRow,PhysicalStocktakeCorrectionInput,PhysicalStocktakeCorrectionOutcome} from "@variety/contracts";
import {API_CONFIG,type ApiConfig} from "../config";
import {Database} from "../database/database";
import {ApiProblem} from "../http/errors";
import type {AuthRequest} from "../identity/identity.service";
import {tokenHash} from "../identity/crypto";
import {stocktakeLotInclude,stocktakeLot,stocktakeFingerprint} from "./physical-stocktake-baseline";
type Tx=Prisma.TransactionClient;
const lotInclude=stocktakeLotInclude;
const countLines={include:{correction:{include:{adjustment:{select:{id:true,status:true}}}}}} as const;
type Count=Prisma.PhysicalStocktakeGetPayload<{include:{lines:typeof countLines}}>;
@Injectable()
export class PhysicalStocktakeService{
 constructor(private readonly db:Database,@Inject(API_CONFIG)private readonly config:ApiConfig){}
 private async scope(req:AuthRequest,tx:Tx,lock=false){
  const id=this.config.stockLocationId;
  if(!["admin","inventory_manager"].includes(req.actor.role)||req.actor.role!=="admin"&&!req.actor.locationIds.includes(id))throw new ApiProblem(403,"FORBIDDEN","Physical count branch access denied.");
  if(lock)await tx.$queryRaw`SELECT id FROM "Location" WHERE id=${id} FOR SHARE`;
  const loc=await tx.location.findUnique({where:{id},select:{id:true,name:true,active:true}});
  if(!loc?.active)throw new ApiProblem(404,"NOT_FOUND","Active count branch not found.");
  return loc;
 }
 private async lockLots(tx:Tx,locationId:string,ids:string[]){
  if(!ids.length||ids.length>50)throw new ApiProblem(409,"CONFLICT","Physical count must contain 1–50 lots.");
  // Match the inventory writer lock order: stock positions first, then lots.
  const positions=await tx.stockLot.findMany({where:{id:{in:ids},position:{locationId}},select:{positionId:true}});
  if(positions.length!==ids.length)throw new ApiProblem(404,"NOT_FOUND","One or more lots are not in this branch.");
  const posIds=[...new Set(positions.map(l=>l.positionId))].sort();
  await tx.$queryRaw`SELECT id FROM "StockPosition" WHERE id IN (${Prisma.join(posIds)}) ORDER BY "variantId","locationId",id FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "StockLot" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
  const found=await tx.stockLot.findMany({where:{id:{in:ids},position:{locationId}},include:lotInclude,orderBy:{id:"asc"}});
  if(found.length!==ids.length)throw new ApiProblem(409,"CONFLICT","Selected lots changed. Refresh and select again.");
  return found;
 }
 private row(req:AuthRequest,r:Count):PhysicalStocktakeRow{
  const maker=r.openedBy===req.actor.id;
  return {id:r.id,reference:r.reference,locationId:r.locationId,locationName:r.locationName,status:r.status as PhysicalStocktakeStatus,version:r.version,createdAt:r.createdAt.toISOString(),note:r.note,submittedAt:r.submittedAt?.toISOString()??null,submissionNote:r.submissionNote,reviewedAt:r.reviewedAt?.toISOString()??null,reviewNote:r.reviewNote,
   lines:r.lines.map(l=>({lotId:l.lotId,sku:l.sku,productName:l.productName,variantName:l.variantName,unit:l.unit,lotNumber:l.lotNumber,kind:l.kind,quarantined:l.quarantined,expiryDate:l.expiryDate?.toISOString().slice(0,10)??null,expectedQty:l.expectedQty.toString(),countedQty:l.countedQty?.toString()??null,variance:l.countedQty?.minus(l.expectedQty).toString()??null,correction:l.correction?{adjustmentId:l.correction.adjustment.id,status:l.correction.adjustment.status as "pending_approval"|"approved"|"rejected"}:null,canRequestCorrection:this.config.stockAdjustmentsEnabled&&maker&&r.status==="reviewed"&&!!l.countedQty&&!l.countedQty.eq(l.expectedQty)&&l.kind==="regular"&&!l.quarantined&&(!l.expiryDate||l.expiryDate.toISOString().slice(0,10)>new Date().toISOString().slice(0,10))&&!l.correction})),
   correctionsEnabled:this.config.stockAdjustmentsEnabled,
   canSubmit:maker&&r.status==="open",canReview:req.actor.role==="admin"&&!maker&&r.status==="submitted",canCancel:maker&&["open","submitted"].includes(r.status)};
 }
 async options(req:AuthRequest,q:string):Promise<PhysicalCountOptions>{
  return this.db.$transaction(async tx=>{
   const loc=await this.scope(req,tx);
   const found=await tx.stockLot.findMany({where:{position:{locationId:loc.id},...(q?{OR:[{lotNumber:{contains:q,mode:"insensitive"}},{position:{variant:{sku:{contains:q,mode:"insensitive"}}}},{position:{variant:{product:{name:{contains:q,mode:"insensitive"}}}}}]}:{})},include:lotInclude,orderBy:[{lotNumber:"asc"},{id:"asc"}],take:51});
   return {locationId:loc.id,locationName:loc.name,q,rows:found.slice(0,50).map(l=>stocktakeLot(l)),capped:found.length>50};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async list(req:AuthRequest,filters:{q:string;status:"all"|PhysicalStocktakeStatus;page?:number}):Promise<PhysicalStocktakePage>{
  return this.db.$transaction(async tx=>{
   const loc=await this.scope(req,tx),{q,status}=filters,page=filters.page??1,pageSize=25;
   const where:Prisma.PhysicalStocktakeWhereInput={locationId:loc.id,...(status==="all"?{}:{status}),...(q?{OR:[{reference:{contains:q,mode:"insensitive"}},{lines:{some:{OR:[{lotNumber:{contains:q,mode:"insensitive"}},{sku:{contains:q,mode:"insensitive"}},{productName:{contains:q,mode:"insensitive"}}]}}}]}:{})};
   const found=await tx.physicalStocktake.findMany({where,include:{lines:{...countLines,orderBy:{lotId:"asc"}}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize+1});
   return {locationId:loc.id,locationName:loc.name,q,status,page,pageSize,hasNext:found.length>pageSize&&page<1000,limitReached:found.length>pageSize&&page===1000,rows:found.slice(0,pageSize).map(r=>this.row(req,r))};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 private async mutate<T extends PhysicalStocktakeOutcome>(req:AuthRequest,operation:string,key:string,payload:unknown,fn:(tx:Tx,location:{id:string;name:string})=>Promise<T>):Promise<T>{
  return this.db.$transaction(async tx=>{
   const location=await this.scope(req,tx,true),actorId=req.actor.id;
   const lock=JSON.stringify([actorId,operation,key]),hash=tokenHash(JSON.stringify({locationId:location.id,payload}));
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))`;
   const where={actorId_operation_key:{actorId,operation,key}};
   const prior=await tx.idempotency.findUnique({where});
   if(prior){if(prior.requestHash!==hash)throw new ApiProblem(409,"IDEMPOTENCY_CONFLICT","This key belongs to a different physical count.");return prior.outcome as unknown as T;}
   const outcome=await fn(tx,location);
   await tx.idempotency.create({data:{actorId,operation,key,requestHash:hash,outcome:{id:outcome.id,reference:outcome.reference,version:outcome.version,status:outcome.status,...("adjustmentId" in outcome&&typeof outcome.adjustmentId==="string"?{adjustmentId:outcome.adjustmentId}:{})}}});
   await tx.auditEvent.create({data:{actorId,action:operation,entityId:outcome.id,requestId:req.requestId,details:{locationId:location.id,version:outcome.version,status:outcome.status}}});
   return outcome;
  },{maxWait:5000,timeout:15000});
 }
 async open(req:AuthRequest,input:PhysicalStocktakeOpen,key:string){
  return this.mutate<PhysicalStocktakeOutcome>(req,"inventory.physical_count_opened",key,input,async(tx,loc)=>{
   const lots=await this.lockLots(tx,loc.id,input.lotIds),id=randomUUID(),reference="ST-"+id.toUpperCase();
   // Prevent overlapping active evidence for a selected physical lot.
   if(await tx.physicalStocktakeLine.findFirst({where:{lotId:{in:input.lotIds},stocktake:{status:{in:["open","submitted"]}}},select:{id:true}}))throw new ApiProblem(409,"CONFLICT","A selected lot already belongs to an active physical count.");
   const lines=lots.map(l=>{const {quantity,lotId,...meta}=stocktakeLot(l);return {...meta,lotId,expiryDate:l.expiryDate,expectedQty:quantity,snapshotHash:stocktakeFingerprint(l)};});
   await tx.physicalStocktake.create({data:{id,reference,locationId:loc.id,locationName:loc.name,openedBy:req.actor.id,note:input.note,lines:{create:lines}}});
   return {id,reference,version:1,status:"open"};
  });
 }
 async requestCorrection(req:AuthRequest,id:string,input:PhysicalStocktakeCorrectionInput,key:string):Promise<PhysicalStocktakeCorrectionOutcome>{
  if(!this.config.stockAdjustmentsEnabled)throw new ApiProblem(503,"STOCK_ADJUSTMENTS_DISABLED","Stock correction requests and approvals are not enabled.");
  return this.mutate<PhysicalStocktakeCorrectionOutcome>(req,"inventory.physical_count_correction_requested",key,{id,input},async(tx,loc)=>{
   await tx.$queryRaw`SELECT id FROM "PhysicalStocktake" WHERE id=${id} AND "locationId"=${loc.id} FOR UPDATE`;
   const r=await tx.physicalStocktake.findFirst({where:{id,locationId:loc.id},include:{lines:countLines}});
   if(!r)throw new ApiProblem(404,"NOT_FOUND","Physical count not found at this branch.");
   if(r.openedBy!==req.actor.id)throw new ApiProblem(403,"FORBIDDEN","Only the original counter may request a correction.");
   if(r.status!=="reviewed"||r.version!==input.version)throw new ApiProblem(409,"CONFLICT","A current independently reviewed physical count is required.");
   const line=r.lines.find(l=>l.lotId===input.lotId);
   if(!line||line.countedQty===null||line.correction||line.countedQty.eq(line.expectedQty))throw new ApiProblem(409,"CONFLICT","This lot has no eligible unlinked variance.");
   const [lot]=await this.lockLots(tx,loc.id,[line.lotId]);
   if(stocktakeFingerprint(lot)!==line.snapshotHash)throw new ApiProblem(409,"CONFLICT","Lot baseline changed. A new physical count is required.");
   if(!lot.position.variant.active||lot.kind!=="regular"||lot.quarantined||(lot.expiryDate&&lot.expiryDate.toISOString().slice(0,10)<=new Date().toISOString().slice(0,10)))throw new ApiProblem(409,"CONFLICT","Unsafe or inactive lots cannot be quantity corrected.");
   const delta=line.countedQty.minus(line.expectedQty);
   if(!["kg","litre"].includes(lot.position.variant.unit)&&!delta.isInteger())throw new ApiProblem(409,"CONFLICT","Whole base-unit correction is required.");
   if(await tx.stockAdjustment.findFirst({where:{lotId:lot.id,status:"pending_approval"},select:{id:true}}))throw new ApiProblem(409,"CONFLICT","A correction for this lot is already awaiting approval.");
   const adjustmentId=randomUUID();
   await tx.stockAdjustment.create({data:{id:adjustmentId,lotId:lot.id,variantId:lot.position.variantId,locationId:loc.id,delta,reason:"Reviewed physical count "+r.reference,note:input.note,requestedBy:req.actor.id,beforeQuantity:lot.quantity}});
   await tx.physicalStocktakeCorrection.create({data:{stocktakeLineId:line.id,adjustmentId}});
   await tx.physicalStocktake.update({where:{id:r.id},data:{version:{increment:1}}});
   await tx.auditEvent.create({data:{actorId:req.actor.id,action:"inventory.adjustment_requested",entityId:adjustmentId,requestId:req.requestId,details:{stocktakeId:r.id,lotId:lot.id,locationId:loc.id,delta:delta.toString(),beforeQuantity:lot.quantity.toString()}}});
   return {id:r.id,reference:r.reference,version:r.version+1,status:"reviewed",adjustmentId};
  });
 }
 private async verifyBaseline(tx:Tx,r:Count){
  const lots=await this.lockLots(tx,r.locationId,r.lines.map(l=>l.lotId)),hashes=new Map(lots.map(l=>[l.id,stocktakeFingerprint(l)]));
  if(r.lines.some(l=>hashes.get(l.lotId)!==l.snapshotHash))throw new ApiProblem(409,"CONFLICT","Physical lot state or movement history changed since opening. Cancel or reject and recount against a fresh baseline.");
 }
 async action(req:AuthRequest,id:string,input:PhysicalStocktakeAction,key:string){
  return this.mutate<PhysicalStocktakeOutcome>(req,"inventory.physical_count_"+input.action,key,{id,input},async(tx,loc)=>{
   await tx.$queryRaw`SELECT id FROM "PhysicalStocktake" WHERE id=${id} AND "locationId"=${loc.id} FOR UPDATE`;
   const r=await tx.physicalStocktake.findFirst({where:{id,locationId:loc.id},include:{lines:countLines}});
   if(!r)throw new ApiProblem(404,"NOT_FOUND","Physical count not found at this branch.");
   if(r.version!==input.version)throw new ApiProblem(409,"CONFLICT","Physical count revision changed.");
   const maker=r.openedBy===req.actor.id,now=new Date();
   let status:PhysicalStocktakeStatus;
   const data:Prisma.PhysicalStocktakeUpdateInput={version:{increment:1}};
   if(input.action==="submit"){
    if(!maker)throw new ApiProblem(403,"FORBIDDEN","Only the counter who opened this record can submit it.");
    if(r.status!=="open")throw new ApiProblem(409,"CONFLICT","Only open counts can be submitted.");
    const counts=new Map(input.counts.map(l=>[l.lotId,new Prisma.Decimal(l.quantity)]));
    if(counts.size!==r.lines.length||r.lines.some(l=>!counts.has(l.lotId)))throw new ApiProblem(400,"VALIDATION_FAILED","Count every selected lot exactly once.");
    await this.verifyBaseline(tx,r);
    for(const l of r.lines){const qty=counts.get(l.lotId)!;if(!["kg","litre"].includes(l.unit)&&!qty.isInteger())throw new ApiProblem(400,"VALIDATION_FAILED","Whole base units are required for this lot.");await tx.physicalStocktakeLine.update({where:{id:l.id},data:{countedQty:qty}});}
    status="submitted";data.submittedAt=now;data.submissionNote=input.note;
   }else if(input.action==="cancel"){
    if(!maker)throw new ApiProblem(403,"FORBIDDEN","Only the counter can cancel this record.");
    if(!["open","submitted"].includes(r.status))throw new ApiProblem(409,"CONFLICT","Only active counts can be cancelled.");
    status="cancelled";data.reviewedBy=req.actor.id;data.reviewedAt=now;data.reviewNote=input.note;
   }else{
    if(req.actor.role!=="admin"||maker)throw new ApiProblem(403,"FORBIDDEN","Independent administrator review is required.");
    if(r.status!=="submitted")throw new ApiProblem(409,"CONFLICT","Only submitted counts can be reviewed.");
    if(input.action==="review"){await this.verifyBaseline(tx,r);if(r.lines.some(l=>l.countedQty===null))throw new ApiProblem(409,"CONFLICT","Missing physical count.");}
    status=input.action==="review"?"reviewed":"rejected";data.reviewedBy=req.actor.id;data.reviewedAt=now;data.reviewNote=input.note;
   }
   await tx.physicalStocktake.update({where:{id},data:{...data,status}});
   return {id,reference:r.reference,version:r.version+1,status};
  });
 }
}
