import {Inject,Injectable} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {operationalEvidenceSchema,type OperationalEvidence} from "@variety/contracts";
import type {ReportBundleView} from "@variety/contracts";
import {API_CONFIG,type ApiConfig} from "../config";
import {Database} from "../database/database";
import {ApiProblem} from "../http/errors";

export type ReportRange={from:string;to:string;start:Date;end:Date;days:number};
const integer=(value:unknown)=>{
 const n=Number(value??0);
 if(!Number.isSafeInteger(n))throw new ApiProblem(409,"REPORT_INTEGRITY","A total exceeds supported precision.");
 return n;
};
const quantity=(value:unknown)=>{
 const n=Number(value??0);
 if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER/1000)throw new ApiProblem(409,"REPORT_INTEGRITY","A quantity exceeds supported precision.");
 return n;
};
@Injectable()
export class AdminReportsService{
 constructor(private readonly db:Database,@Inject(API_CONFIG)private readonly config:ApiConfig){}

 async operationalEvidence():Promise<OperationalEvidence>{
  return this.db.$transaction(async tx=>{
   // This is an all-time current-state exception snapshot, not a dated sales report.
   // No customer identity, message contents, destinations, provider IDs or amounts.
   await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
   const [clock]=await tx.$queryRaw<Array<{asOf:Date}>>`SELECT now() AS "asOf"`;
   const messages=await tx.$queryRaw<OperationalEvidence["messages"]>`
    WITH channels(channel) AS (VALUES ('sms'),('email'),('whatsapp'))
    SELECT c.channel,count(m.id)::int AS total,
     count(m.id) FILTER(WHERE m.status='pending')::int AS pending,
     count(m.id) FILTER(WHERE m.status='sending' AND m."lastErrorCode"='accepted_awaiting_delivery')::int AS "acceptedAwaitingDelivery",
     count(m.id) FILTER(WHERE m.status='sending' AND m."lastErrorCode"='provider_outcome_unknown')::int AS "outcomeUnknown",
     count(m.id) FILTER(WHERE m.status='sending' AND m."lastErrorCode"='attempt_started')::int AS "attemptStarted",
     count(m.id) FILTER(WHERE m.status='sending' AND (m."lastErrorCode" IS NULL OR m."lastErrorCode" NOT IN ('accepted_awaiting_delivery','provider_outcome_unknown','attempt_started')))::int AS "otherSending",
     count(m.id) FILTER(WHERE m.status='delivered')::int AS delivered,
     count(m.id) FILTER(WHERE m.status='failed')::int AS failed,
     count(m.id) FILTER(WHERE m.status='suppressed')::int AS suppressed
    FROM channels c LEFT JOIN "CustomerMessageDelivery" m ON m.channel=c.channel GROUP BY c.channel ORDER BY c.channel`;
   const [expiredClaims]=await tx.$queryRaw<Array<OperationalEvidence["expiredClaims"]>>`
    SELECT count(*)::int AS "reservationRows",
     count(DISTINCT o.id) FILTER(WHERE o."paymentStatus"='succeeded')::int AS "paidProjectionOrders",
     count(DISTINCT o.id) FILTER(WHERE o."paymentStatus"='pending')::int AS "pendingPaymentOrders",
     count(DISTINCT o.id) FILTER(WHERE o."paymentStatus" NOT IN ('succeeded','pending'))::int AS "otherOrders",
     count(*) FILTER(WHERE r."claimType"='order' AND o.id IS NULL)::int AS "missingOrderRows",
     count(*) FILTER(WHERE r."claimType"<>'order')::int AS "nonOrderRows"
    FROM "Reservation" r LEFT JOIN "Order" o ON r."claimType"='order' AND o.id=r."claimId"
    WHERE r.state='active' AND r."expiresAt"<=now()`;
   const [payments]=await tx.$queryRaw<Array<OperationalEvidence["payments"]>>`
    SELECT (SELECT count(*)::int FROM "PaymentAttempt" WHERE status='pending') AS "pendingAttempts",
     (SELECT count(*)::int FROM "PaymentAttempt" WHERE "settlementState"='exception') AS "settlementExceptions",
     (SELECT count(*)::int FROM "Order" WHERE "paymentStatus"='requires_review') AS "ordersRequiringReview"`;
   return operationalEvidenceSchema.parse({asOf:clock.asOf.toISOString(),scope:"connected_database_current",messages,expiredClaims,payments});
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
 }

 async view(range:ReportRange):Promise<ReportBundleView>{
  const {from,to,start,end,days}=range;
  const location=this.config.stockLocationId;
  const posLocation=this.config.commerce?.locationId??location;
  const now=new Date();
  // Read a consistent snapshot, without loading customer or payment credentials.
  return this.db.$transaction(async tx=>{
   const online=await tx.$queryRaw<Array<{day:string;orders:bigint;gross:bigint}>>`
    SELECT to_char("createdAt" AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,
     count(*) AS orders,COALESCE(sum(CASE WHEN "paymentStatus" IN ('succeeded','partially_refunded','refunded') THEN "totalMinor" ELSE 0 END),0)::bigint AS gross
    FROM "Order" WHERE "marketCountry"='GH' AND currency='GHS' AND channel='online'
      AND "fulfilmentStatus"<>'cancelled' AND "createdAt">=${start} AND "createdAt"<${end}
    GROUP BY 1 ORDER BY 1`;
   const counter=await tx.$queryRaw<Array<{day:string;sales:bigint;gross:bigint}>>`
    SELECT to_char("createdAt" AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,
     count(*) AS sales,COALESCE(sum("subtotalMinor"),0)::bigint AS gross
    FROM "PosCashSale" WHERE "locationId"=${posLocation} AND "createdAt">=${start} AND "createdAt"<${end}
     AND "cashCountConfirmed" AND "goodsHandedOver" GROUP BY 1 ORDER BY 1`;
   const salesByDay=Array.from({length:days},(_,i)=>{
    const date=new Date(start.getTime()+i*86400000).toISOString().slice(0,10);
    const a=online.find(r=>r.day===date),b=counter.find(r=>r.day===date);
    return {date,onlineMinor:integer(a?.gross),posMinor:integer(b?.gross),orders:integer(a?.orders)+integer(b?.sales)};
   });
   const lines=await tx.$queryRaw<Array<{name:string;variant:string;unit:string;qty:Prisma.Decimal;gross:bigint}>>`
    SELECT name,variant,unit,sum(qty) AS qty,sum(gross)::bigint AS gross FROM (
     SELECT l."variantId" AS sku,l."productName" AS name,l."variantName" AS variant,l.unit,l.quantity AS qty,l."lineTotalMinor" AS gross
     FROM "OrderLine" l JOIN "Order" o ON o.id=l."orderId"
     WHERE o."marketCountry"='GH' AND o.currency='GHS' AND o.channel='online'
      AND o."paymentStatus" IN ('succeeded','partially_refunded','refunded') AND o."fulfilmentStatus"<>'cancelled'
      AND o."createdAt">=${start} AND o."createdAt"<${end}
     UNION ALL
     SELECT l."variantId",l."productName",l."variantName",l.unit,l.quantity,l."lineTotalMinor"
     FROM "PosCashReceiptLine" l JOIN "PosCashSale" s ON s.id=l."saleId"
     WHERE s."locationId"=${posLocation} AND s."createdAt">=${start} AND s."createdAt"<${end} AND s."cashCountConfirmed" AND s."goodsHandedOver"
    ) lines GROUP BY sku,name,variant,unit ORDER BY gross DESC,sku,name,variant,unit LIMIT 10`;
   const market={marketCountry:"GH",currency:"GHS"};
   const period={gte:start,lt:end};
   const [fulfilment,delivery,claims,payments,refunds,undatedRefunds,missingReceipts,lastClosed]=await Promise.all([
    tx.order.groupBy({by:["fulfilmentStatus"],where:{...market,channel:"online",createdAt:period},_count:{_all:true}}),
    tx.deliveryJob.groupBy({by:["status"],where:{order:market,createdAt:period},_count:{_all:true}}),
    tx.customerReturnClaim.groupBy({by:["status"],where:{order:market,createdAt:period},_count:{_all:true}}),
    tx.paymentAttempt.groupBy({by:["settlementState"],where:{currency:"GHS",order:market,createdAt:period},_count:{_all:true}}),
    tx.refund.aggregate({where:{currency:"GHS",order:market,status:"succeeded",resolvedAt:period},_sum:{amountMinor:true}}),
    tx.refund.count({where:{currency:"GHS",order:market,status:"succeeded",resolvedAt:null}}),
    tx.posCashSale.count({where:{locationId:posLocation,createdAt:period,cashCountConfirmed:true,goodsHandedOver:true,receiptLines:{none:{}}}}),
    tx.cashierTillSession.findFirst({where:{locationId:posLocation,status:"closed"},orderBy:[{closedAt:"desc"},{id:"desc"}],select:{closingDifferenceMinor:true}}),
   ]);
   const [stock]=await tx.$queryRaw<Array<{units:Prisma.Decimal;zero:bigint;low:bigint}>>`
    SELECT COALESCE(sum(a."availableToSell"),0) AS units,
      count(*) FILTER(WHERE a."availableToSell"<=0) AS zero,
      count(*) FILTER(WHERE a."availableToSell">0 AND a."availableToSell"<=3) AS low
    FROM variant_availability a JOIN "Variant" v ON v.id=a."variantId" WHERE a."locationId"=${location} AND v.active`;
   const [cost]=await tx.$queryRaw<Array<{cost:bigint;unknown:bigint}>>`
    SELECT COALESCE(sum(round(l.quantity*l."unitCostMinor")),0)::bigint AS cost,
     count(*) FILTER(WHERE l."unitCostMinor" IS NULL) AS unknown
    FROM "StockLot" l JOIN "StockPosition" p ON p.id=l."positionId" JOIN "Variant" v ON v.id=p."variantId"
    WHERE p."locationId"=${location} AND v.active AND l.kind='regular' AND NOT l.quarantined AND l.quantity>0
     AND (l."expiryDate" IS NULL OR l."expiryDate">(${now}::timestamptz AT TIME ZONE 'UTC')::date)`;
   const tills=await tx.$queryRaw<Array<{expected:bigint;unknown:bigint}>>`
    SELECT (t."openingFloatMinor"+COALESCE((SELECT sum(CASE WHEN m.kind='cash_in' THEN m."amountMinor" WHEN m.kind IN ('cash_out','drop') THEN -m."amountMinor" ELSE 0 END) FROM "CashierTillMovement" m WHERE m."sessionId"=t.id),0)
      +COALESCE((SELECT sum(s."subtotalMinor") FROM "PosCashSale" s WHERE s."tillSessionId"=t.id),0))::bigint AS expected,
      (SELECT count(*) FROM "CashierTillMovement" m WHERE m."sessionId"=t.id AND m.kind NOT IN ('cash_in','cash_out','drop')) AS unknown
    FROM "CashierTillSession" t WHERE t."locationId"=${posLocation} AND t.status='open'`;
   if(tills.some(t=>integer(t.unknown)>0||integer(t.expected)<0||integer(t.expected)>100000000)||lastClosed&&lastClosed.closingDifferenceMinor===null)
    throw new ApiProblem(409,"REPORT_INTEGRITY","A till requires reconciliation before its report can be displayed.");
   const pending=claims.find(r=>r.status==="requested")?._count._all??0;
   const total=claims.reduce((n,r)=>n+r._count._all,0);
   const paymentCounts=Object.fromEntries(payments.map(r=>[r.settlementState,r._count._all]));
   return {salesByDay,topProducts:lines.map(r=>({name:r.name,variant:r.variant+" · "+r.unit,qty:quantity(r.qty),revenueMinor:integer(r.gross)})),
    fulfilmentCounts:Object.fromEntries(fulfilment.map(r=>[r.fulfilmentStatus,r._count._all])),
    deliveryCounts:Object.fromEntries(delivery.map(r=>[r.status,r._count._all])),
    returnsSummary:{total,pending,resolved:total-pending,refundedMinor:integer(refunds._sum.amountMinor)},
    cashSummary:{openSessions:tills.length,expectedMinor:integer(tills.reduce((n,r)=>n+integer(r.expected),0)),lastClosedDiffMinor:lastClosed?.closingDifferenceMinor??0},
    stockValue:{costBasisMinor:integer(cost.cost),sellableUnits:quantity(stock.units),zeroVariants:integer(stock.zero),lowVariants:integer(stock.low)},
    paymentsReconciliation:{settled:(paymentCounts.settled??0)+(paymentCounts.reconciled??0),unsettled:paymentCounts.unsettled??0,exceptions:paymentCounts.exception??0},
    reportScope:{from,to,generatedAt:now.toISOString(),country:"GH" as const,currency:"GHS" as const,stockLocationId:location,posLocationId:posLocation,unknownCostLots:integer(cost.unknown),missingPosReceiptCount:missingReceipts,lastClosedExists:!!lastClosed,undatedRefundCount:undatedRefunds}};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:15000});
 }
}
