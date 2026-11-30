import {Body,Controller,Get,Header,Headers,HttpCode,Module,Param,Post,Query,Req,UseGuards} from "@nestjs/common";
import {ApiExcludeController} from "@nestjs/swagger";
import {AccessGuard} from "../identity/access.guard";
import type {AuthRequest} from "../identity/identity.service";
import {ApiProblem} from "../http/errors";
import {TransferRequisitionService} from "./transfer-requisition.service";
import {transferJournalCommandSchema,transferCustodyCommandSchema,transferJournalReportQuerySchema,transferEventCommandSchema,transferCustodyJournalCommandSchema} from "@variety/contracts";
import {InventoryModule} from "../inventory/inventory.controller";
import {transferDecisionSchema,transferRequestSchema,transferReserveSchema,transferCancelSchema,transferDispatchSchema,transferReceiptSchema,transferCloseSchema,transferDiscrepancyCommandSchema} from "./transfer-requisition.schemas";

@ApiExcludeController()
@Controller("inventory/transfer-requisitions")
@UseGuards(AccessGuard)
export class TransferRequisitionController{
 constructor(private readonly service:TransferRequisitionService){}
 @Get() @Header("Cache-Control","private, no-store")
 async list(@Req() req:AuthRequest){return {ok:true,data:await this.service.list(req)};}
 @Get("accounting-report") @Header("Cache-Control","private, no-store")
 async accountingReport(@Req() req:AuthRequest,@Query() raw:unknown){
  const parsed=transferJournalReportQuerySchema.safeParse(raw);
  if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Valid date range of at most 93 days and optional distinct branch filters required.");
  return {ok:true,data:await this.service.accountingReport(req,parsed.data)};
 }
 @Get("options") @Header("Cache-Control","private, no-store")
 async options(@Req() req:AuthRequest,@Query("q") q:unknown){
  if(q!==undefined&&(typeof q!=="string"||q.length>100))throw new ApiProblem(400,"VALIDATION_FAILED","Search must be at most 100 characters.");
  return {ok:true,data:await this.service.options(req,typeof q==="string"?q.trim():"")};
 }
 @Post()
 async request(@Req() req:AuthRequest,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  const parsed=transferRequestSchema.safeParse(raw);
  if(!parsed.success||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Valid transfer request and Idempotency-Key required.");
  return {ok:true,data:await this.service.request(req,parsed.data,key)};
 }
 @Post(":id/decision") @HttpCode(200)
 async decide(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown){
  const parsed=transferDecisionSchema.safeParse(raw);
  if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Valid head-office decision required.");
  return {ok:true,data:await this.service.decide(req,id,parsed.data)};
 }
 @Post(":id/reserve") @HttpCode(200)
 async reserve(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown){
  if(!transferReserveSchema.safeParse(raw).success)throw new ApiProblem(400,"VALIDATION_FAILED","Expected authorized transfer version 2.");
  return {ok:true,data:await this.service.reserve(req,id)};
 }
 @Post(":id/cancel-reservation") @HttpCode(200)
 async cancel(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown){
  const parsed=transferCancelSchema.safeParse(raw);
  if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Cancellation reason and reserved version 3 required.");
  return {ok:true,data:await this.service.cancelReservation(req,id,parsed.data.note)};
 }

 @Post(":id/dispatch") @HttpCode(200)
 async dispatch(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown){
  const parsed=transferDispatchSchema.safeParse(raw);
  if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Handover reference and reserved version 3 required.");
  return {ok:true,data:await this.service.dispatch(req,id,parsed.data.handoverReference)};
 }
 
 @Post(":id/receive") @HttpCode(200)
 async receive(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  const parsed=transferReceiptSchema.safeParse(raw);
  if(!parsed.success||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Physical inspection, valid receipt lines, reference and Idempotency-Key required.");
  return {ok:true,data:await this.service.receive(req,id,parsed.data,key)};
 }
 @Get(":id/discrepancies") @Header("Cache-Control","private, no-store")
 async discrepancies(@Req() req:AuthRequest,@Param("id") id:string){return {ok:true,data:await this.service.discrepancies(req,id)};}
 @Post(":id/discrepancies") @HttpCode(200)
 async discrepancy(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  const parsed=transferDiscrepancyCommandSchema.safeParse(raw);
  if(!parsed.success||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Confirmed discrepancy evidence and Idempotency-Key required.");
  return {ok:true,data:await this.service.discrepancyCommand(req,id,parsed.data,key)};
 }
 @Get(":id/custody") @Header("Cache-Control","private, no-store")
 async custody(@Req() req:AuthRequest,@Param("id") id:string){return {ok:true,data:await this.service.custody(req,id)};}
 @Post(":id/custody") @HttpCode(200) @Header("Cache-Control","private, no-store")
 async custodyCommand(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  const parsed=transferCustodyCommandSchema.safeParse(raw);
  if(!parsed.success||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Confirmed custody evidence and Idempotency-Key required.");
  return {ok:true,data:await this.service.custodyCommand(req,id,parsed.data,key)};
 }
 @Get(":id/custody-journal") @Header("Cache-Control","private, no-store")
 async custodyJournal(@Req() req:AuthRequest,@Param("id") id:string){return {ok:true,data:await this.service.custodyJournal(req,id)};}
 @Post(":id/custody-journal") @HttpCode(200) @Header("Cache-Control","private, no-store")
 async custodyJournalCommand(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  const parsed=transferCustodyJournalCommandSchema.safeParse(raw);
  if(!parsed.success||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Confirmed custody accounting evidence and Idempotency-Key required.");
  return {ok:true,data:await this.service.custodyJournalCommand(req,id,parsed.data,key)};
 }
 @Get(":id/event-journal") @Header("Cache-Control","private, no-store")
 async eventJournal(@Req() req:AuthRequest,@Param("id") id:string){return {ok:true,data:await this.service.eventJournal(req,id)};}
 @Post(":id/event-journal") @HttpCode(200) @Header("Cache-Control","private, no-store")
 async eventJournalCommand(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  const parsed=transferEventCommandSchema.safeParse(raw);
  if(!parsed.success||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Confirmed event accounting evidence and Idempotency-Key required.");
  return {ok:true,data:await this.service.eventJournalCommand(req,id,parsed.data,key)};
 }
 @Get(":id/journal") @Header("Cache-Control","private, no-store")
 async journal(@Req() req:AuthRequest,@Param("id") id:string){return {ok:true,data:await this.service.journal(req,id)};}
 @Post(":id/journal") @HttpCode(200) @Header("Cache-Control","private, no-store")
 async journalCommand(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  const parsed=transferJournalCommandSchema.safeParse(raw);
  if(!parsed.success||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Confirmed accounting evidence and Idempotency-Key required.");
  return {ok:true,data:await this.service.journalCommand(req,id,parsed.data,key)};
 }
 @Post(":id/close") @HttpCode(200)
 async close(@Req() req:AuthRequest,@Param("id") id:string,@Body() raw:unknown,@Headers("idempotency-key") key?:string){
  const parsed=transferCloseSchema.safeParse(raw);
  if(!parsed.success||!key||!/^[A-Za-z0-9:_-]{8,128}$/.test(key))throw new ApiProblem(400,"VALIDATION_FAILED","Independent reconciliation, reference, note and Idempotency-Key required.");
  return {ok:true,data:await this.service.close(req,id,parsed.data,key)};
 }
}
@Module({imports:[InventoryModule],controllers:[TransferRequisitionController],providers:[TransferRequisitionService]})
export class TransferRequisitionModule{}
