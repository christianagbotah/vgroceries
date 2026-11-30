/** A closed same-period inter-branch transfer journal plan.
 * This pure function is not a ledger, and cannot approve its own chart mapping.
 * All evidence and account mappings must be loaded from trusted persisted records.
 * No supplier, cash, revenue or tax accounts are used.
 */
export const transferAccountRoles=["sourceInventory","destinationInventory","quarantineInventory","inventoryLoss","inventoryRounding"] as const;
export type TransferAccountRole=typeof transferAccountRoles[number];
export type TransferAccountMapping=Record<TransferAccountRole,string>;
export type TransferJournalEvidence={transferId:string;sourceId:string;destinationId:string;dispatchedOn:string;closedOn:string;originalValueMinor:string;saleableValueMinor:string;quarantineValueMinor:string;lossValueMinor:string;transitValueMinor:string;saleableNominalValueMinor:string;quarantineNominalValueMinor:string;netRoundingMinor:string};
export type ApprovedTransferPeriod={id:string;sourceId:string;destinationId:string;from:string;to:string;status:"approved"|"closed";accounts:TransferAccountMapping;approvedBy:string;requestedBy:string};
export type TransferJournalLine={accountCode:string;role:TransferAccountRole;debitMinor:string;creditMinor:string};
const limit=9223372036854775807n;
function fail(message:string):never{throw new Error(message);}
function date(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;}
function minor(value:string,signed=false){if(!(signed?/^-?\d{1,19}$/:/^\d{1,19}$/).test(value))fail("Invalid minor-unit value");const n=BigInt(value);if(n>limit||n< -limit)fail("Minor-unit value exceeds ledger bounds");return n;}
export function validateTransferAccountMapping(accounts:TransferAccountMapping){
 const codes=transferAccountRoles.map(role=>accounts[role]);
 if(codes.some(c=>typeof c!=="string"||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(c))||new Set(codes.map(c=>c.toUpperCase())).size!==codes.length)fail("Five distinct verified chart account codes required");
}
export function planClosedTransferJournal(e:TransferJournalEvidence,p:ApprovedTransferPeriod,postingOn:string,asOf:string,mode:"authorize"|"replay"="authorize"){
 validateTransferAccountMapping(p.accounts);
 if(!p.id||!p.approvedBy||!p.requestedBy||p.approvedBy===p.requestedBy||!e.transferId||!e.sourceId||!e.destinationId||e.sourceId===e.destinationId||p.sourceId!==e.sourceId||p.destinationId!==e.destinationId)fail("Independent approved mapping for this branch pair required");
 if(p.status!=="approved"&&(mode!=="replay"||p.status!=="closed"))fail("Posting period is closed");
 if(![p.from,p.to,e.dispatchedOn,e.closedOn,postingOn,asOf].every(date)||p.from>e.dispatchedOn||e.dispatchedOn>e.closedOn||e.closedOn>postingOn||postingOn>p.to||postingOn>asOf)fail("Dispatch, closure and posting must reconcile within one approved accounting period");
 const original=minor(e.originalValueMinor),saleable=minor(e.saleableValueMinor),quarantine=minor(e.quarantineValueMinor),loss=minor(e.lossValueMinor),transit=minor(e.transitValueMinor),sn=minor(e.saleableNominalValueMinor),qn=minor(e.quarantineNominalValueMinor),rounding=minor(e.netRoundingMinor,true);
 if(transit!==0n||original!==saleable+quarantine+loss||rounding!==saleable+quarantine-sn-qn||original!==sn+qn+loss+rounding)fail("Closed transfer carrying values and recorded rounding do not reconcile");
 const lines:TransferJournalLine[]=[];
 const add=(role:TransferAccountRole,amount:bigint)=>{if(amount===0n)return;lines.push({role,accountCode:p.accounts[role],debitMinor:(amount>0n?amount:0n).toString(),creditMinor:(amount<0n?-amount:0n).toString()});};
 add("sourceInventory",-original);add("destinationInventory",sn);add("quarantineInventory",qn);add("inventoryLoss",loss);add("inventoryRounding",rounding);
 const debit=lines.reduce((s,l)=>s+BigInt(l.debitMinor),0n),credit=lines.reduce((s,l)=>s+BigInt(l.creditMinor),0n);
 if(debit!==credit||debit>limit)fail("Journal must balance within ledger bounds");
 return {sourceId:e.transferId,periodId:p.id,postingOn,currency:"GHS" as const,lines,totalMinor:debit.toString(),zeroValue:lines.length===0};
}
/** A reversal must use exactly the original immutable lines, never today's chart. */
export function reverseTransferJournal(original:readonly TransferJournalLine[]){
 if(!original.length||original.length>5||new Set(original.map(l=>l.role)).size!==original.length||new Set(original.map(l=>l.accountCode.toUpperCase())).size!==original.length)fail("Invalid original journal");
 let debit=0n,credit=0n;
 const lines=original.map(l=>{if(!transferAccountRoles.includes(l.role)||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(l.accountCode))fail("Invalid original account");const d=minor(l.debitMinor),c=minor(l.creditMinor);if((d>0n)===(c>0n))fail("Invalid original journal line");debit+=d;credit+=c;return {...l,debitMinor:c.toString(),creditMinor:d.toString()};});
 if(debit!==credit||debit>limit)fail("Original journal does not balance");
 return lines;
}
