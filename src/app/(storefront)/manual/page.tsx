"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, ExternalLink, Search } from "lucide-react";

type Topic = { title: string; url: string; audience: string; steps: string[]; status?: string };
type Section = { name: string; topics: Topic[] };
const sections: Section[] = [
  { name: "Customer storefront", topics: [
    { title: "Browse groceries", url: "/", audience: "Customer", steps: ["Open the storefront.", "Browse categories and product cards.", "Check the current price, quantity and availability before adding to cart."] },
    { title: "Categories", url: "/categories", audience: "Customer", steps: ["Open Categories.", "Choose a category to narrow the catalogue.", "Open a product to review its details."] },
    { title: "Shopping cart", url: "/cart", audience: "Customer", steps: ["Review selected products and quantities.", "Remove unwanted items or adjust quantities.", "Proceed to checkout when the order is correct."] },
    { title: "Checkout", url: "/checkout", audience: "Customer", steps: ["Confirm the order summary and fulfilment information.", "Select an available payment method.", "Wait for verified payment confirmation; do not assume an interrupted payment succeeded."] },
    { title: "Customer sign-in", url: "/account/login", audience: "Customer", steps: ["Enter your account credentials.", "Use the password visibility control if needed.", "Sign in to manage your customer account."] },
    { title: "Order tracking", url: "/track", audience: "Customer", steps: ["Open the tracking page.", "Enter the requested order reference and verification details.", "Read the current order status."] },
    { title: "Customer help", url: "/help", audience: "Customer", steps: ["Open Help.", "Review available guidance and support options."] },
  ] },
  { name: "Catalogue and stock", topics: [
    { title: "Products and pricing", url: "/admin/products", audience: "Admin / operations", steps: ["Open Products and find the relevant item.", "Edit the permitted product fields.", "Preview price changes and provide a reason where required before saving."] },
    { title: "Categories management", url: "/admin/categories", audience: "Admin / operations", steps: ["Review category records.", "Make authorised catalogue changes.", "Check the public category view afterwards."] },
    { title: "Inventory", url: "/admin/inventory", audience: "Inventory officer", steps: ["Review stock and exceptions.", "Record receiving, counts and adjustments through the available workflow.", "Investigate discrepancies before making corrections."] },
    { title: "Physical stock counts", url: "/admin/inventory/stocktakes", audience: "Inventory officer / independent reviewer", status: "A count or review is not itself a stock adjustment. Stock correction commands require separate activation and physical acceptance.", steps: ["Select the permitted branch and record actual counted quantities and evidence.", "Submit the count for independent review; reconcile stock movements and reservations since the count.", "Use a linked governed correction only after review and when the correction workflow is enabled. Never overwrite physical stock to force a match."] },
    { title: "Branch transfers", url: "/admin/inventory/transfers", audience: "Inventory officer / administrator", status: "Transfer mutation commands are independently gated. Read-only history and deployed code do not imply permission to move stock.", steps: ["Create an actual destination requisition using verified products and quantities, when enabled.", "Obtain head-office authorization and reserve the correct source stock.", "Record physical dispatch, then inspect and receive the actual goods at the destination; record partial receipts separately.", "Register missing, damaged, expired or mismatched goods. Keep unsafe stock out of saleable inventory.", "An independent administrator reconciles original lot quantities and value before closure. Closure does not post a financial journal."] },
    { title: "Transfer quarantine custody", url: "/admin/inventory/transfers", audience: "Destination inventory officer / independent administrator", status: "Whole-lot release/disposal requires separately enabled commands and approved food-safety procedures. Never release damaged, expired or unknown-expiry goods.", steps: ["Review actual held stock and its immutable transfer disposition.", "Record witnessed disposal evidence or independently verified safe quantity-mismatch evidence with known future expiry.", "Obtain an independent decision. Release creates a linked new saleable lot without rewriting the original admission; disposal records an exact removal.", "Keep accounting evidence separate and escalate unresolved financial treatment."] },
    { title: "Suppliers", url: "/admin/suppliers", audience: "Purchasing", steps: ["Review supplier records.", "Maintain approved supplier details.", "Verify changes before placing orders."] },
    { title: "Purchases", url: "/admin/purchases", audience: "Purchasing", steps: ["Review purchase records.", "Follow approval and receiving steps where available.", "Reconcile received goods against the purchase record."] },
  ] },
  { name: "Sales and fulfilment", topics: [
    { title: "Orders", url: "/admin/orders", audience: "Operations", steps: ["Review incoming orders and their status.", "Open an order for item and fulfilment details.", "Record authorised status changes."] },
    { title: "Point of sale", url: "/admin/pos", audience: "Cashier", steps: ["Sign in with your assigned staff account.", "Follow the available POS sale and payment workflow.", "Issue receipts and reconcile the cash session."] },
    { title: "Fulfilment", url: "/admin/fulfilment", audience: "Picker / packer", steps: ["Review work awaiting fulfilment.", "Check quantities and item identity.", "Record exceptions and handover using the system workflow."] },
    { title: "Dispatch", url: "/admin/dispatch", audience: "Dispatcher", steps: ["Review orders ready for dispatch.", "Coordinate authorised assignments.", "Track exceptions and proof of delivery."] },
    { title: "Delivery providers", url: "/admin/providers", audience: "Administrator", status: "Provider add/edit and external courier API configuration are not available in the current dashboard.", steps: ["Review the existing provider cards.", "Use Integrations to see supported and planned provider types.", "Do not treat a listed provider as a connected courier."] },
  ] },
  { name: "Payments, returns and finance", topics: [
    { title: "Payments", url: "/admin/payments", audience: "Finance", steps: ["Review payment attempts and statuses.", "Reconcile unresolved transactions against verified provider records.", "Do not manually confirm an unverified payment."] },
    { title: "Refunds", url: "/admin/refunds", audience: "Finance", steps: ["Review the refund request and evidence.", "Follow approval and provider-verification steps.", "Record the final outcome without duplicate processing."] },
    { title: "Returns", url: "/admin/returns", audience: "Operations", steps: ["Review the return request.", "Inspect the returned items and condition.", "Follow the authorised restock or refund process."] },
    { title: "Supplier invoices and credits", url: "/admin/purchases/documents", audience: "Purchasing / finance administrator", status: "Document evidence alone is not an unpaid balance or confirmation of settlement. Actual payable posting is independently gated.", steps: ["Match the genuine supplier invoice to an actual receiving record and original approved cost.", "Record credit evidence only for an actual completed supplier return, within the original value.", "Use approved accounting periods and independent decisions for eligible postings. Reconcile genuine payment evidence separately."] },
    { title: "Transfer accounting and reversals", url: "/admin/inventory/transfers", audience: "Finance administrator", status: "Same-period closed-transfer internal subledger only; accounting commands are gated. External ledger posting and cross-period recognition are not certified by this workflow.", steps: ["Review original carrying value, receipt, quarantine, loss and recorded rounding.", "Use genuine accountant-approved branch-pair chart mappings and an open accounting period.", "Request a balanced journal from closed-transfer evidence; obtain independent approval.", "Review exact original lines and any approved equal-and-opposite reversal. Reconcile against external accounting records; no funds move from this screen."] },
    { title: "Reports", url: "/admin/reports", audience: "Manager / finance", steps: ["Choose the relevant report.", "Review dates, filters and totals.", "Reconcile any financial figures against source records."] },
  ] },
  { name: "Administration and security", topics: [
    { title: "Administration dashboard", url: "/admin", audience: "Staff", steps: ["Sign in using your own authorised account.", "Review dashboard alerts and operational queues.", "Use the navigation menu to open your permitted modules."] },
    { title: "Team and roles", url: "/admin/team", audience: "Administrator", status: "Custom role creation and a dynamic permission editor are not yet available.", steps: ["Review predefined staff roles.", "Use verified staff onboarding only where enabled.", "Read role operating guides before assigning responsibilities."] },
    { title: "Role operating guides", url: "/admin/guides", audience: "All staff", steps: ["Select a staff role.", "Read its daily workflow and cautions.", "Review the frontend permission reference; backend authorisation is authoritative."] },
    { title: "Integrations and providers", url: "/admin/integrations", audience: "Administrator", status: "Payment/SMS credential editors and live gateway switching are not implemented.", steps: ["Review payment, SMS and delivery integration categories.", "Check the configuration status notices.", "Keep API keys out of general settings and support messages."] },
    { title: "Business settings", url: "/admin/settings", audience: "Administrator", steps: ["Review business and fulfilment configuration.", "Save only authorised changes.", "Use the Integrations page for gateway readiness information."] },
    { title: "Audit history", url: "/admin/audit", audience: "Administrator", steps: ["Review recorded administrative activity.", "Investigate unexpected changes.", "Preserve audit evidence when escalating incidents."] },
  ] },
];

