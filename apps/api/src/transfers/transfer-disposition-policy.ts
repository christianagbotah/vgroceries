import {quantityMilli,receiptCarryingValue} from "./transfer-valuation";
function decimal(q:bigint){return (q/1000n).toString()+(q%1000n?"."+(q%1000n).toString().padStart(3,"0").replace(/0+$/,""):"");}
export function planFinalTransferDisposition(input:{
 kind:"quarantine"|"loss";observationKind:string;observedQuantity:string;dispatchedQuantity:string;acceptedQuantity:string;dispatchedValueMinor:bigint;acceptedValueMinor:bigint;unitCostMinor:number;
}){
 if(input.kind==="loss"?input.observationKind!=="missing":!["damaged","expired","quantity_mismatch"].includes(input.observationKind))throw new Error("Disposition kind conflicts with observation");
 const dispatched=quantityMilli(input.dispatchedQuantity),accepted=quantityMilli(input.acceptedQuantity),observed=quantityMilli(input.observedQuantity),remaining=dispatched-accepted;
 if(remaining<=0n||observed<=0n||remaining>observed||(input.kind==="quarantine"&&remaining!==observed))throw new Error("First reconcile unaffected quantities and confirm final outstanding goods");
 if(input.dispatchedValueMinor<0n||input.acceptedValueMinor<0n||input.acceptedValueMinor!==(2n*accepted*input.dispatchedValueMinor+dispatched)/(2n*dispatched))throw new Error("Original receipt valuation does not reconcile");
 const exact=receiptCarryingValue(input.dispatchedQuantity,input.acceptedQuantity,decimal(remaining),input.dispatchedValueMinor,input.unitCostMinor);
 if(exact.valueMinor!==input.dispatchedValueMinor-input.acceptedValueMinor||exact.outstandingValueMinor!==0n)throw new Error("Final disposition does not reconcile carrying value");
 return {quantity:decimal(remaining),acceptedQuantity:decimal(accepted),valueMinor:exact.valueMinor,roundingMinor:input.kind==="quarantine"?exact.roundingMinor:0n};
}
