import {z} from "zod";
import {transferJournalLineSchema} from "./transfer-journal";
const id=z.string().trim().min(1).max(128), day=z.iso.date(), amount=z.string().regex(/^(0|[1-9]\d{0,18})$/);
const reference=id.refine(s=>!/[\u0000-\u001f\u007f]/.test(s)),note=z.string().trim().min(8).max(500).refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
const evidence={reference,note,confirmed:z.literal(true)};
export const transferCustodyJournalCommandSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("submit"),custodyDecisionId:id,periodId:id,...evidence}),
 z.strictObject({action:z.literal("reverse"),journalId:id,periodId:id,postingOn:day,...evidence}),
 z.strictObject({action:z.literal("decide"),journalId:id,outcome:z.enum(["approved","rejected"]),...evidence})
]);
export type TransferCustodyJournalCommand=z.infer<typeof transferCustodyJournalCommandSchema>;
const source=z.strictObject({custodyDecisionId:id,dispositionId:id,action:z.enum(["release","dispose"]),nominalMinor:amount,resolvedOn:day,admissionId:id.nullable(),admissionKind:z.enum(["aggregate","event"]).nullable(),periodId:id.nullable(),activeJournalId:id.nullable()});
const period=z.strictObject({id,from:day,to:day,quarantineAccount:id});
const decision=z.strictObject({id,outcome:z.enum(["approved","rejected"]),reviewedBy:id,reference,note,decidedAt:z.iso.datetime()});
const journal=z.strictObject({id,custodyDecisionId:id,periodId:id,admissionId:id,admissionKind:z.enum(["aggregate","event"]),kind:z.enum(["original","reversal"]),reversalOfId:id.nullable(),postingOn:day,lines:z.array(transferJournalLineSchema).max(2),totalMinor:amount,reference,note,requestedBy:id,requestedAt:z.iso.datetime(),decision:decision.nullable()}).refine(j=>{
 if(!/^(0|[1-9]\d{0,18})$/.test(j.totalMinor)||j.lines.some(l=>!/^\d{1,19}$/.test(l.debitMinor)||!/^\d{1,19}$/.test(l.creditMinor)))return false;
 const n=BigInt(j.totalMinor),sum=(k:"debitMinor"|"creditMinor")=>j.lines.reduce((s,l)=>s+BigInt(l[k]),BigInt(0));
 return sum("debitMinor")===n&&sum("creditMinor")===n&&(j.kind==="original")===(j.reversalOfId===null)&&(n===BigInt(0)?j.lines.length===0:j.lines.length===2&&j.lines.some(l=>l.role==="quarantineInventory")&&j.lines.some(l=>l.role==="destinationInventory"||l.role==="inventoryLoss")&&new Set(j.lines.map(l=>l.accountCode.toUpperCase())).size===2);
});
export const transferCustodyJournalWorkspaceSchema=z.strictObject({transferId:id,actorId:id,commandsEnabled:z.boolean(),sources:z.array(source).max(500),periods:z.array(period).max(100),journals:z.array(journal).max(500),externalPostingCreated:z.literal(false),fundsMoved:z.literal(false)}).refine(w=>{
 const ids=new Set(w.sources.map(s=>s.custodyDecisionId));
 return ids.size===w.sources.length&&new Set(w.journals.map(j=>j.id)).size===w.journals.length&&new Set(w.periods.map(p=>p.id)).size===w.periods.length&&w.journals.every(j=>ids.has(j.custodyDecisionId))&&w.sources.every(s=>(s.admissionId===null)===(s.admissionKind===null)&&(!s.periodId||!!s.admissionId&&w.periods.some(p=>p.id===s.periodId))&&(!s.activeJournalId||w.journals.some(j=>j.id===s.activeJournalId&&j.custodyDecisionId===s.custodyDecisionId&&j.kind==="original"&&j.decision?.outcome==="approved"&&!w.journals.some(v=>v.reversalOfId===j.id&&v.decision?.outcome==="approved"))));
});
export type TransferCustodyJournalWorkspace=z.infer<typeof transferCustodyJournalWorkspaceSchema>;
