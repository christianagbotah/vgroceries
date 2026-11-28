import {Injectable} from "@nestjs/common";
import type {Prisma} from "@prisma/client";
import {Database} from "../database/database";

const pageSize=50;
@Injectable()
export class AdminAuditService {
 constructor(private readonly db:Database){}
 async list(q:string,page:number){
  // Only identifiers and action metadata; arbitrary details may contain
  // applicant, customer, payment or authentication material.
  const where:Prisma.AuditEventWhereInput=q?{OR:[
   {action:{contains:q,mode:"insensitive"}},
   {entityId:{equals:q}},
   {actorId:{equals:q}},
  ]}:{};
  const rows=await this.db.auditEvent.findMany({
   where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize+1,
   select:{id:true,createdAt:true,actorId:true,action:true,entityId:true},
  });
  // Do not look up or expose customer profiles, emails or phone numbers.
  // The administrator can correlate an internal actor identifier with authorized records.
  return {page,pageSize,hasNext:rows.length>pageSize&&page<1000,limitReached:rows.length>pageSize&&page===1000,
   rows:rows.slice(0,pageSize).map(row=>({id:row.id,atLabel:row.createdAt.toISOString(),actorId:row.actorId,action:row.action,entityId:row.entityId}))};
 }
}
