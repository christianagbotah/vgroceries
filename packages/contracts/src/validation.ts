import { branchMerchantDraftSchema } from "./branch-merchant-draft";
import { branchMarketDraftCreateSchema, branchMarketDraftUpdateSchema } from "./branch-market-draft";
/**
 * Shared API contracts — validation schemas (zod).
 *
 * These schemas are the single source of request validation at the client
 * adapter boundary (src/services/adapters/http.ts runs them before a request
 * is sent) and the reference for the NestJS backend's server-side validation
 * (defense in depth: the server re-validates authoritatively).
 *
 * They are also exercised by `scripts/contracts-check.ts`, which validates
 * live mock responses against the response schemas so the contracts cannot
 * silently drift from the actual service behaviour.
 *
 * Framework-free: zod runs identically in Node, Bun, browsers and React
 * Native, so the future Expo apps reuse these exact files.
 */

import { z } from "zod";
import { customerReturnClaimRequestSchema,customerReturnClaimDecisionSchema,
  customerReturnClaimCancelSchema } from "./customer-return-claims";
import { physicalReturnReceiveSchema,physicalReturnInspectSchema,physicalReturnQuarantineRequestSchema,
  physicalReturnResaleProposeSchema,physicalReturnResaleDecisionSchema } from "./physical-returns";
import { pickupAppointmentViewSchema,bookPickupAppointmentRequestSchema,
  cancelPickupAppointmentRequestSchema,pickupAppointmentPolicyInputSchema,
  pickupCentreClosureInputSchema } from "./pickup-appointments";
import { pickupAttendanceCommandSchema } from "./pickup-attendance";
import { loginRequestSchema, registerRequestSchema } from "./identity";
import { requestAdjustmentSchema, decideAdjustmentSchema } from "./inventory-adjustments";
import { paymentInitiationRequestSchema } from "./payments";
import { cmsContentPageDraftRequestSchema, cmsHomepageDraftSchema } from "./cms";
import {
  createLogisticsNodeRequestSchema, updateLogisticsNodeRequestSchema,
  createLogisticsLaneRequestSchema, updateLogisticsLaneRequestSchema,
  createDeliveryWorkflowRequestSchema, saveDeliveryWorkflowDraftRequestSchema, publishDeliveryWorkflowRequestSchema,
  createDeliveryRouteRuleRequestSchema, updateDeliveryRouteRuleRequestSchema, activateDeliveryRouteRuleRequestSchema,
  routeSimulationRequestSchema,
  pickupCollectRequestSchema,
} from "./logistics";

/* ------------------------------------------------------------------ */
/* Primitive conventions                                               */
/* ------------------------------------------------------------------ */

/** Positive decimal-string quantity, max 3 fractional digits (e.g. "1.5"). */
export const quantitySchema = z
  .string()
  .regex(
    /^\d+(\.\d{1,3})?$/,
    'Quantity must be a positive decimal string (e.g. "1" or "1.5")',
  )
  .refine((v) => Number(v) > 0, "Quantity must be greater than zero");

/** Non-negative integer money in GHS minor units (pesewas). */
export const moneyMinorSchema = z
  .number()
  .int("Money must be an integer number of minor units")
  .nonnegative("Money must not be negative");

/** Integer entity id with a recognisable prefix, e.g. "ord_1011". */
export const idSchema = z.string().min(1);

/** ISO-8601 date string (YYYY-MM-DD) for expiry/receiving dates. */
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/* ------------------------------------------------------------------ */
/* Response envelope                                                   */
/* ------------------------------------------------------------------ */

export const apiErrorShapeSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
});

export const apiEnvelopeSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.unknown() }),
  z.object({ ok: z.literal(false), error: apiErrorShapeSchema }),
]);

/* ------------------------------------------------------------------ */
/* Request schemas — mutating operations                               */
/* ------------------------------------------------------------------ */

export const cartLineInputSchema = z.object({
  variantId: idSchema,
  quantity: quantitySchema,
});

