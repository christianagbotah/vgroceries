import type { CustomerRefundView } from "./refunds";

/**
 * Shared API contracts — checkout, payment status, public order tracking.
 * Status dimensions stay SEPARATE (payment / fulfilment / delivery) per the
 * domain conventions; the proposed REST rendering is /api/v1/checkout/*,
 * /api/v1/orders/* in docs/openapi.yaml.
 */

/* ---------------- delivery configuration (public) ---------------- */

export interface ZoneView {
  id: string;
  name: string;
  areas: string[];
  feeMinor: number;
  minimumOrderMinor: number;
  serviceHours: string;
  cutoff: string;
  slotsPerDay: number;
  isActive: boolean;
  slotPolicy?: "required" | "optional" | "none";
  codEnabled?: boolean;
}

export interface SlotView {
  id: string;
  zoneId: string;
  date: string;
  window: string;
  capacity: number;
  booked: number;
}

/* ---------------- quote ---------------- */

/** One cart line as the client sends it (and the quote echoes back). */
export interface CartLineInput {
  variantId: string;
  /** Decimal string quantity, e.g. "1" or "1.5". */
  quantity: string;
}

export interface QuoteLineResult {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  unit: string;
  quantity: string;
  unitPriceMinor: number;
  lineTotalMinor: number;
  available: string;
  availableNow: boolean;
}

export interface QuoteConflict {
  variantId: string;
  productName: string;
  variantName: string;
  requested: string;
  available: string;
}

export interface QuoteResponse {
  ok: boolean;
  lines: QuoteLineResult[];
  subtotalMinor: number;
  deliveryFeeMinor: number;
  /** Pickup pricing is either a centre override or the regular zone transport rate. */
  feeBasis?: "zone_delivery" | "centre_pickup";
  totalMinor: number;
  minOrderMinor: number;
  meetsMinimum: boolean;
  conflicts: QuoteConflict[];
}

/** Public, configured remote pickup choices. Absence of points is not an availability promise. */
export interface CheckoutPickupPointView {
  id: string;
  name: string;
  kindLabel: string | null;
  locality: string | null;
  region: string | null;
  addressLine: string | null;
  ghanaPostGps: string | null;
  directions: string | null;
  contact: string | null;
  feeMinor: number;
  feeBasis: "zone_delivery" | "centre_pickup";
}

export interface CheckoutPickupOptionsResponse {
  enabled: boolean;
  points: CheckoutPickupPointView[];
}

/* ---------------- order creation ---------------- */

export type CheckoutFulfilment = "delivery" | "collection";
export type CheckoutPaymentMethod =
  | "electronic"
  | "mobile_money"
  | "card_hosted"
  | "bank_transfer"
  | "cash_counter"
  | "cash_on_delivery";

export interface GuestAddressInput {
  label?: string;
  recipientName: string;
  phone: string;
  locality: string;
  street: string;
  landmark?: string;
  ghanaPostGps?: string;
}

export interface CompleteOrderRequest {
  /** Explicit opt-in to transactional SMS for this order only. */
  smsUpdatesOptIn?: boolean;
  /** Explicit order-only email preference; does not establish mailbox ownership. */
  emailUpdatesOptIn?: boolean;
  lines: CartLineInput[];
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerId?: string;
  addressId?: string;
  guestAddress?: GuestAddressInput;
  fulfilment: CheckoutFulfilment;
  /** Defaults to doorstep for existing delivery checkout; remote pickup is still fulfilment=delivery. */
  destinationKind?: "doorstep" | "pickup_point";
  /** Required for pickup_point, resolved against active server-owned route rules. */
  finalPickupNodeId?: string;
  /** Price acceptance: reject a changed centre/zone fee before reserving or charging. */
  expectedDeliveryFeeMinor?: number;
  /** Customer-visible price acceptance. Optional for existing clients and legacy retries. */
  expectedPrice?: { subtotalMinor: number; deliveryFeeMinor: number };
  zoneId?: string;
  slotId?: string;
  paymentMethod: CheckoutPaymentMethod;
  note?: string;
  /** Retry-safety: same key + same input replays the original order. */
  idempotencyKey: string;
}

export interface CompleteOrderResponse {
  orderId: string;
  reference: string;
  verificationCode: string;
  paymentRequired: boolean;
}

/* ---------------- payment provider outcome (webhook shape) ---------------- */

export interface PaymentOutcomeRequest {
  orderId: string;
  outcome: "succeeded" | "failed" | "pending";
  /** Providers send a reference; the mock accepts a duplicate-safe replay. */
  providerRef?: string;
}

export interface PaymentOutcomeResponse {
  duplicate: boolean;
  paymentStatus: PaymentStatus;
}

/* ---------------- public order view (status / tracking) ---------------- */

export type PaymentStatus =
  | "unpaid"
  | "pending"
  | "succeeded"
  | "failed"
  | "expired"
  | "partially_refunded"
  | "refund_pending"
  | "refunded"
  | "requires_review";

export type FulfilmentStatus =
  | "awaiting_confirmation"
  | "confirmed"
  | "picking"
  | "packed"
  | "dispatched"
  | "delivered"
  | "ready_for_collection"
  | "collected"
  | "cancelled";

