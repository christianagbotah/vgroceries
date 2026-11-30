import {test} from "node:test";
import assert from "node:assert/strict";
import {planTransferCustodyJournal,type CustodyJournalEvidence} from "../src/transfers/transfer-custody-journal-policy";
import type {ApprovedTransferPeriod} from "../src/transfers/transfer-journal-policy";
const period:ApprovedTransferPeriod={id:"dec",sourceId:"a",destinationId:"b",from:"2026-12-01",to:"2026-12-31",status:"approved",requestedBy:"mapping-maker",approvedBy:"mapping-checker",accounts:{sourceInventory:"S",destinationInventory:"D",quarantineInventory:"Q",inventoryLoss:"L",inventoryRounding:"R"}};
const evidence:CustodyJournalEvidence={transferId:"t",sourceId:"a",destinationId:"b",dispositionId:"q",custodyDecisionId:"c",admissionJournalId:"j",admissionKind:"event",admissionActive:true,admissionQuarantineAccount:"Q",admissionAllocatedMinor:"301",admittedOn:"2026-11-27",closedOn:"2026-11-28",resolvedOn:"2026-12-02",custodyRequestedBy:"custody-maker",custodyApprovedBy:"custody-checker",action:"release",nominalValueMinor:"301",alreadyRecognizedDecisionIds:[]};
const plan=(e=evidence,p=period)=>planTransferCustodyJournal(e,p,"2026-12-31");
test("release credits original quarantine nominal and debits destination; no rounding or clearing repeated",()=>{
 const r=plan();assert.equal(r.totalMinor,"301");assert.deepEqual(r.lines.map(l=>[l.role,l.accountCode,l.debitMinor,l.creditMinor]),[["quarantineInventory","Q","0","301"],["destinationInventory","D","301","0"]]);assert.equal(r.financialPostingCreated,false);
});
test("disposal from an allocated aggregate admission debits loss, not cash",()=>{
 const r=plan({...evidence,action:"dispose",admissionKind:"aggregate"});assert.deepEqual(r.lines.map(l=>[l.role,l.debitMinor,l.creditMinor]),[["quarantineInventory","0","301"],["inventoryLoss","301","0"]]);
});
test("zero-valued custody is evidence only and large values retain exact integers",()=>{
 const r=plan({...evidence,nominalValueMinor:"0",admissionAllocatedMinor:"0"});assert.deepEqual(r.lines,[]);assert.equal(r.zeroValue,true);
 assert.equal(plan({...evidence,nominalValueMinor:"9223372036854775807",admissionAllocatedMinor:"9223372036854775807"}).totalMinor,"9223372036854775807");
});
test("reject reversed or missing admission, duplicate decision, mismatched value and malformed history",()=>{
 for(const patch of [{admissionActive:false},{admissionJournalId:""},{alreadyRecognizedDecisionIds:["c"]},{alreadyRecognizedDecisionIds:["other","other"]},{nominalValueMinor:"300"},{nominalValueMinor:"0301"},{nominalValueMinor:"9223372036854775808",admissionAllocatedMinor:"9223372036854775808"}])assert.throws(()=>plan({...evidence,...patch}));
});
test("reject wrong dates, actor or pair, closed period, chart collision and changed quarantine account",()=>{
 for(const patch of [{resolvedOn:"2026-11-26"},{resolvedOn:"2027-01-01"},{resolvedOn:"2026-12-32"},{custodyApprovedBy:"custody-maker"},{destinationId:"wrong"}])assert.throws(()=>plan({...evidence,...patch}));
 for(const p of [{...period,status:"closed" as const},{...period,approvedBy:period.requestedBy},{...period,accounts:{...period.accounts,quarantineInventory:"Q2"}},{...period,accounts:{...period.accounts,inventoryLoss:"q"}}])assert.throws(()=>plan(evidence,p));
});