export const checkoutQuoteRequestSchema = z.object({
  lines: z.array(cartLineInputSchema).min(1),
  zoneId: idSchema.optional(),
  destinationKind: z.enum(["doorstep", "pickup_point"]).optional(),
  finalPickupNodeId: idSchema.optional(),
}).superRefine((input, ctx) => {
  if (input.destinationKind === "pickup_point" && (!input.zoneId || !input.finalPickupNodeId))
    ctx.addIssue({ code: "custom", path: ["finalPickupNodeId"], message: "Pickup quote requires a zone and centre." });
  if (input.destinationKind !== "pickup_point" && input.finalPickupNodeId)
    ctx.addIssue({ code: "custom", path: ["finalPickupNodeId"], message: "Doorstep quote cannot set a pickup centre." });
});

export const checkoutPickupPointViewSchema = z.object({
  id: idSchema,
  name: z.string().min(1),
  kindLabel: z.string().nullable(),
  locality: z.string().nullable(),
  region: z.string().nullable(),
  addressLine: z.string().nullable(),
  ghanaPostGps: z.string().nullable(),
  directions: z.string().nullable(),
  contact: z.string().nullable(),
  feeMinor: z.number().int().min(0),
  feeBasis: z.enum(["zone_delivery", "centre_pickup"]),
}).strict();
export const checkoutPickupOptionsResponseSchema = z.object({
  enabled: z.boolean(),
  points: z.array(checkoutPickupPointViewSchema),
}).strict();

export const guestAddressInputSchema = z.object({
  label: z.string().optional(),
  recipientName: z.string().min(1),
  phone: z.string().min(1),
  locality: z.string().min(1),
  street: z.string().min(1),
  landmark: z.string().optional(),
  ghanaPostGps: z.string().optional(),
});

const checkoutCompleteBaseSchema = z.object({
  smsUpdatesOptIn: z.boolean().optional(),
  emailUpdatesOptIn: z.boolean().optional(),
  lines: z.array(cartLineInputSchema).min(1),
  customerName: z.string().min(1),
  customerPhone: z.string().min(1),
  customerEmail: z.string().optional(),
  customerId: idSchema.optional(),
  addressId: idSchema.optional(),
  guestAddress: guestAddressInputSchema.optional(),
  fulfilment: z.enum(["delivery", "collection"]),
  destinationKind: z.enum(["doorstep", "pickup_point"]).optional(),
  finalPickupNodeId: idSchema.optional(),
  expectedDeliveryFeeMinor: moneyMinorSchema.optional(),
  expectedPrice: z.object({ subtotalMinor: moneyMinorSchema, deliveryFeeMinor: moneyMinorSchema }).strict().optional(),
  zoneId: idSchema.optional(),
  slotId: idSchema.optional(),
  paymentMethod: z.enum([
    "electronic",
    "mobile_money",
    "card_hosted",
    "bank_transfer",
    "cash_counter",
    "cash_on_delivery",
  ]),
  note: z.string().optional(),
});

export const replayKeySchema = z.string().regex(/^[A-Za-z0-9:_-]{8,128}$/);

function validateDestination(value: {
  fulfilment: "delivery" | "collection";
  destinationKind?: "doorstep" | "pickup_point";
  finalPickupNodeId?: string;
  expectedDeliveryFeeMinor?: number;
}, ctx: z.RefinementCtx) {
  if (value.fulfilment === "collection" && (value.destinationKind || value.finalPickupNodeId)) {
    ctx.addIssue({ code: "custom", path: ["destinationKind"], message: "Source collection cannot specify a remote destination." });
  }
  if (value.destinationKind === "pickup_point" && !value.finalPickupNodeId) {
    ctx.addIssue({ code: "custom", path: ["finalPickupNodeId"], message: "Choose a configured pickup centre." });
  }
  if (value.destinationKind !== "pickup_point" && value.finalPickupNodeId) {
    ctx.addIssue({ code: "custom", path: ["finalPickupNodeId"], message: "Pickup node requires a pickup-point destination." });
  }
  if (value.destinationKind === "pickup_point" && value.expectedDeliveryFeeMinor === undefined)
    ctx.addIssue({ code: "custom", path: ["expectedDeliveryFeeMinor"], message: "Confirm the displayed pickup transport fee." });
  if (value.destinationKind !== "pickup_point" && value.expectedDeliveryFeeMinor !== undefined)
    ctx.addIssue({ code: "custom", path: ["expectedDeliveryFeeMinor"], message: "Pickup fee acceptance is only valid for a pickup-point destination." });
}

