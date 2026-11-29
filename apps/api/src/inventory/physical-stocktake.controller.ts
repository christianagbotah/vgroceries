import {Body,Controller,Get,Headers,Param,Post,Query,Req,UseGuards} from "@nestjs/common";
import {ApiExcludeController} from "@nestjs/swagger";
import {z} from "zod";
import {physicalStocktakeOpenSchema,physicalStocktakeActionSchema,physicalStocktakeStatuses,physicalStocktakeCorrectionSchema} from "@variety/contracts";
import {AccessGuard,Permission} from "../identity/access.guard";
import type {AuthRequest} from "../identity/identity.service";
import {ApiProblem} from "../http/errors";
import {PhysicalStocktakeService} from "./physical-stocktake.service";
const filters=z.strictObject({q:z.string().trim().max(100).default(""),status:z.enum(["all",...physicalStocktakeStatuses]).default("all"),page:z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().max(1000)).optional()});
const options=z.strictObject({q:z.string().trim().max(100).default("")});
function parse<T>(schema:z.ZodType<T>,raw:unknown):T{const r=schema.safeParse(raw);if(!r.success)throw new ApiProblem(400,"VALIDATION_FAILED","Check physical count information or filters.");return r.data;}
function keyOf(key:string|undefined){if(!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","A valid Idempotency-Key is required.");return key;}
@ApiExcludeController()
@Controller("inventory/verified-stocktakes")
@UseGuards(AccessGuard)
@Permission("inventory.read")
export class PhysicalStocktakeController{
 constructor(private readonly service:PhysicalStocktakeService){}
 @Get() async list(@Req()req:AuthRequest,@Query()raw:unknown){return {ok:true,data:await this.service.list(req,parse(filters,raw))};}
 @Get("lots") async lots(@Req()req:AuthRequest,@Query()raw:unknown){return {ok:true,data:await this.service.options(req,parse(options,raw).q)};}
 @Post() async open(@Req()req:AuthRequest,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.open(req,parse(physicalStocktakeOpenSchema,raw),keyOf(key))};}
 @Post(":id/corrections") async correction(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.requestCorrection(req,parse(z.string().uuid(),id),parse(physicalStocktakeCorrectionSchema,raw),keyOf(key))};}
 @Post(":id/actions") async action(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.action(req,parse(z.string().uuid(),id),parse(physicalStocktakeActionSchema,raw),keyOf(key))};}
}
