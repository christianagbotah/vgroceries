import {Injectable} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import type {ProcurementSupplierCreate,ProcurementSupplierUpdate,ProcurementSupplierOutcome,ProcurementSupplierPage} from "@variety/contracts";
import {Database} from "../database/database";
import {ApiProblem} from "../http/errors";
import type {AuthRequest} from "../identity/identity.service";
import {tokenHash} from "../identity/crypto";
@Injectable()
export class AdminSuppliersService{
 constructor(private readonly db:Database){}
 async list(filters:{status:"all"|"active"|"inactive";q:string;page?:number}):Promise<ProcurementSupplierPage>{
  const {status,q}=filters,page=filters.page??1,pageSize=50;
  const where:Prisma.ProcurementSupplierWhereInput={
    ...(status==="all"?{}:{isActive:status==="active"}),
    ...(q?{OR:[{code:{contains:q,mode:"insensitive"}},{name:{contains:q,mode:"insensitive"}}]}:{})
  };
  const found=await this.db.procurementSupplier.findMany({where,orderBy:[{name:"asc"},{id:"asc"}],skip:(page-1)*pageSize,take:pageSize+1});
  return {status,q,page,pageSize,hasNext:found.length>pageSize&&page<1000,limitReached:found.length>pageSize&&page===1000,rows:found.slice(0,pageSize).map(r=>({...r,createdAt:r.createdAt.toISOString(),updatedAt:r.updatedAt.toISOString()}))};
 }
 private async mutate(req:AuthRequest,operation:string,key:string,hash:string,fn:(tx:Prisma.TransactionClient)=>Promise<ProcurementSupplierOutcome>){
  return this.db.$transaction(async tx=>{
   const actorId=req.actor.id;
   const lock=JSON.stringify([actorId,operation,key]);
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))`;
   const where={actorId_operation_key:{actorId,operation,key}};
   const prior=await tx.idempotency.findUnique({where});
   if(prior){
    if(prior.requestHash!==hash)throw new ApiProblem(409,"IDEMPOTENCY_CONFLICT","This key was already used for different supplier information.");
    return prior.outcome as unknown as ProcurementSupplierOutcome;
   }
   const outcome=await fn(tx);
   await tx.idempotency.create({data:{actorId,operation,key,requestHash:hash,outcome:{...outcome}}});
   await tx.auditEvent.create({data:{actorId,action:operation,entityId:outcome.id,requestId:req.requestId,details:{version:outcome.version}}});
   return outcome;
  },{timeout:10000});
 }
 async create(req:AuthRequest,input:ProcurementSupplierCreate,key:string){
  return this.mutate(req,"procurement.supplier_created",key,tokenHash(JSON.stringify(input)),async tx=>{
   const id=randomUUID();
   const created=await tx.procurementSupplier.createMany({data:[{id,...input}],skipDuplicates:true});
   if(created.count!==1)throw new ApiProblem(409,"CONFLICT","Supplier code already exists.");
   return {id,version:1};
  });
 }
 async update(req:AuthRequest,id:string,input:ProcurementSupplierUpdate,key:string){
  const {version,...fields}=input;
  return this.mutate(req,"procurement.supplier_updated",key,tokenHash(JSON.stringify({id,input})),async tx=>{
   const changed=await tx.procurementSupplier.updateMany({where:{id,version},data:{...fields,version:{increment:1}}});
   if(changed.count!==1){
    if(!await tx.procurementSupplier.findUnique({where:{id},select:{id:true}}))throw new ApiProblem(404,"NOT_FOUND","Supplier not found.");
    throw new ApiProblem(409,"CONFLICT","Supplier changed. Refresh before editing again.");
   }
   return {id,version:version+1};
  });
 }
}