export type DeliveryStatus =
  | "unassigned"
  | "assigned"
  | "accepted"
  | "picked_up"
  | "out_for_delivery"
  | "delivered"
  | "failed"
  | "rescheduled"
  | "return_to_store";

export interface OrderEventView {
  at: string;
  atLabel: string;
  actor: string;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  note?: string;
}

export interface PublicOrderNote {
  at: string;
  by: string;
  text: string;
}

export interface PaymentAttemptView {
  id: string;
  method: string;
  status: string;
  amountMinor: number;
  amountLabel: string;
  callbackCount: number;
  providerRef?: string;
  settlementState: string;
  /** Demo-only prepared attempt; absent on real API records, which fail closed. */
  gatewayInitiated?: boolean;
  failureReason?: string;
  note?: string;
  createdAt: string;
}

export interface OrderLineView {
  id: string;
  /** Current approved public product thumbnail, not an order-time image snapshot. */
  imageUrl?: string;
  productName: string;
  variantName: string;
  unit: string;
  quantity: string;
  unitPriceMinor: number;
  unitPriceLabel: string;
  lineTotalMinor: number;
  lineTotalLabel: string;
  allocations: { lotId: string; quantity: string }[];
  note?: string;
  substitutionOfLineId?: string;
  productId: string;
  variantId: string;
}

export interface OrderJobView {
  id: string;
  status: string;
  riderName?: string;
  proof?: { method: string; detail: string; at: string };
  failureReason?: string;
  rescheduledFor?: string;
  cashToCollectMinor?: number;
  cashToCollectLabel?: string;
  cashCollectedAt?: string;
  remittedAt?: string;
}

export type CustomerTrackingState =
  | "preparing"
  | "at_facility"
  | "in_transit"
  | "ready_for_delivery"
  | "out_for_delivery"
  | "delivery_exception"
  | "ready_for_pickup"
  | "delivered"
  | "collected"
  | "returned_to_dispatch";

export type CustomerTrackingMilestoneStatus = "complete" | "current" | "planned";
export type CustomerTrackingMilestoneKind = "order" | "fulfilment" | "shipment" | "delivery";

export interface CustomerTrackingMilestone {
  id: string;
  at: string;
  title: string;
  detail?: string;
  locationLabel?: string;
  status: CustomerTrackingMilestoneStatus;
  kind: CustomerTrackingMilestoneKind;
}

export interface CustomerTrackingJourney {
  source: "shipment" | "legacy";
  state: CustomerTrackingState;
  headline: string;
  detail?: string;
  currentLocationLabel?: string;
  updatedAt: string;
  milestones: CustomerTrackingMilestone[];
}

/** The customer-safe order projection shared by status + tracking screens. */
/** Immutable order-time display of a remote customer pickup centre, never internal route authority. */
export interface CustomerPickupSnapshotView {
  name: string;
  locality?: string;
  region?: string;
  addressLine?: string;
  ghanaPostGps?: string;
  directions?: string;
  contact?: string;
  feeMinor: number;
  feeBasis: "zone_delivery" | "centre_pickup";
  /** Transport to the pickup centre, not a promised customer collection appointment. */
  transportWindow?: { startsAt: string; endsAt: string };
}

export interface PublicOrder {
  /** Guest with order-scoped SMS consent still needs phone ownership proof. */
  smsPhoneVerificationRequired?: boolean;
  id: string;
  reference: string;
  channel: "online" | "pos";
  customerName: string;
  customerPhone: string;
  fulfilment: CheckoutFulfilment;
  slotLabel?: string;
  createdAt: string;
  createdAtLabel: string;
  subtotalMinor: number;
  discountMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  totalLabel: string;
  paymentMethod: CheckoutPaymentMethod;
  paymentStatus: PaymentStatus;
  fulfilmentStatus: FulfilmentStatus;
  deliveryStatus: DeliveryStatus;
  paymentAttempts: PaymentAttemptView[];
  refunds?: CustomerRefundView[];
  lines: OrderLineView[];
  notes: PublicOrderNote[];
  events: OrderEventView[];
  trackingJourney?: CustomerTrackingJourney;
  pickupPoint?: CustomerPickupSnapshotView;
  pickupAppointment?: import("./pickup-appointments").PickupAppointmentView;
  job?: OrderJobView;
  returns: { id: string; reference: string; status: string; createdAt: string }[];
  posReceiptNo?: string;
  stockConsumedAt?: string;
  verificationCode?: string;
}

export interface TrackRequest {
  reference: string;
  code: string;
}

/** Owner-only order email preference; no destination or verification secret exposed. */
export interface OrderEmailUpdatesStatus {
  state: "not_requested" | "verification_required" | "verified" | "revoked";
  verificationAvailable: boolean;
}
export type OrderEmailUpdatesAction = {action:"request"|"revoke"} | {action:"verify";challengeId:string;code:string};
export type OrderEmailUpdatesResult = {verified:true} | {verified:false;challengeId:string;expiresAt:string} | {revoked:true};
