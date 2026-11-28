import {Body,Controller,Get,Post,Put,Param,Req,Res,UseGuards,Inject} from "@nestjs/common";
import {ApiExcludeController} from "@nestjs/swagger";
import type {Response} from "express";
import {API_CONFIG,type ApiConfig} from "../config";
import {ApiProblem,type ApiRequest} from "../http/errors";
import {AccessGuard} from "../identity/access.guard";
import {trustedOrigin,type AuthRequest} from "../identity/identity.service";
import {vacancyInputSchema,vacancyUpdateSchema,recruitmentApplicationSchema,recruitmentReviewSchema,recruitmentHiringSchema,directStaffHireSchema,recruitmentInvitationActionSchema} from "@variety/contracts";
import {RecruitmentService} from "./recruitment.service";
import {z} from "zod";
function parse<T>(schema:z.ZodType<T>,body:unknown):T{const result=schema.safeParse(body);if(!result.success)throw new ApiProblem(400,"VALIDATION_FAILED","Check the submitted recruitment information.");return result.data;}
@ApiExcludeController()
@Controller("careers")
export class CareersController{
 constructor(private readonly service:RecruitmentService,@Inject(API_CONFIG)private readonly config:ApiConfig){}
 @Get() async list(){return {ok:true,data:await this.service.publicVacancies()};}
 @Post(":id/apply") async apply(@Param("id")id:string,@Body()raw:unknown,@Req()req:ApiRequest){
  trustedOrigin(req,this.config,true);
  return {ok:true,data:await this.service.apply(id,parse(recruitmentApplicationSchema,raw),req.ip??req.socket.remoteAddress??"unknown")};
 }
}
@ApiExcludeController()
@Controller("admin/recruitment")
@UseGuards(AccessGuard)
export class RecruitmentController{
 constructor(private readonly service:RecruitmentService){}
 private admin(req:AuthRequest){if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");}
 @Get() async list(@Req()req:AuthRequest){this.admin(req);return {ok:true,data:await this.service.list()};}
 @Post("vacancies") async create(@Req()req:AuthRequest,@Body()raw:unknown){this.admin(req);return {ok:true,data:await this.service.save(null,parse(vacancyInputSchema,raw),null,req.actor.id,req.requestId)};}
 @Put("vacancies/:id") async update(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown){this.admin(req);const {version,...data}=parse(vacancyUpdateSchema,raw);return {ok:true,data:await this.service.save(id,data,version,req.actor.id,req.requestId)};}
 @Get("vacancies/:id/applications") async applications(@Req()req:AuthRequest,@Param("id")id:string,@Res({passthrough:true})res:Response){this.admin(req);res.setHeader("Cache-Control","no-store");return {ok:true,data:await this.service.applications(id)};}
 @Post("applications/:id/review") async review(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown){this.admin(req);return {ok:true,data:await this.service.review(id,parse(recruitmentReviewSchema,raw),req.actor.id,req.requestId)};}
 @Get("invitations") async invitations(@Req()req:AuthRequest){this.admin(req);return {ok:true,data:await this.service.invitations()};}
 @Post("invitations/:id/actions") async invitationAction(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Res({passthrough:true})res:Response){this.admin(req);res.setHeader("Cache-Control","no-store");return {ok:true,data:await this.service.invitationAction(id,parse(recruitmentInvitationActionSchema,raw),req.actor.id,req.requestId)};}
 @Post("direct-hires") async directHire(@Req()req:AuthRequest,@Body()raw:unknown,@Res({passthrough:true})res:Response){this.admin(req);res.setHeader("Cache-Control","no-store");return {ok:true,data:await this.service.directHire(parse(directStaffHireSchema,raw),req.actor.id,req.requestId)};}
 @Post("applications/:id/hire") async hire(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Res({passthrough:true})res:Response){this.admin(req);res.setHeader("Cache-Control","no-store");return {ok:true,data:await this.service.hire(id,parse(recruitmentHiringSchema,raw),req.actor.id,req.requestId)};}
}
