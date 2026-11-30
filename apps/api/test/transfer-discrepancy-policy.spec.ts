import {test} from "node:test";
import assert from "node:assert/strict";
import {planTransferDiscrepancy,mayResolveLocatedMissing} from "../src/transfers/transfer-discrepancy-policy";
import type {ReceiptPreviewLot} from "../src/transfers/transfer-receipt-preview";
const lot:ReceiptPreviewLot={id:"lot-a",variantId:"rice",unit:"piece",lotNumber:"BATCH-1",expiryDate:null,dispatchedQuantity:"100",dispatchedValueMinor:"250000",unitCostMinor:2500,previouslyAcceptedQuantity:"98",previouslyAcceptedValueMinor:"245000"};
const today="2026-11-30";
test("missing units retain outstanding exposure without movement, posting or closure",()=>{
 const p=planTransferDiscrepancy([lot],[{dispatchLotId:lot.id,quantity:"2",kind:"missing"}],[],today);
 assert.equal(p.items[0].acceptedAtObservation,"98");
 assert.equal(p.items[0].outstandingAtObservationMilli,"2000");
 assert.equal(p.observedCarryingValueMinor,"5000");
 assert.equal(p.financialPostingCreated,false);assert.equal(p.stockMovementCreated,false);assert.equal(p.closureAuthorized,false);
});
test("reject over-report, duplicate lot, unknown lot, pending overlap and fractional whole units",()=>{
 const o={dispatchLotId:lot.id,quantity:"1",kind:"damaged" as const};
 for(const lines of [[{...o,quantity:"3"}],[o,o],[{...o,dispatchLotId:"unknown"}],[{...o,quantity:"0"}],[{...o,quantity:"0.5"}]])assert.throws(()=>planTransferDiscrepancy([lot],lines,[],today));
 assert.throws(()=>planTransferDiscrepancy([lot],[o],[lot.id],today));
 assert.throws(()=>planTransferDiscrepancy([lot],[o],["unknown"],today));
});
test("reject inconsistent authoritative historical value and validate expiry from the dispatched lot",()=>{
 const o={dispatchLotId:lot.id,quantity:"1",kind:"expired" as const};
 assert.throws(()=>planTransferDiscrepancy([lot],[o],[],today));
 assert.throws(()=>planTransferDiscrepancy([{...lot,expiryDate:"2026-12-01"}],[o],[],today));
 assert.throws(()=>planTransferDiscrepancy([{...lot,previouslyAcceptedValueMinor:"1"}],[{...o,kind:"missing"}],[],today));
 const p=planTransferDiscrepancy([{...lot,expiryDate:today}],[o],[],today);
 assert.equal(p.items[0].requiresSeparateCustodyResolution,true);
});
test("original fractional carrying value is conserved instead of repricing observed goods",()=>{
 const p=planTransferDiscrepancy([{...lot,unit:"kg",dispatchedQuantity:"0.005",dispatchedValueMinor:"2",unitCostMinor:333,previouslyAcceptedQuantity:"0.004",previouslyAcceptedValueMinor:"2"}],[{dispatchLotId:lot.id,quantity:"0.001",kind:"missing"}],[],today);
 assert.equal(p.observedCarryingValueMinor,"0");
});
const resolution={kind:"missing" as const,quantity:"2",acceptedAtObservation:"98",dispatchedQuantity:"100",acceptedNow:"100",observerId:"observer",dispatcherId:"dispatcher",reviewerId:"reviewer",laterReceiptActorIds:["receiver"]};
test("independent missing-stock reconciliation requires actual additional accepted quantities",()=>{
 assert.equal(mayResolveLocatedMissing(resolution),true);
 for(const changes of [{acceptedNow:"99"},{acceptedNow:"101"},{quantity:"0"},{acceptedNow:"bad"},{reviewerId:"observer"},{reviewerId:"dispatcher"},{reviewerId:"receiver"},{laterReceiptActorIds:[]},{kind:"damaged" as const},{kind:"expired" as const},{kind:"quantity_mismatch" as const}])assert.equal(mayResolveLocatedMissing({...resolution,...changes}),false);
});
