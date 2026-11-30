import {test} from "node:test";
import assert from "node:assert/strict";
import {planTransferEventJournals,type EventPeriod,type TransferEventEvidence} from "../src/transfers/transfer-event-journal-policy";
const accounts={sourceInventory:"TEST-S",destinationInventory:"TEST-D",quarantineInventory:"TEST-Q",inventoryLoss:"TEST-L",inventoryRounding:"TEST-R",inventoryInTransit:"TEST-TRANSIT"};
const november:EventPeriod={id:"nov",sourceId:"a",destinationId:"b",from:"2026-11-01",to:"2026-11-30",status:"approved",requestedBy:"maker",approvedBy:"checker",accounts};
const december:EventPeriod={...november,id:"dec",from:"2026-12-01",to:"2026-12-31",accounts:{...accounts,destinationInventory:"TEST-D2"}};
const evidence:TransferEventEvidence={transferId:"t",sourceId:"a",destinationId:"b",dispatchId:"d",closedOn:"2026-12-04",originalJournalExists:false,events:[
 {id:"d",kind:"dispatch",occurredOn:"2026-11-30",valueMinor:"1000",nominalValueMinor:"1000",roundingMinor:"0"},
 {id:"r",kind:"receipt",occurredOn:"2026-12-01",valueMinor:"600",nominalValueMinor:"599",roundingMinor:"1"},
 {id:"q",kind:"quarantine",occurredOn:"2026-12-02",valueMinor:"300",nominalValueMinor:"301",roundingMinor:"-1"},
 {id:"l",kind:"loss",occurredOn:"2026-12-03",valueMinor:"100",nominalValueMinor:"100",roundingMinor:"0"}
]};
const plan=(e=evidence,p=[november,december])=>planTransferEventJournals(e,p,"2026-12-31");
test("cross-period dispatch, receipt, quarantine, and loss each balance with carried clearing value",()=>{
 const r=plan();assert.equal(r.remainingTransitMinor,"0");
 assert.deepEqual(r.plans.map(x=>[x.periodId,x.remainingTransitMinor,x.totalMinor]),[["nov","1000","1000"],["dec","400","600"],["dec","100","301"],["dec","0","100"]]);
 assert.deepEqual(r.plans[0].lines.map(x=>[x.role,x.debitMinor,x.creditMinor]),[["sourceInventory","0","1000"],["inventoryInTransit","1000","0"]]);
 assert.equal(r.plans[1].lines.find(x=>x.role==="destinationInventory")?.accountCode,"TEST-D2");
 assert.equal(r.plans[2].lines.find(x=>x.role==="inventoryRounding")?.creditMinor,"1");
 assert.equal(r.financialPostingCreated,false);
});
test("open transfer leaves its actual remaining value in transit",()=>{
 const r=plan({...evidence,closedOn:null,events:evidence.events.slice(0,2)});assert.equal(r.remainingTransitMinor,"400");
});
test("reject duplicate original accounting, duplicated events, over-allocation, wrong order and premature closure",()=>{
 const last=evidence.events[3];
 for(const e of [{...evidence,originalJournalExists:true},{...evidence,events:[...evidence.events,evidence.events[1]]},{...evidence,events:[...evidence.events.slice(0,3),{...last,valueMinor:"101",nominalValueMinor:"101"}]},{...evidence,events:[evidence.events[0],evidence.events[2],evidence.events[1],last]},{...evidence,events:evidence.events.slice(0,3)}])assert.throws(()=>plan(e));
});
test("reject missing, overlapping, closed, changed clearing, self-approved, and wrong branch periods",()=>{
 for(const p of [[december],[november,{...december,from:"2026-11-30"}],[{...november,status:"closed" as const},december],[november,{...december,accounts:{...accounts,inventoryInTransit:"OTHER"}}],[{...november,approvedBy:"maker"},december],[{...november,sourceId:"other"},december]])assert.throws(()=>plan(evidence,p));
 assert.equal(planTransferEventJournals(evidence,[{...november,status:"closed"},december],"2026-12-31","replay").remainingTransitMinor,"0");
});
test("reject wrong rounding, future event, unknown expiry of period, overflow and noncanonical money",()=>{
 const receipt=evidence.events[1];
 for(const patch of [{roundingMinor:"0"},{occurredOn:"2027-01-01"},{valueMinor:"9223372036854775808"},{valueMinor:"0600"}])assert.throws(()=>plan({...evidence,events:[evidence.events[0],{...receipt,...patch},...evidence.events.slice(2)]}));
});