export const checkoutCompleteRequestSchema = checkoutCompleteBaseSchema.extend({
  idempotencyKey: replayKeySchema,
}).superRefine(validateDestination);

/** Production REST body: Idempotency-Key is authoritative transport metadata. */
export const checkoutCompleteRestRequestSchema = checkoutCompleteBaseSchema.extend({
  idempotencyKey: replayKeySchema.optional(),
}).superRefine(validateDestination);

export const trackPublicRequestSchema = z.object({reference:z.string().trim().toUpperCase().regex(/^VG-[A-Z0-9]{8,32}$/)}).strict();

export const trackRequestSchema = z.object({
  reference: z.string().trim().min(1).max(128),
  code: z.string().trim().min(1).max(64),
});

export const accountOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(50),
  customerId: idSchema.optional(),
});

export const accountCancelPathRequestSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  orderId: idSchema.optional(),
});

export const paymentOutcomeRequestSchema = z.object({
  orderId: idSchema,
  outcome: z.enum(["succeeded", "failed", "pending"]),
  providerRef: z.string().optional(),
});

export const accountCancelRequestSchema = z.object({
  orderId: idSchema,
  reason: z.string().min(1),
});

export const accountProfileUpdateRequestSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\+?[0-9][0-9\s-]{7,19}$/),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
});

export const createReturnRequestSchema = z.object({
  orderId: idSchema,
  requestedBy: z.string().min(1).optional(),
  lines: z
    .array(
      z.object({
        orderLineId: idSchema,
        quantity: quantitySchema,
        reason: z.string().min(1),
      }),
    )
    .min(1),
  note: z.string().optional(),
  evidenceNote: z.string().optional(),
  customerId: idSchema.optional(),
});

export const posCompleteRequestSchema = z.object({
  sessionId: idSchema,
  cashierId: idSchema.optional(),
  lines: z.array(cartLineInputSchema).min(1),
  method: z.enum([
    "mobile_money",
    "card_hosted",
    "bank_transfer",
    "cash_counter",
    "cash_on_delivery",
  ]),
  discountMinor: moneyMinorSchema.optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  cashReceivedMinor: moneyMinorSchema.optional(),
  idempotencyKey: z.string().min(8).optional(),
});

export const posHoldRequestSchema = z.object({
  sessionId: idSchema,
  cashierId: idSchema.optional(),
  label: z.string().optional(),
  lines: z.array(cartLineInputSchema).min(1),
});

export const sessionOpenRequestSchema = z.object({
  cashierId: idSchema,
  openingFloatMinor: moneyMinorSchema,
});

export const sessionMovementRequestSchema = z.object({
  sessionId: idSchema,
  kind: z.enum(["cash_in", "cash_out", "drop"]),
  amountMinor: moneyMinorSchema,
  note: z.string().min(1),
  actor: z.string().optional(),
});

export const sessionCloseRequestSchema = z.object({
  sessionId: idSchema,
  countedCashMinor: moneyMinorSchema,
  note: z.string(),
  actor: z.string().optional(),
});

export const receiveRequestSchema = z.object({
  supplierId: idSchema.optional(),
  poRef: z.string().optional(),
  lines: z
    .array(
      z.object({
        variantId: idSchema,
        quantity: quantitySchema,
        lotNumber: z.string().optional(),
        expiryDate: isoDateSchema.optional(),
        unitCostMinor: moneyMinorSchema.optional(),
        location: z.string().optional(),
      }),
    )
    .min(1),
  note: z.string().optional(),
  actor: z.string().optional(),
});

export const adjustmentCreateRequestSchema = z.object({
  lines: z
    .array(
      z.object({
        variantId: idSchema,
        lotId: idSchema.optional(),
        delta: z
          .string()
          .regex(
            /^[+-]?\d+(\.\d{1,3})?$/,
            "Adjustment delta must be a signed decimal string",
          ),
        reason: z.string().min(1),
        note: z.string().optional(),
      }),
    )
    .min(1),
  actor: z.string().optional(),
});

export const stocktakeCountRequestSchema = z.object({
  stocktakeId: idSchema,
  counts: z.record(z.string(), z.string()),
});

