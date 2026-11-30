/** Planning only: inputs must be reconstructed from immutable stock events and
 * independently approved periods, not supplied by a customer or browser.
 * No ledger write, period approval, or external financial posting occurs here.
 */
import {transferAccountRoles,validateTransferAccountMapping,type ApprovedTransferPeriod} from "./transfer-journal-policy";
export const eventRoles=[...transferAccountRoles,"inventoryInTransit"] as const;
type Role=typeof eventRoles[number];
export type EventPeriod=Omit<ApprovedTransferPeriod,"accounts">&{accounts:ApprovedTransferPeriod["accounts"]&{inventoryInTransit:string}};
export type TransferValueEvent={id:string;kind:"dispatch"|"receipt"|"quarantine"|"loss";occurredOn:string;valueMinor:string;nominalValueMinor:string;roundingMinor:string};
export type TransferEventEvidence={transferId:string;sourceId:string;destinationId:string;dispatchId:string;events:readonly TransferValueEvent[];closedOn:string|null;originalJournalExists:boolean};
export type EventJournalLine={role:Role;accountCode:string;debitMinor:string;creditMinor:string};
const MAX=9223372036854775807n;
function fail(message:string):never{throw Error(message);}
function date(s:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
function amount(s:string,signed=false){if(!(signed?/^(0|-?[1-9]\d{0,18})$/:/^(0|[1-9]\d{0,18})$/).test(s))fail("Invalid event valuation");const n=BigInt(s);if(n>MAX||n< -MAX)fail("Event valuation exceeds ledger bounds");return n;}
function identity(s:string){return typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=128;}
function code(s:string){return typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(s);}
function validatePeriod(p:EventPeriod,e:TransferEventEvidence){
 validateTransferAccountMapping(p.accounts);
 if(!identity(p.id)||!identity(p.requestedBy)||!identity(p.approvedBy)||p.requestedBy===p.approvedBy||p.sourceId!==e.sourceId||p.destinationId!==e.destinationId||!date(p.from)||!date(p.to)||p.from>p.to||Date.parse(p.to)-Date.parse(p.from)>365*86400000||!["approved","closed"].includes(p.status))fail("Invalid approved branch-pair accounting period");
 const clearing=p.accounts.inventoryInTransit;
 if(!code(clearing)||transferAccountRoles.some(r=>p.accounts[r].toUpperCase()===clearing.toUpperCase()))fail("Distinct verified in-transit clearing account required");
}
export function planTransferEventJournals(e:TransferEventEvidence,periods:readonly EventPeriod[],asOf:string,mode:"authorize"|"replay"="authorize"){
 if(!identity(e.transferId)||!identity(e.sourceId)||!identity(e.destinationId)||e.sourceId===e.destinationId||!identity(e.dispatchId)||!date(asOf)||typeof e.originalJournalExists!=="boolean"||e.originalJournalExists)fail("Valid exclusive event accounting source required");
 if(e.closedOn!==null&&(!date(e.closedOn)||e.closedOn>asOf))fail("Invalid closure date");
 if(!e.events.length||e.events.length>500||!periods.length||periods.length>100)fail("Bounded event and accounting period evidence required");
 for(const p of periods)validatePeriod(p,e);
 const ordered=[...periods].sort((a,b)=>a.from.localeCompare(b.from));
 if(new Set(ordered.map(p=>p.id)).size!==ordered.length||ordered.some((p,i)=>i>0&&ordered[i-1].to>=p.from))fail("Overlapping accounting periods");
 const dispatch=e.events[0];
 if(dispatch.kind!=="dispatch"||dispatch.id!==e.dispatchId||e.events.slice(1).some(x=>x.kind==="dispatch")||new Set(e.events.map(x=>x.id)).size!==e.events.length)fail("Exactly one dispatch and distinct source events required");
 let outstanding=0n,original=0n,clearing:string|undefined,previousDay="";
 const plans=e.events.map((event,i)=>{
  if(!identity(event.id)||!date(event.occurredOn)||event.occurredOn>asOf||event.occurredOn<previousDay||(e.closedOn!==null&&event.occurredOn>e.closedOn))fail("Event chronology invalid");
  previousDay=event.occurredOn;
  const p=ordered.find(p=>p.from<=event.occurredOn&&p.to>=event.occurredOn);
  if(!p||(mode==="authorize"&&p.status!=="approved"))fail("Event date requires an approved open accounting period");
  const current=p.accounts.inventoryInTransit;
  if(clearing!==undefined&&clearing!==current)fail("Clearing account must remain identical across periods; explicit migration policy required");
  clearing=current;
  const value=amount(event.valueMinor),nominal=amount(event.nominalValueMinor),rounding=amount(event.roundingMinor,true);
  const lines:EventJournalLine[]=[];
  const add=(role:Role,n:bigint)=>{if(n!==0n)lines.push({role,accountCode:p.accounts[role],debitMinor:(n>0n?n:0n).toString(),creditMinor:(n<0n?-n:0n).toString()});};
  if(i===0){
   if(value!==nominal||rounding!==0n)fail("Dispatch must preserve original carrying value");
   original=value;outstanding=value;add("sourceInventory",-value);add("inventoryInTransit",value);
  }else{
   if(value>outstanding)fail("Event exceeds remaining dispatched value");
   if(event.kind==="loss"){
    if(value!==nominal||rounding!==0n)fail("Loss must equal verified carrying value");
    add("inventoryLoss",value);
   }else if(event.kind==="receipt"||event.kind==="quarantine"){
    if(value!==nominal+rounding)fail("Admission valuation and rounding must reconcile");
    add(event.kind==="receipt"?"destinationInventory":"quarantineInventory",nominal);
    add("inventoryRounding",rounding);
   }else fail("Unknown settlement event");
   add("inventoryInTransit",-value);outstanding-=value;
  }
  const debit=lines.reduce((s,l)=>s+BigInt(l.debitMinor),0n),credit=lines.reduce((s,l)=>s+BigInt(l.creditMinor),0n);
  if(debit!==credit||debit>MAX)fail("Event journal not balanced");
  return {transferId:e.transferId,eventId:event.id,kind:event.kind,periodId:p.id,postingOn:event.occurredOn,currency:"GHS" as const,lines,totalMinor:debit.toString(),remainingTransitMinor:outstanding.toString()};
 });
 if(e.closedOn!==null&&outstanding!==0n)fail("Closed transfer must have no remaining carrying value in transit");
 return {transferId:e.transferId,originalValueMinor:original.toString(),remainingTransitMinor:outstanding.toString(),plans,financialPostingCreated:false as const};
}
