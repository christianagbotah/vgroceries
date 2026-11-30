/**
 * Pure posting rules for a single matched supplier invoice in Ghana cedi minor units.
 * This is NOT a live posting service. The caller must establish approved chart mappings,
 * independent reviewer authorization, verified source documents, open periods and
 * serializable persistence/unique source constraints before accepting a posting.
 */
export type PayableKind="invoice"|"credit"|"payment";
export type PayableAccount="purchase_clearing"|"supplier_payable"|"return_clearing"|"bank"|"cash";
export type PayableCommand={kind:PayableKind;sourceId:string;amountMinor:number;postingOn:string;settlementAccount?:"bank"|"cash"}|{kind:"reversal";sourceId:string;reversesSourceId:string;postingOn:string};
export type PayableEntry={sourceId:string;kind:PayableKind|"reversal";postingOn:string;amountMinor:number;debit:PayableAccount;credit:PayableAccount;reversesSourceId?:string};
export type PayablePeriod={from:string;to:string;open:boolean};
export type PayableProjection={entries:PayableEntry[];balanceMinor:number;invoicePosted:boolean};
const limit=2147483647;
function fail(message:string):never{throw new Error(message);}
function validDate(value:string):boolean{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+"T00:00:00Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
function source(value:string){if(!/^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/.test(value))fail("Invalid source identity.");}
function amount(value:number){if(!Number.isInteger(value)||value<=0||value>limit)fail("Invalid minor-unit amount.");}
function activeBalance(entries:PayableEntry[]):number{
 const balance=entries.reduce((sum,e)=>sum+(e.credit==="supplier_payable"?BigInt(e.amountMinor):e.debit==="supplier_payable"?-BigInt(e.amountMinor):BigInt(0)),BigInt(0));
 if(balance<BigInt(0)||balance>BigInt(limit))fail("Payable balance exceeds permitted bounds.");
 return Number(balance);
}
/** Authorize only the final command; preceding commands must be immutable, verified persisted history. Replay is read-only and permits closed historical periods. */
export function planPayablePosting(commands:readonly PayableCommand[],periods:readonly PayablePeriod[],asOf:string,invoiceSourceId:string,mode:"authorize"|"replay"="authorize"):PayableProjection{
 source(invoiceSourceId);
 if(!validDate(asOf))fail("Invalid posting cutoff date.");
 const sorted=[...periods].sort((a,b)=>a.from.localeCompare(b.from));
 for(const [i,p] of sorted.entries()){
  if(!validDate(p.from)||!validDate(p.to)||p.from>p.to||(i>0&&sorted[i-1].to>=p.from))fail("Invalid or overlapping accounting periods.");
 }
 const entries:PayableEntry[]=[];
 const bySource=new Map<string,PayableEntry>();
 const reversed=new Set<string>();
 let invoicePosted=false,invoiceEverPosted=false;
 for(const c of commands){
  source(c.sourceId);
  if(bySource.has(c.sourceId))fail("Source has already been posted.");
  if(!validDate(c.postingOn)||c.postingOn>asOf||!sorted.some(p=>(mode==="replay"||p.open||c!==commands[commands.length-1])&&p.from<=c.postingOn&&p.to>=c.postingOn))fail("Posting date is outside an open period or cutoff.");
  if(entries.length&&entries[entries.length-1].postingOn>c.postingOn)fail("Posting dates must be chronological.");
  let e:PayableEntry;
  if(c.kind==="reversal"){
   source(c.reversesSourceId);
   const original=bySource.get(c.reversesSourceId);
   if(!original||original.kind==="reversal"||reversed.has(original.sourceId))fail("Original posting cannot be reversed.");
   if(original.kind==="invoice"){
    if(entries.some(x=>x.kind!=="invoice"&&x.kind!=="reversal"&&!reversed.has(x.sourceId)))fail("Reverse active credits and payments before reversing the invoice.");
    invoicePosted=false;
   }else if(!invoicePosted)fail("An active invoice posting is required.");
   reversed.add(original.sourceId);
   e={sourceId:c.sourceId,kind:"reversal",postingOn:c.postingOn,amountMinor:original.amountMinor,debit:original.credit,credit:original.debit,reversesSourceId:original.sourceId};
  }else{
   amount(c.amountMinor);
   if(c.kind==="invoice"){
    if(c.sourceId!==invoiceSourceId||invoiceEverPosted||c.settlementAccount!==undefined)fail("Invoice source can be posted only once.");
    invoicePosted=true;invoiceEverPosted=true;
    e={sourceId:c.sourceId,kind:c.kind,postingOn:c.postingOn,amountMinor:c.amountMinor,debit:"purchase_clearing",credit:"supplier_payable"};
   }else{
    if(!invoicePosted)fail("An active invoice posting is required.");
    if(c.amountMinor>activeBalance(entries))fail("Credit or payment exceeds outstanding payable.");
    if(c.kind==="credit"){
     if(c.settlementAccount!==undefined)fail("Credit cannot be assigned a settlement account.");
     e={sourceId:c.sourceId,kind:c.kind,postingOn:c.postingOn,amountMinor:c.amountMinor,debit:"supplier_payable",credit:"return_clearing"};
    }else if(c.kind==="payment"){
     if(c.settlementAccount!=="bank"&&c.settlementAccount!=="cash")fail("Verified payment requires a bank or cash account.");
     e={sourceId:c.sourceId,kind:c.kind,postingOn:c.postingOn,amountMinor:c.amountMinor,debit:"supplier_payable",credit:c.settlementAccount};
    }else fail("Unknown posting kind.");
   }
  }
  entries.push(e);bySource.set(e.sourceId,e);activeBalance(entries);
 }
 return {entries,balanceMinor:activeBalance(entries),invoicePosted};
}

// A document can exist without any independently posted liability. Do not infer
// an outstanding payable from invoice/credit evidence alone.
export function projectPayableDocumentState(plan:PayableProjection,invoiceMinor:number,pendingPostingCount:number,dueDatePassed:boolean){
 amount(invoiceMinor);
 if(!Number.isInteger(pendingPostingCount)||pendingPostingCount<0||pendingPostingCount>500)fail("Invalid pending posting count.");
 const invoice=plan.entries.find(e=>e.kind==="invoice");
 if((invoice&&invoice.amountMinor!==invoiceMinor)||(!invoice&&plan.invoicePosted)||(!plan.invoicePosted&&plan.balanceMinor!==0)||!Number.isInteger(plan.balanceMinor)||plan.balanceMinor<0||plan.balanceMinor>invoiceMinor)fail("Invoice journal does not reconcile to original document.");
 const ledgerState=plan.invoicePosted?(plan.balanceMinor>0?"open":"settled"):invoice?"reversed":"unposted";
 return {ledgerState:ledgerState as "open"|"settled"|"reversed"|"unposted",postedBalanceMinor:plan.invoicePosted?plan.balanceMinor:null,pendingPostingCount,overduePosted:plan.invoicePosted&&plan.balanceMinor>0&&dueDatePassed};
}