export const legacyDispatchAssignRequestSchema = z
  .object({
    orderId: idSchema,
    riderId: idSchema.optional(),
    providerId: idSchema.optional(),
    manual: z.boolean().optional(),
    actor: z.string().optional(),
  })
  .refine((r) => Boolean(r.riderId || r.providerId || r.manual), {
    message:
      "Exactly one dispatch target is required (riderId, providerId or manual)",
  });

export const legacyRefundActionRequestSchema = z.object({
  refundId: idSchema,
  action: z.enum(["approve", "execute", "retry"]),
  actor: z.string().optional(),
});

export const riderActionRequestSchema = z.object({
  jobId: idSchema,
  riderId: idSchema,
  action: z.enum(["accept", "pickup", "out", "deliver", "fail", "note"]),
  proofMethod: z.enum(["pin", "signature", "photo_note"]).optional(),
  proofDetail: z.string().optional(),
  cashCollected: z.boolean().optional(),
  reason: z.string().optional(),
  note: z.string().optional(),
});

export const productBrandModeSchema = z.enum(["auto", "unbranded", "branded"]);
export const imageGenerationModeSchema = z.enum(["unbranded_generation", "branded_packshot_edit"]);
export const imageStylePresetSchema = z.enum(["clean_studio", "fresh_market", "lifestyle_kitchen", "ghana_market"]);
export const imageBackgroundIntentSchema = z.enum(["auto", "plain", "grocery_shelf", "kitchen_counter", "market_display"]);

export const createProductDraftRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(160),
  slug: z.string().trim().min(1).max(128).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  categoryId: idSchema,
  shortDescription: z.string().trim().max(500).optional(),
  description: z.string().trim().max(5_000).optional(),
  tags: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
});

export const createGenerationRequestSchema = z.strictObject({
  mode: imageGenerationModeSchema,
  stylePreset: imageStylePresetSchema,
  backgroundIntent: imageBackgroundIntentSchema,
  candidateCount: z.number().int().min(1).max(4),
  referenceMediaId: idSchema.optional(),
  operatorNote: z.string().trim().min(1).max(500).optional(),
});

export const setFeaturedMediaRequestSchema = z.strictObject({
  mediaId: idSchema.nullable(),
});

export const reorderGalleryRequestSchema = z.strictObject({
  orderedMediaIds: z.array(idSchema).max(100),
}).refine((value) => new Set(value.orderedMediaIds).size === value.orderedMediaIds.length, {
  message: "Gallery media IDs must be unique",
  path: ["orderedMediaIds"],
});

export const setProductBrandModeRequestSchema = z.strictObject({
  brandMode: productBrandModeSchema,
});

/* ------------------------------------------------------------------ */
/* Response schemas — conformance-checked against the live service     */
/* ------------------------------------------------------------------ */

export const pagedSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pages: z.number().int().nonnegative(),
    perPage: z.number().int().positive(),
  });

export const catalogVariantSchema = z.object({
  id: z.string(),
  name: z.string(),
  unit: z.string(),
  unitSize: z.string(),
  priceMinor: z.number(),
  priceLabel: z.string(),
  compareAtPriceMinor: z.number().optional(),
  compareAtLabel: z.string().optional(),
  barcode: z.string().optional(),
  safetyStock: z.string().optional(),
  purchaseUnit: z
    .object({ altUnit: z.string(), factor: z.string(), baseUnit: z.string() })
    .optional(),
  availableToSell: z.string(),
  isAvailable: z.boolean(),
});

export const catalogMediaImageSchema = z.object({
  id: z.string(),
  url: z.string(),
  altText: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const catalogProductSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  categoryId: z.string(),
  categoryName: z.string().optional(),
  categorySlug: z.string().optional(),
  tint: z.string().optional(),
  shortDescription: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  image: z.string(),
  featuredImage: catalogMediaImageSchema.optional(),
  gallery: z.array(catalogMediaImageSchema).optional(),
  variants: z.array(catalogVariantSchema),
  anyAvailable: z.boolean(),
  minPriceMinor: z.number(),
  minPriceLabel: z.string(),
});

export const shopPageDataSchema = pagedSchema(catalogProductSchema);

