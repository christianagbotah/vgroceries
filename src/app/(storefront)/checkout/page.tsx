"use client";

import {formatGhanaDate} from "@/lib/ghana-date";
import {SearchableDropdown} from "@/components/ui/searchable-dropdown";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useCart } from "@/features/checkout/cart-store";
import { CHECKOUT_ATTEMPT_KEY, clearCheckoutAttemptAfterDefiniteRejection, clearCheckoutAttemptKey, getOrCreateCheckoutAttemptKey, retainNewCheckoutPrice, retainedCheckoutPrice } from "@/features/checkout/checkout-attempt";
import { apiOps, ApiError } from "@/services/client";
import { verifyCustomerCheckoutSession, verifyGuestCheckoutSession } from "@/services/checkout-guest-csrf";
import { clearBrowserCsrfToken } from "@/services/adapters/browser";
import { formatMoney, parseMoneyToMinor } from "@/lib/money";
import { isValidGhanaPostGps } from "@/lib/format";
import { normalizeGhanaPhone } from "@/services/contracts";
import { LoadingState, EmptyState, ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectItem } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { PAYMENT_METHOD_LABELS } from "@/types/domain";
import { AlertCircle, ArrowLeft, ArrowRight, Loader2, Lock, MapPin, Store, Truck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PaymentMethod } from "@/types/domain";
import type { CheckoutPickupPointView } from "@/services/contracts";

type Zone = { id: string; name: string; areas: string[]; feeMinor: number; minimumOrderMinor: number; serviceHours: string; cutoff: string; codEnabled?: boolean };
type Slot = { id: string; zoneId: string; date: string; window: string; capacity: number; booked: number };
type AccountSummary = Awaited<ReturnType<typeof apiOps.accountSummary>>;

