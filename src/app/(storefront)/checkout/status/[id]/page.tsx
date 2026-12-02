"use client";

import { OrderLinePreview } from "@/components/orders/order-line-preview";

import { useCallback, useEffect, useRef, useState } from "react";
import { OrderSmsPreference } from "@/features/checkout/order-sms-preference";
import { OrderSmsVerification } from "@/features/checkout/order-sms-verification";
import { OrderEmailVerification } from "@/features/checkout/order-email-verification";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiOps, ApiError, type PublicOrder } from "@/services/client";
import { LoadingState, ErrorState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { OrderTrackingJourney } from "@/components/orders/order-tracking-journey";
import { OrderReceiptExperience } from "@/features/orders/order-receipt-experience";
import { PickupCentreDetails } from "@/components/orders/pickup-centre-details";
import { PickupAppointmentManager } from "@/components/orders/pickup-appointment-manager";
import { Button } from "@/components/ui/button";
import { PAYMENT_METHOD_LABELS } from "@/types/domain";
import { formatMoney } from "@/lib/money";
import { electronicPaymentPhase, shouldPollPaymentStatus } from "@/features/checkout/electronic-payment-state";
import { formatDateTime } from "@/lib/format";
import { CheckCircle2, Clock, Loader2, PartyPopper, PhoneCall, ShieldQuestion, TriangleAlert, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const POLL_MS = 4000;

/**
 * Payment status screen. Electronic payments start through the server-owned
 * payment-attempt authority; browser redirects and return URLs never mark an
 * order paid. Only verified provider evidence changes payment truth.
 */
export default function CheckoutStatusPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initiating, setInitiating] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  // Polling should never erase a payment-initiation error before the customer reads it.
  const [initiationError, setInitiationError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeLoad = useRef<{ id: string; token: symbol } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  const load = useCallback(async () => {
    // Poll and manual refresh share one in-flight request per order.
    if (activeLoad.current?.id === id) return;
    const token = Symbol("order-status");
    activeLoad.current = { id, token };
    setRefreshing(true);
    try {
      const o = await apiOps.orderStatus(id);
      if (activeLoad.current?.token !== token) return;
      setOrder(o);
      setLoading(false);
      setError(null);
      if (process.env.NEXT_PUBLIC_API_BASE_URL &&
          process.env.NEXT_PUBLIC_HUBTEL_CUSTOMER_PAYMENT_REFRESH_ENABLED === "1" &&
          electronicPaymentPhase(o) === "verifying") {
        const verified = await apiOps.refreshHostedPayment(id);
        if (activeLoad.current?.token !== token) return;
        setOrder(verified);
      }
      setLastChecked(new Date().toISOString());
    } catch (e) {
      if (activeLoad.current?.token !== token) return;
      setError(e instanceof ApiError ? e.message : "Could not load the order status.");
    } finally {
      if (activeLoad.current?.token === token) {
        activeLoad.current = null;
        setRefreshing(false);
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    load();
    pollRef.current = setInterval(load, POLL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [load]);

  useEffect(() => {
    // Staff-review and unpaid electronic orders can receive later evidence.
    if (order && !shouldPollPaymentStatus(order)) {
      if (pollRef.current) clearInterval(pollRef.current);
    }
  }, [order]);

  const startPayment = async () => {
    if (!order || initiating || electronicPaymentPhase(order) !== "start") return;
    setInitiating(true);
    setPaymentMessage(null);
    setInitiationError(null);
    setError(null);
    try {
      const keyName = `vg_payment_attempt_key_${id}`;
      let key = window.sessionStorage.getItem(keyName);
      if (!key) {
        key = `pay_${crypto.randomUUID().replaceAll("-", "")}`;
        window.sessionStorage.setItem(keyName, key);
      }
      window.sessionStorage.setItem("vg_payment_order_id", id);
      const payerPhone = order.paymentMethod === "mobile_money"
        ? order.customerPhone.replace(/[\s-]/g, "")
        : undefined;
      const result = await apiOps.paymentInitiate(id, payerPhone, key);
      if (result.action.kind === "redirect") {
        window.location.assign(result.action.url);
        return;
      }
      if (result.action.kind === "form_post") {
        const form = document.createElement("form");
        form.method = "POST";
        form.action = result.action.url;
        form.hidden = true;
        for (const [name, value] of Object.entries(result.action.fields)) {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = name;
          input.value = value;
          form.appendChild(input);
        }
        document.body.appendChild(form);
        form.submit();
        return;
      }
      if (result.action.kind === "prompt" || result.action.kind === "instructions") {
        setPaymentMessage(result.action.message);
      } else {
        setPaymentMessage("Your payment request is already in progress. We are checking the provider for the verified outcome.");
      }
      await load();
    } catch (e) {
      setInitiationError(e instanceof ApiError ? e.message : "The secure payment request could not be started.");
    } finally {
      setInitiating(false);
    }
  };

  const simulateProviderOutcome = async (outcome: "succeeded" | "failed") => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL || !order || initiating ||
        electronicPaymentPhase(order) !== "verifying") return;
    setInitiating(true);
    setInitiationError(null);
    try {
      await apiOps.paymentOutcome(id, outcome);
      await load();
    } catch (e) {
      setInitiationError(e instanceof ApiError ? e.message : "Could not simulate the provider response.");
    } finally {
      setInitiating(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-10 pt-8">
        <LoadingState rows={3} label="Loading order status" />
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className="mx-auto max-w-2xl px-4 pb-10 pt-8">
        <ErrorState title="Order not found" message={error} />
      </div>
    );
  }

  if (!order) return null;

  const electronic = order.paymentMethod === "electronic" || ["mobile_money", "card_hosted", "bank_transfer"].includes(order.paymentMethod);
  const paid = ["succeeded", "partially_refunded", "refunded"].includes(order.paymentStatus);
  const paymentPhase = electronicPaymentPhase(order);
  const needsAction = electronic && paymentPhase === "start";
  const awaitingVerification = electronic && paymentPhase === "verifying";

  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-8">
      {!process.env.NEXT_PUBLIC_API_BASE_URL ? (
        <div className="mb-4 rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm font-semibold text-amber-950" role="note">
          DEMO ONLY — fictional order and simulated payment. No money is transferred.
        </div>
      ) : null}
      {/* headline state */}
      <div className="rounded-2xl border bg-card p-5 sm:p-6" role="status" aria-live="polite">
        {order.fulfilmentStatus === "cancelled" ? (
          <StatusHead
            icon={<XCircle className="size-8 text-destructive" aria-hidden />}
            title="Order cancelled"
            tone="danger"
            copy="This order was cancelled. Reserved stock was released. If you already paid, the refunds process covers you — nothing further is due."
          />
        ) : order.paymentStatus === "requires_review" ? (
          <StatusHead
            icon={<ShieldQuestion className="size-8 text-primary" aria-hidden />}
            title="Payment needs manual verification"
            tone="info"
            copy="The payment provider's result is not yet confirmed for this order. Please do not pay again. Our team must verify the transaction before we can confirm the order or any refund."
          />
        ) : paid ? (
          <StatusHead
            icon={<PartyPopper className="size-8 text-success" aria-hidden />}
            title="Thank you — payment confirmed!"
            tone="success"
            copy={`Payment for order ${order.reference} has been verified. ${order.fulfilmentStatus === "awaiting_confirmation" ? "Our team will confirm your order before preparation." : "View the order progress below for the latest fulfilment update."}`}
          />
        ) : order.paymentStatus === "failed" ? (
          <StatusHead
            icon={<XCircle className="size-8 text-destructive" aria-hidden />}
            title="Payment reported unsuccessful"
            tone="danger"
            copy="Our system recorded an unsuccessful payment. If money was deducted or you approved a Mobile Money prompt, contact support with your order reference before attempting another payment."
          />
        ) : awaitingVerification ? (
          <StatusHead
            icon={<Clock className="size-8 animate-pulse text-primary" aria-hidden />}
            title="Waiting for payment verification"
            tone="warning"
            copy="A payment request has already been started. Do not approve another prompt or start a second payment while the provider's result is being checked."
          />
        ) : needsAction ? (
          <StatusHead
            icon={<PhoneCall className="size-8 animate-pulse text-primary" aria-hidden />}
            title="Order created — complete your secure payment"
            tone="warning"
            copy={
              order.paymentMethod === "electronic"
                ? "The secure payment provider will show the payment options available for this order."
                : order.paymentMethod === "mobile_money"
                  ? "Continue to the payment provider, then approve the Mobile Money request on your phone."
                  : order.paymentMethod === "card_hosted"
                    ? "Continue to the payment provider's secure card checkout."
                    : "Continue to the payment provider to receive the verified bank-payment instructions."
            }
          />
        ) : (
          <StatusHead
            icon={<Clock className="size-8 text-muted-foreground" aria-hidden />}
            title="Payment outcome pending"
            tone="warning"
            copy="We are waiting for the provider's verified result. We will never ask you to pay twice — if the status stays pending, our team reconciles it with the provider."
          />
        )}

        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          <StatusBadge kind="payment" status={order.paymentStatus} />
          <StatusBadge kind="fulfilment" status={order.fulfilmentStatus} />
          {order.fulfilment === "delivery" ? <StatusBadge kind="delivery" status={order.deliveryStatus} /> : null}
          <span className="text-muted-foreground">Placed {formatDateTime(order.createdAt)} UTC</span>
        </div>
        {order.smsPhoneVerificationRequired ? <div className="mt-4"><OrderSmsVerification key={order.id} reference={order.reference} onVerified={() => void load()} /></div> : null}
        <div className="mt-4"><OrderReceiptExperience order={order} /></div>
      </div>

      {process.env.NEXT_PUBLIC_ORDER_EMAIL_OPT_IN_ENABLED === "1" && process.env.NEXT_PUBLIC_API_BASE_URL ? <div className="mt-4"><OrderEmailVerification key={order.id} orderId={order.id} /></div> : null}
      {process.env.NEXT_PUBLIC_API_BASE_URL ? <div className="mt-4"><OrderSmsPreference key={order.id} orderId={order.id} onRevoked={() => void load()} /></div> : null}

      {needsAction ? (
        <div className="mt-4 rounded-2xl border border-warning/40 bg-warning/10 p-4 sm:p-5">
          <h2 className="font-semibold">{process.env.NEXT_PUBLIC_API_BASE_URL ? "Secure payment" : "Simulated payment"} · {formatMoney(order.totalMinor)}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {PAYMENT_METHOD_LABELS[order.paymentMethod]} to Variety Groceries. The provider handles the payment screen; Variety never collects card or wallet secrets in this page.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="lg" className="h-12" onClick={startPayment} disabled={initiating}>
              {initiating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ShieldQuestion className="size-5" aria-hidden />}
              {initiating ? "Opening secure payment…" : process.env.NEXT_PUBLIC_API_BASE_URL ? "Continue to secure payment" : "Start simulated payment"}
            </Button>
          </div>
          {paymentMessage ? <p role="status" className="mt-3 rounded-lg bg-white/70 p-3 text-sm text-foreground">{paymentMessage}</p> : null}
          <p className="mt-2 text-xs text-muted-foreground">
            Returning from the provider does not mark the order paid. The status changes only after server-side provider evidence is independently verified.
          </p>
        </div>
      ) : null}

      {awaitingVerification ? (
        <div className="mt-4 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5">
          <h2 className="font-semibold">Payment verification in progress</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Do not start another payment or approve a second prompt for this order. A pending transaction is not proof of payment, and a provider access error is not proof of failure.
          </p>
          {paymentMessage ? <p role="status" className="mt-3 text-sm">{paymentMessage}</p> : null}
          {!process.env.NEXT_PUBLIC_API_BASE_URL ? (
            <div className="mt-3 space-y-2 border-t pt-3">
              <p className="text-sm font-medium">Demo provider outcome — no real charge.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={initiating || refreshing} onClick={() => void simulateProviderOutcome("succeeded")}>Simulate payment success</Button>
                <Button type="button" variant="outline" disabled={initiating || refreshing} onClick={() => void simulateProviderOutcome("failed")}>Simulate payment failure</Button>
              </div>
            </div>
          ) : null}
          {error ? <p role="alert" className="mt-2 text-sm text-destructive">Unable to refresh: {error}. Do not pay again.</p> : null}
          <p role="status" aria-live="polite" className="mt-2 text-xs text-muted-foreground">{refreshing ? "Checking our verified order status…" : lastChecked ? `Last checked ${formatDateTime(lastChecked)} UTC. Awaiting verified provider evidence.` : "Awaiting verified provider evidence."}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="w-full min-w-0 px-2 text-xs sm:text-sm" disabled={refreshing} onClick={() => void load()}>{refreshing ? <><Loader2 className="size-4 animate-spin" aria-hidden /> Checking…</> : "Refresh payment status"}</Button>
            <Button asChild variant="outline" className="w-full min-w-0 px-2 text-xs sm:text-sm"><Link href="/support">Contact support</Link></Button>
          </div>
        </div>
      ) : null}

      {initiationError ? <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{initiationError}</p> : null}

      {/* order summary */}
      <div className="mt-4 space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Order {order.reference}</h2>
          {order.verificationCode ? (
            <p className="text-sm text-muted-foreground">
              Track any time with <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{order.reference}</code> +{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{order.verificationCode}</code>
            </p>
          ) : null}
        </div>
        <ul className="space-y-1.5 text-sm">
          {order.lines.map((l) => (
            <OrderLinePreview key={l.id} line={l} />
          ))}
        </ul>
        <div className="space-y-1 border-t pt-2 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatMoney(order.subtotalMinor)}</span>
          </div>
          {order.discountMinor > 0 ? (
            <div className="flex justify-between text-muted-foreground">
              <span>Discount</span>
              <span className="tabular-nums">−{formatMoney(order.discountMinor)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-muted-foreground">
            <span>{order.pickupPoint ? "Pickup transport" : order.fulfilment === "delivery" ? "Delivery" : "Collection"}</span>
            <span className="tabular-nums">{order.deliveryFeeMinor === 0 ? "Free" : formatMoney(order.deliveryFeeMinor)}</span>
          </div>
          <div className="flex justify-between font-bold">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(order.totalMinor)}</span>
          </div>
        </div>
        <div className="border-t pt-2 text-sm">
          <p className="text-muted-foreground">
            {order.pickupPoint ? "Delivery to selected pickup centre (transport window is not a collection appointment)"
              : order.fulfilment === "delivery" ? `Delivery${order.slotLabel ? ` · ${order.slotLabel}` : ""}` : "Collect in store"}
            {" · "}
            {PAYMENT_METHOD_LABELS[order.paymentMethod]}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <PickupCentreDetails order={order} />
        {order.pickupPoint ? <PickupAppointmentManager key={order.id} orderId={order.id} onChanged={load} /> : null}
        <OrderTrackingJourney order={order} compact onRefresh={load} />
      </div>

      {error ? <ErrorState message={error} onRetry={load} className="mt-4" /> : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <Button asChild variant="outline" className="h-11">
          <Link href={`/track?reference=${order.reference}`}>Track this order</Link>
        </Button>
        <Button asChild variant="ghost" className="h-11">
          <Link href="/shop">Continue shopping</Link>
        </Button>
      </div>

      {paid && order.fulfilmentStatus === "awaiting_confirmation" ? (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Our team confirms paid orders before picking. This page updates automatically.
        </p>
      ) : null}
    </div>
  );
}

function StatusHead({ icon, title, copy, tone }: { icon: React.ReactNode; title: string; copy: string; tone: "success" | "danger" | "warning" | "info" }) {
  return (
    <div className="flex gap-4">
      <div className={cn(
        "flex size-14 shrink-0 items-center justify-center rounded-full",
        tone === "success" && "bg-success/10",
        tone === "danger" && "bg-destructive/10",
        tone === "warning" && "bg-warning/15",
        tone === "info" && "bg-primary/10"
      )}>
        {icon}
      </div>
      <div className="space-y-1">
        <h1 className="font-serif text-xl font-bold sm:text-2xl">{title}</h1>
        <p className="text-sm text-muted-foreground">{copy}</p>
      </div>
    </div>
  );
}
