import {Inject,Injectable} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import type {ProcurementPoAction,ProcurementPoInput,ProcurementPoUpdate,ProcurementPoPage,ProcurementPoOptions,ProcurementPoOutcome,ProcurementPoStatus,ProcurementPoRow,MatchedReceiptHistoryPage,SupplierReturnInput,SupplierReturnAction,SupplierReturnPage,SupplierReturnStatus,SupplierReturnRow,SupplierReturnOutcome,SupplierHandoverInput,SupplierCreditNoteInput,SupplierInvoiceEvidenceInput,SupplierInvoiceEvidenceOutcome,SupplierDocumentReconciliationPage,SupplierDocumentReconciliationRow,PayablePolicyCommand,PayablePolicyOutcome,PayablePolicyPage,PayablePolicyStatus,PayablePostingCommand,PayablePostingOutcome,PayablePostingKind,PayablePostingStatus,SupplierPayableLedger} from "@variety/contracts";
import {API_CONFIG,type ApiConfig} from "../config";
import {Database} from "../database/database";
import {ApiProblem} from "../http/errors";
import type {AuthRequest} from "../identity/identity.service";
import {tokenHash} from "../identity/crypto";
import {planPayablePosting,projectPayableDocumentState,type PayableCommand,type PayableAccount} from "./supplier-payable-posting";
import {stocktakeLotInclude,stocktakeFingerprint} from "../inventory/physical-stocktake-baseline";

