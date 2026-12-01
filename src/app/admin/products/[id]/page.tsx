"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { api, apiOps, ApiError } from "@/services/client";
import { ProductMediaStudio } from "@/features/catalog/product-media-studio";
import {CatalogueWithdrawal} from "./catalogue-withdrawal";
import { useStaff } from "@/features/staff/role-context";
import { LoadingState, ErrorState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { clearDemoStaffSession, isDemoStaffSessionActive } from "@/features/staff/staff-demo-session";
import {catalogueProductSetupSchema,type CatalogueProductSetupOutcome} from "@/services/contracts";
import {resolveClientAdapter} from "@/services/adapters/browser";
import { parseMoneyToMinor } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { Pencil, Eye, EyeOff, Package, Warehouse } from "lucide-react";

type ProductDetail = Awaited<ReturnType<typeof apiOps.adminProduct>>;

export default function AdminProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, can, role } = useStaff();
  const { toast } = useToast();
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [priceTarget, setPriceTarget] = useState<ProductDetail["variants"][number] | null>(null);
  const [priceInput, setPriceInput] = useState("");
  const [priceReason, setPriceReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [setup,setSetup]=useState<"variant"|"publish"|null>(null);
  const [variant,setVariant]=useState({sku:"",name:"",unit:"piece",unitSize:"",price:"",barcode:""});
  const [setupNote,setSetupNote]=useState(""),[confirmed,setConfirmed]=useState(false),[setupError,setSetupError]=useState("");
  const setupLock=useRef(false),retry=useRef<{hash:string;key:string}|null>(null);
  const live=resolveClientAdapter().kind==="http:api";
  function beginSetup(kind:"variant"|"publish"){
    setSetupError("");setSetupNote("");setConfirmed(false);retry.current=null;
    setVariant({sku:"",name:"",unit:"piece",unitSize:"",price:"",barcode:""});setSetup(kind);
  }
  async function saveSetup(){
    if(!detail||!setup||setupLock.current)return;
    const input=setup==="variant"?{action:"add_variant",sku:variant.sku,name:variant.name,unit:variant.unit,unitSize:variant.unitSize,priceMinor:parseMoneyToMinor(variant.price),...(variant.barcode.trim()?{barcode:variant.barcode.trim()}:{}),note:setupNote}:{action:"publish",confirmedCatalogue:confirmed,note:setupNote};
    const parsed=catalogueProductSetupSchema.safeParse(input);
    if(!parsed.success){setSetupError("Check "+parsed.error.issues.map(i=>i.path.join(".")+": "+i.message).join("; "));return;}
    const hash=JSON.stringify(parsed.data);
    if(retry.current?.hash!==hash)retry.current={hash,key:crypto.randomUUID()};
    setupLock.current=true;setBusy(true);setSetupError("");
    try{
      const r=await api<CatalogueProductSetupOutcome>("admin.catalog.setup",{query:{id:detail.id},body:parsed.data,idempotencyKey:retry.current.key});
      if(r.productId!==detail.id||r.published!==(setup==="publish")||(setup==="variant"&&!r.variantId))throw new ApiError("BAD_RESPONSE","Catalogue setup outcome could not be verified.");
      setSetup(null);retry.current=null;await load();toast({title:setup==="publish"?"Product published":"Product variant added",description:"No stock quantity was created. Only verified goods receiving adds physical inventory."});
    }catch(e){setSetupError(e instanceof ApiError?e.message:"Could not verify catalogue setup. Retry the same details.");}
    finally{setupLock.current=false;setBusy(false);}
  }
  const [demoSession, setDemoSession] = useState(false);
  useEffect(() => { setDemoSession(isDemoStaffSessionActive()); }, []);

  const load = useCallback(async (requireFresh=false) => {
    try {
      setDetail(await apiOps.adminProduct(id));
      setError(null);
    } catch (e) {
      if(requireFresh)throw e;
      setError(e instanceof ApiError ? e.message : "Could not load this product.");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const togglePublication = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await apiOps.productUpdate({ productId: detail.id, isPublished: !detail.isPublished, actor: user.id });
      await load();
      toast({ title: detail.isPublished ? "Product unpublished" : "Product published" });
    } catch (e) {
      toast({ title: "Change failed", description: e instanceof ApiError ? e.message : undefined, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const savePrice = async () => {
    if (!priceTarget) return;
    const minor = parseMoneyToMinor(priceInput);
    if (minor === null || minor <= 0) {
      toast({ title: "Enter a valid price", variant: "destructive" });
      return;
    }
    if (minor === priceTarget.priceMinor) {
      toast({ title: "Price unchanged", description: "Enter a different selling price before saving." });
      return;
    }
    if (priceReason.trim().length < 3) {
      toast({ title: "Reason required", description: "Explain why the selling price is changing for the audit log.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      await apiOps.variantUpdate({ variantId: priceTarget.id, priceMinor: minor, reason: priceReason.trim(), expectedPriceMinor: priceTarget.priceMinor });
      await load();
      setPriceTarget(null);
      setPriceInput("");
      setPriceReason("");
      toast({ title: "Price updated", description: "The audit log records before/after values." });
    } catch (e) {
      toast({ title: "Price change failed", description: e instanceof ApiError ? e.message : undefined, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!detail) return <LoadingState rows={5} label="Loading product" />;

  return (
    <div className="space-y-4">
      {demoSession && <div role="status" className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950"><strong>Demo catalogue — separate from the public storefront.</strong> Changes made in this demo staff session affect sample records only and will not update customer prices or stock. Sign out of demo mode and use an authorised live staff account to edit the public catalogue. <button type="button" className="ml-1 font-semibold underline underline-offset-2" onClick={() => { clearDemoStaffSession(); window.location.assign("/staff/login"); }}>Exit demo and sign in to live catalogue</button></div>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="relative size-20 shrink-0 overflow-hidden rounded-xl border bg-muted" aria-hidden>
            <Image src={detail.image} alt="" fill sizes="80px" className="object-cover" />
          </span>
          <div>
            <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
              <Link href="/admin/products" className="hover:underline focus-visible:underline">Products</Link>
              <span aria-hidden> / </span> <span>{detail.name}</span>
            </nav>
            <h1 className="mt-1 font-serif text-2xl font-bold">{detail.name}</h1>
            <p className="text-sm text-muted-foreground">{detail.categoryName} · {detail.variants.length} variant(s)</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/products/${detail.slug}`} className="text-sm font-medium text-primary hover:underline focus-visible:underline">
            View on storefront
          </Link>
          {live&&!demoSession&&role==="owner_admin"&&can("catalog.edit")&&detail.isPublished&&detail.withdrawalEnabled===true&&<CatalogueWithdrawal product={detail} reload={()=>load(true)}/>}
          {can("catalog.edit") ? (
            <Button variant="outline" className="h-10" onClick={()=>live?beginSetup("publish"):void togglePublication()} disabled={busy||(live&&detail.isPublished)}>
              {detail.isPublished ? <><EyeOff className="size-4" aria-hidden /> {live?"Published":"Unpublish"}</> : <><Eye className="size-4" aria-hidden /> Publish</>}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="rounded-xl border bg-card p-4">
        <p className="text-sm text-muted-foreground">{detail.shortDescription}</p>
        <p className="mt-2 text-sm leading-relaxed">{detail.description}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {detail.tags.map((t) => <Badge key={t} variant="secondary" className="text-xs">{t}</Badge>)}
        </div>
      </div>

      <ProductMediaStudio productId={detail.id} productName={detail.name} />

      {/* variants */}
      <section aria-labelledby="variants-heading" className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4"><h2 id="variants-heading" className="font-semibold">Variants, pricing & availability</h2>{live&&!detail.isPublished&&can("catalog.edit")&&<Button size="sm" onClick={()=>beginSetup("variant")} disabled={busy}>Add variant</Button>}</div>
        {live&&<p className="p-3 text-xs text-muted-foreground">Create verified item variants and select an approved featured image with accurate alt text before publication. Stock is recorded separately through receiving. Existing published products require controlled catalogue changes.</p>}
        <div className="table-scroll">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left">
              <tr>
                <th className="p-3 font-semibold">Variant</th>
                <th className="p-3 text-right font-semibold">Selling price (₵)</th>
                <th className="p-3 font-semibold">Barcode</th>
                <th className="hidden p-3 font-semibold md:table-cell">Purchasing unit</th>
                <th className="p-3 text-right font-semibold">Sellable / reserved / available</th>
                <th className="p-3 text-right font-semibold">Edit</th>
              </tr>
            </thead>
            <tbody>
              {detail.variants.map((v) => (
                <tr key={v.id} className="border-t">
                  <td className="p-3">
                    <p className="font-medium">{v.name}</p>
                    <p className="text-xs text-muted-foreground">{v.unitSize} · safety {v.safetyStock}</p>
                  </td>
                  <td className="p-3 text-right">
                    <p className="font-semibold tabular-nums">{v.priceLabel}</p>
                    {v.compareAtPriceMinor ? <p className="text-xs text-muted-foreground line-through">₵{(v.compareAtPriceMinor / 100).toFixed(2)}</p> : null}
                  </td>
                  <td className="p-3 font-mono text-xs text-muted-foreground">{v.barcode ?? "—"}</td>
                  <td className="hidden p-3 text-xs text-muted-foreground md:table-cell">
                    {v.purchaseUnit ? `1 ${v.purchaseUnit.altUnit} = ${v.purchaseUnit.factor} ${v.purchaseUnit.baseUnit}` : "—"}
                  </td>
                  <td className="p-3 text-right text-xs">
                    <span className="tabular-nums">{v.availability.sellablePhysical}</span>
                    <span className="text-muted-foreground"> / </span>
                    <span className="tabular-nums text-primary">{v.availability.reserved}</span>
                    <span className="text-muted-foreground"> / </span>
                    <span className={`tabular-nums font-semibold ${Number(v.availability.availableToSell) === 0 ? "text-destructive" : ""}`}>{v.availability.availableToSell}</span>
                  </td>
                  <td className="p-3 text-right">
                    {can("catalog.edit") ? (
                      <Button size="sm" variant="outline" className="h-9" onClick={() => { setPriceTarget(v); setPriceInput((v.priceMinor / 100).toFixed(2)); setPriceReason(""); }}>
                        <Pencil className="size-3.5" aria-hidden /> Price
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Dialog open={!!setup} onOpenChange={v=>{if(!v&&!setupLock.current)setSetup(null)}}><DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{setup==="variant"?"Add product variant":"Publish product"}</DialogTitle><DialogDescription>{setup==="variant"?"Enter the genuine item identity, packaging and selling price. This does not add stock.":"Confirm that the product information, genuine featured image and variants are correct. Stock availability remains independently enforced."}</DialogDescription></DialogHeader>
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();void saveSetup()}}>{setup==="variant"?<div className="grid gap-3 sm:grid-cols-2">{(["sku","name","unitSize","price","barcode"] as const).map(k=><div key={k} className="space-y-1"><Label htmlFor={"setup-"+k}>{({sku:"SKU",name:"Variant name",unitSize:"Pack size",price:"Selling price (₵)",barcode:"Barcode (optional)"})[k]}</Label><Input id={"setup-"+k} value={variant[k]} required={k!=="barcode"} disabled={busy} maxLength={k==="barcode"?14:k==="price"?16:120} inputMode={k==="price"?"decimal":k==="barcode"?"numeric":"text"} onChange={e=>setVariant(v=>({...v,[k]:e.target.value}))}/></div>)}<div className="space-y-1"><Label htmlFor="setup-unit">Selling unit</Label><select id="setup-unit" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={variant.unit} disabled={busy} onChange={e=>setVariant(v=>({...v,unit:e.target.value}))}>{["piece","pack","bottle","box","bag","kg","litre"].map(u=><option key={u}>{u}</option>)}</select></div></div>:<label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I have verified the genuine catalogue details and approved image.</label>}
      <div className="space-y-1"><Label htmlFor="setup-note">Reason / verification note</Label><Input id="setup-note" value={setupNote} minLength={8} maxLength={500} required disabled={busy} onChange={e=>setSetupNote(e.target.value)}/></div>{setupError&&<p role="alert" className="text-sm text-destructive">{setupError}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>setSetup(null)}>Cancel</Button><Button type="submit" disabled={busy||setupNote.trim().length<8||(setup==="publish"&&!confirmed)}>{busy?"Saving…":setup==="variant"?"Save variant":"Publish product"}</Button></DialogFooter></form></DialogContent></Dialog>

      {/* lots */}
      <section aria-labelledby="lots-heading" className="overflow-hidden rounded-xl border bg-card">
        <h2 id="lots-heading" className="flex items-center gap-2 border-b p-4 font-semibold">
          <Warehouse className="size-5 text-primary" aria-hidden /> Lots
        </h2>
        <div className="table-scroll">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-left">
              <tr>
                <th className="p-3 font-semibold">Lot</th>
                <th className="p-3 text-right font-semibold">Quantity</th>
                <th className="p-3 font-semibold">Kind</th>
                <th className="p-3 font-semibold">Expiry</th>
              </tr>
            </thead>
            <tbody>
              {detail.lots.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="p-3 font-mono text-xs">{l.lotNumber}</td>
                  <td className="p-3 text-right tabular-nums">{l.quantity}</td>
                  <td className="p-3">
                    <Badge variant="outline" className={l.kind === "regular" && !l.isQuarantined ? "" : "border-warning/40 bg-warning/10 text-[color:var(--warning-foreground)]"}>
                      {l.isQuarantined ? "quarantined" : l.kind}
                    </Badge>
                  </td>
                  <td className="p-3 text-muted-foreground">{l.expiryDate ? formatDate(l.expiryDate) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* movements */}
      <section aria-labelledby="mov-heading" className="overflow-hidden rounded-xl border bg-card">
        <h2 id="mov-heading" className="flex items-center gap-2 border-b p-4 font-semibold">
          <Package className="size-5 text-primary" aria-hidden /> Recent movements
        </h2>
        {!detail.movements.length ? (
          <p className="p-4 text-sm text-muted-foreground">No movements recorded for this product yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {detail.movements.map((m) => (
              <li key={m.id} className="flex flex-wrap justify-between gap-2 p-3">
                <span>
                  <span className="font-semibold tabular-nums">{m.delta.startsWith("-") ? m.delta : `+${m.delta}`}</span>{" "}
                  <span className="text-muted-foreground">{m.reason.replace(/_/g, " ")}{m.note ? ` · ${m.note}` : ""} · resulting {m.resultingQty}</span>
                </span>
                <span className="text-xs text-muted-foreground">{m.atLabel} UTC</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* price dialog */}
      <Dialog open={!!priceTarget} onOpenChange={(o) => !o && setPriceTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Change price — {priceTarget?.name}</DialogTitle>
            <DialogDescription>
              Price changes are permission-gated and recorded in the audit log with before/after values.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {priceTarget ? (
              <div className="rounded-lg border bg-muted/40 p-3 text-sm" aria-live="polite">
                <p className="text-muted-foreground">Current selling price</p>
                <p className="text-lg font-semibold tabular-nums">₵{(priceTarget.priceMinor / 100).toFixed(2)}</p>
                {(() => {
                  const proposed = parseMoneyToMinor(priceInput);
                  if (proposed === null || proposed <= 0) return <p className="mt-1 text-muted-foreground">Enter a valid new price to preview the change.</p>;
                  const difference = proposed - priceTarget.priceMinor;
                  return <p className="mt-1 font-medium tabular-nums">New price: ₵{(proposed / 100).toFixed(2)} · {difference === 0 ? "No change" : `${difference > 0 ? "Increase" : "Decrease"}: ₵${(Math.abs(difference) / 100).toFixed(2)}`}</p>;
                })()}
              </div>
            ) : null}
            <div>
              <Label htmlFor="price-input">New price (₵)</Label>
              <Input id="price-input" className="h-11" inputMode="decimal" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} placeholder="e.g. 12.50" />
            </div>
            <div>
              <Label htmlFor="price-reason">Reason for change *</Label>
              <Input id="price-reason" className="h-11" value={priceReason} onChange={(e) => setPriceReason(e.target.value)} placeholder="e.g. supplier price update" />
            </div>
          </div>
          <DialogFooter>
            <Button className="h-11" onClick={savePrice} disabled={busy || !priceReason.trim() || parseMoneyToMinor(priceInput) === null || parseMoneyToMinor(priceInput) === priceTarget?.priceMinor}>{busy ? "Saving…" : "Save price"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