export const zoneViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  areas: z.array(z.string()),
  feeMinor: z.number(),
  minimumOrderMinor: z.number(),
  serviceHours: z.string(),
  cutoff: z.string(),
  slotsPerDay: z.number(),
  isActive: z.boolean(),
  slotPolicy: z.enum(["required", "optional", "none"]).optional(),
  codEnabled: z.boolean().optional(),
});

export const slotViewSchema = z.object({
  id: z.string(),
  zoneId: z.string(),
  date: z.string(),
  window: z.string(),
  capacity: z.number().int().positive(),
  booked: z.number().int().nonnegative(),
});

export const quoteResponseSchema = z.object({
  ok: z.boolean(),
  lines: z.array(
    z.object({
      variantId: z.string(),
      productId: z.string(),
      productName: z.string(),
      variantName: z.string(),
      unit: z.string(),
      quantity: z.string(),
      unitPriceMinor: z.number(),
      lineTotalMinor: z.number(),
      available: z.string(),
      availableNow: z.boolean(),
    }),
  ),
  subtotalMinor: z.number(),
  deliveryFeeMinor: z.number(),
  totalMinor: z.number(),
  minOrderMinor: z.number(),
  meetsMinimum: z.boolean(),
  conflicts: z.array(z.unknown()),
});

export const customerTrackingStateSchema = z.enum([
  "preparing",
  "at_facility",
  "in_transit",
  "ready_for_delivery",
  "out_for_delivery",
  "delivery_exception",
  "ready_for_pickup",
  "delivered",
  "collected",
  "returned_to_dispatch",
]);

export const customerTrackingMilestoneStatusSchema = z.enum(["complete", "current", "planned"]);
export const customerTrackingMilestoneKindSchema = z.enum(["order", "fulfilment", "shipment", "delivery"]);

const customerTrackingTimestampSchema = z.string().datetime({ offset: true });
const customerTrackingTitleSchema = z.string().trim().min(1).max(160);
const customerTrackingDetailSchema = z.string().trim().min(1).max(500);

export const customerTrackingMilestoneSchema = z.object({
  id: z.string().trim().min(1).max(128),
  at: customerTrackingTimestampSchema,
  title: customerTrackingTitleSchema,
  detail: customerTrackingDetailSchema.optional(),
  locationLabel: customerTrackingTitleSchema.optional(),
  status: customerTrackingMilestoneStatusSchema,
  kind: customerTrackingMilestoneKindSchema,
}).strict();

export const customerTrackingJourneySchema = z.object({
  source: z.enum(["shipment", "legacy"]),
  state: customerTrackingStateSchema,
  headline: customerTrackingTitleSchema,
  detail: customerTrackingDetailSchema.optional(),
  currentLocationLabel: customerTrackingTitleSchema.optional(),
  updatedAt: customerTrackingTimestampSchema,
  milestones: z.array(customerTrackingMilestoneSchema),
}).strict();

export const customerPickupSnapshotViewSchema = z.object({
  name: z.string().min(1).max(160),
  locality: z.string().max(120).optional(),
  region: z.string().max(120).optional(),
  addressLine: z.string().max(240).optional(),
  ghanaPostGps: z.string().max(80).optional(),
  directions: z.string().max(500).optional(),
  contact: z.string().max(160).optional(),
  feeMinor: z.number().int().min(0),
  feeBasis: z.enum(["zone_delivery", "centre_pickup"]),
  transportWindow: z.object({
    startsAt: z.string().datetime({offset:true}),
    endsAt: z.string().datetime({offset:true}),
  }).strict().optional(),
}).strict();

export const publicOrderSchema = z.object({
  id: z.string(),
  reference: z.string(),
  channel: z.enum(["online", "pos"]),
  customerName: z.string(),
  customerPhone: z.string(),
  fulfilment: z.enum(["delivery", "collection"]),
  createdAt: z.string(),
  createdAtLabel: z.string(),
  subtotalMinor: z.number(),
  discountMinor: z.number(),
  deliveryFeeMinor: z.number(),
  totalMinor: z.number(),
  totalLabel: z.string(),
  paymentStatus: z.string(),
  fulfilmentStatus: z.string(),
  deliveryStatus: z.string(),
  paymentAttempts: z.array(z.unknown()),
  lines: z.array(z.unknown()),
  notes: z.array(z.unknown()),
  events: z.array(z.unknown()),
  trackingJourney: customerTrackingJourneySchema.optional(),
  pickupPoint: customerPickupSnapshotViewSchema.optional(),
  pickupAppointment: pickupAppointmentViewSchema.optional(),
  returns: z.array(z.unknown()),
  verificationCode: z.string().optional(),
});

