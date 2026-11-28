import {Body,Controller,Get,Headers,Param,Post,Query,Req,UseGuards} from "@nestjs/common";
import {ApiExcludeController} from "@nestjs/swagger";
import {z} from "zod";
import {procurementSupplierCreateSchema,procurementSupplierUpdateSchema} from "@variety/contracts";
import {AccessGuard} from "../identity/access.guard";
import type {AuthRequest} from "../identity/identity.service";
import {ApiProblem} from "../http/errors";
import {AdminSuppliersService} from "./admin-suppliers.service";
const filters=z.strictObject({
 status:z.enum(["all","active","inactive"]).default("all"),
 q:z.string().trim().max(100).default(""),
 page:z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().max(1000)).optional()
});
function parse<T>(schema:z.ZodType<T>,raw:unknown):T{
 const parsed=schema.safeParse(raw);
 if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Check the supplier information or filters.");
 return parsed.data;
}
function keyOf(key:string|undefined){
 if(!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","A valid Idempotency-Key is required.");
 return key;
}
@ApiExcludeController()
@Controller("admin/suppliers")
@UseGuards(AccessGuard)
export class AdminSuppliersController{
 constructor(private readonly service:AdminSuppliersService){}
 private admin(req:AuthRequest){if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");}
 @Get() async list(@Req()req:AuthRequest,@Query()raw:unknown){this.admin(req);return {ok:true,data:await this.service.list(parse(filters,raw))};}
 @Post() async create(@Req()req:AuthRequest,@Body()raw:unknown,@Headers("idempotency-key")key?:string){
  this.admin(req);return {ok:true,data:await this.service.create(req,parse(procurementSupplierCreateSchema,raw),keyOf(key))};
 }
 @Post(":id/update") async update(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){
  this.admin(req);return {ok:true,data:await this.service.update(req,parse(z.string().uuid(),id),parse(procurementSupplierUpdateSchema,raw),keyOf(key))};
 }
}