type Tx=Prisma.TransactionClient;
// Sum the received quantity at each original PO line cost, then round once per line.
function matchedInvoiceValue(lines:{purchaseLineId:string;quantity:Prisma.Decimal;unitCostMinor:number}[]){
 const totals=new Map<string,Prisma.Decimal>();
 for(const l of lines)totals.set(l.purchaseLineId,(totals.get(l.purchaseLineId)??new Prisma.Decimal(0)).plus(l.quantity.mul(l.unitCostMinor)));
 return [...totals.values()].reduce((s,v)=>s.plus(v.toDecimalPlaces(0,Prisma.Decimal.ROUND_HALF_UP)),new Prisma.Decimal(0));
}
type Order=Prisma.ProcurementPurchaseOrderGetPayload<{include:{lines:true;transmission:true}}>;
const terminalLimit=2147483647;
@Injectable()
export class AdminPurchasesService{
 constructor(private readonly db:Database,@Inject(API_CONFIG)private readonly config:ApiConfig){}
 private async scope(req:AuthRequest,tx:Tx,lock=false){
  const id=this.config.stockLocationId;
  if(!["admin","inventory_manager"].includes(req.actor.role)||req.actor.role!=="admin"&&!req.actor.locationIds.includes(id))
   throw new ApiProblem(403,"FORBIDDEN","Purchase-order location access denied.");
  if(lock)await tx.$queryRaw`SELECT id FROM "Location" WHERE id=${id} FOR SHARE`;
  const location=await tx.location.findUnique({where:{id},select:{id:true,name:true,active:true}});
  if(!location?.active)throw new ApiProblem(404,"NOT_FOUND","Active purchasing location not found.");
  return location;
 }
 private row(req:AuthRequest,row:Order,totals:Map<string,Prisma.Decimal>):ProcurementPoRow{
  const maker=row.createdBy===req.actor.id,draft=row.status==="draft",submitted=row.status==="submitted";
  const quantities=row.lines.map(l=>({id:l.id,ordered:l.quantity,received:totals.get(l.id)??new Prisma.Decimal(0)}));
  const complete=quantities.length>0&&quantities.every(l=>l.received.eq(l.ordered));
  const receivingStatus=complete?"complete":quantities.some(l=>l.received.gt(0))?"partial":"not_received";
  return {id:row.id,reference:row.reference,supplierId:row.supplierId,supplierCode:row.supplierCode,supplierName:row.supplierName,
   locationId:row.locationId,locationName:row.locationName,currency:"GHS",status:row.status as ProcurementPoStatus,version:row.version,
   expectedOn:row.expectedOn?.toISOString().slice(0,10)??null,note:row.note,totalMinor:row.totalMinor,createdAt:row.createdAt.toISOString(),
   submittedAt:row.submittedAt?.toISOString()??null,submissionNote:row.submissionNote,decidedAt:row.decidedAt?.toISOString()??null,decisionNote:row.decisionNote,
   lines:row.lines.map(l=>({variantId:l.variantId,sku:l.sku,productName:l.productName,variantName:l.variantName,unit:l.unit,quantity:l.quantity.toString(),unitCostMinor:l.unitCostMinor,lineTotalMinor:l.lineTotalMinor,receivedQuantity:(totals.get(l.id)??new Prisma.Decimal(0)).toString(),remainingQuantity:l.quantity.minus(totals.get(l.id)??new Prisma.Decimal(0)).toString()})),
   receivingStatus,canReceive:row.status==="approved"&&!!row.transmission&&!complete,
   transmission:row.transmission?{channel:row.transmission.channel as NonNullable<ProcurementPoRow["transmission"]>["channel"],reference:row.transmission.reference,sentAt:row.transmission.sentAt.toISOString(),recordedAt:row.transmission.recordedAt.toISOString()}:null,
   canEdit:maker&&draft,canSubmit:maker&&draft,canCancel:maker&&(draft||submitted),canDecide:req.actor.role==="admin"&&!maker&&submitted,
   canRecordSent:req.actor.role==="admin"&&row.status==="approved"&&!row.transmission};
 }
 async list(req:AuthRequest,filters:{status:"all"|ProcurementPoStatus;q:string;page?:number}):Promise<ProcurementPoPage>{
  return this.db.$transaction(async tx=>{
   const location=await this.scope(req,tx);const {status,q}=filters,page=filters.page??1,pageSize=25;
   const where:Prisma.ProcurementPurchaseOrderWhereInput={locationId:location.id,...(status==="all"?{}:{status}),
    ...(q?{OR:[{reference:{contains:q,mode:"insensitive"}},{supplierCode:{contains:q,mode:"insensitive"}},{supplierName:{contains:q,mode:"insensitive"}}]}:{})};
   const found=await tx.procurementPurchaseOrder.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize+1,include:{lines:{orderBy:{variantId:"asc"}},transmission:true}});
   const rows=found.slice(0,pageSize);
   const grouped=await tx.procurementMatchedReceiptLine.groupBy({by:["purchaseLineId"],where:{purchaseLine:{orderId:{in:rows.map(r=>r.id)}}},_sum:{quantity:true}});
   const totals=new Map(grouped.map(g=>[g.purchaseLineId,g._sum.quantity??new Prisma.Decimal(0)]));
   return {locationId:location.id,locationName:location.name,status,q,page,pageSize,hasNext:found.length>pageSize&&page<1000,limitReached:found.length>pageSize&&page===1000,rows:rows.map(r=>this.row(req,r,totals))};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async receipts(req:AuthRequest,filters:{q:string;orderId?:string;page?:number}):Promise<MatchedReceiptHistoryPage>{
  return this.db.$transaction(async tx=>{
   const location=await this.scope(req,tx),{q,orderId}=filters,page=filters.page??1,pageSize=25;
   if(orderId&&!await tx.procurementPurchaseOrder.findFirst({where:{id:orderId,locationId:location.id},select:{id:true}}))throw new ApiProblem(404,"NOT_FOUND","Purchase order not found at this location.");
   const where:Prisma.ProcurementMatchedReceiptWhereInput={order:{locationId:location.id},...(orderId?{orderId}:{}),...(q?{OR:[
    {deliveryReference:{contains:q,mode:"insensitive"}},
    {order:{reference:{contains:q,mode:"insensitive"}}},
    {order:{supplierName:{contains:q,mode:"insensitive"}}},
    {order:{supplierCode:{contains:q,mode:"insensitive"}}},
    {lines:{some:{lotNumber:{contains:q,mode:"insensitive"}}}},
   ]}:{})};
   const found=await tx.procurementMatchedReceipt.findMany({where,orderBy:[{receivedAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize+1,include:{invoiceEvidence:true,order:{select:{reference:true,supplierName:true,supplierCode:true}},lines:{orderBy:{id:"asc"},include:{purchaseLine:{select:{variantId:true,sku:true,productName:true,variantName:true,unit:true}},stockLot:{select:{id:true,quantity:true,kind:true,quarantined:true,expiryDate:true,position:{select:{locationId:true,variantId:true}}}}}}}});
   const observedAt=new Date(),receiptRows=found.slice(0,pageSize),lines=receiptRows.flatMap(r=>r.lines);
   if(lines.some(l=>l.stockLot.position.locationId!==location.id||l.stockLot.position.variantId!==l.purchaseLine.variantId))throw new ApiProblem(409,"CONFLICT","Receipt lot identity or branch could not be verified.");
   const reserved=lines.length?await tx.reservation.groupBy({by:["lotId"],where:{lotId:{in:lines.map(l=>l.stockLotId)},state:"active",expiresAt:{gt:observedAt}},_sum:{quantity:true}}):[];
   const reservedByLot=new Map(reserved.map(r=>[r.lotId,r._sum.quantity??new Prisma.Decimal(0)]));
   return {locationId:location.id,locationName:location.name,q,orderId:orderId??null,observedAt:observedAt.toISOString(),page,pageSize,hasNext:found.length>pageSize&&page<1000,limitReached:found.length>pageSize&&page===1000,rows:receiptRows.map(r=>{
    const value=matchedInvoiceValue(r.lines);if(value.gt(terminalLimit))throw new ApiProblem(409,"CONFLICT","Receipt invoice value exceeds supported limit.");
    return {
    id:r.id,stockReceiptId:r.stockReceiptId,orderId:r.orderId,orderReference:r.order.reference,supplierName:r.order.supplierName,supplierCode:r.order.supplierCode,deliveryReference:r.deliveryReference,orderVersion:r.orderVersion,receivedAt:r.receivedAt.toISOString(),note:r.note,
    matchedInvoiceMinor:value.toNumber(),canRecordInvoice:req.actor.role==="admin"&&!r.invoiceEvidence&&value.gt(0),
    invoiceEvidence:r.invoiceEvidence?{id:r.invoiceEvidence.id,reference:r.invoiceEvidence.reference,issuedOn:r.invoiceEvidence.issuedOn.toISOString().slice(0,10),dueOn:r.invoiceEvidence.dueOn?.toISOString().slice(0,10)??null,amountMinor:r.invoiceEvidence.amountMinor,note:r.invoiceEvidence.note,recordedAt:r.invoiceEvidence.recordedAt.toISOString()}:null,
    lines:r.lines.map(l=>({id:l.id,stockLotId:l.stockLotId,variantId:l.purchaseLine.variantId,sku:l.purchaseLine.sku,productName:l.purchaseLine.productName,variantName:l.purchaseLine.variantName,unit:l.purchaseLine.unit,quantity:l.quantity.toString(),unitCostMinor:l.unitCostMinor,lotNumber:l.lotNumber,expiryDate:l.expiryDate?.toISOString().slice(0,10)??null,quarantinedAtReceipt:l.quarantined,currentLot:{quantity:l.stockLot.quantity.toString(),activeReservedQuantity:(reservedByLot.get(l.stockLotId)??new Prisma.Decimal(0)).toString(),kind:l.stockLot.kind,quarantined:l.stockLot.quarantined,expiryDate:l.stockLot.expiryDate?.toISOString().slice(0,10)??null}}))
   };})};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async supplierDocuments(req:AuthRequest,q:string,page:number):Promise<SupplierDocumentReconciliationPage>{
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required for supplier financial documents.");
  return this.db.$transaction(async tx=>{
   const location=await this.scope(req,tx),pageSize=25,observedOn=new Date().toISOString().slice(0,10);
   const where=Prisma.sql`p."locationId"=${location.id} ${q?Prisma.sql`AND (strpos(lower(i.reference),lower(${q}))>0 OR strpos(lower(p."supplierName"),lower(${q}))>0 OR strpos(lower(p."supplierCode"),lower(${q}))>0 OR strpos(lower(p.reference),lower(${q}))>0 OR strpos(lower(m."deliveryReference"),lower(${q}))>0)`:Prisma.empty}`;
   const rows=await tx.$queryRaw<Omit<SupplierDocumentReconciliationRow,"ledgerState"|"postedBalanceMinor"|"pendingPostingCount"|"overduePosted">[]>`
     WITH selected AS (
      SELECT i.id AS "invoiceId",m.id AS "receiptId",i.reference AS "invoiceReference",p."supplierName",p."supplierCode",p.reference AS "orderReference",m."deliveryReference",i."issuedOn"::text AS "issuedOn",i."dueOn"::text AS "dueOn",i."amountMinor" AS "invoiceMinor",(${observedOn}::date-i."issuedOn")::int AS "documentAgeDays",COALESCE(i."dueOn"<${observedOn}::date,false) AS "dueDatePassed"
      FROM "ProcurementSupplierInvoice" i JOIN "ProcurementMatchedReceipt" m ON m.id=i."receiptId" JOIN "ProcurementPurchaseOrder" p ON p.id=m."orderId"
      WHERE ${where} ORDER BY i."issuedOn" DESC,i.id LIMIT ${pageSize+1} OFFSET ${(page-1)*pageSize}
     )
     SELECT s.*,c."creditEvidenceMinor",c."creditDocumentCount" FROM selected s
     CROSS JOIN LATERAL (
       SELECT COALESCE(sum(n."amountMinor"),0)::text AS "creditEvidenceMinor",count(*)::int AS "creditDocumentCount"
       FROM "ProcurementMatchedReceiptLine" l JOIN "ProcurementSupplierReturn" r ON r."receiptLineId"=l.id JOIN "ProcurementSupplierCreditNote" n ON n."returnId"=r.id
       WHERE l."receiptId"=s."receiptId" AND r.status='handed_over'
     ) c ORDER BY s."issuedOn" DESC,s."invoiceId"`;
   const selected=rows.slice(0,pageSize),ids=selected.map(r=>r.invoiceId);
   const postings=ids.length?await tx.procurementPayablePosting.findMany({where:{invoiceId:{in:ids}},orderBy:[{invoiceId:"asc"},{createdAt:"asc"},{id:"asc"}],take:12501}):[];
   const periods=ids.length?await tx.procurementPayablePeriod.findMany({where:{locationId:location.id,status:{in:["open","closed"]}},orderBy:{from:"asc"},take:1001}):[];
   if(postings.length>12500||periods.length>1000)throw new ApiProblem(409,"CONFLICT","Narrow document search; ledger review limit exceeded.");
   const byInvoice=new Map<string,typeof postings>();for(const p of postings){const list=byInvoice.get(p.invoiceId)??[];list.push(p);byInvoice.set(p.invoiceId,list);}
   const projected=selected.map(r=>{
    const history=byInvoice.get(r.invoiceId)??[];
    if(history.length>500)throw new ApiProblem(409,"CONFLICT","Invoice posting history exceeds review limit.");
    const plan=this.ledgerPlan({invoice:{id:r.invoiceId},rows:history,periods});
    try{return {...r,...projectPayableDocumentState(plan,r.invoiceMinor,history.filter(p=>p.status==="submitted").length,r.dueDatePassed)};}
    catch{throw new ApiProblem(409,"CONFLICT","Supplier document ledger evidence could not be reconciled.");}
   });
   return {locationId:location.id,locationName:location.name,q,page,pageSize,observedOn,hasNext:rows.length>pageSize&&page<1000,limitReached:rows.length>pageSize&&page===1000,rows:projected};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async payablePolicies(req:AuthRequest,q:string,page:number):Promise<PayablePolicyPage>{
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required for accounting policies.");
  return this.db.$transaction(async tx=>{
   const loc=await this.scope(req,tx),pageSize=25;
   const rows=await tx.procurementPayablePeriod.findMany({where:{locationId:loc.id,...(q?{OR:[{reference:{contains:q,mode:"insensitive"}},{purchaseClearing:{contains:q,mode:"insensitive"}},{supplierPayable:{contains:q,mode:"insensitive"}},{returnClearing:{contains:q,mode:"insensitive"}},{bank:{contains:q,mode:"insensitive"}},{cash:{contains:q,mode:"insensitive"}}]}:{})},orderBy:[{from:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize+1});
   return {locationId:loc.id,locationName:loc.name,q,page,pageSize,hasNext:rows.length>pageSize&&page<1000,limitReached:rows.length>pageSize&&page===1000,rows:rows.slice(0,pageSize).map(r=>({id:r.id,reference:r.reference,status:r.status as PayablePolicyStatus,version:r.version,from:r.from.toISOString().slice(0,10),to:r.to.toISOString().slice(0,10),purchaseClearing:r.purchaseClearing,supplierPayable:r.supplierPayable,returnClearing:r.returnClearing,bank:r.bank,cash:r.cash,note:r.note,createdAt:r.createdAt.toISOString(),decisionNote:r.decisionNote,decidedAt:r.decidedAt?.toISOString()??null,closedAt:r.closedAt?.toISOString()??null,closeNote:r.closeNote,canDecide:r.status==="submitted"&&r.requestedBy!==req.actor.id,canCancel:r.status==="submitted"&&r.requestedBy===req.actor.id,canClose:r.status==="open"&&r.requestedBy!==req.actor.id}))};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async payablePolicy(req:AuthRequest,input:PayablePolicyCommand,key:string){
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required for accounting policies.");
  return this.mutate<PayablePolicyOutcome>(req,"procurement.payable_policy_"+input.action,key,input,async(tx,loc)=>{
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["payable-policy",loc.id])},0))`;
   if(input.action==="submit"){
    const from=new Date(input.from+"T00:00:00Z"),to=new Date(input.to+"T00:00:00Z");
    if(!Number.isFinite(from.getTime())||!Number.isFinite(to.getTime())||from.toISOString().slice(0,10)!==input.from||to.toISOString().slice(0,10)!==input.to||to.getTime()-from.getTime()>365*86400000)throw new ApiProblem(400,"VALIDATION_FAILED","Accounting period may not exceed 366 days.");
    if(await tx.procurementPayablePeriod.findFirst({where:{locationId:loc.id,status:{in:["submitted","open","closed"]},from:{lte:to},to:{gte:from}}}))throw new ApiProblem(409,"CONFLICT","This accounting period overlaps an existing or proposed period.");
    const id=randomUUID(),reference="AP-"+id.toUpperCase();
    await tx.procurementPayablePeriod.create({data:{id,reference,locationId:loc.id,from,to,purchaseClearing:input.purchaseClearing,supplierPayable:input.supplierPayable,returnClearing:input.returnClearing,bank:input.bank,cash:input.cash,note:input.note,requestedBy:req.actor.id}});
    return {id,reference,status:"submitted",version:1};
   }
   const r=await tx.procurementPayablePeriod.findFirst({where:{id:input.id,locationId:loc.id}});
   if(!r)throw new ApiProblem(404,"NOT_FOUND","Accounting period not found in this branch.");
   if(r.version!==input.version)throw new ApiProblem(409,"CONFLICT","Accounting policy revision changed.");
   const maker=r.requestedBy===req.actor.id;
   if(input.action==="close"){
    if(maker)throw new ApiProblem(403,"FORBIDDEN","An independent administrator must close the period.");
    if(r.status!=="open")throw new ApiProblem(409,"CONFLICT","Only an open period can be closed.");
    if(await tx.procurementPayablePosting.findFirst({where:{periodId:r.id,status:"submitted"},select:{id:true}}))throw new ApiProblem(409,"CONFLICT","Decide or cancel pending posting requests before closing the period.");
    await tx.procurementPayablePeriod.update({where:{id:r.id},data:{status:"closed",version:{increment:1},closedBy:req.actor.id,closedAt:new Date(),closeNote:input.note}});
    return {id:r.id,reference:r.reference,status:"closed",version:r.version+1};
   }
   if(r.status!=="submitted")throw new ApiProblem(409,"CONFLICT","Only submitted accounting policies may be decided.");
   if(input.action==="cancel"? !maker:maker)throw new ApiProblem(403,"FORBIDDEN","The maker may cancel; independent administrator approval or rejection is required.");
   if(input.action==="approve"&&await tx.procurementPayablePeriod.findFirst({where:{id:{not:r.id},locationId:loc.id,status:{in:["open","closed"]},from:{lte:r.to},to:{gte:r.from}}}))throw new ApiProblem(409,"CONFLICT","Accounting period overlaps a previously authorized period.");
   const status:PayablePolicyStatus=input.action==="approve"?"open":input.action==="reject"?"rejected":"cancelled";
   await tx.procurementPayablePeriod.update({where:{id:r.id},data:{status,version:{increment:1},decidedBy:req.actor.id,decidedAt:new Date(),decisionNote:input.note}});
   return {id:r.id,reference:r.reference,status,version:r.version+1};
  });
 }
 private async ledgerContext(tx:Tx,invoiceId:string,locationId:string){
  const invoice=await tx.procurementSupplierInvoice.findFirst({where:{id:invoiceId,receipt:{order:{locationId}}},include:{receipt:{include:{order:true}}}});
  if(!invoice)throw new ApiProblem(404,"NOT_FOUND","Supplier invoice not found in this branch.");
  const rows=await tx.procurementPayablePosting.findMany({where:{invoiceId},orderBy:[{createdAt:"asc"},{id:"asc"}],take:501});
  if(rows.length>500)throw new ApiProblem(409,"CONFLICT","Invoice posting history exceeds the supported review limit.");
  const periods=await tx.procurementPayablePeriod.findMany({where:{locationId,status:{in:["open","closed"]}},orderBy:{from:"asc"},take:1001});
  if(periods.length>1000)throw new ApiProblem(409,"CONFLICT","Accounting period review limit exceeded.");
  const credits=await tx.procurementSupplierCreditNote.findMany({where:{supplierId:invoice.supplierId,supplierReturn:{status:"handed_over",handover:{isNot:null},receiptLine:{receiptId:invoice.receiptId}}},orderBy:[{issuedOn:"asc"},{id:"asc"}],take:501});
  if(credits.length>500)throw new ApiProblem(409,"CONFLICT","Credit evidence exceeds the supported review limit.");
  return {invoice,rows,periods,credits};
 }
 private ledgerCommand(r:Prisma.ProcurementPayablePostingGetPayload<object>,rows:Prisma.ProcurementPayablePostingGetPayload<object>[]):PayableCommand{
  const sourceId=r.kind==="invoice"?r.invoiceId:r.id,postingOn=r.postingOn.toISOString().slice(0,10);
  if(r.kind==="reversal"){
   const original=rows.find(x=>x.id===r.reversalOfId);
   if(!original)throw new ApiProblem(409,"CONFLICT","Original posting could not be verified.");
   return {kind:"reversal",sourceId,postingOn,reversesSourceId:original.kind==="invoice"?original.invoiceId:original.id};
  }
  if(r.kind!=="invoice"&&r.kind!=="credit"&&r.kind!=="payment")throw new ApiProblem(409,"CONFLICT","Unknown accounting posting kind.");
  return {kind:r.kind,sourceId,postingOn,amountMinor:r.amountMinor,...(r.kind==="payment"?{settlementAccount:r.settlementAccount as "bank"|"cash"}:{})};
 }
 private ledgerPlan(ctx:Pick<Awaited<ReturnType<AdminPurchasesService["ledgerContext"]>>,"rows"|"periods">&{invoice:{id:string}},candidate?:Prisma.ProcurementPayablePostingGetPayload<object>){
  const history=ctx.rows.filter(r=>r.status==="posted").sort((a,b)=>(a.sequence??0)-(b.sequence??0));
  if(history.some((r,i)=>r.sequence!==i+1))throw new ApiProblem(409,"CONFLICT","Posted journal sequence could not be verified.");
  const commands=history.map(r=>this.ledgerCommand(r,history));
  if(candidate)commands.push(this.ledgerCommand(candidate,history));
  try{
   const plan=planPayablePosting(commands,ctx.periods.map(p=>({from:p.from.toISOString().slice(0,10),to:p.to.toISOString().slice(0,10),open:p.status==="open"})),new Date().toISOString().slice(0,10),ctx.invoice.id,candidate?"authorize":"replay");
   for(const [i,r] of history.entries()){
    const period=ctx.periods.find(p=>p.id===r.periodId&&p.from<=r.postingOn&&p.to>=r.postingOn),entry=plan.entries[i];
    if(!period||!entry||entry.amountMinor!==r.amountMinor)throw new Error("Historical journal evidence could not be verified.");
    const codes=this.postingCodes(period,entry.debit,entry.credit);
    if(codes.debitCode!==r.debitCode||codes.creditCode!==r.creditCode)throw new Error("Historical account mapping could not be verified.");
   }
   return plan;
  }
  catch(e){throw new ApiProblem(409,"CONFLICT",e instanceof Error?e.message:"Supplier posting rule rejected the request.");}
 }
 private postingCodes(period:Prisma.ProcurementPayablePeriodGetPayload<object>,debit:PayableAccount,credit:PayableAccount){
  const codes={purchase_clearing:period.purchaseClearing,supplier_payable:period.supplierPayable,return_clearing:period.returnClearing,bank:period.bank,cash:period.cash};
  return {debitCode:codes[debit],creditCode:codes[credit]};
 }
 private verifyPosting(ctx:Awaited<ReturnType<AdminPurchasesService["ledgerContext"]>>,candidate:Prisma.ProcurementPayablePostingGetPayload<object>){
  const date=candidate.postingOn.toISOString().slice(0,10),today=new Date().toISOString().slice(0,10);
  const period=ctx.periods.find(p=>p.id===candidate.periodId&&p.status==="open"&&p.from<=candidate.postingOn&&p.to>=candidate.postingOn);
  if(!period||date>today)throw new ApiProblem(409,"CONFLICT","An approved open accounting period is required.");
  const sourceDate=ctx.invoice.issuedOn.toISOString().slice(0,10);
  if(date<sourceDate)throw new ApiProblem(400,"VALIDATION_FAILED","Posting cannot precede the invoice issue date.");
  if(candidate.kind==="invoice"&&candidate.amountMinor!==ctx.invoice.amountMinor)throw new ApiProblem(409,"CONFLICT","Invoice amount changed.");
  if(candidate.kind==="credit"){
   const credit=ctx.credits.find(c=>c.id===candidate.creditNoteId);
   if(!credit||credit.amountMinor!==candidate.amountMinor||date<credit.issuedOn.toISOString().slice(0,10))throw new ApiProblem(409,"CONFLICT","Credit source or issue date could not be verified.");
  }
  if(candidate.kind==="payment"&&(!candidate.paymentOn||candidate.paymentOn<ctx.invoice.issuedOn||candidate.paymentOn>candidate.postingOn))throw new ApiProblem(409,"CONFLICT","Payment date is outside the verified invoice and posting dates.");
  const plan=this.ledgerPlan(ctx,candidate),entry=plan.entries.at(-1);
  if(!entry||entry.amountMinor!==candidate.amountMinor)throw new ApiProblem(409,"CONFLICT","Posting amount could not be verified.");
  const codes=this.postingCodes(period,entry.debit,entry.credit),originalInvoice=ctx.rows.find(r=>r.kind==="invoice"&&r.status==="posted");
  if(originalInvoice&&period.supplierPayable!==originalInvoice.creditCode)throw new ApiProblem(409,"CONFLICT","Payable account changed across periods; reviewed reclassification is required.");
  if(candidate.kind==="reversal"){
   const original=ctx.rows.find(r=>r.id===candidate.reversalOfId&&r.status==="posted");
   if(!original||codes.debitCode!==original.creditCode||codes.creditCode!==original.debitCode)throw new ApiProblem(409,"CONFLICT","Reversal requires the original account mappings.");
  }
  return {codes,sequence:plan.entries.length};
 }
 async supplierLedger(req:AuthRequest,invoiceId:string):Promise<SupplierPayableLedger>{
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required for supplier ledgers.");
  return this.db.$transaction(async tx=>{
   const loc=await this.scope(req,tx),ctx=await this.ledgerContext(tx,invoiceId,loc.id),plan=this.ledgerPlan(ctx),enabled=this.config.supplierPayablePostingEnabled;
   return {invoiceId,invoiceReference:ctx.invoice.reference,supplierName:ctx.invoice.receipt.order.supplierName,invoiceMinor:ctx.invoice.amountMinor,balanceMinor:plan.balanceMinor,invoicePosted:plan.invoicePosted,postingEnabled:enabled,
    creditOptions:ctx.credits.filter(c=>!ctx.rows.some(r=>r.creditNoteId===c.id&&(r.status==="submitted"||r.status==="posted"))).map(c=>({id:c.id,reference:c.reference,amountMinor:c.amountMinor,issuedOn:c.issuedOn.toISOString().slice(0,10)})),
    rows:ctx.rows.map(r=>({id:r.id,reference:r.reference,status:r.status as PayablePostingStatus,version:r.version,kind:r.kind as PayablePostingKind,postingOn:r.postingOn.toISOString().slice(0,10),amountMinor:r.amountMinor,debitCode:r.debitCode,creditCode:r.creditCode,note:r.note,decisionNote:r.decisionNote,paymentReference:r.paymentReference,paymentOn:r.paymentOn?.toISOString().slice(0,10)??null,settlementAccount:r.settlementAccount,reversalOfId:r.reversalOfId,creditNoteId:r.creditNoteId,sequence:r.sequence,canDecide:enabled&&r.status==="submitted"&&r.requestedBy!==req.actor.id,canCancel:enabled&&r.status==="submitted"&&r.requestedBy===req.actor.id,canReverse:enabled&&r.status==="posted"&&r.kind!=="reversal"&&!ctx.rows.some(x=>x.reversalOfId===r.id&&(x.status==="submitted"||x.status==="posted"))}))};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 async supplierPosting(req:AuthRequest,invoiceId:string,input:PayablePostingCommand,key:string){
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required for supplier postings.");
  if(!this.config.supplierPayablePostingEnabled)throw new ApiProblem(503,"FEATURE_DISABLED","Supplier financial posting commands are disabled pending operating acceptance.");
  return this.mutate<PayablePostingOutcome>(req,"procurement.payable_posting_"+input.action,key,{invoiceId,input},async(tx,loc)=>{
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["payable-policy",loc.id])},0))`;
   const ctx=await this.ledgerContext(tx,invoiceId,loc.id);
   if("id" in input){
    const r=ctx.rows.find(x=>x.id===input.id);
    if(!r)throw new ApiProblem(404,"NOT_FOUND","Supplier posting request not found.");
    if(r.status!=="submitted"||r.version!==input.version)throw new ApiProblem(409,"CONFLICT","Current submitted posting revision required.");
    if(input.action==="cancel"?r.requestedBy!==req.actor.id:r.requestedBy===req.actor.id)throw new ApiProblem(403,"FORBIDDEN","An independent administrator must decide; the maker may cancel.");
    const status:PayablePostingStatus=input.action==="approve"?"posted":input.action==="reject"?"rejected":"cancelled";
    let sequence:number|null=null;
    if(status==="posted"){const verified=this.verifyPosting(ctx,r);if(verified.codes.debitCode!==r.debitCode||verified.codes.creditCode!==r.creditCode)throw new ApiProblem(409,"CONFLICT","Account mapping changed since request.");sequence=verified.sequence;}
    await tx.procurementPayablePosting.update({where:{id:r.id},data:{status,sequence,version:{increment:1},decidedBy:req.actor.id,decidedAt:new Date(),decisionNote:input.note}});
    return {id:r.id,reference:r.reference,status,version:r.version+1};
   }
   if(ctx.rows.length>=500)throw new ApiProblem(409,"CONFLICT","Posting history limit reached.");
   const postingOn=new Date(input.postingOn+"T00:00:00Z"),period=ctx.periods.find(p=>p.status==="open"&&p.from<=postingOn&&p.to>=postingOn);
   if(!period)throw new ApiProblem(409,"CONFLICT","No authorized open period covers this posting date.");
   const id=randomUUID(),reference="PJ-"+id.toUpperCase();
   let amountMinor=ctx.invoice.amountMinor,creditNoteId:string|null=null,reversalOfId:string|null=null,paymentReference:string|null=null,paymentOn:Date|null=null,settlementAccount:string|null=null,sourceKey="invoice:"+invoiceId;
   if(input.action==="credit"){const c=ctx.credits.find(c=>c.id===input.creditNoteId);if(!c)throw new ApiProblem(404,"NOT_FOUND","Credit note is not linked to this invoice receipt.");amountMinor=c.amountMinor;creditNoteId=c.id;sourceKey="credit:"+c.id;}
   if(input.action==="payment"){amountMinor=input.amountMinor;paymentReference=input.paymentReference;paymentOn=new Date(input.paymentOn+"T00:00:00Z");settlementAccount=input.settlementAccount;sourceKey=JSON.stringify(["payment",loc.id,paymentReference.replace(/\s+/g," ").toUpperCase()]);}
   if(input.action==="reversal"){const original=ctx.rows.find(x=>x.id===input.reversalOfId&&x.status==="posted");if(!original)throw new ApiProblem(404,"NOT_FOUND","Original posted entry not found.");amountMinor=original.amountMinor;reversalOfId=original.id;sourceKey="reversal:"+original.id;}
   if(await tx.procurementPayablePosting.findFirst({where:{sourceKey,status:{in:["submitted","posted"]}},select:{id:true}}))throw new ApiProblem(409,"CONFLICT","This source has already been requested or posted.");
   const now=new Date(),candidate:Prisma.ProcurementPayablePostingGetPayload<object>={id,reference,invoiceId,periodId:period.id,creditNoteId,reversalOfId,sourceKey,kind:input.action,postingOn,amountMinor,debitCode:"",creditCode:"",paymentReference,paymentOn,settlementAccount,status:"submitted",sequence:null,version:1,note:input.note,requestedBy:req.actor.id,createdAt:now,decidedBy:null,decidedAt:null,decisionNote:null};
   const verified=this.verifyPosting(ctx,candidate);
   await tx.procurementPayablePosting.create({data:{...candidate,...verified.codes}});
   return {id,reference,status:"submitted",version:1};
  });
 }
 async options(req:AuthRequest,filters:{supplierQ:string;variantQ:string}):Promise<ProcurementPoOptions>{
  const location=await this.scope(req,this.db),{supplierQ,variantQ}=filters;
  const [suppliers,variants]=await Promise.all([
   this.db.procurementSupplier.findMany({where:{isActive:true,...(supplierQ?{OR:[{code:{contains:supplierQ,mode:"insensitive"}},{name:{contains:supplierQ,mode:"insensitive"}}]}:{})},select:{id:true,code:true,name:true},orderBy:[{name:"asc"},{id:"asc"}],take:51}),
   this.db.variant.findMany({where:{active:true,...(variantQ?{OR:[{sku:{contains:variantQ,mode:"insensitive"}},{name:{contains:variantQ,mode:"insensitive"}},{product:{name:{contains:variantQ,mode:"insensitive"}}}]}:{})},select:{id:true,sku:true,name:true,unit:true,product:{select:{name:true}}},orderBy:[{sku:"asc"},{id:"asc"}],take:51})
  ]);
  return {locationId:location.id,locationName:location.name,suppliers:suppliers.slice(0,50),variants:variants.slice(0,50).map(v=>({id:v.id,sku:v.sku,name:v.name,productName:v.product.name,unit:v.unit})),moreSuppliers:suppliers.length>50,moreVariants:variants.length>50};
 }
 private async activeInputs(tx:Tx,supplierId:string,ids:string[]){
  await tx.$queryRaw`SELECT id FROM "ProcurementSupplier" WHERE id=${supplierId} FOR SHARE`;
  const supplier=await tx.procurementSupplier.findUnique({where:{id:supplierId},select:{id:true,code:true,name:true,isActive:true}});
  if(!supplier?.isActive)throw new ApiProblem(409,"CONFLICT","Choose an active supplier.");
  if(ids.length===0||ids.length>50)throw new ApiProblem(409,"CONFLICT","Purchase lines could not be verified.");
  await tx.$queryRaw`SELECT id FROM "Variant" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR SHARE`;
  const variants=await tx.variant.findMany({where:{id:{in:ids},active:true},select:{id:true,sku:true,name:true,unit:true,product:{select:{name:true}}}});
  if(variants.length!==ids.length)throw new ApiProblem(409,"CONFLICT","One or more variants are unavailable for purchasing.");
  return {supplier,variants:new Map(variants.map(v=>[v.id,v]))};
 }
 private async draft(tx:Tx,input:ProcurementPoInput){
  const {supplier,variants}=await this.activeInputs(tx,input.supplierId,input.lines.map(l=>l.variantId));
  let totalMinor=0;
  const lines=input.lines.map(l=>{
   const variant=variants.get(l.variantId)!,quantity=new Prisma.Decimal(l.quantity);
   if(!["kg","litre"].includes(variant.unit)&&!quantity.isInteger())throw new ApiProblem(400,"VALIDATION_FAILED","This variant requires whole base units.");
   const amount=quantity.mul(l.unitCostMinor).toDecimalPlaces(0,Prisma.Decimal.ROUND_HALF_UP);
   if(amount.gt(terminalLimit))throw new ApiProblem(400,"VALIDATION_FAILED","Purchase line exceeds the supported value.");
   const lineTotalMinor=amount.toNumber();totalMinor+=lineTotalMinor;
   if(totalMinor>terminalLimit)throw new ApiProblem(400,"VALIDATION_FAILED","Purchase order exceeds the supported value.");
   return {id:randomUUID(),variantId:variant.id,sku:variant.sku,productName:variant.product.name,variantName:variant.name,unit:variant.unit,quantity,unitCostMinor:l.unitCostMinor,lineTotalMinor};
  });
  return {supplierId:supplier.id,supplierName:supplier.name,supplierCode:supplier.code,expectedOn:input.expectedOn?new Date(input.expectedOn+"T00:00:00.000Z"):null,note:input.note,totalMinor,lines};
 }
 private async mutate<T extends ProcurementPoOutcome|SupplierReturnOutcome|SupplierInvoiceEvidenceOutcome|PayablePolicyOutcome|PayablePostingOutcome>(req:AuthRequest,operation:string,key:string,payload:unknown,fn:(tx:Tx,location:{id:string;name:string})=>Promise<T>):Promise<T>{
  return this.db.$transaction(async tx=>{
   const location=await this.scope(req,tx,true),actorId=req.actor.id;
   const lock=JSON.stringify([actorId,operation,key]),hash=tokenHash(JSON.stringify({locationId:location.id,payload}));
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))`;
   const where={actorId_operation_key:{actorId,operation,key}};
   const prior=await tx.idempotency.findUnique({where});
   if(prior){if(prior.requestHash!==hash)throw new ApiProblem(409,"IDEMPOTENCY_CONFLICT","This key was already used for a different purchase action.");return prior.outcome as unknown as T;}
   const outcome=await fn(tx,location);
   await tx.idempotency.create({data:{actorId,operation,key,requestHash:hash,outcome:{id:outcome.id,reference:outcome.reference,version:outcome.version,status:outcome.status}}});
   await tx.auditEvent.create({data:{actorId,action:operation,entityId:outcome.id,requestId:req.requestId,details:{version:outcome.version,status:outcome.status,locationId:location.id}}});
   return outcome;
  },{timeout:15000});
 }
 async returnList(req:AuthRequest,q:string,page:number):Promise<SupplierReturnPage>{
  return this.db.$transaction(async tx=>{
   const loc=await this.scope(req,tx),pageSize=25;
   const rows=await tx.procurementSupplierReturn.findMany({where:{receiptLine:{receipt:{order:{locationId:loc.id}}},...(q?{OR:[{reference:{contains:q,mode:"insensitive"}},{receiptLine:{lotNumber:{contains:q,mode:"insensitive"}}},{receiptLine:{purchaseLine:{sku:{contains:q,mode:"insensitive"}}}},{receiptLine:{receipt:{order:{supplierName:{contains:q,mode:"insensitive"}}}}}]}:{})},include:{handover:true,creditNotes:{orderBy:[{recordedAt:"asc"},{id:"asc"}]},receiptLine:{include:{purchaseLine:true,receipt:{include:{order:true}}}}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize+1});
   return {locationId:loc.id,locationName:loc.name,q,page,pageSize,hasNext:rows.length>pageSize&&page<1000,limitReached:rows.length>pageSize&&page===1000,rows:rows.slice(0,pageSize).map(r=>({id:r.id,reference:r.reference,receiptLineId:r.receiptLineId,orderReference:r.receiptLine.receipt.order.reference,supplierName:r.receiptLine.receipt.order.supplierName,deliveryReference:r.receiptLine.receipt.deliveryReference,sku:r.receiptLine.purchaseLine.sku,productName:r.receiptLine.purchaseLine.productName,variantName:r.receiptLine.purchaseLine.variantName,unit:r.receiptLine.purchaseLine.unit,lotNumber:r.receiptLine.lotNumber,quantity:r.quantity.toString(),unitCostMinor:r.unitCostMinor,estimatedMinor:r.estimatedMinor,status:r.status as SupplierReturnStatus,version:r.version,reason:r.reason as SupplierReturnRow["reason"],note:r.note,createdAt:r.createdAt.toISOString(),decidedAt:r.decidedAt?.toISOString()??null,decisionNote:r.decisionNote,canDecide:r.status==="submitted"&&req.actor.role==="admin"&&r.requestedBy!==req.actor.id,canCancel:r.status==="submitted"&&r.requestedBy===req.actor.id||r.status==="approved"&&req.actor.role==="admin",canHandover:this.config.supplierHandoverEnabled&&r.status==="approved"&&req.actor.role==="inventory_manager"&&r.decidedBy!==req.actor.id, canRecordCredit:req.actor.role==="admin"&&r.status==="handed_over"&&!!r.handover&&r.creditNotes.length<25&&r.creditNotes.reduce((s,n)=>s+n.amountMinor,0)<r.estimatedMinor,creditedMinor:r.creditNotes.reduce((s,n)=>s+n.amountMinor,0),creditNotes:r.creditNotes.map(n=>({id:n.id,reference:n.reference,issuedOn:n.issuedOn.toISOString().slice(0,10),amountMinor:n.amountMinor,recordedAt:n.recordedAt.toISOString(),note:n.note})),handover:r.handover?{custodyReference:r.handover.custodyReference,handedOverAt:r.handover.handedOverAt.toISOString(),recordedAt:r.handover.recordedAt.toISOString(),beforeQuantity:r.handover.beforeQuantity.toString(),afterQuantity:r.handover.afterQuantity.toString(),note:r.handover.note}:null}))};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }
 private async returnLot(tx:Tx,lineId:string,locationId:string,quantity:Prisma.Decimal){
  const line=await tx.procurementMatchedReceiptLine.findFirst({where:{id:lineId,receipt:{order:{locationId}}},include:{purchaseLine:true,stockLot:{select:{positionId:true}}}});
  if(!line)throw new ApiProblem(404,"NOT_FOUND","Matched receipt line not found in this branch.");
  await tx.$queryRaw`SELECT id FROM "StockPosition" WHERE id=${line.stockLot.positionId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "StockLot" WHERE id=${line.stockLotId} FOR UPDATE`;
  const lot=await tx.stockLot.findUnique({where:{id:line.stockLotId},include:stocktakeLotInclude});
  if(!lot||lot.position.locationId!==locationId||lot.position.variantId!==line.purchaseLine.variantId||lot.kind!=="regular"||lot.unitCostMinor!==line.unitCostMinor)throw new ApiProblem(409,"CONFLICT","Original supplier lot identity or cost could not be verified.");
  if(!["kg","litre"].includes(line.purchaseLine.unit)&&!quantity.isInteger())throw new ApiProblem(400,"VALIDATION_FAILED","Whole base units are required.");
  const [held]=await tx.$queryRaw<{quantity:Prisma.Decimal}[]>`SELECT COALESCE(SUM(quantity),0) AS quantity FROM "Reservation" WHERE "lotId"=${lot.id} AND state='active' AND "expiresAt">now()`;
  const completed=await tx.procurementSupplierReturn.aggregate({where:{receiptLineId:line.id,status:"handed_over"},_sum:{quantity:true}});
  const remainingReceipt=line.quantity.minus(completed._sum.quantity??0);
  if(quantity.gt(remainingReceipt)||quantity.gt(lot.quantity.minus(held.quantity)))throw new ApiProblem(409,"CONFLICT","Return quantity exceeds original receipt or unreserved physical stock.");
  return {line,lot,baselineHash:stocktakeFingerprint(lot)};
 }
 async requestReturn(req:AuthRequest,input:SupplierReturnInput,key:string){
  return this.mutate<SupplierReturnOutcome>(req,"procurement.supplier_return_requested",key,input,async(tx,loc)=>{
   const quantity=new Prisma.Decimal(input.quantity),{line,baselineHash}=await this.returnLot(tx,input.receiptLineId,loc.id,quantity);
   if(await tx.procurementSupplierReturn.findFirst({where:{receiptLineId:line.id,status:{in:["submitted","approved"]}},select:{id:true}}))throw new ApiProblem(409,"CONFLICT","This receipt lot already has an active return request.");
   const estimatedMinor=quantity.mul(line.unitCostMinor).toDecimalPlaces(0,Prisma.Decimal.ROUND_HALF_UP);
   if(estimatedMinor.gt(terminalLimit))throw new ApiProblem(400,"VALIDATION_FAILED","Return cost exceeds supported value.");
   const id=randomUUID(),reference="SR-"+id.toUpperCase();
   await tx.procurementSupplierReturn.create({data:{id,reference,receiptLineId:line.id,quantity,unitCostMinor:line.unitCostMinor,estimatedMinor:estimatedMinor.toNumber(),baselineHash,reason:input.reason,note:input.note,requestedBy:req.actor.id}});
   return {id,reference,status:"submitted",version:1};
  });
 }
 async returnAction(req:AuthRequest,id:string,input:SupplierReturnAction,key:string){
  return this.mutate<SupplierReturnOutcome>(req,"procurement.supplier_return_"+input.action,key,{id,input},async(tx,loc)=>{
   await tx.$queryRaw`SELECT r.id FROM "ProcurementSupplierReturn" r JOIN "ProcurementMatchedReceiptLine" l ON l.id=r."receiptLineId" JOIN "ProcurementMatchedReceipt" m ON m.id=l."receiptId" JOIN "ProcurementPurchaseOrder" p ON p.id=m."orderId" WHERE r.id=${id} AND p."locationId"=${loc.id} FOR UPDATE OF r`;
   const r=await tx.procurementSupplierReturn.findFirst({where:{id,receiptLine:{receipt:{order:{locationId:loc.id}}}}});
   if(!r)throw new ApiProblem(404,"NOT_FOUND","Supplier return request not found.");
   if(r.version!==input.version)throw new ApiProblem(409,"CONFLICT","Supplier return revision changed.");
   const maker=r.requestedBy===req.actor.id;
   let status:SupplierReturnStatus;
   if(input.action==="cancel"){
    if(!(r.status==="submitted"&&maker||r.status==="approved"&&req.actor.role==="admin"))throw new ApiProblem(403,"FORBIDDEN","This request cannot be cancelled by this actor.");
    status="cancelled";
   }else{
    if(req.actor.role!=="admin"||maker)throw new ApiProblem(403,"FORBIDDEN","An independent administrator must decide supplier returns.");
    if(r.status!=="submitted")throw new ApiProblem(409,"CONFLICT","Only submitted returns may be decided.");
    if(input.action==="approve"){
     const current=await this.returnLot(tx,r.receiptLineId,loc.id,r.quantity);
     if(current.baselineHash!==r.baselineHash)throw new ApiProblem(409,"CONFLICT","Lot state or movement history changed; reject and prepare fresh evidence.");
    }
    status=input.action==="approve"?"approved":"rejected";
   }
   await tx.procurementSupplierReturn.update({where:{id},data:{status,version:{increment:1},decidedBy:req.actor.id,decidedAt:new Date(),decisionNote:input.note}});
   return {id,reference:r.reference,status,version:r.version+1};
  });
 }
 async recordHandover(req:AuthRequest,id:string,input:SupplierHandoverInput,key:string){
  if(!this.config.supplierHandoverEnabled)throw new ApiProblem(503,"FEATURE_DISABLED","Supplier handover commands are not enabled.");
  if(req.actor.role!=="inventory_manager")throw new ApiProblem(403,"FORBIDDEN","A branch inventory manager must witness and record physical handover.");
  return this.mutate<SupplierReturnOutcome>(req,"procurement.supplier_return_handed_over",key,{id,input},async(tx,loc)=>{
   await tx.$queryRaw`SELECT r.id FROM "ProcurementSupplierReturn" r JOIN "ProcurementMatchedReceiptLine" l ON l.id=r."receiptLineId" JOIN "ProcurementMatchedReceipt" m ON m.id=l."receiptId" JOIN "ProcurementPurchaseOrder" p ON p.id=m."orderId" WHERE r.id=${id} AND p."locationId"=${loc.id} FOR UPDATE OF r`;
   const r=await tx.procurementSupplierReturn.findFirst({where:{id,receiptLine:{receipt:{order:{locationId:loc.id}}}},include:{handover:true}});
   if(!r)throw new ApiProblem(404,"NOT_FOUND","Supplier return request not found.");
   if(r.status!=="approved"||r.version!==input.version||r.handover||!r.decidedAt||!r.decidedBy)throw new ApiProblem(409,"CONFLICT","A current approved return without handover evidence is required.");
   if(r.decidedBy===req.actor.id)throw new ApiProblem(403,"FORBIDDEN","The physical witness must be independent of approval.");
   const handedOverAt=new Date(input.handedOverAt),now=new Date();
   if(!Number.isFinite(handedOverAt.getTime())||handedOverAt<r.decidedAt||handedOverAt>now||now.getTime()-handedOverAt.getTime()>15*60*1000)throw new ApiProblem(400,"VALIDATION_FAILED","Record a witnessed handover within 15 minutes, after approval and not in the future.");
   const current=await this.returnLot(tx,r.receiptLineId,loc.id,r.quantity);
   if(current.baselineHash!==r.baselineHash||current.line.unitCostMinor!==r.unitCostMinor)throw new ApiProblem(409,"CONFLICT","Approved lot evidence is stale. Stop handover and request a fresh review.");
   const after=current.lot.quantity.minus(r.quantity);
   const receipt=await tx.stockReceipt.create({data:{receivedBy:req.actor.id,poRef:"SR:"+r.id,note:"Witnessed supplier return handover"}});
   await tx.stockLot.update({where:{id:current.lot.id},data:{quantity:after}});
   await tx.stockMovement.create({data:{lotId:current.lot.id,receiptId:receipt.id,delta:r.quantity.negated(),resultingQty:after,actorId:req.actor.id,reason:"supplier_return"}});
   await tx.procurementSupplierHandover.create({data:{returnId:r.id,stockReceiptId:receipt.id,custodyReference:input.custodyReference,handedOverAt,recordedBy:req.actor.id,recordedAt:now,note:input.note,beforeQuantity:current.lot.quantity,afterQuantity:after}});
   await tx.procurementSupplierReturn.update({where:{id:r.id},data:{status:"handed_over",version:{increment:1}}});
   await tx.outboxEvent.create({data:{type:"inventory.supplier_return_handed_over",aggregateId:r.id,payload:{returnId:r.id,lotId:current.lot.id,locationId:loc.id,quantity:r.quantity.toString(),afterQuantity:after.toString()}}});
   return {id:r.id,reference:r.reference,status:"handed_over",version:r.version+1};
  });
 }
 async recordSupplierCredit(req:AuthRequest,id:string,input:SupplierCreditNoteInput,key:string){
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Only an administrator may record a supplier credit document.");
  return this.mutate<SupplierReturnOutcome>(req,"procurement.supplier_credit_evidence_recorded",key,{id,input},async(tx,loc)=>{
   await tx.$queryRaw`SELECT r.id FROM "ProcurementSupplierReturn" r JOIN "ProcurementMatchedReceiptLine" l ON l.id=r."receiptLineId" JOIN "ProcurementMatchedReceipt" m ON m.id=l."receiptId" JOIN "ProcurementPurchaseOrder" p ON p.id=m."orderId" WHERE r.id=${id} AND p."locationId"=${loc.id} FOR UPDATE OF r`;
   const r=await tx.procurementSupplierReturn.findFirst({where:{id,receiptLine:{receipt:{order:{locationId:loc.id}}}},include:{handover:true,receiptLine:{include:{receipt:{include:{order:true}}}}}});
   if(!r)throw new ApiProblem(404,"NOT_FOUND","Supplier return not found in this branch.");
   if(r.status!=="handed_over"||!r.handover||r.version!==input.version)throw new ApiProblem(409,"CONFLICT","A current completed physical return is required.");
   const issuedOn=new Date(input.issuedOn+"T00:00:00Z"),today=new Date().toISOString().slice(0,10);
   if(!Number.isFinite(issuedOn.getTime())||issuedOn.toISOString().slice(0,10)!==input.issuedOn||input.issuedOn<r.handover.handedOverAt.toISOString().slice(0,10)||input.issuedOn>today)throw new ApiProblem(400,"VALIDATION_FAILED","Credit-note issue date must be on or after handover and no later than today.");
   const supplierId=r.receiptLine.receipt.order.supplierId,normalizedReference=input.reference.replace(/\s+/g," ").toUpperCase();
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["supplier-credit",supplierId,normalizedReference])},0))`;
   if(await tx.procurementSupplierCreditNote.findUnique({where:{supplierId_normalizedReference:{supplierId,normalizedReference}}}))throw new ApiProblem(409,"CONFLICT","This supplier credit document reference is already recorded.");
   const recorded=await tx.procurementSupplierCreditNote.aggregate({where:{returnId:r.id},_sum:{amountMinor:true},_count:{_all:true}});
   if(recorded._count._all>=25||input.amountMinor>r.estimatedMinor-(recorded._sum.amountMinor??0))throw new ApiProblem(409,"CONFLICT","Credit evidence exceeds the uncredited original cost or document limit. Refer tax and other discrepancies to financial reconciliation.");
   await tx.procurementSupplierCreditNote.create({data:{returnId:r.id,supplierId,reference:input.reference,normalizedReference,issuedOn,amountMinor:input.amountMinor,recordedBy:req.actor.id,note:input.note}});
   await tx.procurementSupplierReturn.update({where:{id:r.id},data:{version:{increment:1}}});
   return {id:r.id,reference:r.reference,status:"handed_over",version:r.version+1};
  });
 }
 async recordSupplierInvoice(req:AuthRequest,id:string,input:SupplierInvoiceEvidenceInput,key:string){
  if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Only an administrator may verify supplier invoices.");
  return this.mutate<SupplierInvoiceEvidenceOutcome>(req,"procurement.supplier_invoice_evidence_recorded",key,{id,input},async(tx,loc)=>{
   await tx.$queryRaw`SELECT m.id FROM "ProcurementMatchedReceipt" m JOIN "ProcurementPurchaseOrder" p ON p.id=m."orderId" WHERE m.id=${id} AND p."locationId"=${loc.id} FOR UPDATE OF m`;
   const receipt=await tx.procurementMatchedReceipt.findFirst({where:{id,order:{locationId:loc.id}},include:{order:true,lines:{include:{purchaseLine:true}},invoiceEvidence:true}});
   if(!receipt)throw new ApiProblem(404,"NOT_FOUND","Matched receipt not found in this branch.");
   if(receipt.invoiceEvidence)throw new ApiProblem(409,"CONFLICT","An invoice is already recorded for this receipt.");
   if(!receipt.lines.length||receipt.lines.some(l=>l.purchaseLine.orderId!==receipt.orderId||l.unitCostMinor!==l.purchaseLine.unitCostMinor))throw new ApiProblem(409,"CONFLICT","Original purchasing evidence is inconsistent.");
   const total=matchedInvoiceValue(receipt.lines);
   if(total.lte(0)||total.gt(terminalLimit)||!total.eq(input.amountMinor))throw new ApiProblem(409,"CONFLICT","Invoice does not match received quantities at approved costs. Tax, discounts, delivery charges and multi-receipt invoices require reconciliation.");
   const today=new Date().toISOString().slice(0,10),issuedOn=new Date(input.issuedOn+"T00:00:00Z"),dueOn=input.dueOn?new Date(input.dueOn+"T00:00:00Z"):null;
   if(input.issuedOn>today||input.issuedOn<receipt.order.createdAt.toISOString().slice(0,10)||(input.dueOn&&input.dueOn<input.issuedOn))throw new ApiProblem(400,"VALIDATION_FAILED","Issue date must be within the order period and due date cannot precede issue date.");
   const supplierId=receipt.order.supplierId,normalizedReference=input.reference.replace(/\s+/g," ").toUpperCase();
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(["supplier-invoice",supplierId,normalizedReference])},0))`;
   if(await tx.procurementSupplierInvoice.findUnique({where:{supplierId_normalizedReference:{supplierId,normalizedReference}}}))throw new ApiProblem(409,"CONFLICT","This supplier invoice reference is already recorded.");
   const invoice=await tx.procurementSupplierInvoice.create({data:{receiptId:id,supplierId,reference:input.reference,normalizedReference,issuedOn,dueOn,amountMinor:input.amountMinor,note:input.note,recordedBy:req.actor.id}});
   return {id:invoice.id,reference:invoice.reference,status:"recorded",version:1};
  });
 }
 private async locked(tx:Tx,id:string,locationId:string,version:number){
  await tx.$queryRaw`SELECT id FROM "ProcurementPurchaseOrder" WHERE id=${id} AND "locationId"=${locationId} FOR UPDATE`;
  const row=await tx.procurementPurchaseOrder.findFirst({where:{id,locationId},include:{lines:true,transmission:true}});
  if(!row)throw new ApiProblem(404,"NOT_FOUND","Purchase order not found.");
  if(row.version!==version)throw new ApiProblem(409,"CONFLICT","Purchase order changed. Refresh and review again.");
  return row;
 }
 async create(req:AuthRequest,input:ProcurementPoInput,key:string){
  return this.mutate<ProcurementPoOutcome>(req,"procurement.purchase_created",key,input,async(tx,location)=>{
   const {lines,...header}=await this.draft(tx,input),id=randomUUID(),reference="PO-"+id.toUpperCase();
   await tx.procurementPurchaseOrder.create({data:{id,reference,...header,locationId:location.id,locationName:location.name,createdBy:req.actor.id,lines:{create:lines}}});
   return {id,reference,version:1,status:"draft"};
  });
 }
 async update(req:AuthRequest,id:string,input:ProcurementPoUpdate,key:string){
  return this.mutate<ProcurementPoOutcome>(req,"procurement.purchase_updated",key,{id,input},async(tx,location)=>{
   const row=await this.locked(tx,id,location.id,input.version);
   if(row.createdBy!==req.actor.id)throw new ApiProblem(403,"FORBIDDEN","Only the creator can edit this draft.");
   if(row.status!=="draft")throw new ApiProblem(409,"CONFLICT","Submitted and decided orders cannot be edited.");
   const {lines,...header}=await this.draft(tx,input);
   await tx.procurementPurchaseLine.deleteMany({where:{orderId:id}});
   await tx.procurementPurchaseLine.createMany({data:lines.map(l=>({...l,orderId:id}))});
   await tx.procurementPurchaseOrder.update({where:{id},data:{...header,version:{increment:1}}});
   return {id,reference:row.reference,version:row.version+1,status:"draft"};
  });
 }
 async action(req:AuthRequest,id:string,input:ProcurementPoAction,key:string){
  return this.mutate<ProcurementPoOutcome>(req,"procurement.purchase_"+input.action,key,{id,input},async(tx,location)=>{
   const row=await this.locked(tx,id,location.id,input.version),maker=row.createdBy===req.actor.id;
   const now=new Date();let status:ProcurementPoStatus;
   const data:Prisma.ProcurementPurchaseOrderUpdateInput={version:{increment:1}};
   if(input.action==="record_sent"){
    if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required to record supplier transmission.");
    if(row.status!=="approved"||!row.decidedAt||row.transmission)throw new ApiProblem(409,"CONFLICT","Only an approved order without transmission evidence may be recorded.");
    const sentAt=new Date(input.sentAt);
    if(!Number.isFinite(sentAt.getTime())||sentAt<row.decidedAt||sentAt>now)
      throw new ApiProblem(400,"VALIDATION_FAILED","Transmission time must be between approval and now.");
    await tx.procurementPurchaseTransmission.create({data:{id:randomUUID(),orderId:id,channel:input.channel,reference:input.reference,note:input.note,sentAt,recordedAt:now,recordedBy:req.actor.id}});
    status="approved";
   }else if(input.action==="submit"){
    if(!maker)throw new ApiProblem(403,"FORBIDDEN","Only the creator can submit this draft.");
    if(row.status!=="draft")throw new ApiProblem(409,"CONFLICT","Only a draft can be submitted.");
    if(row.expectedOn&&row.expectedOn.toISOString().slice(0,10)<now.toISOString().slice(0,10))throw new ApiProblem(409,"CONFLICT","Review the expected delivery date.");
    await this.activeInputs(tx,row.supplierId,row.lines.map(l=>l.variantId));
    status="submitted";data.submittedAt=now;data.submissionNote=input.note;
   }else if(input.action==="cancel"){
    if(!maker)throw new ApiProblem(403,"FORBIDDEN","Only the creator can cancel this order.");
    if(!["draft","submitted"].includes(row.status))throw new ApiProblem(409,"CONFLICT","Only a draft or submitted order can be cancelled.");
    status="cancelled";data.decidedBy=req.actor.id;data.decidedAt=now;data.decisionNote=input.note;
   }else{
    if(req.actor.role!=="admin"||maker)throw new ApiProblem(403,"FORBIDDEN","An independent administrator must decide this order.");
    if(row.status!=="submitted")throw new ApiProblem(409,"CONFLICT","Only a submitted order can be decided.");
    if(input.action==="approve"){
     if(row.expectedOn&&row.expectedOn.toISOString().slice(0,10)<now.toISOString().slice(0,10))throw new ApiProblem(409,"CONFLICT","Expected delivery date has passed. Reject and prepare a new draft.");
     await this.activeInputs(tx,row.supplierId,row.lines.map(l=>l.variantId));
    }
    status=input.action==="approve"?"approved":"rejected";data.decidedBy=req.actor.id;data.decidedAt=now;data.decisionNote=input.note;
   }
   await tx.procurementPurchaseOrder.update({where:{id},data:{...data,status}});
   return {id,reference:row.reference,version:row.version+1,status};
  });
 }
}
