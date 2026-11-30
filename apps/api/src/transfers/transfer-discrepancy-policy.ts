import {previewTransferReceipt,type ReceiptPreviewLot} from "./transfer-receipt-preview";
import {quantityMilli} from "./transfer-valuation";

export const discrepancyKinds=["missing","damaged","expired","quantity_mismatch"] as const;
export type DiscrepancyKind=typeof discrepancyKinds[number];
export type DiscrepancyObservation={dispatchLotId:string;quantity:string;kind:DiscrepancyKind};

/** A discrepancy is evidence of an unresolved part of the immutable dispatch.
 * It neither consumes nor receives stock, and its value is NOT a write-off,
 * journal, liability or permission to release a hold. Facts must be obtained
 * inside the transfer lock from authoritative persisted evidence. */
export function planTransferDiscrepancy(
 lots:readonly ReceiptPreviewLot[],
 observations:readonly DiscrepancyObservation[],
 pendingLotIds:readonly string[],
 today:string,
){
 const indexed=new Map(lots.map(l=>[l.id,l]));
 if(new Set(pendingLotIds).size!==pendingLotIds.length||pendingLotIds.some(id=>!indexed.has(id)))throw new Error("Invalid pending discrepancy evidence");
 for(const observation of observations){
  if(!discrepancyKinds.includes(observation.kind))throw new Error("Unknown discrepancy kind");
  if(pendingLotIds.includes(observation.dispatchLotId))throw new Error("Resolve existing lot discrepancy before recording another");
 }
 // Reuse the same cumulative quantity and carrying-value checks as receipt.
 // No receipt is executed; the calculation only identifies the observed
 // outstanding portion and its original carrying-value exposure.
 const preview=previewTransferReceipt(lots,observations,today);
 const items=observations.map(o=>{
  const fact=indexed.get(o.dispatchLotId)!;
  const p=preview.items.find(l=>l.dispatchLotId===o.dispatchLotId)!;
  if(o.kind==="expired"&&!p.requiresExpiryQuarantine)throw new Error("Expiry discrepancy requires a known expired dispatch lot");
  return {
   dispatchLotId:o.dispatchLotId,kind:o.kind,quantity:p.receiptQuantity,
   acceptedAtObservation:p.previouslyAcceptedQuantity,
   dispatchedQuantity:p.dispatchedQuantity,
   outstandingAtObservationMilli:(quantityMilli(p.dispatchedQuantity)-quantityMilli(p.previouslyAcceptedQuantity)).toString(),
   observedCarryingValueMinor:p.receiptValueMinor,
   dispatchedValueMinor:fact.dispatchedValueMinor,
   requiresSeparateCustodyResolution:o.kind!=="missing",
  };
 });
 return {items,observedCarryingValueMinor:items.reduce((s,l)=>s+BigInt(l.observedCarryingValueMinor),0n).toString(),
  financialPostingCreated:false as const,stockMovementCreated:false as const,closureAuthorized:false as const};
}

/** Only a missing-quantity observation can be cleared by later accepted
 * physical receipts alone. Damage/expiry/mismatch require a separate governed
 * custody or financial disposition. The independent reviewer cannot be the
 * observer, dispatcher, or receiver of any claimed replacement evidence. */
export function mayResolveLocatedMissing(input:{
 kind:DiscrepancyKind;quantity:string;acceptedAtObservation:string;dispatchedQuantity:string;
 acceptedNow:string;observerId:string;dispatcherId:string;reviewerId:string;
 laterReceiptActorIds:readonly string[];
}):boolean{
 if(input.kind!=="missing"||!input.observerId||!input.dispatcherId||!input.reviewerId||
  input.reviewerId===input.observerId||input.reviewerId===input.dispatcherId||
  !input.laterReceiptActorIds.length||input.laterReceiptActorIds.some(id=>!id||id===input.reviewerId))return false;
 try{
  const quantity=quantityMilli(input.quantity),before=quantityMilli(input.acceptedAtObservation),
   dispatched=quantityMilli(input.dispatchedQuantity),now=quantityMilli(input.acceptedNow);
  return quantity>0n&&before+quantity<=dispatched&&now<=dispatched&&now>=before+quantity;
 }catch{return false;}
}
