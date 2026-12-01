import {z} from "zod";
const count=z.number().int().min(0).max(2147483647);
const channel=z.strictObject({channel:z.enum(["sms","email","whatsapp"]),total:count,pending:count,acceptedAwaitingDelivery:count,outcomeUnknown:count,attemptStarted:count,otherSending:count,delivered:count,failed:count,suppressed:count}).superRefine((v,ctx)=>{
 const sum=v.pending+v.acceptedAwaitingDelivery+v.outcomeUnknown+v.attemptStarted+v.otherSending+v.delivered+v.failed+v.suppressed;
 if(sum!==v.total)ctx.addIssue({code:"custom",message:"Inconsistent message evidence totals."});
});
export const operationalEvidenceSchema=z.strictObject({
 asOf:z.iso.datetime(),scope:z.literal("connected_database_current"),
 messages:z.array(channel).length(3).refine(v=>new Set(v.map(x=>x.channel)).size===3),
 expiredClaims:z.strictObject({reservationRows:count,paidProjectionOrders:count,pendingPaymentOrders:count,otherOrders:count,missingOrderRows:count,nonOrderRows:count}),
 payments:z.strictObject({pendingAttempts:count,settlementExceptions:count,ordersRequiringReview:count})
});
export type OperationalEvidence=z.infer<typeof operationalEvidenceSchema>;