export default function CheckoutPage() {
  const router = useRouter();
  const lines = useCart((s) => s.lines);
  const clearCart = useCart((s) => s.clear);

  const [zones, setZones] = useState<Zone[]>([]);
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [guestCheckout, setGuestCheckout] = useState(false);

  const [fulfilment, setFulfilment] = useState<"delivery" | "collection">("delivery");
  const [zoneId, setZoneId] = useState<string>("");
  const [slotId, setSlotId] = useState<string>("");
  const [destinationKind, setDestinationKind] = useState<"doorstep" | "pickup_point">("doorstep");
  const [pickupPoints, setPickupPoints] = useState<CheckoutPickupPointView[]>([]);
  const [pickupEnabled, setPickupEnabled] = useState(false);
  const [pickupLoading, setPickupLoading] = useState(false);
  const [finalPickupNodeId, setFinalPickupNodeId] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [emailUpdatesOptIn, setEmailUpdatesOptIn] = useState(false);
  const emailUpdatesEnabled = process.env.NEXT_PUBLIC_ORDER_EMAIL_OPT_IN_ENABLED === "1";
  const [smsUpdatesOptIn, setSmsUpdatesOptIn] = useState(false);
  const smsUpdatesEnabled = process.env.NEXT_PUBLIC_ORDER_SMS_OPT_IN_ENABLED === "1";
  const [note, setNote] = useState("");

  const [addressId, setAddressId] = useState<string>("new");
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [locality, setLocality] = useState("");
  const [street, setStreet] = useState("");
  const [landmark, setLandmark] = useState("");
  const [ghanaPostGps, setGhanaPostGps] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("electronic");
  const [electronicAvailability,setElectronicAvailability] = useState<"checking"|"available"|"unavailable">("checking");
  const [paymentAvailabilityRefresh,setPaymentAvailabilityRefresh] = useState(0);
  useEffect(()=>{
    let active=true;
    setElectronicAvailability("checking");
    apiOps.checkoutPaymentAvailability().then(result=>{
      if(active)setElectronicAvailability(result.electronicAvailable?"available":"unavailable");
    }).catch(()=>{
      if(active)setElectronicAvailability("unavailable"); // Never assume readiness on network failure.
    });
    return ()=>{active=false;};
  },[paymentAvailabilityRefresh]);
  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [orderError, setOrderError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState(false);
  const [conflicts, setConflicts] = useState<{ productName: string; variantName: string; requested: string; available: string }[]>([]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [z, acct] = await Promise.all([
          apiOps.zones(),
          apiOps.accountSummary().catch(() => null),
        ]);
        setZones(z);
        setAccount(acct);
        if (z[0]) setZoneId(z[0].id);
        if (acct) {
          setCustomerName(acct.customer.name);
          setCustomerPhone(acct.customer.phone);
          setCustomerEmail(acct.customer.email ?? "");
          const defaultAddr = acct.addresses.find((a) => a.isDefault) ?? acct.addresses[0];
          if (defaultAddr) {
            setAddressId(defaultAddr.id);
            setRecipientName(defaultAddr.recipientName);
            setPhone(defaultAddr.phone);
            setLocality(defaultAddr.locality);
            setStreet(defaultAddr.street);
            setLandmark(defaultAddr.landmark ?? "");
            setGhanaPostGps(defaultAddr.ghanaPostGps ?? "");
            const zid = z.find((zz) => zz.id === (defaultAddr as { zoneId?: string }).zoneId);
            if (zid) setZoneId(zid.id);
          }
        }
      } catch {
        setLoadError("Could not load delivery options. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (fulfilment !== "delivery" || !zoneId) {
      setSlots([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const s = await apiOps.slots(zoneId);
        if (!cancelled) {
          setSlots(s);
          setSlotId(s[0]?.id ?? "");
        }
      } catch {
        if (!cancelled) setSlots([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [zoneId, fulfilment]);

  useEffect(() => {
    setDestinationKind("doorstep");
    setFinalPickupNodeId("");
    setPickupEnabled(false);
    setPickupPoints([]);
    if (fulfilment !== "delivery" || !zoneId) return;
    let cancelled = false;
    setPickupLoading(true);
    apiOps.pickupPoints(zoneId).then((result) => {
      if (cancelled) return;
      setPickupEnabled(result.enabled);
      setPickupPoints(result.points);
    }).catch(() => {
      // Fail closed. Never offer a pickup location without verified configuration.
      if (!cancelled) { setPickupEnabled(false); setPickupPoints([]); }
    }).finally(() => { if (!cancelled) setPickupLoading(false); });
    return () => { cancelled = true; };
  }, [zoneId, fulfilment]);

  const selectedPickupPoint = pickupPoints.find((point) => point.id === finalPickupNodeId);
  const zone = zones.find((z) => z.id === zoneId);
  const slot = slots.find((s) => s.id === slotId);

  const subtotal = useMemo(() => {
    // estimate from known prices; the service recalculates authoritatively
    return lines.reduce((a, l) => a + Math.round((l.priceMinor ?? 0) * Math.round(Number(l.quantity) * 1000) / 1000), 0);
  }, [lines]);

  const deliveryFee = fulfilment === "delivery"
    ? destinationKind === "pickup_point" ? selectedPickupPoint?.feeMinor ?? zone?.feeMinor ?? 0 : zone?.feeMinor ?? 0
    : 0;
  const total = subtotal + deliveryFee;
  const meetsMinimum = fulfilment === "collection" || !zone || subtotal >= zone.minimumOrderMinor;

  useEffect(() => {
    if (!zone && zones.length) setZoneId(zones[0].id);
  }, [zone, zones]);

  useEffect(() => {
    const invalidOfflineChoice =
      (fulfilment === "collection" && paymentMethod === "cash_on_delivery") ||
      (fulfilment === "delivery" && paymentMethod === "cash_counter") ||
      (fulfilment === "delivery" && paymentMethod === "cash_on_delivery" && zone && !zone.codEnabled) ||
      (destinationKind === "pickup_point" && paymentMethod === "cash_on_delivery");
    if (invalidOfflineChoice) setPaymentMethod("electronic");
  }, [fulfilment, paymentMethod, zone, destinationKind]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!customerName.trim()) errs.customerName = "Enter the contact name for this order.";
    if (!normalizeGhanaPhone(customerPhone)) errs.customerPhone = "Enter a valid 10-digit Ghana mobile number, e.g. 024 123 4567.";
    if (customerEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail)) errs.customerEmail = "Enter a valid email or leave it empty.";
    if (fulfilment === "delivery") {
      if (!zoneId) errs.zoneId = "Choose a delivery zone.";
      if (!slotId && slots.length) errs.slotId = "Choose a delivery slot.";
      if (destinationKind === "pickup_point" && (!pickupEnabled || pickupLoading || !selectedPickupPoint)) {
        errs.finalPickupNodeId = "Select an available pickup centre before continuing.";
      }
      if (destinationKind === "doorstep" && addressId === "new") {
        if (!recipientName.trim()) errs.recipientName = "Who should receive the order?";
        if (!normalizeGhanaPhone(phone)) errs.phone = "Enter a valid 10-digit Ghana mobile number, e.g. 055 123 4567.";
        if (!locality.trim()) errs.locality = "Enter the locality (e.g. Labone).";
        if (!street.trim()) errs.street = "Enter the street or a descriptive address.";
        if (ghanaPostGps && !isValidGhanaPostGps(ghanaPostGps)) errs.ghanaPostGps = "GhanaPostGPS addresses look like GA-457-2029.";
      }
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const placeOrder = async () => {
    // Display preflight only: backend retains final financial authority.
    if(paymentMethod==="electronic"&&electronicAvailability!=="available"){
      setOrderError("Electronic checkout is unavailable. Select an eligible cash option or try again later; no payment has been requested.");
      return;
    }
    if (!validate()) {
      document.querySelector<HTMLElement>("[data-error='true']")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (placingRef.current) return; // Block a second tap before React rerenders.
    placingRef.current = true;
    setPlacing(true);
    setOrderError(null);
    setSessionError(false);
    setConflicts([]);
    try {
      // The account summary is read-only and does not recover the browser's
      // CSRF token. Refresh the existing cookie-backed identity immediately
      // before a signed-in mutation. Never create a different principal or
      // clear a retained checkout key just because preflight failed.
      if (process.env.NEXT_PUBLIC_API_BASE_URL?.trim()) {
        try {
          if (account) {
            await verifyCustomerCheckoutSession(account.customer.id, apiOps.accountSession);
          } else {
            // A staff/customer cookie on this host takes precedence over
            // guest capabilities on the server. Never silently order as
            // that identity. Remove only a stale account CSRF token after
            // the server explicitly confirms unauthenticated access.
            await verifyGuestCheckoutSession(apiOps.accountSession, clearBrowserCsrfToken);
          }
        } catch (cause) {
          setSessionError(true);
          setOrderError(cause instanceof ApiError && cause.code === "GUEST_SESSION_CONFLICT"
            ? cause.message + " No new order request was sent by this click."
            : "Your checkout session could not be verified. No new order request was sent by this click. Retry here with the same session and details, or contact support before starting another checkout if an earlier order may be unresolved.");
          return;
        }
      }
      // Retained across network retries and same-tab reloads. The backend
      // replays this exact order or rejects changed details; never silently
      // allocate new stock because an HTTP response was lost.
      let idempotencyKey: string;
      let hasPreviousAttempt: boolean;
      let expectedPrice: ReturnType<typeof retainedCheckoutPrice>;
      try {
        hasPreviousAttempt = window.sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY) !== null;
        idempotencyKey = getOrCreateCheckoutAttemptKey(window.sessionStorage, () => retainNewCheckoutPrice(window.sessionStorage, window.crypto.randomUUID(), { subtotalMinor: subtotal, deliveryFeeMinor: deliveryFee }));
        expectedPrice = retainedCheckoutPrice(window.sessionStorage, idempotencyKey);
      } catch {
        // No checkout request was sent by this click. A previous attempt
        // might still have committed, so never replace a corrupt/unstored key.
        setOrderError("Unable to safely verify this checkout's retry identity. No new order request was sent. If you tried placing this order earlier, check your order history or contact support before trying again.");
        return;
      }
      const result = await apiOps.complete({
        lines: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
        customerName: customerName.trim(),
        customerPhone: normalizeGhanaPhone(customerPhone)!,
        customerEmail: customerEmail.trim() || undefined,
        ...(emailUpdatesEnabled && emailUpdatesOptIn ? { emailUpdatesOptIn: true } : {}),
        ...(smsUpdatesEnabled && smsUpdatesOptIn ? { smsUpdatesOptIn: true } : {}),
        fulfilment,
        zoneId: fulfilment === "delivery" ? zoneId : undefined,
        destinationKind: fulfilment === "delivery" ? destinationKind : undefined,
        finalPickupNodeId: fulfilment === "delivery" && destinationKind === "pickup_point" ? finalPickupNodeId : undefined,
        expectedDeliveryFeeMinor: fulfilment === "delivery" && destinationKind === "pickup_point" ? selectedPickupPoint?.feeMinor : undefined,
        ...(expectedPrice ? { expectedPrice } : {}),
        slotId: fulfilment === "delivery" ? slotId : undefined,
        paymentMethod,
        note: note.trim() || undefined,
        addressId: fulfilment === "delivery" && destinationKind === "doorstep" && addressId !== "new" ? addressId : undefined,
        guestAddress:
          fulfilment === "delivery" && destinationKind === "doorstep" && addressId === "new"
            ? {
                label: "Delivery address",
                recipientName: recipientName.trim(),
                phone: normalizeGhanaPhone(phone)!,
                locality: locality.trim(),
                street: street.trim(),
                landmark: landmark.trim() || undefined,
                ghanaPostGps: ghanaPostGps.trim().toUpperCase() || undefined,
              }
            : undefined,
        idempotencyKey,
      }, { allowGuestBootstrapRetry: !hasPreviousAttempt });
      // The authoritative API returned the order. Only now may this tab
      // forget the completion key and start a fresh checkout intent.
      try { clearCheckoutAttemptKey(window.sessionStorage); } catch { /* Already completed; navigation remains authoritative. */ }
      clearCart();
      router.push(`/checkout/status/${result.orderId}`);
    } catch (e) {
      if (e instanceof ApiError) {
        if ((e.code === "FORBIDDEN" && ["Valid CSRF token required.", "Valid guest checkout CSRF token required."].includes(e.message)) ||
            e.code === "UNAUTHENTICATED") {
          // No automatic POST retry: an older attempt may still have
          // committed. Keep the current key, and let the next explicit
          // submit refresh the same customer's authenticated session.
          setSessionError(true);
          setOrderError(account
            ? "Your checkout security token is out of date. Retry Place order in this tab with the same account and details. If the problem continues, check your order history or contact support."
            : "Your guest checkout session could not be verified. This can happen if another account is signed in on this browser or the guest security cookie is missing. Verify any earlier order with support before trying in a fresh private browser window.");
          return;
        }
        // A confirmed pre-commit rejection did not create an order, so a
        // corrected basket/fee must receive a fresh completion identity.
        // Ambiguous failures and idempotency conflicts must retain the key.
        try {
          clearCheckoutAttemptAfterDefiniteRejection(window.sessionStorage, e.code);
        } catch {
          setOrderError("The server rejected this checkout, but we could not safely reset its retry identity. Please contact support before submitting changed details.");
          return;
        }
        setOrderError(e.code === "IDEMPOTENCY_CONFLICT"
          ? "This checkout may already have been placed using different details. To avoid a duplicate order, check your order history or contact customer support before trying a new checkout."
          : e.message);
        if (e.code === "CHECKOUT_PRICE_CHANGED") {
          // Refresh displayed prices only. The next explicit customer action
          // creates a new attempt; never silently resubmit a changed amount.
          try {
            const quote = await apiOps.quote(lines.map(l => ({ variantId: l.variantId, quantity: l.quantity })),
              fulfilment === "delivery" ? zoneId : undefined,
              fulfilment === "delivery" && destinationKind === "pickup_point"
                ? { destinationKind: "pickup_point", finalPickupNodeId } : undefined);
            const current = new Map(quote.lines.map(l => [l.variantId, l.unitPriceMinor]));
            useCart.setState(state => ({ lines: state.lines.map(l => current.has(l.variantId)
              ? { ...l, priceMinor: current.get(l.variantId)! } : l) }));
            if (fulfilment === "delivery" && destinationKind === "pickup_point") {
              setPickupPoints(points => points.map(point => point.id === finalPickupNodeId
                ? { ...point, feeMinor: quote.deliveryFeeMinor, feeBasis: quote.feeBasis ?? point.feeBasis } : point));
            } else if (fulfilment === "delivery") {
              setZones(items => items.map(item => item.id === zoneId
                ? { ...item, feeMinor: quote.deliveryFeeMinor, minimumOrderMinor: quote.minOrderMinor } : item));
            }
            setOrderError("Prices changed. No new order or payment was created. Review the updated total before placing your order again.");
          } catch {
            setOrderError("Prices changed and could not be refreshed. No new order or payment was created. Reload checkout to review current prices.");
          }
        }
        if (e.code === "PICKUP_FEE_CHANGED" && zoneId) {
          // Refresh the centre price, but require a second explicit customer
          // submit. Never silently accept a changed charge.
          try {
            const updated = await apiOps.pickupPoints(zoneId);
            setPickupEnabled(updated.enabled);
            setPickupPoints(updated.points);
            if (!updated.enabled || !updated.points.some(point => point.id === finalPickupNodeId)) {
              setFinalPickupNodeId("");
              setOrderError("The chosen pickup centre is no longer available. Select a centre again.");
            } else {
              setOrderError("The pickup transport fee changed. Review the updated total and submit again.");
            }
          } catch {
            setPickupEnabled(false);
            setPickupPoints([]);
            setFinalPickupNodeId("");
            setOrderError("The centre rate changed and could not be refreshed. Please choose a centre again.");
          }
        }
        if (e.code === "OUT_OF_STOCK") {
          const details=e.details as {conflicts?:unknown}|null;
          const entries=Array.isArray(e.details)?e.details:details?.conflicts;
          if(Array.isArray(entries)) {
            setConflicts(entries.flatMap((x:unknown)=>{
              if(!x||typeof x!=="object")return [];
              const row=x as Record<string,unknown>;
              if(typeof row.requested!=="string"||typeof row.available!=="string")return [];
              const line=lines.find(l=>l.variantId===row.variantId);
              return [{productName:typeof row.productName==="string"?row.productName:line?.name??"Unavailable item",variantName:typeof row.variantName==="string"?row.variantName:"",requested:row.requested,available:row.available}];
            }));
          }
          setOrderError("Stock changed while you were shopping. No new order or payment was created. Adjust your cart and try again.");
        }
      } else {
        // A lost HTTP response is not proof that the server did not create
        // an order. Reuse the tab-scoped key for any retry.
        setOrderError("We could not confirm whether the order was placed. Retry in this tab with the same details or contact support before starting a new order.");
      }
    } finally {
      placingRef.current = false;
      setPlacing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 pb-10 pt-6">
        <h1 className="mb-4 font-serif text-2xl font-bold sm:text-3xl">Checkout</h1>
        <LoadingState rows={4} label="Preparing checkout" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-5xl px-4 pb-10 pt-6">
        <h1 className="mb-4 font-serif text-2xl font-bold sm:text-3xl">Checkout</h1>
        <ErrorState message={loadError} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  if (!lines.length) {
    return (
      <div className="mx-auto max-w-5xl px-4 pb-10 pt-6">
        <h1 className="mb-4 font-serif text-2xl font-bold sm:text-3xl">Checkout</h1>
        <EmptyState
          title="Nothing to check out"
          description="Your cart is empty. Add available groceries first."
          action={{ label: "Go shopping", href: "/shop" }}
        />
      </div>
    );
  }

  if (!account && !guestCheckout) {
    return (
      <div className="mx-auto max-w-3xl px-4 pb-16 pt-6">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-serif text-2xl font-bold sm:text-3xl">Checkout</h1>
          <Button asChild variant="ghost" size="sm" className="h-10">
            <Link href="/cart"><ArrowLeft className="size-4" aria-hidden /> Back to cart</Link>
          </Button>
        </div>
        <section className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-sm" aria-labelledby="checkout-choice-title">
          <div className="border-b bg-primary/5 px-5 py-5 sm:px-7">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Checkout your way</p>
            <h2 id="checkout-choice-title" className="mt-1 font-serif text-2xl font-bold">How would you like to continue?</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              You do not need an account to place your order. Continue as a guest, or sign in to use your saved details and order history.
            </p>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-3 sm:p-7">
            <Button size="lg" className="h-12" onClick={() => setGuestCheckout(true)}>
              Continue as guest
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12">
              <Link href="/account/login?next=%2Fcheckout">Sign in</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12">
              <Link href="/account/signup?next=%2Fcheckout">Create account</Link>
            </Button>
          </div>
          <p className="px-5 pb-5 text-xs text-muted-foreground sm:px-7 sm:pb-7">
            Your cart stays here while you sign in or create an account.
          </p>
        </section>
      </div>
    );
  }

  const field = (key: string) =>
    fieldErrors[key] ? (
      <p role="alert" data-error="true" className="mt-1 text-sm text-destructive">
        {fieldErrors[key]}
      </p>
    ) : null;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-serif text-2xl font-bold sm:text-3xl">Checkout</h1>
        <Button asChild variant="ghost" size="sm" className="h-10">
          <Link href="/cart">
            <ArrowLeft className="size-4" aria-hidden /> Back to cart
          </Link>
        </Button>
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Lock className="size-3.5" aria-hidden /> Guest checkout — an account is optional. Stock is reserved when the order is placed.
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* 1 — contact */}
          <section aria-labelledby="co-contact" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <h2 id="co-contact" className="text-lg font-semibold">
              <span className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden>1</span>
              Contact details
            </h2>
            {account?.customer ? (
              <p className="rounded-lg bg-muted/60 p-2.5 text-sm text-muted-foreground">
                Signed in as <strong className="text-foreground">{account.customer.name}</strong>.{" "}
                <Link href="/account" className="text-primary hover:underline focus-visible:underline">Manage account</Link>
              </p>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="co-name">Full name</Label>
                <Input id="co-name" className="h-11" value={customerName} onChange={(e) => setCustomerName(e.target.value)} autoComplete="name" />
                {field("customerName")}
              </div>
              <div>
                <Label htmlFor="co-phone">Phone (Ghana)</Label>
                <Input id="co-phone" className="h-11" value={customerPhone} onChange={(e) => { setCustomerPhone(e.target.value); setSmsUpdatesOptIn(false); if (normalizeGhanaPhone(e.target.value)) setFieldErrors((prev) => { const next = { ...prev }; delete next.customerPhone; return next; }); }} placeholder="024 123 4567" autoComplete="tel" inputMode="tel" />
                {field("customerPhone")}
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="co-email">Email (optional)</Label>
                <Input id="co-email" className="h-11" value={customerEmail} onChange={(e) => { setCustomerEmail(e.target.value); setEmailUpdatesOptIn(false); }} placeholder="you@example.com" autoComplete="email" inputMode="email" />
                {field("customerEmail")}
              </div>
              {emailUpdatesEnabled && customerEmail.trim() ? (
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/20 p-3 sm:col-span-2">
                  <input type="checkbox" className="mt-1 size-4 accent-primary" checked={emailUpdatesOptIn}
                    onChange={event => setEmailUpdatesOptIn(event.target.checked)} />
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium">Send me email updates about this order</span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                      Order and payment updates only, not marketing. Verify your email address to receive these messages.
                    </span>
                  </span>
                </label>
              ) : null}
              {smsUpdatesEnabled ? (
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/20 p-3 sm:col-span-2">
                  <input type="checkbox" className="mt-1 size-4 accent-primary" checked={smsUpdatesOptIn}
                    onChange={event => setSmsUpdatesOptIn(event.target.checked)} />
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium">Send me SMS updates about this order</span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                      Order creation, verified payment and fulfilment updates to the phone number above.
                      This is optional, not marketing consent; delivery depends on phone verification and service availability. After placing your order, select Send verification code and verify your phone to activate the requested SMS updates.
                    </span>
                  </span>
                </label>
              ) : null}
            </div>
          </section>

          {/* 2 — fulfilment */}
          <section aria-labelledby="co-fulfil" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <h2 id="co-fulfil" className="text-lg font-semibold">
              <span className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden>2</span>
              Delivery or collection
            </h2>
            <RadioGroup
              value={fulfilment}
              onValueChange={(v) => setFulfilment(v as "delivery" | "collection")}
              className="grid gap-3 sm:grid-cols-2"
              aria-label="Fulfilment method"
            >
              <Label data-clickable htmlFor="ful-delivery" className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal", fulfilment === "delivery" && "border-primary bg-primary/5")}>
                <RadioGroupItem value="delivery" id="ful-delivery" className="mt-1" />
                <span>
                  <span className="flex items-center gap-1.5 font-medium"><Truck className="size-4" aria-hidden /> Home delivery</span>
                  <span className="text-sm text-muted-foreground">Slotted windows across Accra zones</span>
                </span>
              </Label>
              <Label data-clickable htmlFor="ful-collection" className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal", fulfilment === "collection" && "border-primary bg-primary/5")}>
                <RadioGroupItem value="collection" id="ful-collection" className="mt-1" />
                <span>
                  <span className="flex items-center gap-1.5 font-medium"><Store className="size-4" aria-hidden /> Collect in store</span>
                  <span className="text-sm text-muted-foreground">Ready same day · pay at pickup if you like</span>
                </span>
              </Label>
            </RadioGroup>

            {fulfilment === "delivery" ? (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="co-zone">Delivery zone</Label>
                    <SearchableDropdown value={zoneId} onValueChange={setZoneId} id="co-zone" className="h-11 w-full" placeholder="Choose a zone">
                        {zones.map((z) => (
                          <SelectItem key={z.id} value={z.id}>
                            {z.name} — Zone delivery {formatMoney(z.feeMinor)}
                          </SelectItem>
                        ))}
                      </SearchableDropdown>
                    {field("zoneId")}
                    {zone ? (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {zone.areas.join(" · ")} · {zone.serviceHours} · {zone.cutoff}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <Label htmlFor="co-slot">{destinationKind === "pickup_point" ? "Transport window" : "Delivery slot"}</Label>
                    <SearchableDropdown value={slotId} onValueChange={setSlotId} disabled={!slots.length} id="co-slot" className="h-11 w-full" placeholder={slots.length ? "Choose a slot" : "No slots available"}>
                        {slots.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.window} · {formatGhanaDate(s.date)} ({s.capacity - s.booked} left)
                          </SelectItem>
                        ))}
                      </SearchableDropdown>
                    {field("slotId")}
                  </div>
                </div>

                {pickupEnabled && pickupPoints.length > 0 ? (
                  <div className="space-y-3 rounded-lg border p-3 sm:p-4">
                    <p className="text-sm font-semibold">Where should your order go?</p>
                    <RadioGroup
                      value={destinationKind}
                      onValueChange={(value) => { setDestinationKind(value as "doorstep" | "pickup_point"); setFinalPickupNodeId(""); }}
                      className="grid gap-2 sm:grid-cols-2"
                      aria-label="Delivery destination"
                    >
                      <Label htmlFor="dest-doorstep" className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", destinationKind === "doorstep" && "border-primary bg-primary/5")}>
                        <RadioGroupItem id="dest-doorstep" value="doorstep" />
                        <span className="text-sm">Deliver to my address</span>
                      </Label>
                      <Label htmlFor="dest-pickup" className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", destinationKind === "pickup_point" && "border-primary bg-primary/5")}>
                        <RadioGroupItem id="dest-pickup" value="pickup_point" />
                        <span className="text-sm">Deliver to a pickup centre</span>
                      </Label>
                    </RadioGroup>
                    {destinationKind === "pickup_point" ? (
                      <div className="space-y-2">
                        <Label htmlFor="co-pickup">Pickup centre</Label>
                        <SearchableDropdown value={finalPickupNodeId} onValueChange={setFinalPickupNodeId} id="co-pickup" className="h-11 w-full" placeholder="Choose a configured centre">
                            {pickupPoints.map((point) => (
                              <SelectItem key={point.id} value={point.id}>
                                {point.name}{point.locality ? ` · ${point.locality}` : ""}
                              </SelectItem>
                            ))}
                          </SearchableDropdown>
                        {field("finalPickupNodeId")}
                        {selectedPickupPoint ? (
                          <div className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
                            <p className="font-medium text-foreground">{selectedPickupPoint.name}</p>
                            {selectedPickupPoint.addressLine ? <p>{selectedPickupPoint.addressLine}</p> : null}
                            {selectedPickupPoint.directions ? <p>{selectedPickupPoint.directions}</p> : null}
                            {selectedPickupPoint.contact ? <p>Centre contact: {selectedPickupPoint.contact}</p> : null}
                            <p className="mt-2 font-medium text-foreground">
                              Pickup transport fee: {formatMoney(selectedPickupPoint.feeMinor)}
                              {selectedPickupPoint.feeBasis === "zone_delivery" ? " (zone transport rate)" : " (centre pickup rate)"}
                            </p>
                            <p className="mt-1">The selected transport window is not a confirmed collection appointment. Track your order for recorded pickup readiness.</p>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {destinationKind === "doorstep" ? (
                <div className="space-y-4 rounded-lg border p-3 sm:p-4">
                  <div>
                    <Label htmlFor="co-address">Delivery address</Label>
                    <SearchableDropdown value={addressId} onValueChange={setAddressId} id="co-address" className="h-11 w-full" placeholder="Choose an address">
                        {(account?.addresses ?? []).map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.label} — {a.street}, {a.locality}
                          </SelectItem>
                        ))}
                        <SelectItem value="new">New address…</SelectItem>
                      </SearchableDropdown>
                  </div>

                  {addressId === "new" ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="co-recipient">Recipient name</Label>
                        <Input id="co-recipient" className="h-11" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} autoComplete="name" />
                        {field("recipientName")}
                      </div>
                      <div>
                        <Label htmlFor="co-phone2">Recipient phone</Label>
                        <Input id="co-phone2" className="h-11" value={phone} onChange={(e) => { setPhone(e.target.value); if (normalizeGhanaPhone(e.target.value)) setFieldErrors((prev) => { const next = { ...prev }; delete next.phone; return next; }); }} placeholder="024 123 4567" inputMode="tel" />
                        {field("phone")}
                      </div>
                      <div>
                        <Label htmlFor="co-locality">Locality / area</Label>
                        <Input id="co-locality" className="h-11" value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. Labone" />
                        {field("locality")}
                      </div>
                      <div>
                        <Label htmlFor="co-street">Street or descriptive address</Label>
                        <Input id="co-street" className="h-11" value={street} onChange={(e) => setStreet(e.target.value)} placeholder="e.g. 12 Labone Crescent" />
                        {field("street")}
                      </div>
                      <div>
                        <Label htmlFor="co-landmark">Landmark (optional)</Label>
                        <Input id="co-landmark" className="h-11" value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="e.g. near the coffee shop" />
                      </div>
                      <div>
                        <Label htmlFor="co-gps">GhanaPostGPS address (optional)</Label>
                        <Input id="co-gps" className="h-11 font-mono" value={ghanaPostGps} onChange={(e) => setGhanaPostGps(e.target.value)} placeholder="e.g. GA-457-2029" />
                        {field("ghanaPostGps")}
                        <p className="mt-1 text-xs text-muted-foreground">
                          A digital address helps riders find you. We store it as text — map
                          integration is a future backend feature.
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
                ) : null}
              </div>
            ) : (
              <p className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                Collect from our store during opening hours. We will notify you when your order is
                packed and waiting.
              </p>
            )}
          </section>

          {/* 3 — payment */}
          <section aria-labelledby="co-payment" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <h2 id="co-payment" className="text-lg font-semibold">
              <span className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden>3</span>
              Payment
            </h2>
            <RadioGroup value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)} className="grid gap-2 sm:grid-cols-2" aria-label="Payment method">
              <Label data-clickable htmlFor="pay-electronic" className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal", paymentMethod === "electronic" && "border-primary bg-primary/5")}>
                <RadioGroupItem value="electronic" id="pay-electronic" disabled={electronicAvailability!=="available"} />
                <span>
                  <span className="block text-sm font-medium">Electronic payment</span>
                  <span className="block text-xs text-muted-foreground">
                    {electronicAvailability==="available"?"Continue securely with the configured payment provider":
                      electronicAvailability==="checking"?"Checking electronic payment availability…":"Not currently available"}
                  </span>
                </span>
              </Label>
              {fulfilment === "collection" ? (
                <Label data-clickable htmlFor="pay-cash_counter" className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal", paymentMethod === "cash_counter" && "border-primary bg-primary/5")}>
                  <RadioGroupItem value="cash_counter" id="pay-cash_counter" />
                  <span className="text-sm font-medium">{PAYMENT_METHOD_LABELS.cash_counter}</span>
                </Label>
              ) : destinationKind === "doorstep" && zone?.codEnabled ? (
                <Label data-clickable htmlFor="pay-cash_on_delivery" className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal", paymentMethod === "cash_on_delivery" && "border-primary bg-primary/5")}>
                  <RadioGroupItem value="cash_on_delivery" id="pay-cash_on_delivery" />
                  <span className="text-sm font-medium">{PAYMENT_METHOD_LABELS.cash_on_delivery}</span>
                </Label>
              ) : null}
            </RadioGroup>
            {electronicAvailability!=="available"?<div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-50/60 p-3 text-sm text-amber-950 dark:bg-amber-900/10 dark:text-amber-100">
              <p className="min-w-0 flex-1">
                {electronicAvailability==="checking"?"Checking whether secure electronic checkout is available…":
                  "Secure electronic payment is not available yet. No money has been requested. You may choose cash at collection or delivery only if offered above."}
              </p>
              <Button type="button" size="sm" variant="outline" className="min-h-9" disabled={electronicAvailability==="checking"}
                onClick={()=>setPaymentAvailabilityRefresh(n=>n+1)}>Check again</Button>
            </div>:null}
            <p className="text-xs text-muted-foreground">
              {paymentMethod === "electronic"
                ? "After placing the order, the secure payment provider will show the payment options available for this order. Variety Groceries never asks you to choose a provider rail here."
                : paymentMethod === "cash_counter"
                  ? "Pay at the counter when you collect. The order can be prepared before payment."
                  : "Pay the rider when your delivery arrives. Delivery completion and cash collection are recorded separately."}
            </p>
          </section>

          {/* 4 — review */}
          <section aria-labelledby="co-review" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <h2 id="co-review" className="text-lg font-semibold">
              <span className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground" aria-hidden>4</span>
              Review and place order
            </h2>
            <div>
              <Label htmlFor="co-note">Order note (optional)</Label>
              <Textarea id="co-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. please include ripe plantain" />
            </div>

            {orderError ? (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <div className="space-y-2">
                  <p>{orderError}</p>
                  {conflicts.length ? (
                    <ul className="list-inside list-disc text-muted-foreground">
                      {conflicts.map((c, i) => (
                        <li key={i}>
                          {c.productName} ({c.variantName}): requested {c.requested}, only {c.available} left
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {sessionError ? (
                    <p className="text-muted-foreground">Keep this tab open. Do not clear your cart or checkout identity while an earlier order may be unresolved.</p>
                  ) : (
                    <Button asChild size="sm" variant="outline" className="h-9">
                      <Link href="/cart">Adjust the cart</Link>
                    </Button>
                  )}
                </div>
              </div>
            ) : null}

            <Button size="lg" className="h-12 w-full text-base" onClick={placeOrder} disabled={placing || !meetsMinimum || (paymentMethod==="electronic"&&electronicAvailability!=="available")}>
              {placing ? (
                <>
                  <Loader2 className="size-5 animate-spin" aria-hidden /> Placing your order…
                </>
              ) : (
                <>
                  {paymentMethod==="electronic"&&electronicAvailability!=="available"
                    ? electronicAvailability==="checking"?"Checking payment availability…":"Electronic checkout unavailable"
                    : <>Place order · {formatMoney(total)} <ArrowRight className="size-4" aria-hidden /></>}
                </>
              )}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              By placing this order you agree to our{" "}
              <Link href="/terms" className="underline hover:text-foreground">terms</Link> and{" "}
              <Link href="/returns-policy" className="underline hover:text-foreground">returns policy</Link>.
            </p>
          </section>
        </div>

        {/* summary */}
        <aside className="h-fit min-w-0 space-y-3 rounded-xl border bg-card p-4 lg:sticky lg:top-[calc(var(--storefront-sticky-height,5rem)+1rem)]" aria-label="Order summary">
          <h2 className="font-semibold">Order summary</h2>
          <ul className="space-y-2 text-sm">
            {lines.map((l) => (
              <li key={l.variantId} className="flex items-center gap-2">
                <span className="relative size-10 shrink-0 overflow-hidden rounded bg-muted" aria-hidden>
                  <Image src={l.image} alt="" fill sizes="40px" className="object-cover" />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {l.name} <span className="text-muted-foreground">×{l.quantity}</span>
                </span>
                <span className="font-medium tabular-nums">{formatMoney(Math.round((l.priceMinor ?? 0) * Math.round(Number(l.quantity) * 1000) / 1000))}</span>
              </li>
            ))}
          </ul>
          <Separator />
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium tabular-nums">{formatMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{fulfilment !== "delivery" ? "Store collection"
                : destinationKind === "pickup_point" ? "Pickup transport fee" : "Delivery fee"}</span>
              <span className="font-medium tabular-nums">{fulfilment === "delivery" ? formatMoney(deliveryFee) : "Free"}</span>
            </div>
            {zone && fulfilment === "delivery" ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">{destinationKind === "pickup_point" ? "Transport window" : "Delivery slot"}</span>
                <span className="text-muted-foreground">{slot ? `${slot.window} · ${formatGhanaDate(slot.date)}` : "—"}</span>
              </div>
            ) : null}
          </div>
          <Separator />
          <div className="flex justify-between text-base font-bold">
            <span>Total (est.)</span>
            <span className="tabular-nums">{formatMoney(total)}</span>
          </div>
          {fulfilment === "delivery" && zone && !meetsMinimum ? (
            <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-2.5 text-sm">
              Minimum order for {zone.name} is {formatMoney(zone.minimumOrderMinor)} — add{" "}
              {formatMoney(zone.minimumOrderMinor - subtotal)} more, or choose store collection.
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Final totals are calculated by the service; your items are reserved for 30 minutes once
            the order is placed.
          </p>
        </aside>
      </div>
    </div>
  );
}
