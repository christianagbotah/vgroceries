import {formatTransferMoney,type InternalTransferRow} from "../../../../../packages/contracts/src/internal-transfers";
import {reconcileTransferCarryingValues} from "../../../../../packages/contracts/src/transfer-financial-reconciliation";

export function TransferFinancialReconciliation({row}:{row:InternalTransferRow}){
 if(!row.dispatch||!row.receiptProgress)return null;
 let result:ReturnType<typeof reconcileTransferCarryingValues>;
 try{result=reconcileTransferCarryingValues(row);}catch{return <p role="alert" className="rounded-lg border p-3 text-sm text-destructive">Financial reconciliation unavailable: the original dispatch and destination evidence do not balance. Investigate before posting.</p>;}
 const columns=[["Original source carrying value",result.originalValueMinor],["Saleable receipts",result.saleableValueMinor],["Quarantine custody",result.quarantineValueMinor],["Verified missing-stock loss",result.lossValueMinor],["Outstanding in transit",result.transitValueMinor]];
 return <section className="space-y-3 rounded-lg border p-3">
  <h2 className="font-semibold">Inter-branch carrying-value reconciliation</h2>
  <p className="text-xs text-muted-foreground">{result.closed?"Independently closed":"Open transfer"} · Evidence-based valuation only. This report does not post a journal. See the accounting register for actual approval and reversal status.</p>
  <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{columns.map(([label,value])=><div key={label} className="rounded-md border p-2"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{formatTransferMoney(value)}</dd></div>)}</dl>
  <div className="overflow-x-auto"><table className="w-full text-xs"><caption className="pb-2 text-left">Original dispatch value allocation by batch</caption><thead><tr className="border-b"><th className="text-left">Batch</th>{["Original","Saleable","Quarantine","Loss","In transit"].map(l=><th key={l} className="text-right">{l}</th>)}</tr></thead><tbody>{result.lots.map(l=><tr key={l.lotId} className="border-b"><td className="py-2">{l.lotNumber}</td>{[l.originalValueMinor,l.saleableValueMinor,l.quarantineValueMinor,l.lossValueMinor,l.transitValueMinor].map((v,i)=><td key={i} className="whitespace-nowrap text-right tabular-nums">{formatTransferMoney(v)}</td>)}</tr>)}</tbody></table></div>
  {result.rounding?<dl className="grid gap-2 border-t pt-2 sm:grid-cols-3"><div><dt className="text-xs text-muted-foreground">Saleable nominal lot value</dt><dd>{formatTransferMoney(result.rounding.saleableNominalValueMinor)}</dd></div><div><dt className="text-xs text-muted-foreground">Quarantine nominal lot value</dt><dd>{formatTransferMoney(result.rounding.quarantineNominalValueMinor)}</dd></div><div><dt className="text-xs text-muted-foreground">Net carrying-value rounding</dt><dd>{result.rounding.netRoundingMinor.startsWith("-")?"−":""}{formatTransferMoney(result.rounding.netRoundingMinor.replace(/^-/,""))}</dd></div></dl>:<p className="text-xs text-muted-foreground">Recorded rounding evidence is unavailable in this response; nominal values cannot be inferred.</p>}
  <p className="text-xs">No supplier payable, sales revenue, tax or cash transaction is inferred from an internal transfer.</p>
 </section>;
}
