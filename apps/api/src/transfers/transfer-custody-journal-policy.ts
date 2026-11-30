/** Pure post-closure custody journal preview, never a posting authority.
 * Every source must be reconstructed from immutable approved custody and
 * admission evidence. No browser-supplied valuation or approval is authoritative.
 */
import {validateTransferAccountMapping,type ApprovedTransferPeriod,type TransferJournalLine} from "./transfer-journal-policy";

export type CustodyJournalEvidence={
 transferId:string;sourceId:string;destinationId:string;dispositionId:string;custodyDecisionId:string;
 admissionJournalId:string;admissionKind:"aggregate"|"event";admissionActive:boolean;
 admissionQuarantineAccount:string;admissionAllocatedMinor:string;
 admittedOn:string;closedOn:string;resolvedOn:string;custodyRequestedBy:string;custodyApprovedBy:string;
 action:"release"|"dispose";nominalValueMinor:string;alreadyRecognizedDecisionIds:readonly string[];
};
const MAX=9223372036854775807n;
function fail(s:string):never{throw new Error(s);}
function id(s:string){return typeof s==="string"&&s.length>0&&s.length<=128&&s.trim()===s;}
function day(s:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
function minor(s:string){if(!/^(0|[1-9]\d{0,18})$/.test(s))fail("Invalid custody valuation");const n=BigInt(s);if(n>MAX)fail("Custody value exceeds ledger bounds");return n;}
export function planTransferCustodyJournal(e:CustodyJournalEvidence,p:ApprovedTransferPeriod,asOf:string){
 validateTransferAccountMapping(p.accounts);
 if(![e.transferId,e.sourceId,e.destinationId,e.dispositionId,e.custodyDecisionId,e.admissionJournalId,e.custodyRequestedBy,e.custodyApprovedBy,p.id,p.requestedBy,p.approvedBy].every(id)
 ||e.sourceId===e.destinationId||e.custodyRequestedBy===e.custodyApprovedBy||p.requestedBy===p.approvedBy||p.sourceId!==e.sourceId||p.destinationId!==e.destinationId
 ||p.status!=="approved")fail("Independent approved custody and open branch-pair period required");
 if(![e.admittedOn,e.closedOn,e.resolvedOn,p.from,p.to,asOf].every(day)||e.admittedOn>e.closedOn||e.closedOn>e.resolvedOn
 ||p.from>e.resolvedOn||e.resolvedOn>p.to||e.resolvedOn>asOf||p.from>p.to||Date.parse(p.to)-Date.parse(p.from)>365*86400000)
 fail("Custody event date must be in an approved open period after transfer closure");
 if(!["aggregate","event"].includes(e.admissionKind)||e.admissionActive!==true||!["release","dispose"].includes(e.action))fail("Active prior quarantine admission and approved custody resolution required");
 if(e.alreadyRecognizedDecisionIds.length>500||!e.alreadyRecognizedDecisionIds.every(id)||new Set(e.alreadyRecognizedDecisionIds).size!==e.alreadyRecognizedDecisionIds.length||e.alreadyRecognizedDecisionIds.includes(e.custodyDecisionId))
 fail("Custody resolution already recognized or invalid history");
 // A changed account mapping needs a separate, approved carry-forward. Do not
 // silently credit a different account or repeat historic admission rounding.
 if(e.admissionQuarantineAccount!==p.accounts.quarantineInventory)fail("Prior quarantine account must carry forward unchanged");
 const n=minor(e.nominalValueMinor);
 if(n!==minor(e.admissionAllocatedMinor))fail("Custody nominal value must equal original allocated quarantine debit");
 const role=e.action==="release"?"destinationInventory":"inventoryLoss";
 const lines:TransferJournalLine[]=n===0n?[]:[
  {role:"quarantineInventory",accountCode:p.accounts.quarantineInventory,debitMinor:"0",creditMinor:n.toString()},
  {role,accountCode:p.accounts[role],debitMinor:n.toString(),creditMinor:"0"}
 ];
 return {transferId:e.transferId,sourceDecisionId:e.custodyDecisionId,dispositionId:e.dispositionId,admissionJournalId:e.admissionJournalId,
  periodId:p.id,postingOn:e.resolvedOn,currency:"GHS" as const,lines,totalMinor:n.toString(),zeroValue:n===0n,financialPostingCreated:false as const};
}