export const adminReturnRowSchema = z.object({
  id: z.string(),
  reference: z.string(),
  orderId: z.string(),
  orderReference: z.string().optional(),
  channel: z.string(),
  customerName: z.string().optional(),
  requestedBy: z.string(),
  status: z.string(),
  createdAtLabel: z.string(),
  lines: z.array(z.unknown()),
  refundableMinor: z.number(),
});

export const riderJobViewSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  status: z.string(),
  items: z.array(z.string()),
  events: z.array(z.unknown()),
});

export const dashboardViewSchema = z.object({
  today: z.object({
    date: z.string(),
    onlineMinor: z.number(),
    posMinor: z.number(),
    orders: z.number(),
  }),
  actionable: z.object({
    awaitingConfirmation: z.number(),
    readyToPick: z.number(),
    picking: z.number(),
    readyToDispatch: z.number(),
    pendingPayments: z.number(),
    returnsPending: z.number(),
    refundsAttention: z.number(),
    lowStock: z.number(),
    expiringSoon: z.number(),
    unassignedJobs: z.number(),
    openSessions: z.number(),
  }),
  recentOrders: z.array(z.unknown()),
  reports: z.object({
    salesByDay: z.array(z.unknown()),
    topProducts: z.array(z.unknown()),
    fulfilmentCounts: z.record(z.string(), z.number()),
    deliveryCounts: z.record(z.string(), z.number()),
    returnsSummary: z.object({
      total: z.number(),
      pending: z.number(),
      resolved: z.number(),
      refundedMinor: z.number(),
    }),
    cashSummary: z.object({
      openSessions: z.number(),
      expectedMinor: z.number(),
      lastClosedDiffMinor: z.number(),
    }),
    stockValue: z.object({
      costBasisMinor: z.number(),
      sellableUnits: z.number(),
      zeroVariants: z.number(),
      lowVariants: z.number(),
    }),
    paymentsReconciliation: z.object({
      settled: z.number(),
      unsettled: z.number(),
      exceptions: z.number(),
    }),
  }),
});

/**
 * Request validation registry: mock operation → zod schema.
 * The HTTP adapter looks schemas up here before sending; the contracts-check
 * script validates the mapping stays complete.
 */

function withoutTransportReplay(schema: z.ZodTypeAny): z.ZodTypeAny {
  return z.preprocess((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    const { idempotencyKey: _transportReplay, ...body } = value as Record<string, unknown>;
    return body;
  }, schema);
}

