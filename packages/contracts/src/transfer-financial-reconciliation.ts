/** Read-only carrying-value bridge. Never constructs or posts a GL journal.
 * Amounts are integer pesewas; quantities are exact thousandths of base units.
 * Persisted source dispatch and receipt/disposition snapshots, not retail prices,
 * provide all inputs. Any inconsistency fails closed. */
import type {InternalTransferRow} from "./internal-transfers";
const zero=BigInt(0);
function signedMinor(s:string):bigint{if(!/^-?\d{1,19}$/.test(s))throw new Error("Invalid rounding evidence");return BigInt(s);}
function minor(s:string):bigint{
 if(!/^\d{1,19}$/.test(s)||BigInt(s)>BigInt("9223372036854775807"))throw new Error("Invalid carrying value");
 return BigInt(s);
}
function milli(s:string):bigint{
 if(!/^\d{1,12}(\.\d{1,3})?$/.test(s))throw new Error("Invalid quantity");
 const [whole,frac=""]=s.split(".");
 return BigInt(whole)*BigInt(1000)+BigInt(frac.padEnd(3,"0"));
}
export function reconcileTransferCarryingValues(row:InternalTransferRow){
 if(!row.dispatch||!row.receiptProgress||!row.sourceId||row.sourceId===row.destinationId)throw new Error("Dispatch and destination evidence required");
 const progress=row.receiptProgress,dispatch=row.dispatch;
 if(new Set(dispatch.lots.map(l=>l.id)).size!==dispatch.lots.length||new Set(progress.lots.map(l=>l.dispatchLotId)).size!==progress.lots.length||dispatch.lots.length!==progress.lots.length)throw new Error("Dispatch/receipt lot set mismatch");
 let original=zero,saleable=zero,quarantine=zero,loss=zero,transit=zero,receiptRounding=zero,quarantineRounding=zero;
 let roundingEvidenceComplete=true;
 const lots=dispatch.lots.map(d=>{
  const r=progress.lots.find(p=>p.dispatchLotId===d.id);
  if(!r)throw new Error("Missing receipt lot evidence");
  const amounts=[r.acceptedValueMinor,r.quarantinedValueMinor??"0",r.lossValueMinor??"0",r.outstandingValueMinor].map(minor);
  const quantities=[r.acceptedQuantity,r.quarantinedQuantity??"0",r.lostQuantity??"0",r.remainingQuantity].map(milli);
  const v=minor(d.valueMinor),q=milli(d.quantity);
  if(q<=zero||quantities.reduce((a,b)=>a+b,zero)!==q||amounts.reduce((a,b)=>a+b,zero)!==v||quantities.some((n,i)=>n===zero&&amounts[i]!==zero))throw new Error("Dispatch lot does not reconcile");
  if(r.receiptRoundingMinor===undefined||r.quarantineRoundingMinor===undefined)roundingEvidenceComplete=false;
  else{const sr=signedMinor(r.receiptRoundingMinor),qr=signedMinor(r.quarantineRoundingMinor);if(amounts[0]-sr<zero||amounts[1]-qr<zero||(quantities[0]===zero&&sr!==zero)||(quantities[1]===zero&&qr!==zero))throw new Error("Rounding evidence does not reconcile");receiptRounding+=sr;quarantineRounding+=qr;}
  original+=v;saleable+=amounts[0];quarantine+=amounts[1];loss+=amounts[2];transit+=amounts[3];
  return {lotId:d.id,lotNumber:d.lotNumber,originalValueMinor:v.toString(),saleableValueMinor:amounts[0].toString(),quarantineValueMinor:amounts[1].toString(),lossValueMinor:amounts[2].toString(),transitValueMinor:amounts[3].toString()};
 });
 if(original!==minor(dispatch.totalValueMinor)||saleable!==minor(progress.acceptedValueMinor)||quarantine!==minor(progress.quarantinedValueMinor??"0")||loss!==minor(progress.lossValueMinor??"0")||transit!==minor(progress.outstandingValueMinor))throw new Error("Transfer totals do not reconcile");
 if(Boolean(row.closure)!==(progress.state==="closed"))throw new Error("Closure state mismatch");
 if(row.closure&&(transit!==zero||progress.lots.some(l=>milli(l.remainingQuantity)!==zero)||saleable!==minor(row.closure.acceptedValueMinor)||quarantine!==minor(row.closure.quarantinedValueMinor??"0")||loss!==minor(row.closure.lossValueMinor??"0")))throw new Error("Closure values do not reconcile");
 return {transferId:row.id,sourceId:row.sourceId,destinationId:row.destinationId,currency:"GHS" as const,closed:Boolean(row.closure),originalValueMinor:original.toString(),saleableValueMinor:saleable.toString(),quarantineValueMinor:quarantine.toString(),lossValueMinor:loss.toString(),transitValueMinor:transit.toString(),lots,rounding:roundingEvidenceComplete?{saleableNominalValueMinor:(saleable-receiptRounding).toString(),quarantineNominalValueMinor:(quarantine-quarantineRounding).toString(),netRoundingMinor:(receiptRounding+quarantineRounding).toString()}:null,financialPostingCreated:false as const};
}
