import {test} from "node:test";
import assert from "node:assert/strict";
import {planClosedTransferJournal,reverseTransferJournal,type ApprovedTransferPeriod,type TransferJournalEvidence} from "../src/transfers/transfer-journal-policy";
const p:ApprovedTransferPeriod={id:"period",sourceId:"source",destinationId:"destination",from:"2026-11-01",to:"2026-11-30",status:"approved",requestedBy:"maker",approvedBy:"checker",accounts:{sourceInventory:"TEST-S",destinationInventory:"TEST-D",quarantineInventory:"TEST-Q",inventoryLoss:"TEST-L",inventoryRounding:"TEST-R"}};
const e:TransferJournalEvidence={transferId:"transfer",sourceId:"source",destinationId:"destination",dispatchedOn:"2026-11-01",closedOn:"2026-11-03",originalValueMinor:"100",saleableValueMinor:"60",quarantineValueMinor:"30",lossValueMinor:"10",transitValueMinor:"0",saleableNominalValueMinor:"58",quarantineNominalValueMinor:"31",netRoundingMinor:"1"};
const plan=(evidence=e,period=p)=>planClosedTransferJournal(evidence,period,"2026-11-04","2026-11-30");
test("closed transfer posts balanced original-cost value including positive rounding",()=>{
 const r=plan();assert.equal(r.totalMinor,"100");assert.deepEqual(r.lines.map(l=>[l.role,l.debitMinor,l.creditMinor]),[["sourceInventory","0","100"],["destinationInventory","58","0"],["quarantineInventory","31","0"],["inventoryLoss","10","0"],["inventoryRounding","1","0"]]);
});
test("negative rounding is a credit and reversal uses exactly original accounts",()=>{
 const r=plan({...e,saleableNominalValueMinor:"62",quarantineNominalValueMinor:"30",netRoundingMinor:"-2"});assert.equal(r.totalMinor,"102");assert.equal(r.lines.find(l=>l.role==="inventoryRounding")?.creditMinor,"2");assert.deepEqual(reverseTransferJournal(reverseTransferJournal(r.lines)),r.lines);
});
test("reject unresolved value, bad rounding, period mismatch, duplicate codes, self approval and future date",()=>{
 for(const patch of [{transitValueMinor:"1"},{netRoundingMinor:"0"},{originalValueMinor:"99"},{dispatchedOn:"2026-10-31"},{closedOn:"2026-11-05"},{destinationId:"other"}])assert.throws(()=>plan({...e,...patch}));
 for(const patch of [{status:"closed" as const},{approvedBy:"maker"},{accounts:{...p.accounts,inventoryLoss:"test-s"}}])assert.throws(()=>plan(e,{...p,...patch}));
 assert.throws(()=>planClosedTransferJournal(e,p,"2026-11-04","2026-11-03"));
});
test("historical replay reads closed periods without authorizing another posting",()=>{
 assert.equal(planClosedTransferJournal(e,{...p,status:"closed"},"2026-11-04","2026-11-30","replay").totalMinor,"100");
});
test("zero-value physical stock produces no fictitious journal lines",()=>{
 const r=plan({...e,originalValueMinor:"0",saleableValueMinor:"0",quarantineValueMinor:"0",lossValueMinor:"0",saleableNominalValueMinor:"0",quarantineNominalValueMinor:"0",netRoundingMinor:"0"});assert.equal(r.zeroValue,true);assert.equal(r.lines.length,0);
});
