import {Body,Controller,Get,Headers,Param,Post,Query,Req,UseGuards} from "@nestjs/common";
import {ApiExcludeController} from "@nestjs/swagger";
import {z} from "zod";
import {procurementPoCreateSchema,procurementPoUpdateSchema,procurementPoActionSchema,procurementPoStatuses,supplierReturnRequestSchema,supplierReturnActionSchema,supplierHandoverSchema,supplierCreditNoteSchema,supplierInvoiceEvidenceSchema,payablePolicyCommandSchema,payablePostingCommandSchema} from "@variety/contracts";
import {AccessGuard,Permission} from "../identity/access.guard";
import type {AuthRequest} from "../identity/identity.service";
import {ApiProblem} from "../http/errors";
import {AdminPurchasesService} from "./admin-purchases.service";
const filters=z.strictObject({status:z.enum(["all",...procurementPoStatuses]).default("all"),q:z.string().trim().max(100).default(""),page:z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().max(1000)).optional()});
const receiptFilters=z.strictObject({q:z.string().trim().max(100).default(""),orderId:z.string().uuid().optional(),page:z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().max(1000)).optional()});
const returnFilters=z.strictObject({q:z.string().trim().max(100).default(""),page:z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().max(1000)).optional()});
const optionFilters=z.strictObject({supplierQ:z.string().trim().max(100).default(""),variantQ:z.string().trim().max(100).default("")});
function parse<T>(schema:z.ZodType<T>,raw:unknown):T{const result=schema.safeParse(raw);if(!result.success)throw new ApiProblem(400,"VALIDATION_FAILED","Check the purchase-order information or filters.");return result.data;}
function keyOf(key:string|undefined){if(!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","A valid Idempotency-Key is required.");return key;}
@ApiExcludeController()
@Controller("admin/purchases")
@UseGuards(AccessGuard)
@Permission("inventory.read")
export class AdminPurchasesController{
 constructor(private readonly service:AdminPurchasesService){}
 @Get() async list(@Req()req:AuthRequest,@Query()raw:unknown){return {ok:true,data:await this.service.list(req,parse(filters,raw))};}
 @Get("receipts") async receipts(@Req()req:AuthRequest,@Query()raw:unknown){return {ok:true,data:await this.service.receipts(req,parse(receiptFilters,raw))};}
 @Get("returns") async returns(@Req()req:AuthRequest,@Query()raw:unknown){const f=parse(returnFilters,raw);return {ok:true,data:await this.service.returnList(req,f.q,f.page??1)};}
 @Post("returns") async requestReturn(@Req()req:AuthRequest,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.requestReturn(req,parse(supplierReturnRequestSchema,raw),keyOf(key))};}
 @Post("returns/:id/actions") async returnAction(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.returnAction(req,parse(z.string().uuid(),id),parse(supplierReturnActionSchema,raw),keyOf(key))};}
 @Post("returns/:id/handover") async handover(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.recordHandover(req,parse(z.string().uuid(),id),parse(supplierHandoverSchema,raw),keyOf(key))};}
 @Post("returns/:id/credit-notes") async creditNote(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.recordSupplierCredit(req,parse(z.string().uuid(),id),parse(supplierCreditNoteSchema,raw),keyOf(key))};}
 @Post("receipts/:id/invoice") async invoice(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.recordSupplierInvoice(req,parse(z.string().uuid(),id),parse(supplierInvoiceEvidenceSchema,raw),keyOf(key))};}
 @Get("documents") async documents(@Req()req:AuthRequest,@Query()raw:unknown){const f=parse(returnFilters,raw);return {ok:true,data:await this.service.supplierDocuments(req,f.q,f.page??1)};}
 @Get("accounting-policy") async policies(@Req()req:AuthRequest,@Query()raw:unknown){const f=parse(returnFilters,raw);return {ok:true,data:await this.service.payablePolicies(req,f.q,f.page??1)};}
 @Post("accounting-policy") async policy(@Req()req:AuthRequest,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.payablePolicy(req,parse(payablePolicyCommandSchema,raw),keyOf(key))};}
 @Get("documents/:id/postings") async ledger(@Req()req:AuthRequest,@Param("id")id:string){return {ok:true,data:await this.service.supplierLedger(req,parse(z.string().uuid(),id))};}
 @Post("documents/:id/postings") async posting(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.supplierPosting(req,parse(z.string().uuid(),id),parse(payablePostingCommandSchema,raw),keyOf(key))};}
 @Get("options") async options(@Req()req:AuthRequest,@Query()raw:unknown){return {ok:true,data:await this.service.options(req,parse(optionFilters,raw))};}
 @Post() async create(@Req()req:AuthRequest,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.create(req,parse(procurementPoCreateSchema,raw),keyOf(key))};}
 @Post(":id/update") async update(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.update(req,parse(z.string().uuid(),id),parse(procurementPoUpdateSchema,raw),keyOf(key))};}
 @Post(":id/actions") async action(@Req()req:AuthRequest,@Param("id")id:string,@Body()raw:unknown,@Headers("idempotency-key")key?:string){return {ok:true,data:await this.service.action(req,parse(z.string().uuid(),id),parse(procurementPoActionSchema,raw),keyOf(key))};}
}
