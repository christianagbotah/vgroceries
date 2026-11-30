
import {z} from "zod";
const id=z.string().trim().min(1).max(128);
const reference=id.refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
const note=z.string().trim().min(8).max(500).refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
const evidence={reference,note,confirmed:z.literal(true)};
const account=z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/);
export const transferAccountingRoles=["sourceInventory","destinationInventory","quarantineInventory","inventoryLoss","inventoryRounding"] as const;
const accounts=z.strictObject({sourceInventory:account,destinationInventory:account,quarantineInventory:account,inventoryLoss:account,inventoryRounding:account,inventoryInTransit:account.optional()}).refine(a=>{const codes=Object.values(a).filter((v):v is string=>typeof v==="string");return new Set(codes.map(c=>c.toUpperCase())).size===codes.length;});
export const transferJournalCommandSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("submit_period"),from:z.iso.date(),to:z.iso.date(),accounts,...evidence}),
 z.strictObject({action:z.literal("decide_period"),periodId:id,outcome:z.enum(["approved","rejected"]),...evidence}),
 z.strictObject({action:z.literal("close_period"),periodId:id,...evidence}),
 z.strictObject({action:z.literal("submit_journal"),periodId:id,postingOn:z.iso.date(),...evidence}),
 z.strictObject({action:z.literal("submit_reversal"),periodId:id,originalId:id,postingOn:z.iso.date(),...evidence}),
 z.strictObject({action:z.literal("decide_journal"),journalId:id,outcome:z.enum(["approved","rejected"]),...evidence}),
]);
export type TransferJournalCommand=z.infer<typeof transferJournalCommandSchema>;
const moneyPattern=/^(0|[1-9]\d{0,18})$/;
const money=z.string().regex(moneyPattern).refine(s=>moneyPattern.test(s)&&BigInt(s)<=BigInt("9223372036854775807"));
export const transferJournalLineSchema=z.strictObject({role:z.enum(transferAccountingRoles),accountCode:account,debitMinor:money,creditMinor:money}).refine(l=>(l.debitMinor==="0")!==(l.creditMinor==="0"));
const decision=z.object({id,outcome:z.enum(["approved","rejected"]),reviewedBy:id,reference,note,decidedAt:z.iso.datetime()});
const closure=z.object({id,closedBy:id,reference,note,closedAt:z.iso.datetime()});
export const transferJournalWorkspaceSchema=z.object({
 transferId:id,sourceId:id,destinationId:id,actorId:id,commandsEnabled:z.boolean(),closed:z.boolean(),
 periods:z.array(z.object({id,from:z.iso.date(),to:z.iso.date(),accounts,reference,note,requestedBy:id,requestedAt:z.iso.datetime(),decision:decision.nullable(),closure:closure.nullable()})).max(100),
 journals:z.array(z.object({id,periodId:id,kind:z.enum(["original","reversal"]),reversalOfId:id.nullable(),postingOn:z.iso.date(),lines:z.array(transferJournalLineSchema).max(5),totalMinor:money,reference,note,requestedBy:id,requestedAt:z.iso.datetime(),decision:decision.nullable()})).max(100),
 externalPostingCreated:z.literal(false),fundsMoved:z.literal(false),
}).refine(w=>w.sourceId!==w.destinationId&&w.journals.every(j=>{
 if(!moneyPattern.test(j.totalMinor)||j.lines.some(l=>!moneyPattern.test(l.debitMinor)||!moneyPattern.test(l.creditMinor)))return false;
 const d=j.lines.reduce((s,l)=>s+BigInt(l.debitMinor),BigInt(0)),c=j.lines.reduce((s,l)=>s+BigInt(l.creditMinor),BigInt(0));
 return d===c&&d===BigInt(j.totalMinor)&&new Set(j.lines.map(l=>l.role)).size===j.lines.length&&new Set(j.lines.map(l=>l.accountCode.toUpperCase())).size===j.lines.length;
}));
export type TransferJournalWorkspace=z.infer<typeof transferJournalWorkspaceSchema>;
