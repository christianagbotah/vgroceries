import {Body,Controller,Get,Header,Headers,HttpCode,Param,Post,Query,Req,UseGuards} from "@nestjs/common";
import {ApiExcludeController} from "@nestjs/swagger";
import {z} from "zod";
import {deliverySlotScheduleCommandSchema} from "@variety/contracts";
import {AccessGuard} from "../identity/access.guard";
import type {AuthRequest} from "../identity/identity.service";
import {ApiProblem} from "../http/errors";
import {DeliverySlotAdminService} from "./delivery-slot-admin.service";

@ApiExcludeController()
@Controller("admin/delivery-schedules")
@UseGuards(AccessGuard)
export class AdminDeliveryScheduleController{
 constructor(private readonly schedules:DeliverySlotAdminService){}
 private requireAdmin(req:AuthRequest){if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");}
 @Get(":zoneId") @Header("Cache-Control","private, no-store")
 async workspace(@Req() req:AuthRequest,@Param("zoneId") zoneId:string,@Query() query:unknown){
  this.requireAdmin(req);
  const parsed=z.strictObject({page:z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).refine(n=>n<=1000).optional()}).safeParse(query);
  if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Invalid schedule page.");
  return {ok:true,data:await this.schedules.workspace(req.actor.id,zoneId,parsed.data.page??1)};
 }
 @Post(":zoneId") @HttpCode(200) @Header("Cache-Control","private, no-store")
 async command(@Req() req:AuthRequest,@Param("zoneId") zoneId:string,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  this.requireAdmin(req);
  const parsed=deliverySlotScheduleCommandSchema.safeParse(raw);
  if(!parsed.success||parsed.data.zoneId!==zoneId||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Valid confirmed capacity, matching zone and Idempotency-Key required.");
  return {ok:true,data:await this.schedules.command(req.actor.id,req.requestId,key,parsed.data)};
 }
}