export const requestSchemas: Record<string, z.ZodTypeAny> = {
  "admin.branch-merchant.save": branchMerchantDraftSchema,
  "admin.branch-market.create": branchMarketDraftCreateSchema,
  "admin.branch-market.update": branchMarketDraftUpdateSchema,
  "orders.track-public": trackPublicRequestSchema,
  "auth.login": loginRequestSchema,
  "auth.signup": registerRequestSchema,
  "checkout.quote": checkoutQuoteRequestSchema,
  "checkout.complete": checkoutCompleteRequestSchema,
  "pickup.appointment.book": withoutTransportReplay(bookPickupAppointmentRequestSchema),
  "pickup.appointment.cancel": withoutTransportReplay(cancelPickupAppointmentRequestSchema),
  "admin.logistics.pickup-policy.save": withoutTransportReplay(pickupAppointmentPolicyInputSchema),
  "admin.logistics.pickup-closures.save": withoutTransportReplay(pickupCentreClosureInputSchema),
  "admin.logistics.pickup-attendance.record": pickupAttendanceCommandSchema,
  "account.return-claim.create": withoutTransportReplay(customerReturnClaimRequestSchema),
  "account.return-claim.cancel": withoutTransportReplay(customerReturnClaimCancelSchema),
  "admin.return-claim.decision": withoutTransportReplay(customerReturnClaimDecisionSchema),
  "admin.physical-return.receive": withoutTransportReplay(physicalReturnReceiveSchema),
  "admin.physical-return.inspect": withoutTransportReplay(physicalReturnInspectSchema),
  "admin.physical-return.quarantine": withoutTransportReplay(physicalReturnQuarantineRequestSchema),
  "admin.physical-return.resale-propose": withoutTransportReplay(physicalReturnResaleProposeSchema),
  "admin.physical-return.resale-decision": withoutTransportReplay(physicalReturnResaleDecisionSchema),
  "payments.initiate": paymentInitiationRequestSchema,
  "checkout.payment-outcome": paymentOutcomeRequestSchema,
  "account.cancel": accountCancelRequestSchema,
  "account.profile.update": accountProfileUpdateRequestSchema,
  "account.create-return": createReturnRequestSchema,
  "admin.pos.complete": posCompleteRequestSchema,
  "admin.pos.hold": posHoldRequestSchema,
  "admin.sessions.open": sessionOpenRequestSchema,
  "admin.sessions.movement": sessionMovementRequestSchema,
  "admin.sessions.close": sessionCloseRequestSchema,
  "admin.inventory.receive": receiveRequestSchema,
  "admin.inventory.adjustments.create": adjustmentCreateRequestSchema,
  "inventory.verified.adjustments.create": requestAdjustmentSchema,
  "inventory.verified.adjustments.decide": decideAdjustmentSchema,
  "admin.inventory.stocktakes.count": stocktakeCountRequestSchema,
  "admin.dispatch.assign": legacyDispatchAssignRequestSchema,
  "admin.refund.action": legacyRefundActionRequestSchema,
  "rider.action": riderActionRequestSchema,
  "admin.logistics.node.create": withoutTransportReplay(createLogisticsNodeRequestSchema),
  "admin.logistics.node.update": withoutTransportReplay(updateLogisticsNodeRequestSchema),
  "admin.logistics.lane.create": withoutTransportReplay(createLogisticsLaneRequestSchema),
  "admin.logistics.lane.update": withoutTransportReplay(updateLogisticsLaneRequestSchema),
  "admin.logistics.workflow.create": withoutTransportReplay(createDeliveryWorkflowRequestSchema),
  "admin.logistics.workflow.draft": withoutTransportReplay(z.strictObject({})),
  "admin.logistics.workflow.save": withoutTransportReplay(saveDeliveryWorkflowDraftRequestSchema),
  "admin.logistics.workflow.publish": withoutTransportReplay(publishDeliveryWorkflowRequestSchema),
  "admin.logistics.route-rule.create": withoutTransportReplay(createDeliveryRouteRuleRequestSchema),
  "admin.logistics.route-rule.update": withoutTransportReplay(updateDeliveryRouteRuleRequestSchema),
  "admin.logistics.route-rule.activate": withoutTransportReplay(activateDeliveryRouteRuleRequestSchema),
  "admin.logistics.route-rule.simulate": routeSimulationRequestSchema,
  "admin.logistics.shipment.collect": withoutTransportReplay(pickupCollectRequestSchema),
  "admin.product.create": createProductDraftRequestSchema,
  "admin.product-media.generate": createGenerationRequestSchema,
  "admin.product-media.featured": setFeaturedMediaRequestSchema,
  "admin.product-media.reorder": reorderGalleryRequestSchema,
  "admin.product-media.brand-mode": setProductBrandModeRequestSchema,
  "admin.content.homepage.update": cmsHomepageDraftSchema,
  "admin.content.homepage.publish": z.strictObject({}),
  "admin.content.page.update": cmsContentPageDraftRequestSchema,
  "admin.content.page.publish": z.strictObject({}),
};

/** Validate a request body against its declared schema, if any. */
export function validateRequest(
  op: string,
  body: unknown,
):
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; issues: string[] } {
  const schema = requestSchemas[op];
  if (!schema)
    return { ok: true, value: (body ?? {}) as Record<string, unknown> };
  const result = schema.safeParse(body);
  if (result.success)
    return { ok: true, value: result.data as Record<string, unknown> };
  return {
    ok: false,
    issues: result.error.issues.map(
      (i) => `${i.path.join(".") || "(root)"}: ${i.message}`,
    ),
  };
}