export default function SystemManualPage() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("Administration dashboard");
  const articleRef = useRef<HTMLElement>(null);
  const topics = useMemo(() => sections.flatMap(s => s.topics), []);
  const topic = topics.find(t => t.title === selected) ?? topics[0];
  const index = topics.indexOf(topic);
  const chapter = sections.find(s => s.topics.includes(topic))!;
  const filtered = sections.map(section => ({
    ...section,
    topics: section.topics.filter(t => (section.name + " " + t.title + " " + t.audience).toLowerCase().includes(search.trim().toLowerCase())),
  })).filter(section => section.topics.length);
  const resultCount = filtered.reduce((total, section) => total + section.topics.length, 0);

  function chooseTopic(title: string) {
    setSelected(title);
    // On narrow screens the guide sits below the contents; bring it into view.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => articleRef.current?.scrollIntoView({ block: "start" }));
    }
  }

  return (
    <section aria-labelledby="manual-title" className="mx-auto w-full max-w-[1500px] px-4 pb-14 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16" data-testid="system-manual">
      <header className="mb-6 rounded-2xl border border-primary/10 bg-card px-5 py-5 shadow-sm sm:px-7 sm:py-6 lg:mb-8">
        <div className="flex items-start gap-3 sm:gap-4">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary sm:size-12">
            <BookOpen className="size-6" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">Help &amp; documentation</p>
            <h1 id="manual-title" className="font-serif text-2xl font-bold leading-tight tracking-tight sm:text-3xl">Variety Groceries system manual</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">Interactive, navigable guide to the storefront and staff operations. Open the actual application page from each topic. Implementation limitations are identified explicitly.</p>
            <p className="mt-3 text-xs font-medium text-muted-foreground">{sections.length} sections · {topics.length} topics</p>
          </div>
        </div>
      </header>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-7 xl:grid-cols-[310px_minmax(0,1fr)]">
        <aside className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm lg:sticky lg:top-[calc(var(--storefront-sticky-height,5rem)+1rem)]" aria-label="Manual contents">
          <div className="space-y-3 border-b px-4 pb-3 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">Contents</h2>
              <span className="text-xs text-muted-foreground" role="status">{resultCount} topics</span>
            </div>
            <label className="flex items-center gap-2 rounded-lg border bg-background px-3 focus-within:ring-2 focus-within:ring-primary/30">
              <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <input type="search" className="min-h-11 w-full min-w-0 bg-transparent text-sm outline-none" placeholder="Search the manual" value={search} onChange={e=>setSearch(e.target.value)} aria-label="Search manual topics"/>
            </label>
          </div>
          <nav aria-label="Manual topics" className="max-h-64 space-y-4 overflow-y-auto overscroll-contain p-3 sm:max-h-80 lg:max-h-[max(12rem,calc(100dvh-var(--storefront-sticky-height,5rem)-9rem))]">
            {filtered.length === 0 && <div className="px-2 py-4 text-sm text-muted-foreground">No matching topics. <button type="button" onClick={()=>setSearch("")} className="font-semibold text-primary underline">Clear search</button></div>}
            {filtered.map(section => (
              <div key={section.name}>
                <h3 className="px-2 pb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">{section.name}</h3>
                <div className="space-y-1">
                  {section.topics.map(t => (
                    <button type="button" key={t.title} onClick={()=>chooseTopic(t.title)} aria-current={selected===t.title?"page":undefined} className={`block min-h-11 w-full cursor-pointer rounded-lg border-l-2 px-3 py-2.5 text-left text-sm leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-primary ${selected===t.title?"border-primary bg-primary/10 font-semibold text-primary":"border-transparent hover:bg-muted"}`}>{t.title}</button>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </aside>
        <article ref={articleRef} aria-labelledby="manual-topic-title" className="min-w-0 scroll-mt-[calc(var(--storefront-sticky-height,7.5rem)+1rem)] overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="border-b bg-muted/20 px-5 py-5 sm:px-7 sm:py-6 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">{chapter.name}</p>
            <div className="mt-2 flex flex-col items-start justify-between gap-4 sm:flex-row">
              <div className="min-w-0">
                <h2 id="manual-topic-title" className="break-words text-xl font-bold leading-tight sm:text-2xl">{topic.title}</h2>
                <p className="mt-2 text-sm text-muted-foreground">For {topic.audience} · Topic {index+1} of {topics.length}</p>
              </div>
              <Link href={topic.url} className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto">Open actual page <ExternalLink className="size-4" aria-hidden /></Link>
            </div>
          </div>
          <div className="space-y-6 px-5 py-6 sm:px-7 lg:px-8 lg:py-8">
            {topic.status && <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm leading-relaxed"><strong>Implementation limitation:</strong> {topic.status}</div>}
            <section aria-labelledby="manual-procedure">
              <h3 id="manual-procedure" className="text-base font-semibold sm:text-lg">Step-by-step operating procedure</h3>
              <ol className="mt-4 space-y-3">
                {topic.steps.map((step,i)=><li key={step} className="flex items-start gap-3 rounded-xl border bg-background/60 p-3 sm:p-4"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary" aria-hidden>{i+1}</span><span className="min-w-0 pt-0.5 text-sm leading-relaxed sm:text-base">{step}</span></li>)}
              </ol>
            </section>
            <section className="rounded-xl border bg-muted/30 p-4 text-sm leading-relaxed sm:p-5">
              <h3 className="font-semibold">Graphical walkthrough</h3>
              <p className="mt-2 text-muted-foreground">Use “Open actual page” to view the current live screen. Verified, annotated screenshots for each page and mobile view are not yet included in this manual.</p>
            </section>
          </div>
          <div className="flex flex-wrap justify-between gap-3 border-t bg-muted/10 px-5 py-4 sm:px-7 lg:px-8">
            {index>0 && <button type="button" className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium hover:bg-muted" onClick={()=>chooseTopic(topics[index-1].title)}><ChevronLeft className="size-4" aria-hidden /> Previous topic</button>}
            {index<topics.length-1 && <button type="button" className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium hover:bg-muted" onClick={()=>chooseTopic(topics[index+1].title)}>Next topic <ChevronRight className="size-4" aria-hidden /></button>}
          </div>
        </article>
      </div>
    </section>
  );
}
