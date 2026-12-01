import {Injectable} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import {deliverySlotScheduleCommandSchema,deliverySlotScheduleWorkspaceSchema,deliverySlotScheduleOutcomeSchema,type DeliverySlotScheduleWorkspace,type DeliverySlotScheduleOutcome} from "@variety/contracts";
import {Database} from "../database/database";
import {ApiProblem} from "../http/errors";
import {tokenHash} from "../identity/crypto";
import {validateDeliverySlotWindow} from "./delivery-slot-schedule-policy";

const conflict=(message:string)=>new ApiProblem(409,"CONFLICT",message);
@Injectable()
export class DeliverySlotAdminService{
 constructor(private readonly db:Database){}
 private async admin(tx:Prisma.TransactionClient,actorId:string){
  const actor=await tx.user.findUnique({where:{id:actorId},select:{active:true,role:true}});
  if(!actor?.active||actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");
 }
 async workspace(actorId:string,zoneId:string,page=1):Promise<DeliverySlotScheduleWorkspace>{
  if(!Number.isInteger(page)||page<1||page>1000||!zoneId||zoneId.length>128)throw new ApiProblem(400,"VALIDATION_FAILED","Invalid schedule query.");
  return this.db.$transaction(async tx=>{
   await this.admin(tx,actorId);
   const z=await tx.deliveryZone.findUnique({where:{id:zoneId}});
   if(!z)throw new ApiProblem(404,"NOT_FOUND","Delivery zone not found.");
   const rows=await tx.deliverySlot.findMany({where:{zoneId,endsAt:{gt:new Date()}},orderBy:[{startsAt:"asc"},{id:"asc"}],skip:(page-1)*50,take:51,include:{_count:{select:{bookings:{where:{state:"active"}}}}}});
   const result=deliverySlotScheduleWorkspaceSchema.safeParse({zoneId:z.id,zoneName:z.name,zoneActive:z.active,slotPolicy:z.slotPolicy,serviceHours:z.serviceHours,slotsPerDay:z.slotsPerDay,commandsEnabled:process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED==="true",rows:rows.slice(0,50).map(r=>({id:r.id,zoneId:r.zoneId,startsAt:r.startsAt.toISOString(),endsAt:r.endsAt.toISOString(),capacity:r.capacity,active:r.active,activeBookings:r._count.bookings})),page,nextPage:rows.length>50&&page<1000,limitReached:rows.length>50&&page===1000});
   if(!result.success)throw conflict("Delivery capacity evidence could not be verified.");
   return result.data;
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async command(actorId:string,requestId:string,key:string,raw:unknown):Promise<DeliverySlotScheduleOutcome>{
  const parsed=deliverySlotScheduleCommandSchema.safeParse(raw);
  if(!parsed.success||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Valid confirmed capacity and Idempotency-Key required.");
  const input=parsed.data,operation="delivery.slot.schedule",hash=tokenHash(JSON.stringify(input));
  return this.db.$transaction(async tx=>{
   await this.admin(tx,actorId);
   if(process.env.DELIVERY_SLOT_ADMIN_COMMANDS_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Delivery schedule commands are disabled.");
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([actorId,operation,key])},0))`;
   const where={actorId_operation_key:{actorId,operation,key}},old=await tx.idempotency.findUnique({where});
   if(old){
    if(old.requestHash!==hash)throw new ApiProblem(409,"IDEMPOTENCY_CONFLICT","This key belongs to different schedule evidence.");
    const stored=deliverySlotScheduleOutcomeSchema.safeParse(old.outcome);
    if(!stored.success)throw conflict("Stored schedule result could not be verified.");
    return stored.data;
   }
   // Serialize administrative changes for a zone. Checkout locks the slot row;
   // a retire command takes that same row lock before checking active bookings.
   await tx.$queryRaw`SELECT id FROM "DeliveryZone" WHERE id=${input.zoneId} FOR UPDATE`;
   const z=await tx.deliveryZone.findUnique({where:{id:input.zoneId}});
   if(!z)throw new ApiProblem(404,"NOT_FOUND","Delivery zone not found.");
   const now=new Date();let result:DeliverySlotScheduleOutcome;
   if(input.action==="schedule"){
    if(!z.active||!["required","optional"].includes(z.slotPolicy))throw conflict("This zone is not configured for scheduled delivery.");
    const start=new Date(input.startsAt),end=new Date(input.endsAt);
    let day:{dayStart:Date;dayEnd:Date};
    try{day=validateDeliverySlotWindow(start,end,now,z.serviceHours,z.slotsPerDay);}
    catch(e){throw conflict(e instanceof Error?e.message:"Invalid delivery schedule.");}
    const [overlap,daily]=await Promise.all([
     tx.deliverySlot.count({where:{zoneId:z.id,active:true,startsAt:{lt:end},endsAt:{gt:start}}}),
     tx.deliverySlot.count({where:{zoneId:z.id,active:true,startsAt:{gte:day.dayStart,lt:day.dayEnd}}}),
    ]);
    if(overlap||daily>=z.slotsPerDay)throw conflict("Slot overlaps approved capacity or exceeds the daily slot limit.");
    const created=await tx.deliverySlot.create({data:{id:randomUUID(),zoneId:z.id,startsAt:start,endsAt:end,capacity:input.capacity,active:true}});
    result={slotId:created.id,zoneId:z.id,action:"schedule",capacity:created.capacity,active:true};
   }else{
    const [slot]=await tx.$queryRaw<Array<{id:string;zoneId:string;active:boolean;capacity:number;startsAt:Date}>>`SELECT id,"zoneId",active,capacity,"startsAt" FROM "DeliverySlot" WHERE id=${input.slotId} FOR UPDATE`;
    if(!slot||slot.zoneId!==z.id||!slot.active||slot.startsAt<=now||slot.capacity!==input.expectedCapacity||slot.capacity<1||slot.capacity>1000)throw conflict("Slot changed or is not eligible for retirement.");
    if(await tx.deliverySlotBooking.count({where:{slotId:slot.id,state:"active"}}))throw conflict("Active customer bookings prevent slot retirement.");
    await tx.deliverySlot.update({where:{id:slot.id},data:{active:false}});
    result={slotId:slot.id,zoneId:z.id,action:"retire",capacity:slot.capacity,active:false};
   }
   await tx.auditEvent.create({data:{actorId,requestId,action:"delivery.slot."+input.action,entityId:result.slotId,details:{...result,note:input.note}}});
   await tx.idempotency.create({data:{actorId,operation,key,requestHash:hash,outcome:result}});
   return result;
  },{maxWait:5000,timeout:15000});
 }
}
