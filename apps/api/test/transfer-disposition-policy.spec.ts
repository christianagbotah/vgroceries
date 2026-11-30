import {test} from "node:test";
import assert from "node:assert/strict";
import {planFinalTransferDisposition} from "../src/transfers/transfer-disposition-policy";
const input={kind:"quarantine" as const,observationKind:"damaged",observedQuantity:"0.001",dispatchedQuantity:"0.005",acceptedQuantity:"0.004",dispatchedValueMinor:2n,acceptedValueMinor:2n,unitCostMinor:333};
test("final custody preserves exact original rounded value and quantity",()=>{const p=planFinalTransferDisposition(input);assert.deepEqual(p,{quantity:"0.001",acceptedQuantity:"0.004",valueMinor:0n,roundingMinor:0n});});
test("loss after partial receipt covers only final outstanding balance, never creates nominal stock valuation",()=>{const p=planFinalTransferDisposition({...input,kind:"loss",observationKind:"missing",observedQuantity:"0.005"});assert.equal(p.quantity,"0.001");assert.equal(p.valueMinor,0n);assert.equal(p.roundingMinor,0n);});
test("reject inconsistent prior value, incorrect kind, insufficient observation and unfinished unaffected stock",()=>{
 for(const patch of [{acceptedValueMinor:1n},{observationKind:"missing"},{observedQuantity:"0.002"},{observedQuantity:"0"},{acceptedQuantity:"0.005"}])assert.throws(()=>planFinalTransferDisposition({...input,...patch}));
});
