import {z} from "zod";
import {transferAccountingRoles} from "./transfer-journal";
const id=z.string().trim().min(1).max(128),eventKey=z.string().regex(/^(dispatch|receipt|disposition):[A-Za-z0-9._:-]{1,128}$/);
const note=z.string().trim().min(8).max(500).refine(s=>! /[\u0000-\u001f\u007f]/.test(s)),reference=id.refine(s=>! /[\u0000-\u001f\u007f]/.test(s));
const evidence={reference,note,confirmed:z.literal(true)},day=z.iso.date(),moneyPattern=/^(0|[1-9]\d{0,18})$/,signedPattern=/^(0|-?[1-9]\d{0,18})$/;
const money=z.string().regex(moneyPattern).refine(s=>moneyPattern.test(s)&&BigInt(s)<=BigInt("9223372036854775807"));
const signed=z.string().regex(signedPattern).refine(s=>signedPattern.test(s)&&BigInt(s)<=BigInt("9223372036854775807")&&BigInt(s)>=-BigInt("9223372036854775807"));
export const transferEventRoles=[...transferAccountingRoles,"inventoryInTransit"] as const;
export const transferEventLineSchema=z.strictObject({role:z.enum(transferEventRoles),accountCode:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/),debitMinor:money,creditMinor:money}).refine(l=>(l.debitMinor==="0")!==(l.creditMinor==="0"));
export const transferEventCommandSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("submit_event"),eventKey,periodId:id,...evidence}),
 z.strictObject({action:z.literal("submit_reversal"),journalId:id,periodId:id,postingOn:day,...evidence}),
 z.strictObject({action:z.literal("decide"),journalId:id,outcome:z.enum(["approved","rejected"]),...evidence})
]);
export type TransferEventCommand=z.infer<typeof transferEventCommandSchema>;
const decision=z.object({id,outcome:z.enum(["approved","rejected"]),reviewedBy:id,reference,note,decidedAt:z.iso.datetime()});
export const transferEventWorkspaceSchema=z.object({
 transferId:id,actorId:id,commandsEnabled:z.boolean(),closed:z.boolean(),aggregateAccountingExists:z.boolean(),
 sources:z.array(z.object({eventKey,kind:z.enum(["dispatch","receipt","quarantine","loss"]),occurredAt:z.iso.datetime(),postingOn:day,valueMinor:money,nominalMinor:money,roundingMinor:signed,activeJournalId:id.nullable(),periodId:id.nullable()})).min(1).max(500),
 periods:z.array(z.object({id,from:day,to:day,clearingAccount:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/)})).max(100),
 journals:z.array(z.object({id,eventKey,periodId:id,kind:z.enum(["event","reversal"]),reversalOfId:id.nullable(),postingOn:day,lines:z.array(transferEventLineSchema).max(6),totalMinor:money,reference,note,requestedBy:id,requestedAt:z.iso.datetime(),decision:decision.nullable()})).max(500),
 physicalTransitMinor:money,postedTransitMinor:money,externalPostingCreated:z.literal(false),fundsMoved:z.literal(false)
}).refine(w=>{
 const valid=(s:string)=>moneyPattern.test(s);
 if(!valid(w.physicalTransitMinor)||!valid(w.postedTransitMinor)||w.sources.some(s=>!valid(s.valueMinor)||!valid(s.nominalMinor)||!signedPattern.test(s.roundingMinor))||w.journals.some(j=>!valid(j.totalMinor)||j.lines.some(l=>!valid(l.debitMinor)||!valid(l.creditMinor))))return false;
 if(w.sources[0]?.kind!=="dispatch"||w.sources.slice(1).some(s=>s.kind==="dispatch")||new Set(w.sources.map(s=>s.eventKey)).size!==w.sources.length||new Set(w.journals.map(j=>j.id)).size!==w.journals.length)return false;
 if(!w.journals.every(j=>j.lines.reduce((s,l)=>s+BigInt(l.debitMinor),BigInt("0"))===BigInt(j.totalMinor)&&j.lines.reduce((s,l)=>s+BigInt(l.creditMinor),BigInt("0"))===BigInt(j.totalMinor)&&new Set(j.lines.map(l=>l.role)).size===j.lines.length&&new Set(j.lines.map(l=>l.accountCode.toUpperCase())).size===j.lines.length&&(j.kind==="event")===(j.reversalOfId===null)))return false;
 let physical=BigInt("0"),posted=BigInt("0"),unrecognized=false;
 for(const s of w.sources){
  const value=BigInt(s.valueMinor),n=BigInt(s.nominalMinor),r=BigInt(s.roundingMinor);
  if(value!==n+r||(["dispatch","loss"].includes(s.kind)&&r!==BigInt("0")))return false;
  const delta=s.kind==="dispatch"?value:-value;physical+=delta;
  if(s.activeJournalId){if(unrecognized||!w.journals.some(j=>j.id===s.activeJournalId&&j.eventKey===s.eventKey&&j.kind==="event"&&j.decision?.outcome==="approved"&&!w.journals.some(v=>v.reversalOfId===j.id&&v.decision?.outcome==="approved")))return false;posted+=delta;}else unrecognized=true;
  if(physical<BigInt("0")||posted<BigInt("0"))return false;
 }
 return physical===BigInt(w.physicalTransitMinor)&&posted===BigInt(w.postedTransitMinor)&&(!w.closed||physical===BigInt("0"))&&(!w.aggregateAccountingExists||!w.sources.some(s=>s.activeJournalId));
});
export type TransferEventWorkspace=z.infer<typeof transferEventWorkspaceSchema>;
