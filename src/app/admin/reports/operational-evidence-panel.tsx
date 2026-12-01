"use client";
import Link from "next/link";
import {api,ApiError} from "@/services/client";
import {operationalEvidenceSchema} from "@/services/contracts";
import {isDemoStaffSessionActive} from "@/features/staff/staff-demo-session";
import {useApiData} from "@/features/staff/admin-data";
import {Button} from "@/components/ui/button";
import {ErrorState,LoadingState} from "@/components/shared/states";
export function OperationalEvidencePanel(){
 const {data,loading,error,reload}=useApiData(async()=>{
  if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real administrator session required.");
  const p=operationalEvidenceSchema.safeParse(await api("admin.reports.operational-evidence"));
  if(!p.success)throw new ApiError("BAD_RESPONSE","Operational evidence could not be verified.");
  return p.data;
 },[]);
 return <section className="space-y-3 rounded-xl border bg-card p-4">
 <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-serif text-xl font-bold">Current operational evidence</h2><p className="text-sm text-muted-foreground">Connected database · current state, independent of report date filters</p></div><Button variant="outline" disabled={loading} onClick={reload}>Refresh evidence</Button></header>
 <p className="text-sm">Review only. No resend, payment retry, stock allocation or status change is performed here. Accepted by a provider is not proof of recipient delivery.</p>
 {loading?<LoadingState rows={3} label="Loading operational evidence"/>:error?<ErrorState message={error} onRetry={reload}/>:data&&<>
 <p className="text-xs text-muted-foreground">Snapshot: {new Date(data.asOf).toISOString()}</p>
 <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{[["Expired active reservation rows",data.expiredClaims.reservationRows],["Orders marked paid with expired active claims",data.expiredClaims.paidProjectionOrders],["Orders marked pending with expired active claims",data.expiredClaims.pendingPaymentOrders],["Other orders with expired active claims",data.expiredClaims.otherOrders],["Missing-order claim rows",data.expiredClaims.missingOrderRows],["Non-order expired claim rows",data.expiredClaims.nonOrderRows],["Pending payment attempts",data.payments.pendingAttempts],["Settlement exceptions",data.payments.settlementExceptions],["Orders requiring financial review",data.payments.ordersRequiringReview]].map(([label,n])=><div key={label} className="rounded-lg border p-3"><p className="text-sm text-muted-foreground">{label}</p><p className="text-xl font-semibold tabular-nums">{n}</p></div>)}</div>
 <p className="text-sm">Paid is the stored order projection, not an independent capture verification. Use existing fulfilment and payment review before recovering stock.</p>
 <div className="flex flex-wrap gap-3 text-sm"><Link className="font-medium underline" href="/admin/fulfilment/exceptions">Fulfilment exceptions</Link><Link className="font-medium underline" href="/admin/orders">Order review</Link></div>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left"><th className="p-2">Channel</th><th className="p-2">Pending</th><th className="p-2">Accepted, delivery unconfirmed</th><th className="p-2">Uncertain / started / other sending</th><th className="p-2">Recorded delivered</th><th className="p-2">Failed</th><th className="p-2">Suppressed</th></tr></thead><tbody>{data.messages.map(m=><tr className="border-t" key={m.channel}><th scope="row" className="p-2 text-left uppercase">{m.channel}</th><td className="p-2">{m.pending}</td><td className="p-2">{m.acceptedAwaitingDelivery}</td><td className="p-2">{m.outcomeUnknown} / {m.attemptStarted} / {m.otherSending}</td><td className="p-2">{m.delivered}</td><td className="p-2">{m.failed}</td><td className="p-2">{m.suppressed}</td></tr>)}</tbody></table></div>
 </>}
 </section>;
}
