import {test} from "node:test";
import assert from "node:assert/strict";
import {reconcileTransferCarryingValues} from "../../../packages/contracts/src/transfer-financial-reconciliation";
import type {InternalTransferRow} from "../../../packages/contracts/src/internal-transfers";
function evidence(){
 return {id:"t1",sourceId:"s",destinationId:"d",dispatch:{totalValueMinor:"100",lots:[{id:"l",lotNumber:"B1",quantity:"1",valueMinor:"100"}]},receiptProgress:{state:"closed",acceptedValueMinor:"60",quarantinedValueMinor:"30",lossValueMinor:"10",outstandingValueMinor:"0",lots:[{dispatchLotId:"l",acceptedQuantity:"0.6",quarantinedQuantity:"0.3",lostQuantity:"0.1",remainingQuantity:"0",acceptedValueMinor:"60",quarantinedValueMinor:"30",lossValueMinor:"10",outstandingValueMinor:"0"}]},closure:{acceptedValueMinor:"60",quarantinedValueMinor:"30",lossValueMinor:"10"}} as unknown as InternalTransferRow;
}
test("reconcile exact original value across all disposition classes without posting",()=>{
 const r=reconcileTransferCarryingValues(evidence());
 assert.deepEqual([r.originalValueMinor,r.saleableValueMinor,r.quarantineValueMinor,r.lossValueMinor,r.transitValueMinor],["100","60","30","10","0"]);assert.equal(r.financialPostingCreated,false);
});
test("reject quantity mismatch, missing or duplicated lots, unbalanced values and closure mismatch",()=>{
 const patches:Array<(r:InternalTransferRow)=>void>=[
 r=>{r.receiptProgress!.lots[0].remainingQuantity="0.1";},
 r=>{r.receiptProgress!.lots=[];},
 r=>{r.receiptProgress!.lots.push(r.receiptProgress!.lots[0]);},
 r=>{r.receiptProgress!.lots[0].lossValueMinor="9";},
 r=>{r.closure!.acceptedValueMinor="61";},
 r=>{r.sourceId=r.destinationId;},
 ];
 for(const patch of patches){const r=evidence();patch(r);assert.throws(()=>reconcileTransferCarryingValues(r));}
});
test("partial receipt retains outstanding transit value, including zero-value physical stock",()=>{
 const r=evidence();r.closure=null;r.receiptProgress!.state="partial";r.receiptProgress!.lots[0].lostQuantity="0";r.receiptProgress!.lots[0].lossValueMinor="0";r.receiptProgress!.lots[0].remainingQuantity="0.1";r.receiptProgress!.lots[0].outstandingValueMinor="10";r.receiptProgress!.lossValueMinor="0";r.receiptProgress!.outstandingValueMinor="10";
 assert.equal(reconcileTransferCarryingValues(r).transitValueMinor,"10");
 r.dispatch!.totalValueMinor="0";r.dispatch!.lots[0].valueMinor="0";for(const k of ["acceptedValueMinor","quarantinedValueMinor","outstandingValueMinor"] as const){r.receiptProgress![k]="0";r.receiptProgress!.lots[0][k]="0";}
 assert.equal(reconcileTransferCarryingValues(r).transitValueMinor,"0");
});

test("recorded rounding reconciles nominal destination values, not retail prices",()=>{const r=evidence();r.receiptProgress!.lots[0].receiptRoundingMinor="2";r.receiptProgress!.lots[0].quarantineRoundingMinor="-1";assert.deepEqual(reconcileTransferCarryingValues(r).rounding,{saleableNominalValueMinor:"58",quarantineNominalValueMinor:"31",netRoundingMinor:"1"});r.receiptProgress!.lots[0].receiptRoundingMinor="61";assert.throws(()=>reconcileTransferCarryingValues(r));});
