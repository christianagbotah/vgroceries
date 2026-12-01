import {test} from "node:test";
import assert from "node:assert/strict";
import {planPayablePosting,projectPayableDocumentState,type PayableCommand,type PayablePeriod} from "../src/admin-suppliers/supplier-payable-posting";
const periods:PayablePeriod[]=[{from:"2026-10-01",to:"2026-10-31",open:false},{from:"2026-11-01",to:"2026-11-30",open:true}];
const invoice:PayableCommand={kind:"invoice",sourceId:"invoice-1",amountMinor:1051,postingOn:"2026-11-01"};
const credit:PayableCommand={kind:"credit",sourceId:"credit-1",amountMinor:51,postingOn:"2026-11-02"};
const payment:PayableCommand={kind:"payment",sourceId:"payment-1",amountMinor:400,postingOn:"2026-11-03",settlementAccount:"bank"};
const plan=(c:PayableCommand[],mode:"authorize"|"replay"="authorize")=>planPayablePosting(c,periods,"2026-11-29","invoice-1",mode);
test("supplier posting uses exact balanced minor units, distinct source types and partial payment",()=>{
 const p=plan([invoice,credit,payment]);
 assert.equal(p.balanceMinor,600);
 assert.deepEqual(p.entries.map(e=>[e.debit,e.credit,e.amountMinor]),[["purchase_clearing","supplier_payable",1051],["supplier_payable","return_clearing",51],["supplier_payable","bank",400]]);
 const settled=plan([invoice,credit,payment,{kind:"payment",sourceId:"payment-2",amountMinor:600,postingOn:"2026-11-04",settlementAccount:"cash"}]);
 assert.equal(settled.balanceMinor,0);
});
test("supplier posting rejects invalid amounts, duplicate sources, excess credit and payment, and absent invoice",()=>{
 assert.throws(()=>plan([credit]),/active invoice/);
 assert.throws(()=>plan([invoice,credit,credit]),/already been posted/);
 assert.throws(()=>plan([invoice,{...credit,amountMinor:1052}]),/exceeds outstanding/);
 assert.throws(()=>plan([invoice,credit,payment,{...payment,sourceId:"payment-2",amountMinor:601}]),/exceeds outstanding/);
 for(const value of [0,-1,1.001,NaN,Infinity,2147483648])assert.throws(()=>plan([{...invoice,amountMinor:value}]),/minor-unit/);
 assert.throws(()=>plan([invoice,{...payment,settlementAccount:undefined}]),/bank or cash/);
 assert.throws(()=>plan([{...invoice,sourceId:"another-invoice"}]),/only once/);
});
test("supplier posting guards closed periods, invalid dates, chronology and future cutoff",()=>{
 const old={...invoice,postingOn:"2026-10-15"} as PayableCommand;
 assert.throws(()=>plan([old]),/open period/);
 assert.equal(plan([old],"replay").balanceMinor,1051);
 assert.equal(plan([old,credit]).balanceMinor,1000);
 assert.throws(()=>plan([{...invoice,postingOn:"2026-11-31"}]),/open period/);
 assert.throws(()=>plan([{...invoice,postingOn:"2026-11-30"}]),/open period/);
 assert.throws(()=>plan([invoice,{...credit,postingOn:"2026-10-20"}]),/open period|chronological/);
 assert.throws(()=>planPayablePosting([invoice],[...periods,{from:"2026-11-05",to:"2026-11-07",open:true}],"2026-11-29","invoice-1"),/overlapping/);
});
test("supplier reversal is an equal and opposite immutable posting, never deletion",()=>{
 const reverse=(sourceId:string,reversesSourceId:string):PayableCommand=>({kind:"reversal",sourceId,reversesSourceId,postingOn:"2026-11-05"});
 assert.throws(()=>plan([invoice,credit,payment,reverse("reverse-invoice","invoice-1")]),/Reverse active/);
 const reversedPayment=plan([invoice,credit,payment,reverse("reverse-payment","payment-1")]);
 assert.equal(reversedPayment.balanceMinor,1000);
 assert.deepEqual(reversedPayment.entries[3],{sourceId:"reverse-payment",kind:"reversal",postingOn:"2026-11-05",amountMinor:400,debit:"bank",credit:"supplier_payable",reversesSourceId:"payment-1"});
 assert.throws(()=>plan([invoice,payment,reverse("reverse-payment","payment-1"),reverse("reverse-again","payment-1")]),/cannot be reversed/);
 assert.throws(()=>plan([invoice,payment,reverse("reverse-payment","payment-1"),reverse("reverse-reversal","reverse-payment")]),/cannot be reversed/);
 const all=plan([invoice,credit,payment,reverse("reverse-payment","payment-1"),reverse("reverse-credit","credit-1"),reverse("reverse-invoice","invoice-1")]);
 assert.equal(all.balanceMinor,0);assert.equal(all.invoicePosted,false);assert.equal(all.entries.length,6);
});

test("document review distinguishes no liability, posted balance, settlement and reversal without inferring payment",()=>{
 const absent=projectPayableDocumentState(plan([]),1051,1,true);
 assert.deepEqual(absent,{ledgerState:"unposted",postedBalanceMinor:null,pendingPostingCount:1,overduePosted:false});
 const open=projectPayableDocumentState(plan([invoice,credit,payment]),1051,0,true);
 assert.deepEqual(open,{ledgerState:"open",postedBalanceMinor:600,pendingPostingCount:0,overduePosted:true});
 const settled=projectPayableDocumentState(plan([invoice,{...payment,amountMinor:1051}]),1051,0,true);
 assert.equal(settled.ledgerState,"settled");assert.equal(settled.postedBalanceMinor,0);assert.equal(settled.overduePosted,false);
 const reversed=projectPayableDocumentState(plan([invoice,{kind:"reversal",sourceId:"reverse",reversesSourceId:"invoice-1",postingOn:"2026-11-05"}]),1051,0,true);
 assert.equal(reversed.ledgerState,"reversed");assert.equal(reversed.postedBalanceMinor,null);
 assert.throws(()=>projectPayableDocumentState(plan([invoice]),1052,0,true));
 assert.throws(()=>projectPayableDocumentState(plan([]),1051,-1,false));
});
