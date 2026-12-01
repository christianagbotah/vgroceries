import {Controller,Get,Query,Req,UseGuards} from "@nestjs/common";
import {ApiExcludeController} from "@nestjs/swagger";
import {z} from "zod";
import {AccessGuard} from "../identity/access.guard";
import type {AuthRequest} from "../identity/identity.service";
import {ApiProblem} from "../http/errors";
import {AdminReportsService} from "./admin-reports.service";
const filters=z.strictObject({from:z.iso.date(),to:z.iso.date()});
export function reportRange(raw:unknown){
 const parsed=filters.safeParse(raw);
 if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Choose valid start and end dates.");
 const {from,to}=parsed.data;
 const start=new Date(from+"T00:00:00.000Z"),last=new Date(to+"T00:00:00.000Z");
 const days=(last.getTime()-start.getTime())/86400000+1;
 if(!Number.isFinite(days)||start.toISOString().slice(0,10)!==from||last.toISOString().slice(0,10)!==to||days<1||days>93||from<"2000-01-01"||to>"2099-12-31")
  throw new ApiProblem(400,"VALIDATION_FAILED","Report dates must be an ordered range of up to 93 days.");
 return {from,to,start,end:new Date(last.getTime()+86400000),days};
}
@ApiExcludeController()
@Controller("admin/reports")
@UseGuards(AccessGuard)
export class AdminReportsController{
 constructor(private readonly reports:AdminReportsService){}
 @Get("operational-evidence") async operationalEvidence(@Req()req:AuthRequest,@Query()query:unknown){
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");
  if(!z.strictObject({}).safeParse(query).success)throw new ApiProblem(400,"VALIDATION_FAILED","Operational evidence is a current snapshot without date filters.");
  return {ok:true,data:await this.reports.operationalEvidence()};
 }
 @Get() async view(@Req()req:AuthRequest,@Query()query:unknown){
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");
  return {ok:true,data:await this.reports.view(reportRange(query))};
 }
}
