import { orderFulfilmentRequest } from "./order-fulfilment-action";
import { fulfilmentActionResponseSchema, fulfilmentQueueResponseSchema, fulfilmentDetailResponseSchema, fulfilmentPickRequestSchema, type ProductionFulfilmentStatus } from "../../packages/contracts/src/fulfilment";
import { isDemoStaffSessionActive } from "@/features/staff/staff-demo-session";
/**
 * Typed client adapter — the browser-side half of the service boundary.
 *
 * Client components call `apiOps` / `api` only. Internals route through the
 * resolved browser adapter (src/services/adapters/browser.ts):
 *
 *   NEXT_PUBLIC_API_BASE_URL set  → production HTTP adapter (REST API)
 *   unset (development)           → this app's /api/mock/v1 mock route
 *
 * The operation surface (names, request bodies, response types) is the
 * CONTRACT shared with the future NestJS backend and native apps —
 * see src/services/contracts/ and docs/API_CONTRACTS.md. Pages never import
 * the mock store.
 */

import { clearBrowserCsrfToken, resolveClientAdapter, setBrowserCsrfToken } from "./adapters/browser";
import { withFreshGuestCheckoutRetry } from "./checkout-guest-csrf";
import { normalizePaymentLedgerResponse, normalizePaymentLedgerPage, type PaymentLedgerFilters } from "./payment-ledger";
import { ApiError, type QueryValue, type ServiceRequest } from "./adapters/types";
import type {
  AccountCancelResponse,
  AccountOrderRow,
  AccountProfileResponse,
  AccountProfileUpdateRequest,
  AccountReturnRow,
  AccountSummaryResponse,
  NotificationListResponse,
  NotificationReadResponse,
  NotificationReadAllResponse,
  AdminCategoryRow,
  AdminOrderDetail,
  AdminOrderRow,
  AdminProductDetail,
  AdminProductRow,
  AdminProductMediaView,
  CreateGenerationRequest,
  CreateProductDraftRequest,
  ImageGenerationJobView,
  ProductMediaView,
  ProductBrandMode,
  AdminReturnRow,
  AdminRiderRow,
  AssistantResponse,
  BudgetBasketResponse,
  BusinessQuestionResponse,
  ByVariantsResponse,
  CompleteOrderRequest,
  OrderEmailUpdatesStatus, OrderEmailUpdatesAction, OrderEmailUpdatesResult,
  CheckoutPickupOptionsResponse,
  PickupAppointmentOptions, PickupAppointmentMutationResponse,
  PickupAppointmentPolicyInput, PickupAppointmentPolicyView,
  PickupCentreClosureInput, PickupCentreClosureView,
  CustomerReturnClaimRequest,CustomerReturnClaimDecision,CustomerReturnClaimView,
  CustomerReturnClaimsList,CustomerReturnClaimEligibility,
  PhysicalReturnReceive, PhysicalReturnInspect,
  PhysicalReturnView, PhysicalReturnList,
  PhysicalReturnQuarantineRequest,PhysicalReturnCustodyView,
  PhysicalReturnResalePropose,PhysicalReturnResaleDecision,PhysicalReturnResaleReviewView,
  CompleteOrderResponse,
  DashboardView,
  DoneResponse,
  DispatchQueueResponse,
  DispatchJobActionResponse,
  DispatchAssignResponse,
  ExpiryResponse,
  FulfilmentQueues,
  FulfilmentOrderCard,
  AiGenerateResponse,
  AiReviewResponse,
  PaymentInitiationResult,
  PaymentOutcomeResponse,
  PosCompleteRequest,
  PosCompleteResponse,
  PosDraftRow,
  PosHoldRequest,
  PosHoldResponse,
  PosReleaseDraftResponse,
  PosResumeResponse,
  PosSearchRow,
  ProductPageData,
  ProviderRow,
  PurchaseCreateResponse,
  PurchaseRow,
  PurchaseSendResponse,
  QuoteResponse,
  ReceiptLookupResponse,
  LegacyRefundActionResponse,
  RefundRow,
  ReturnActionResponse,
  ReturnDetailView,
  ReturnLineRow,
  RiderHistoryRow,
  RiderJobView,
  RiderJobsResponse,
  RiderLoginRow,
  RiderToggleResponse,
  SessionCloseResponse,
  SessionMovementResponse,
  SessionOpenResponse,
  CmsContentPageAdminView,
  CmsContentPageSlug,
  CmsHomepageAdminView,
  CmsOverviewView,
  SettingsView,
  ShopPageData,
  SlotView,
  StocktakeOpenResponse,
  SuggestionRow,
  SupplierRow,
  TeamRow,
  ZoneView,
  ShipmentListItem, ShipmentDetailView, PickupCollectRequest, PickupCollectResponse,
  PickupAttendanceCommand, PickupAttendanceRecord, PickupAttendanceContext,
  LogisticsNodeView,
  LogisticsLaneView,
  DeliveryWorkflowView,
  DeliveryWorkflowVersionView,
  DeliveryRouteRuleView,
  RouteSimulationRequest,
  RouteSimulationResponse,
  CreateLogisticsNodeRequest,
  UpdateLogisticsNodeRequest,
  CreateLogisticsLaneRequest,
  UpdateLogisticsLaneRequest,
  CreateDeliveryWorkflowRequest,
  SaveDeliveryWorkflowDraftRequest,
  PublishDeliveryWorkflowRequest,
  CreateDeliveryRouteRuleRequest,
  UpdateDeliveryRouteRuleRequest,
  ActivateDeliveryRouteRuleRequest,
  CashierWorkspace,
  StockAdjustmentLotOptions, StockAdjustmentHistory,
  StockAdjustmentOutcome, RequestAdjustment, DecideAdjustment,
  StaffList, StaffRow, InviteCashierRequest,
  ManageCashierRequest, AcceptCashierInvitationRequest, IssuedCashierInvitation,
  SessionLookupResponse,
  WebSessionResponse,
} from "./contracts";

export { ApiError } from "./adapters/types";
export type { QueryValue };

/* ------------------------------------------------------------------ */
/* Core transport helper                                               */
/* ------------------------------------------------------------------ */

export interface ApiCallOptions {
  query?: Record<string, QueryValue>;
  body?: Record<string, unknown>;
  formData?: FormData;
  /** Retry-safety: forwarded as the Idempotency-Key header. */
  idempotencyKey?: string;
  /** Skip zod request validation (contract tests only). */
  skipValidation?: boolean;
}

/** Execute one operation through the resolved browser adapter. */
export async function api<T = unknown>(op: string, options?: ApiCallOptions): Promise<T> {
  const req: ServiceRequest = {
    op,
    query: options?.query,
    body: options?.body,
    formData: options?.formData,
    idempotencyKey: options?.idempotencyKey,
    skipValidation: options?.skipValidation,
  };
  return resolveClientAdapter().request<T>(req);
}

/* ------------------------------------------------------------------ */
/* Shared view re-exports (contract types)                             */
/* ------------------------------------------------------------------ */

export type {
  CatalogProduct,
  CatalogVariant,
  CategoryRow,
  CategoryView,
  ReportBundleView,
  ZoneView,
  SlotView,
  PublicOrder,
  SessionRow,
  ExpiryLotRow,
  SettingsView,
  RiderJobView,
} from "./contracts";
import type { CategoryRow, PublicOrder, SessionRow } from "./contracts";

/* ------------------------------------------------------------------ */
/* Typed operation surface — THE contract used by every client screen  */
/* ------------------------------------------------------------------ */

export const apiOps = {
  transferOptions: async (q="") => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "Real staff session required.");
    const {transferOptionsSchema}=await import("../../packages/contracts/src/internal-transfers");
    const parsed=transferOptionsSchema.safeParse(await api("inventory.verified.transfers.options",{query:{q}}));
    if(!parsed.success)throw new ApiError("BAD_RESPONSE","Transfer options could not be verified.");
    return parsed.data;
  },
  createInternalTransfer: async (raw:unknown,key:string) => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "Real staff session required.");
    const {createTransferSchema,internalTransferListSchema}=await import("../../packages/contracts/src/internal-transfers");
    const body=createTransferSchema.parse(raw);
    const response=await api("inventory.verified.transfers.create",{body,idempotencyKey:key});
    const parsed=internalTransferListSchema.safeParse({items:[response],capped:false});
    if(!parsed.success)throw new ApiError("BAD_RESPONSE","Request outcome could not be verified. Refresh before retrying.");
    return parsed.data.items[0];
  },
  actOnInternalTransfer: async (id:string,action:import("../../packages/contracts/src/internal-transfers").TransferAction,raw:unknown) => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "Real staff session required.");
    const {transferActionSchemas,internalTransferListSchema}=await import("../../packages/contracts/src/internal-transfers");
    const body=transferActionSchemas[action].parse(raw);
    const op=action==="authorize"||action==="reject"?"decision":action;
    const response=await api("inventory.verified.transfers."+op,{query:{id},body});
    const parsed=internalTransferListSchema.safeParse({items:[response],capped:false});
    if(!parsed.success)throw new ApiError("BAD_RESPONSE","Action outcome could not be verified. Refresh before retrying.");
    return parsed.data.items[0];
  },
  transferDiscrepancies:async(id:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferDiscrepancyRegisterSchema}=await import("../../packages/contracts/src/internal-transfers");
    const p=transferDiscrepancyRegisterSchema.safeParse(await api("inventory.verified.transfers.discrepancies",{query:{id}}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Discrepancy evidence could not be verified.");
    return p.data;
  },
  transferDiscrepancyCommand:async(id:string,raw:unknown,key:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferDiscrepancyCommandSchema,transferDiscrepancyRegisterSchema}=await import("../../packages/contracts/src/internal-transfers");
    const body=transferDiscrepancyCommandSchema.parse(raw);
    const p=transferDiscrepancyRegisterSchema.safeParse(await api("inventory.verified.transfers.discrepancy-command",{query:{id},body,idempotencyKey:key}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Discrepancy outcome unknown; refresh or retry the same request.");
    return p.data;
  },
  transferCustody:async(id:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferCustodyWorkspaceSchema}=await import("../../packages/contracts/src/transfer-custody");
    const p=transferCustodyWorkspaceSchema.safeParse(await api("inventory.verified.transfers.custody",{query:{id}}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Custody evidence could not be verified.");return p.data;
  },
  transferCustodyCommand:async(id:string,raw:unknown,key:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferCustodyCommandSchema,transferCustodyWorkspaceSchema}=await import("../../packages/contracts/src/transfer-custody");
    const body=transferCustodyCommandSchema.parse(raw);
    const p=transferCustodyWorkspaceSchema.safeParse(await api("inventory.verified.transfers.custody-command",{query:{id},body,idempotencyKey:key}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Custody outcome unknown; refresh or retry unchanged request.");return p.data;
  },
  transferJournalReport:async(raw:unknown)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferJournalReportSchema,transferJournalReportQuerySchema}=await import("../../packages/contracts/src/transfer-journal-report");
    const query=transferJournalReportQuerySchema.parse(raw);
    const p=transferJournalReportSchema.safeParse(await api("inventory.verified.transfers.accounting-report",{query}));
    if(!p.success||p.data.scope.from!==query.from||p.data.scope.to!==query.to||p.data.scope.sourceId!==query.sourceId||p.data.scope.destinationId!==query.destinationId)throw new ApiError("BAD_RESPONSE","Journal report scope could not be verified.");
    return p.data;
  },
  deliveryScheduleZones:async()=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const raw=await api<unknown>("checkout.zones");
    if(!Array.isArray(raw)||raw.length>1000||raw.some(z=>!z||typeof z.id!=="string"||typeof z.name!=="string"||!["required","optional","none"].includes(z.slotPolicy)))throw new ApiError("BAD_RESPONSE","Delivery zones could not be verified.");
    return (raw as {id:string;name:string;slotPolicy:string}[]).filter(z=>z.slotPolicy!=="none").map(z=>({id:z.id,name:z.name}));
  },
  deliverySchedule:async(zoneId:string,page:number)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {deliverySlotScheduleWorkspaceSchema}=await import("../../packages/contracts/src/delivery-slot-schedule");
    const p=deliverySlotScheduleWorkspaceSchema.safeParse(await api("admin.delivery.schedule",{query:{zoneId,page}}));
    if(!p.success||p.data.zoneId!==zoneId||p.data.page!==page||p.data.rows.some(r=>r.zoneId!==zoneId||r.startsAt>=r.endsAt||r.activeBookings>r.capacity))throw new ApiError("BAD_RESPONSE","Delivery schedule evidence could not be verified.");
    return p.data;
  },
  deliveryScheduleCommand:async(raw:unknown,key:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {deliverySlotScheduleCommandSchema,deliverySlotScheduleOutcomeSchema}=await import("../../packages/contracts/src/delivery-slot-schedule");
    const body=deliverySlotScheduleCommandSchema.parse(raw);
    const p=deliverySlotScheduleOutcomeSchema.safeParse(await api("admin.delivery.schedule.command",{query:{zoneId:body.zoneId},body,idempotencyKey:key}));
    if(!p.success||p.data.zoneId!==body.zoneId||p.data.action!==body.action||p.data.active!==(body.action==="schedule")||p.data.capacity!==(body.action==="schedule"?body.capacity:body.expectedCapacity)||(body.action==="retire"&&p.data.slotId!==body.slotId))throw new ApiError("BAD_RESPONSE","Schedule outcome unknown; retry unchanged request.");
    return p.data;
  },
  transferCustodyJournal:async(id:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferCustodyJournalWorkspaceSchema}=await import("../../packages/contracts/src/transfer-custody-journal");
    const p=transferCustodyJournalWorkspaceSchema.safeParse(await api("inventory.verified.transfers.custody-journal",{query:{id}}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Custody journal evidence could not be verified.");return p.data;
  },
  transferCustodyJournalCommand:async(id:string,raw:unknown,key:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferCustodyJournalWorkspaceSchema,transferCustodyJournalCommandSchema}=await import("../../packages/contracts/src/transfer-custody-journal");
    const body=transferCustodyJournalCommandSchema.parse(raw);
    const p=transferCustodyJournalWorkspaceSchema.safeParse(await api("inventory.verified.transfers.custody-journal-command",{query:{id},body,idempotencyKey:key}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Custody journal outcome unknown; retry unchanged request.");return p.data;
  },
  transferEventJournal:async(id:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferEventWorkspaceSchema}=await import("../../packages/contracts/src/transfer-event-journal");
    const p=transferEventWorkspaceSchema.safeParse(await api("inventory.verified.transfers.event-journal",{query:{id}}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Event journal evidence could not be verified.");return p.data;
  },
  transferEventJournalCommand:async(id:string,raw:unknown,key:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferEventWorkspaceSchema,transferEventCommandSchema}=await import("../../packages/contracts/src/transfer-event-journal");
    const body=transferEventCommandSchema.parse(raw);
    const p=transferEventWorkspaceSchema.safeParse(await api("inventory.verified.transfers.event-journal-command",{query:{id},body,idempotencyKey:key}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Event journal outcome unknown; retry unchanged request.");return p.data;
  },
  transferJournal:async(id:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferJournalWorkspaceSchema}=await import("../../packages/contracts/src/transfer-journal");
    const p=transferJournalWorkspaceSchema.safeParse(await api("inventory.verified.transfers.journal",{query:{id}}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Journal evidence could not be verified.");
    return p.data;
  },
  transferJournalCommand:async(id:string,raw:unknown,key:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real staff session required.");
    const {transferJournalCommandSchema,transferJournalWorkspaceSchema}=await import("../../packages/contracts/src/transfer-journal");
    const body=transferJournalCommandSchema.parse(raw);
    const p=transferJournalWorkspaceSchema.safeParse(await api("inventory.verified.transfers.journal-command",{query:{id},body,idempotencyKey:key}));
    if(!p.success||p.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Journal outcome unknown; refresh or retry unchanged request.");
    return p.data;
  },
  closeInternalTransfer:async(id:string,raw:unknown,key:string)=>{
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN","Real staff session required.");
    const {closeInternalTransferSchema,internalTransferListSchema}=await import("../../packages/contracts/src/internal-transfers");
    const body=closeInternalTransferSchema.parse(raw);
    const result=internalTransferListSchema.safeParse({items:[await api("inventory.verified.transfers.close",{query:{id},body,idempotencyKey:key})],capped:false});
    if(!result.success||result.data.items[0]?.id!==id||!result.data.items[0].closure)throw new ApiError("BAD_RESPONSE","Closure evidence could not be verified. Refresh before retrying.");
    return result.data.items[0];
  },
  receiveInternalTransfer:async(id:string,raw:unknown,key:string)=>{
    const {receiveInternalTransferSchema,internalTransferReceiptSchema}=await import("../../packages/contracts/src/internal-transfers");
    const input=receiveInternalTransferSchema.parse(raw);
    const result=internalTransferReceiptSchema.safeParse(await api("inventory.verified.transfers.receive",{query:{id},body:input,idempotencyKey:key}));
    if(!result.success||result.data.transferId!==id)throw new ApiError("BAD_RESPONSE","Transfer receipt evidence could not be verified.");
    return result.data;
  },
  internalTransfers: async () => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive())
      throw new ApiError("FORBIDDEN", "A real staff session and transfer API are required.");
    const {internalTransferListSchema} = await import("../../packages/contracts/src/internal-transfers");
    const response = internalTransferListSchema.safeParse(await api("inventory.verified.transfers"));
    if (!response.success) throw new ApiError("BAD_RESPONSE", "Transfer evidence could not be verified.");
    return response.data;
  },
  /* checkout payment readiness: a display hint, never paid-state proof */
  checkoutPaymentAvailability: () => api<{electronicAvailable:boolean;mode:"production"|"demo"}>("checkout.payment-availability"),

  /* catalogue */
  catalogCategories: () => api<CategoryRow[]>("catalog.categories"),
  products: (p: { query?: string; category?: string; sort?: string; page?: number; perPage?: number }) =>
    api<ShopPageData>("catalog.list", { query: p as Record<string, QueryValue> }),
  product: (slug: string) => api<ProductPageData>("catalog.product", { query: { slug } }),
  byVariants: (variantIds: string[]) => api<ByVariantsResponse>("catalog.by-variants", { body: { variantIds } }),

  /* checkout */
  quote: (lines: { variantId: string; quantity: string }[], zoneId?: string,
    pickup?: { destinationKind: "pickup_point"; finalPickupNodeId: string }) =>
    api<QuoteResponse>("checkout.quote", { body: { lines, zoneId, ...(pickup ?? {}) } }),
  complete: (body: CompleteOrderRequest, options?: { allowGuestBootstrapRetry?: boolean }) =>
    withFreshGuestCheckoutRetry(() =>
      api<CompleteOrderResponse>("checkout.complete", {
        body: body as unknown as Record<string, unknown>,
      }),
      undefined,
      options?.allowGuestBootstrapRetry === true,
    ),
  paymentInitiate: (orderId: string, payerPhone: string | undefined, idempotencyKey: string) =>
    api<PaymentInitiationResult>("payments.initiate", {
      query: { orderId },
      body: payerPhone ? { payerPhone } : {},
      idempotencyKey,
    }),
  paymentOutcome: (orderId: string, outcome: "succeeded" | "failed" | "pending") => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) throw new ApiError("FORBIDDEN", "Simulated payment outcomes are available only in the fictional demo.");
    return api<PaymentOutcomeResponse>("checkout.payment-outcome", { body: { orderId, outcome } });
  },
  refreshHostedPayment: (orderId: string) => api<PublicOrder>("checkout.payment-refresh", { query: { orderId }, body: {} }),
  orderSmsUpdatesStatus: (orderId: string) => api<{state:"requested"|"revoked"|"not_requested"}>("checkout.sms-updates.status", { query: { orderId } }),
  revokeOrderSmsUpdates: (orderId: string) => api<{revoked:true}>("checkout.sms-updates.revoke", { query: { orderId }, body: {action:"revoke"} }),
  orderEmailUpdatesStatus: (orderId: string) => api<OrderEmailUpdatesStatus>("checkout.email-updates.status", { query: { orderId } }),
  orderEmailUpdatesAction: (orderId: string, body: OrderEmailUpdatesAction) => api<OrderEmailUpdatesResult>("checkout.email-updates.action", { query: { orderId }, body }),
  orderStatus: (orderId: string) => api<PublicOrder>("checkout.status", { query: { orderId } }),
  trackPublic: (reference: string) => api<{reference:string;paymentStatus:string;fulfilmentStatus:string;deliveryStatus:string;fulfilment:string;createdAt:string}>("orders.track-public", { body: { reference } }),
  requestOrderOtp: (reference: string) => api<{challengeId:string;expiresAt:string}>("orders.track-otp.request", { body: { reference } }),
  verifyOrderOtp: (reference: string, challengeId: string, code: string) => api<PublicOrder>("orders.track-otp.verify", { body: { reference, challengeId, code } }),
  track: (reference: string, code: string) => api<PublicOrder>("orders.track", { body: { reference, code } }),
  zones: () => api<ZoneView[]>("checkout.zones"),
  slots: (zoneId: string) => api<SlotView[]>("checkout.slots", { query: { zoneId } }),
  pickupPoints: (zoneId: string, locality?: string) => api<CheckoutPickupOptionsResponse>("checkout.pickup-points", { query: { zoneId, locality } }),
  pickupAppointments: (orderId: string) => api<PickupAppointmentOptions>("pickup.appointments", { query: { orderId } }),
  pickupAppointmentBook: (orderId: string, startsAt: string, idempotencyKey: string) =>
    api<PickupAppointmentMutationResponse>("pickup.appointment.book", { query: { orderId }, body: { startsAt }, idempotencyKey }),
  pickupAppointmentCancel: (orderId: string, idempotencyKey: string) =>
    api<PickupAppointmentMutationResponse>("pickup.appointment.cancel", { query: { orderId }, body: {}, idempotencyKey }),

  /* R3a authoritative customer requests; no inventory/financial claim */
  customerReturnClaims: (query:{page?:number;perPage?:number}={}) =>
    api<CustomerReturnClaimsList>("account.return-claims",{query}),
  customerReturnClaim: (claimId:string) =>
    api<CustomerReturnClaimView>("account.return-claim",{query:{claimId}}),
  customerReturnClaimEligibility: (orderId:string) =>
    api<CustomerReturnClaimEligibility>("account.return-claim.eligibility",{query:{orderId}}),
  customerReturnClaimCreate: (body:CustomerReturnClaimRequest,idempotencyKey:string) =>
    api<CustomerReturnClaimView>("account.return-claim.create",{
      body:body as unknown as Record<string,unknown>,idempotencyKey,
    }),
  customerReturnClaimCancel: (claimId:string,idempotencyKey:string) =>
    api<CustomerReturnClaimView>("account.return-claim.cancel",{
      query:{claimId},body:{},idempotencyKey,
    }),
  adminReturnClaims: (query:{page?:number;perPage?:number}={}) =>
    api<CustomerReturnClaimsList>("admin.return-claims",{query}),
  adminReturnClaimDecision: (claimId:string,body:CustomerReturnClaimDecision,idempotencyKey:string) =>
    api<CustomerReturnClaimView>("admin.return-claim.decision",{
      query:{claimId},body:body as unknown as Record<string,unknown>,idempotencyKey,
    }),

  /* Physical return evidence is real-admin only, strictly validated, and bound to the requested resource. */
  physicalReturns: async (query: {orderId?:string;page?:number;perPage?:number} = {}):Promise<PhysicalReturnList> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const {physicalReturnQuerySchema,physicalReturnListSchema}=await import("../../packages/contracts/src/physical-returns");
    const scope=physicalReturnQuerySchema.parse(query);
    const p=physicalReturnListSchema.safeParse(await api("admin.physical-returns",{query:scope}));
    if(!p.success||p.data.page!==scope.page||p.data.perPage!==scope.perPage||
       p.data.items.length>scope.perPage||p.data.total<p.data.items.length||
       (scope.orderId&&p.data.items.some(r=>r.orderId!==scope.orderId)))
      throw new ApiError("BAD_RESPONSE","Physical return ledger could not be verified.");
    return p.data;
  },
  physicalReturnReceive: async (raw:PhysicalReturnReceive,idempotencyKey:string):Promise<PhysicalReturnView> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const {physicalReturnReceiveSchema,physicalReturnViewSchema}=await import("../../packages/contracts/src/physical-returns");
    const body=physicalReturnReceiveSchema.parse(raw);
    const p=physicalReturnViewSchema.safeParse(await api("admin.physical-return.receive",{body,idempotencyKey}));
    const qty=(v:string)=>v.includes(".")?v.replace(/0+$/,"").replace(/\.$/,""):v;
    if(!p.success||p.data.orderId!==body.orderId||p.data.status!=="received"||
       (p.data.customerClaimId??null)!==(body.customerClaimId??null)||
       p.data.reason!==body.reason||p.data.evidenceNote!==body.evidenceNote||
       p.data.lines.length!==body.lines.length||body.lines.some(l=>!p.data.lines.some(r=>
         r.orderLineId===l.orderLineId&&qty(r.quantity)===qty(l.quantity)&&r.condition===l.condition&&r.disposition==="awaiting_inspection")))
      throw new ApiError("BAD_RESPONSE","Receipt outcome could not be verified. Retry the unchanged request.");
    return p.data;
  },
  physicalReturnQuarantine: async (itemId:string,raw:PhysicalReturnQuarantineRequest,idempotencyKey:string):Promise<PhysicalReturnCustodyView> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const {physicalReturnQuarantineRequestSchema,physicalReturnCustodyViewSchema}=await import("../../packages/contracts/src/physical-returns");
    const body=physicalReturnQuarantineRequestSchema.parse(raw);
    const p=physicalReturnCustodyViewSchema.safeParse(await api("admin.physical-return.quarantine",{query:{itemId},body,idempotencyKey}));
    if(!p.success||p.data.itemId!==itemId||p.data.custodyNote!==body.custodyNote)
      throw new ApiError("BAD_RESPONSE","Quarantine outcome could not be verified. Retry unchanged request.");
    return p.data;
  },
  physicalReturnResalePropose: async (itemId:string,raw:PhysicalReturnResalePropose,idempotencyKey:string):Promise<PhysicalReturnResaleReviewView> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const {physicalReturnResaleProposeSchema,physicalReturnResaleReviewViewSchema}=await import("../../packages/contracts/src/physical-returns");
    const body=physicalReturnResaleProposeSchema.parse(raw);
    const p=physicalReturnResaleReviewViewSchema.safeParse(await api("admin.physical-return.resale-propose",{query:{itemId},body,idempotencyKey}));
    if(!p.success||p.data.itemId!==itemId||p.data.status!=="pending"||p.data.evidenceNote!==body.evidenceNote||
       p.data.decidedBy!==null||p.data.saleableLotId!==null||p.data.transferReceiptId!==null)
      throw new ApiError("BAD_RESPONSE","Resale proposal outcome could not be verified. Retry unchanged request.");
    return p.data;
  },
  physicalReturnResaleDecision: async (itemId:string,raw:PhysicalReturnResaleDecision,idempotencyKey:string):Promise<PhysicalReturnResaleReviewView> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const {physicalReturnResaleDecisionSchema,physicalReturnResaleReviewViewSchema}=await import("../../packages/contracts/src/physical-returns");
    const body=physicalReturnResaleDecisionSchema.parse(raw);
    const p=physicalReturnResaleReviewViewSchema.safeParse(await api("admin.physical-return.resale-decision",{query:{itemId},body,idempotencyKey}));
    const approved=body.decision==="approve";
    if(!p.success||p.data.itemId!==itemId||p.data.status!==(approved?"approved":"rejected")||
       p.data.decisionNote!==body.decisionNote||!p.data.decidedBy||!p.data.decidedAt||
       p.data.decidedBy===p.data.proposedBy||
       (approved?(!p.data.saleableLotId||!p.data.transferReceiptId):(p.data.saleableLotId!==null||p.data.transferReceiptId!==null)))
      throw new ApiError("BAD_RESPONSE","Resale decision outcome could not be verified. Retry unchanged request.");
    return p.data;
  },
  physicalReturnDetail: async (returnId:string):Promise<PhysicalReturnView> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const {physicalReturnViewSchema}=await import("../../packages/contracts/src/physical-returns");
    const p=physicalReturnViewSchema.safeParse(await api("admin.physical-return.detail",{query:{returnId}}));
    if(!p.success||p.data.id!==returnId)throw new ApiError("BAD_RESPONSE","Receipt evidence could not be verified.");
    return p.data;
  },
  physicalReturnInspect: async (returnId:string,raw:PhysicalReturnInspect,idempotencyKey:string):Promise<PhysicalReturnView> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const {physicalReturnInspectSchema,physicalReturnViewSchema}=await import("../../packages/contracts/src/physical-returns");
    const body=physicalReturnInspectSchema.parse(raw);
    const p=physicalReturnViewSchema.safeParse(await api("admin.physical-return.inspect",{query:{returnId},body,idempotencyKey}));
    if(!p.success||p.data.id!==returnId||p.data.status!=="inspected"||p.data.inspectionSummary!==body.summary||
       p.data.lines.length!==body.lines.length||body.lines.some(l=>!p.data.lines.some(r=>r.id===l.itemId&&
         r.disposition===l.disposition&&r.inspectionNote===l.note&&r.inspectedAt!==null)))
      throw new ApiError("BAD_RESPONSE","Inspection outcome could not be verified. Retry unchanged request.");
    return p.data;
  },

  // Only callable with an explicitly enabled, real email-recovery backend.
  passwordRecoveryRequest: (email: string) =>
    api<{ message: string }>("auth.passwordRecovery.request", { body: { email } }),
  passwordRecoveryComplete: (token: string, password: string) =>
    api<{ message: string }>("auth.passwordRecovery.complete", { body: { token, password } }),

  /* account */
  accountLogin: async (identifier: string, password: string) => {
    const identity = identifier.includes("@")
      ? { email: identifier.trim().toLowerCase() }
      : { phone: identifier.trim() };
    const session = await api<WebSessionResponse>("auth.login", { body: { ...identity, password, client: "web" } });
    setBrowserCsrfToken(session.csrfToken);
    return session;
  },
  accountSignup: async (name: string, phone: string, password: string, email?: string) => {
    const optionalEmail = email?.trim();
    const session = await api<WebSessionResponse>("auth.signup", {
      body: { name, phone, password, ...(optionalEmail ? { email: optionalEmail } : {}), client: "web" },
    });
    setBrowserCsrfToken(session.csrfToken);
    return session;
  },
  accountSession: async () => {
    const session = await api<SessionLookupResponse>("auth.me");
    if (session.csrfToken) setBrowserCsrfToken(session.csrfToken);
    return session;
  },
  accountSummary: (customerId?: string) => api<AccountSummaryResponse>("account.summary", { query: { customerId } }),
  accountProfile: () => api<AccountProfileResponse>("account.profile"),
  accountProfileUpdate: (body: AccountProfileUpdateRequest) =>
    api<AccountProfileResponse>("account.profile.update", { body: body as unknown as Record<string, unknown> }),
  accountPhoneOtpRequest: () => api<{ challengeId: string; expiresAt: string }>("account.phone-otp.request", { body: {} }),
  accountPhoneOtpVerify: (challengeId: string, code: string) =>
    api<{ verified: boolean }>("account.phone-otp.verify", { body: { challengeId, code } }),
  accountLogout: async () => {
    try { return await api<DoneResponse>("account.logout", { body: {} }); }
    finally { clearBrowserCsrfToken(); }
  },
  accountOrders: (customerId?: string) => api<AccountOrderRow[]>("account.orders", { query: { customerId } }),
  accountNotifications: (cursor?: string) => api<NotificationListResponse>("account.notifications", { query: { limit: 20, cursor } }),
  accountNotificationRead: (notificationId: string) => api<NotificationReadResponse>("account.notifications.read", { body: { notificationId } }),
  accountNotificationsReadAll: () => api<NotificationReadAllResponse>("account.notifications.read-all", { body: {} }),
  accountCancel: (orderId: string, reason: string) =>
    api<AccountCancelResponse>("account.cancel", { body: { orderId, reason } }),
  returnLines: (orderId: string) => api<ReturnLineRow[]>("account.return-lines", { body: { orderId } }),
  createReturn: (body: { orderId: string; lines: { orderLineId: string; quantity: string; reason: string }[]; evidenceNote?: string; customerId?: string }) =>
    api<{ returnId: string; reference: string; status: string }>("account.create-return", { body: body as unknown as Record<string, unknown> }),
  accountReturns: (customerId?: string) => api<AccountReturnRow[]>("account.returns", { query: { customerId } }),
  returnDetail: (returnId: string) => api<ReturnDetailView>("returns.detail", { query: { returnId } }),

  /* AI (customer) */
  assistant: (question: string) => api<AssistantResponse>("ai.assistant", { body: { question } }),
  budgetBasket: (budgetMinor: number) => api<BudgetBasketResponse>("ai.budget-basket", { body: { budgetMinor } }),

  /* staff */
  staffLogin: async (email: string, password: string) => {
    const session = await api<WebSessionResponse>("auth.login", { body: { email, password, client: "web" } });
    setBrowserCsrfToken(session.csrfToken);
    return session;
  },
  staffSession: async () => {
    const session = await api<SessionLookupResponse>("auth.me");
    if (session.csrfToken) setBrowserCsrfToken(session.csrfToken);
    return session;
  },
  staffLogout: async () => {
    try { return await api<DoneResponse>("account.logout", { body: {} }); }
    finally { clearBrowserCsrfToken(); }
  },
  dashboard: () => api<DashboardView>("admin.dashboard"),
  orders: (f: { channel?: string; status?: string; payment?: string; q?: string }) =>
    api<AdminOrderRow[]>("admin.orders", { query: f as Record<string, QueryValue> }),
  order: (orderId: string) => api<AdminOrderDetail>("admin.order", { query: { orderId } }),
  addVerifiedOrderNote: async (orderId:string,raw:unknown,key:string) => {
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","A real administrator session is required.");
    const {orderNoteRequestSchema,orderNoteOutcomeSchema,replayKeySchema}=await import("./contracts");
    const body=orderNoteRequestSchema.parse(raw);
    replayKeySchema.parse(key);
    const result=orderNoteOutcomeSchema.safeParse(await api("admin.verified.order.note",{query:{orderId},body,idempotencyKey:key}));
    if(!result.success||result.data.orderId!==orderId||result.data.internalOnly!==body.internalOnly)throw new ApiError("BAD_RESPONSE","Note outcome could not be verified. Retry the same note.");
    return result.data;
  },
  orderAction: async (body: Record<string, unknown>): Promise<PublicOrder> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive())
      return api<PublicOrder>("admin.order.action", { body });
    const request = orderFulfilmentRequest(body);
    if (!request) throw new ApiError("RULE_VIOLATION", "This action requires a dedicated verified workflow; no change was made.");
    const outcome = fulfilmentActionResponseSchema.safeParse(await api(request.op, request));
    if (!outcome.success || outcome.data.orderId !== request.query.orderId)
      throw new ApiError("BAD_RESPONSE", "Order action outcome could not be verified. Refresh before retrying.");
    return (await api<AdminOrderDetail>("admin.order", { query: request.query })).order;
  },
  fulfilment: () => api<FulfilmentQueues>("admin.fulfilment"),
  verifiedFulfilmentQueue: async (status:ProductionFulfilmentStatus,page=1) => {
    if(!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","A real staff session is required.");
    const result=fulfilmentQueueResponseSchema.safeParse(await api("admin.verified.fulfilment.queue",{query:{status,page,perPage:25}}));
    if(!result.success || result.data.page!==page || result.data.perPage!==25 || result.data.items.length>25 || result.data.items.some(row=>row.fulfilmentStatus!==status))throw new ApiError("BAD_RESPONSE","Fulfilment queue could not be verified.");
    return result.data;
  },
  verifiedFulfilmentDetail: async (orderId:string) => {
    if(!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","A real staff session is required.");
    const result=fulfilmentDetailResponseSchema.safeParse(await api("admin.verified.fulfilment.detail",{query:{orderId}}));
    if(!result.success || result.data.orderId!==orderId)throw new ApiError("BAD_RESPONSE","Fulfilment detail could not be verified.");
    return result.data;
  },
  verifiedFulfilmentAction: async (orderId:string,action:"confirm"|"start-picking"|"pack"|"handover"|"recover-reservation",recoveryKey?:string) => {
    if(!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","A real staff session is required.");
    const result=fulfilmentActionResponseSchema.safeParse(await api("admin.verified.fulfilment."+action,{query:{orderId},body:{},idempotencyKey:action==="recover-reservation"?(recoveryKey??"recover:"+crypto.randomUUID()):"fulfilment:"+action+":"+orderId}));
    if(!result.success || result.data.orderId!==orderId)throw new ApiError("BAD_RESPONSE","Action outcome could not be verified. Refresh before retrying.");
    return result.data;
  },
  verifiedFulfilmentPick: async (orderId:string,reservationId:string,raw:unknown,key:string) => {
    if(!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","A real staff session is required.");
    const body=fulfilmentPickRequestSchema.parse(raw);
    const result=fulfilmentActionResponseSchema.safeParse(await api("admin.verified.fulfilment.pick",{query:{orderId,reservationId},body,idempotencyKey:key}));
    if(!result.success || result.data.orderId!==orderId)throw new ApiError("BAD_RESPONSE","Pick outcome could not be verified. Refresh before retrying.");
    return result.data;
  },

  /* Real cashier — read-only, server-scoped UAT workspace. */
  cashierWorkspace: () => api<CashierWorkspace>("cashier.workspace"),
  // Real, server-verified onboarding only; never a demo/mock staff writer.
  staffRealList: () => api<StaffList>("staff.admin.list"),
  staffInvite: (body: InviteCashierRequest) =>
    api<IssuedCashierInvitation>("staff.admin.invite", { body: body as Record<string, unknown> }),
  staffManageCashier: (staffId: string, body: ManageCashierRequest) =>
    api<StaffRow>("staff.admin.action", { query: { staffId }, body: body as Record<string, unknown> }),
  staffAcceptInvitation: (body: AcceptCashierInvitationRequest) =>
    api<{ activated: true }>("staff.invitation.accept", { body: body as Record<string, unknown> }),

  /* Server-verified inventory adjustment authority: never demo role or actor ID. */
  verifiedAdjustmentLots: (query: {locationId?:string;q?:string}={}) =>
    api<StockAdjustmentLotOptions>("inventory.verified.adjustments.lots",{query}),
  verifiedAdjustmentHistory: (locationId?:string) =>
    api<StockAdjustmentHistory>("inventory.verified.adjustments.history",{query:{locationId}}),
  verifiedAdjustmentCreate: (body:RequestAdjustment,idempotencyKey:string) =>
    api<StockAdjustmentOutcome>("inventory.verified.adjustments.create",{
      body:body as Record<string,unknown>,idempotencyKey,
    }),
  verifiedAdjustmentDecide: (body:DecideAdjustment) =>
    api<StockAdjustmentOutcome>("inventory.verified.adjustments.decide",{
      body:body as Record<string,unknown>,
    }),

  /* POS */
  posSearch: (q: string) => api<PosSearchRow[]>("admin.pos.search", { query: { q } }),
  posComplete: (body: PosCompleteRequest) =>
    api<PosCompleteResponse>("admin.pos.complete", { body: body as unknown as Record<string, unknown> }),
  posHold: (body: PosHoldRequest) =>
    api<PosHoldResponse>("admin.pos.hold", { body: body as unknown as Record<string, unknown> }),
  posDrafts: (sessionId: string) => api<PosDraftRow[]>("admin.pos.drafts", { query: { sessionId } }),
  posResume: (draftId: string) => api<PosResumeResponse>("admin.pos.resume", { body: { draftId } }),
  posReleaseDraft: (draftId: string) => api<PosReleaseDraftResponse>("admin.pos.release-draft", { body: { draftId } }),
  posReceiptLookup: (receiptNo: string) => api<ReceiptLookupResponse>("admin.pos.receipt-lookup", { query: { receiptNo } }),

  /* sessions */
  sessions: () => api<SessionRow[]>("admin.sessions"),
  sessionOpen: (cashierId: string, openingFloatMinor: number) =>
    api<SessionOpenResponse>("admin.sessions.open", { body: { cashierId, openingFloatMinor } }),
  sessionMovement: (sessionId: string, kind: "cash_in" | "cash_out" | "drop", amountMinor: number, note: string, actor?: string) =>
    api<SessionMovementResponse>("admin.sessions.movement", { body: { sessionId, kind, amountMinor, note, actor } }),
  sessionClose: (sessionId: string, countedCashMinor: number, note: string, actor?: string) =>
    api<SessionCloseResponse>("admin.sessions.close", { body: { sessionId, countedCashMinor, note, actor } }),

  /* inventory */
  inventory: (f: { q?: string; filter?: string }) =>
    api<import("./contracts").InventoryOverviewResponse>("admin.inventory.overview", {
      query: f as Record<string, QueryValue>,
    }),
  lots: (variantId?: string) => api<import("./contracts").LotRow[]>("admin.inventory.lots", { query: { variantId } }),
  lotQuarantine: (lotId: string, quarantine: boolean, note?: string, actor?: string) =>
    api<DoneResponse>("admin.inventory.lot.quarantine", { body: { lotId, quarantine, note, actor } }),
  lotDispose: (lotId: string, reason: string, actor?: string) =>
    api<DoneResponse>("admin.inventory.lot.dispose", { body: { lotId, reason, actor } }),
  receipts: () => api<import("./contracts").ReceiptRow[]>("admin.inventory.receipts"),
  receive: (body: Record<string, unknown>) => api<{ receiptId: string }>("admin.inventory.receive", { body }),
  adjustments: () => api<import("./contracts").AdjustmentRow[]>("admin.inventory.adjustments"),
  adjustmentCreate: (body: Record<string, unknown>) => api<{ adjustmentId: string; status: string }>("admin.inventory.adjustments.create", { body }),
  adjustmentDecide: (adjustmentId: string, decision: "approve" | "reject", actor?: string) =>
    api<{ status: string }>("admin.inventory.adjustments.decide", { body: { adjustmentId, decision, actor } }),
  stocktakes: () => api<import("./contracts").StocktakeRow[]>("admin.inventory.stocktakes"),
  stocktakeOpen: (variantIds: string[], actor?: string) =>
    api<StocktakeOpenResponse>("admin.inventory.stocktakes.open", { body: { variantIds, actor } }),
  stocktakeCount: (stocktakeId: string, counts: Record<string, string>) =>
    api<{ status: string }>("admin.inventory.stocktakes.count", { body: { stocktakeId, counts } }),
  stocktakeClose: (stocktakeId: string, applyCorrections: boolean) =>
    api<{ status: string }>("admin.inventory.stocktakes.close", { body: { stocktakeId, applyCorrections } }),
  expiry: () => api<ExpiryResponse>("admin.inventory.expiry"),

  /* catalogue admin */
  adminProducts: (q?: string) => api<AdminProductRow[]>("admin.products", { query: { q } }),
  adminProduct: (productId: string) => api<AdminProductDetail>("admin.product", { query: { productId } }),
  productUpdate: (body: Record<string, unknown>) => api<DoneResponse>("admin.product.update", { body }),
  productDraftCreate: (body: CreateProductDraftRequest) =>
    api<{ productId: string; editorPath: string }>("admin.product.create", { body: body as unknown as Record<string, unknown> }),
  productMedia: (productId: string) =>
    api<AdminProductMediaView>("admin.product-media", { query: { productId } }),
  productMediaUpload: (productId: string, formData: FormData) =>
    api<ProductMediaView>("admin.product-media.upload", { query: { productId }, formData }),
  productMediaGenerate: (productId: string, body: CreateGenerationRequest, idempotencyKey: string) =>
    api<ImageGenerationJobView>("admin.product-media.generate", { query: { productId }, body: body as unknown as Record<string, unknown>, idempotencyKey }),
  productMediaGeneration: (jobId: string) =>
    api<ImageGenerationJobView>("admin.product-media.generation", { query: { jobId } }),
  productMediaCorrectAltText:async(mediaId:string,productId:string,raw:unknown,key:string)=>{
    if(!process.env.NEXT_PUBLIC_API_BASE_URL||isDemoStaffSessionActive())throw new ApiError("FORBIDDEN","Real administrator session required.");
    const {productMediaAltTextCorrectionSchema,productMediaAltTextOutcomeSchema}=await import("../../packages/contracts/src/product-media-alt-text");
    const body=productMediaAltTextCorrectionSchema.parse(raw);
    const p=productMediaAltTextOutcomeSchema.safeParse(await api("admin.product-media.alt-text",{query:{mediaId},body,idempotencyKey:key}));
    if(!p.success||p.data.mediaId!==mediaId||p.data.productId!==productId||p.data.altText!==body.altText)throw new ApiError("BAD_RESPONSE","Image metadata outcome unknown. Retry the unchanged request.");
    return p.data;
  },
  productMediaApprove: (mediaId: string) =>
    api<ProductMediaView>("admin.product-media.approve", { query: { mediaId }, body: {} }),
  productMediaReject: (mediaId: string) =>
    api<ProductMediaView>("admin.product-media.reject", { query: { mediaId }, body: {} }),
  productMediaArchive: (mediaId: string, replacementFeaturedMediaId?: string | null) =>
    api<ProductMediaView>("admin.product-media.archive", { query: { mediaId }, body: replacementFeaturedMediaId === undefined ? {} : { replacementFeaturedMediaId } }),
  productMediaSetFeatured: (productId: string, mediaId: string | null) =>
    api<AdminProductMediaView>("admin.product-media.featured", { query: { productId }, body: { mediaId } }),
  productMediaReorder: (productId: string, orderedMediaIds: string[]) =>
    api<AdminProductMediaView>("admin.product-media.reorder", { query: { productId }, body: { orderedMediaIds } }),
  productMediaBrandMode: (productId: string, brandMode: ProductBrandMode) =>
    api<AdminProductMediaView>("admin.product-media.brand-mode", { query: { productId }, body: { brandMode } }),
  variantUpdate: (body: Record<string, unknown>) => api<DoneResponse>("admin.variant.update", { body }),
  categories: () => api<AdminCategoryRow[]>("admin.categories"),
  categoryCreate: (body: Record<string, unknown>) => api<{ categoryId: string }>("admin.categories.create", { body }),
  categoryUpdate: (body: Record<string, unknown>) => api<DoneResponse>("admin.categories.update", { body }),
  suppliers: () => api<SupplierRow[]>("admin.suppliers"),
  supplierUpdate: (body: Record<string, unknown>) => api<DoneResponse>("admin.suppliers.update", { body }),
  purchases: () => api<PurchaseRow[]>("admin.purchases"),
  purchaseCreate: (body: Record<string, unknown>) => api<PurchaseCreateResponse>("admin.purchases.create", { body }),
  purchaseUpdate: (body: Record<string, unknown>) => api<DoneResponse>("admin.purchases.update", { body }),
  purchaseSend: (poId: string) => api<PurchaseSendResponse>("admin.purchases.send", { body: { poId } }),


  /* logistics configuration — L1 plans/config only, not shipment execution */
  logisticsNodes: (query: { q?: string; kind?: string; active?: boolean } = {}) =>
    api<LogisticsNodeView[]>("admin.logistics.nodes", { query }),
  logisticsNode: (nodeId: string) =>
    api<LogisticsNodeView>("admin.logistics.node", { query: { nodeId } }),
  logisticsNodeCreate: (body: CreateLogisticsNodeRequest, idempotencyKey: string) =>
    api<LogisticsNodeView>("admin.logistics.node.create", { body: body as unknown as Record<string, unknown>, idempotencyKey }),
  logisticsNodeUpdate: (nodeId: string, body: UpdateLogisticsNodeRequest, idempotencyKey: string) =>
    api<LogisticsNodeView>("admin.logistics.node.update", { query: { nodeId }, body: body as unknown as Record<string, unknown>, idempotencyKey }),
  pickupAppointmentPolicy: (nodeId: string) =>
    api<PickupAppointmentPolicyView | null>("admin.logistics.pickup-policy", { query: { nodeId } }),
  pickupAppointmentPolicySave: (nodeId: string, body: PickupAppointmentPolicyInput, idempotencyKey: string) =>
    api<PickupAppointmentPolicyView>("admin.logistics.pickup-policy.save", {
      query: { nodeId }, body: body as unknown as Record<string, unknown>, idempotencyKey,
    }),
  pickupCentreClosures: (nodeId: string) =>
    api<PickupCentreClosureView[]>("admin.logistics.pickup-closures", { query: { nodeId } }),
  pickupCentreClosureSave: (nodeId: string, body: PickupCentreClosureInput, idempotencyKey: string) =>
    api<PickupCentreClosureView>("admin.logistics.pickup-closures.save", {
      query: { nodeId }, body: body as unknown as Record<string, unknown>, idempotencyKey,
    }),

  logisticsLanes: (query: { q?: string; mode?: string; originNodeId?: string; destinationNodeId?: string; active?: boolean } = {}) =>
    api<LogisticsLaneView[]>("admin.logistics.lanes", { query }),
  logisticsLane: (laneId: string) =>
    api<LogisticsLaneView>("admin.logistics.lane", { query: { laneId } }),
  logisticsLaneCreate: (body: CreateLogisticsLaneRequest, idempotencyKey: string) =>
    api<LogisticsLaneView>("admin.logistics.lane.create", { body: body as unknown as Record<string, unknown>, idempotencyKey }),
  logisticsLaneUpdate: (laneId: string, body: UpdateLogisticsLaneRequest, idempotencyKey: string) =>
    api<LogisticsLaneView>("admin.logistics.lane.update", { query: { laneId }, body: body as unknown as Record<string, unknown>, idempotencyKey }),

  logisticsWorkflows: () => api<DeliveryWorkflowView[]>("admin.logistics.workflows"),
  logisticsWorkflow: (templateId: string) =>
    api<DeliveryWorkflowView>("admin.logistics.workflow", { query: { templateId } }),
  logisticsWorkflowCreate: (body: CreateDeliveryWorkflowRequest, idempotencyKey: string) =>
    api<DeliveryWorkflowView>("admin.logistics.workflow.create", { body: body as unknown as Record<string, unknown>, idempotencyKey }),
  logisticsWorkflowDraft: (templateId: string, idempotencyKey: string) =>
    api<DeliveryWorkflowVersionView>("admin.logistics.workflow.draft", { query: { templateId }, body: {}, idempotencyKey }),
  logisticsWorkflowSave: (templateId: string, versionId: string, body: SaveDeliveryWorkflowDraftRequest, idempotencyKey: string) =>
    api<DeliveryWorkflowVersionView>("admin.logistics.workflow.save", { query: { templateId, versionId }, body: body as unknown as Record<string, unknown>, idempotencyKey }),
  logisticsWorkflowPublish: (templateId: string, body: PublishDeliveryWorkflowRequest, idempotencyKey: string) =>
    api<DeliveryWorkflowView>("admin.logistics.workflow.publish", { query: { templateId }, body: body as unknown as Record<string, unknown>, idempotencyKey }),

  logisticsRouteRules: (query: { active?: boolean; originNodeId?: string; fulfilment?: "delivery" | "collection"; destinationKind?: "doorstep" | "pickup_point" } = {}) =>
    api<DeliveryRouteRuleView[]>("admin.logistics.route-rules", { query }),
  logisticsRouteRule: (ruleId: string) =>
    api<DeliveryRouteRuleView>("admin.logistics.route-rule", { query: { ruleId } }),
  logisticsRouteRuleCreate: (body: CreateDeliveryRouteRuleRequest, idempotencyKey: string) =>
    api<DeliveryRouteRuleView>("admin.logistics.route-rule.create", { body: body as unknown as Record<string, unknown>, idempotencyKey }),
  logisticsRouteRuleUpdate: (ruleId: string, body: UpdateDeliveryRouteRuleRequest, idempotencyKey: string) =>
    api<DeliveryRouteRuleView>("admin.logistics.route-rule.update", { query: { ruleId }, body: body as unknown as Record<string, unknown>, idempotencyKey }),
  logisticsRouteRuleActivate: (ruleId: string, body: ActivateDeliveryRouteRuleRequest, idempotencyKey: string) =>
    api<DeliveryRouteRuleView>("admin.logistics.route-rule.activate", { query: { ruleId }, body: body as unknown as Record<string, unknown>, idempotencyKey }),
  logisticsRouteRuleSimulate: (body: RouteSimulationRequest) =>
    api<RouteSimulationResponse>("admin.logistics.route-rule.simulate", { body: body as unknown as Record<string, unknown> }),

  /* admin-only, evidence-only pickup attendance: never handover authority */
  pickupAttendance: async (orderId: string): Promise<PickupAttendanceRecord[]> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const { pickupAttendanceRecordSchema } = await import("../../packages/contracts/src/pickup-attendance");
    const parsed = pickupAttendanceRecordSchema.array().max(50).safeParse(await api("admin.logistics.pickup-attendance", { query: { orderId } }));
    if (!parsed.success || parsed.data.some(row => row.orderId !== orderId))
      throw new ApiError("BAD_RESPONSE", "Attendance evidence could not be verified.");
    return parsed.data;
  },
  pickupAttendanceContext: async (orderId: string): Promise<PickupAttendanceContext> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const { pickupAttendanceContextSchema } = await import("../../packages/contracts/src/pickup-attendance");
    const parsed = pickupAttendanceContextSchema.safeParse(await api("admin.logistics.pickup-attendance.context", { query: { orderId } }));
    if (!parsed.success) throw new ApiError("BAD_RESPONSE", "Booking evidence could not be verified.");
    return parsed.data;
  },
  pickupAttendanceRecord: async (orderId: string, raw: PickupAttendanceCommand, idempotencyKey: string): Promise<PickupAttendanceRecord> => {
    if (!process.env.NEXT_PUBLIC_API_BASE_URL || isDemoStaffSessionActive()) throw new ApiError("FORBIDDEN", "A real administrator session is required.");
    const { pickupAttendanceCommandSchema, pickupAttendanceRecordSchema } = await import("../../packages/contracts/src/pickup-attendance");
    const body = pickupAttendanceCommandSchema.parse(raw);
    const parsed = pickupAttendanceRecordSchema.safeParse(await api("admin.logistics.pickup-attendance.record", { query: { orderId }, body, idempotencyKey }));
    if (!parsed.success || parsed.data.orderId !== orderId ||
        parsed.data.appointmentBookedAt !== body.expectedBooking.bookedAt ||
        parsed.data.startsAt !== body.expectedBooking.startsAt || parsed.data.endsAt !== body.expectedBooking.endsAt ||
        parsed.data.kind !== body.observation.kind || parsed.data.reason !== body.observation.reason ||
        parsed.data.note !== (body.observation.note ?? null))
      throw new ApiError("BAD_RESPONSE", "Attendance outcome could not be verified. Retry the same reviewed request.");
    return parsed.data;
  },

  /* shipment execution — L2 read-only list/detail and gated verified customer handover */
  logisticsShipments: (query: { page?: number; perPage?: number; status?: ShipmentListItem["status"] } = {}) =>
    api<{ items: ShipmentListItem[]; page: number; perPage: number; total: number }>("admin.logistics.shipments", { query }),
  logisticsShipment: (shipmentId: string) =>
    api<ShipmentDetailView>("admin.logistics.shipment", { query: { shipmentId } }),
  logisticsShipmentCollect: (shipmentId: string, proof: PickupCollectRequest, idempotencyKey: string) =>
    api<PickupCollectResponse>("admin.logistics.shipment.collect", {
      query: { shipmentId }, body: proof as Record<string, unknown>, idempotencyKey,
    }),

  /* dispatch */
  dispatchQueue: () => api<DispatchQueueResponse>("admin.dispatch.queue"),
  dispatchAssign: (orderId: string, target: { riderId?: string; providerId?: string; manual?: boolean }, actor?: string) =>
    api<DispatchAssignResponse>("admin.dispatch.assign", { body: { orderId, ...target, actor } }),
  dispatchJobAction: (body: Record<string, unknown>) => api<DispatchJobActionResponse>("admin.dispatch.job.action", { body }),
  riders: () => api<AdminRiderRow[]>("admin.riders"),
  riderToggle: (riderId: string, available: boolean, actor?: string) =>
    api<RiderToggleResponse>("admin.riders.toggle", { body: { riderId, available, actor } }),
  providers: () => api<ProviderRow[]>("admin.providers"),

  /* returns & refunds & payments & customers */
  adminReturns: () => api<AdminReturnRow[]>("admin.returns"),
  returnAction: (body: Record<string, unknown>) => api<ReturnActionResponse>("admin.return.action", { body }),
  refunds: () => api<RefundRow[]>("admin.refunds"),
  refundAction: (refundId: string, action: "approve" | "execute" | "retry", actor?: string) =>
    api<LegacyRefundActionResponse>("admin.refund.action", { body: { refundId, action, actor } }),
  payments: async () => normalizePaymentLedgerResponse(await api<unknown>("admin.payments")),
  paymentLedger: async (filters: PaymentLedgerFilters = {}) => normalizePaymentLedgerPage(
    await api<unknown>("admin.payments", { query: filters as Record<string, QueryValue> }), filters),
  customers: () => api<import("./contracts").CustomerRow[]>("admin.customers"),
  customer: (customerId: string) => api<import("./contracts").CustomerDetailResponse>("admin.customer", { query: { customerId } }),

  /* reports, ai, team, audit, settings */
  reports: (filters: { from?: string; to?: string } = {}) =>
    api<import("./contracts").ReportBundleView>("admin.reports", { query: filters as Record<string, QueryValue> }),
  aiSuggestions: () => api<SuggestionRow[]>("admin.ai.suggestions"),
  aiGenerate: () => api<AiGenerateResponse>("admin.ai.generate", { body: {} }),
  aiReview: (suggestionId: string, decision: "reviewed" | "dismissed") =>
    api<AiReviewResponse>("admin.ai.review", { body: { suggestionId, decision } }),
  aiBusinessQuestion: (question: string) => api<BusinessQuestionResponse>("admin.ai.business-question", { body: { question } }),
  team: () => api<TeamRow[]>("admin.team"),
  auditEvents: (q?: string) => api<import("./contracts").AuditRow[]>("admin.audit", { query: { q } }),
  cmsOverview: () => api<CmsOverviewView>("admin.content.overview"),
  cmsHomepage: () => api<CmsHomepageAdminView>("admin.content.homepage"),
  cmsHomepageUpdate: (body: Record<string, unknown>) => api<CmsHomepageAdminView>("admin.content.homepage.update", { body }),
  cmsHomepagePublish: () => api<CmsHomepageAdminView>("admin.content.homepage.publish", { body: {} }),
  cmsContentPage: (slug: CmsContentPageSlug) => api<CmsContentPageAdminView>("admin.content.page", { query: { slug } }),
  cmsContentPageUpdate: (slug: CmsContentPageSlug, body: Record<string, unknown>) => api<CmsContentPageAdminView>("admin.content.page.update", { query: { slug }, body }),
  cmsContentPagePublish: (slug: CmsContentPageSlug) => api<CmsContentPageAdminView>("admin.content.page.publish", { query: { slug }, body: {} }),
  settings: () => api<SettingsView>("admin.settings"),
  settingsUpdate: (body: Record<string, unknown>) => api<SettingsView>("admin.settings.update", { body }),

  /* rider */
  riderLogin: () => api<RiderLoginRow[]>("rider.login"),
  riderJobs: (riderId: string) => api<RiderJobsResponse>("rider.jobs", { query: { riderId } }),
  riderJob: (jobId: string) => api<RiderJobView>("rider.job", { query: { jobId } }),
  riderAction: (body: Record<string, unknown>) => api<RiderJobView>("rider.action", { body }),
  riderHistory: (riderId: string) => api<RiderHistoryRow[]>("rider.history", { query: { riderId } }),

  /* demo */
  demoReset: () => api<{ reset: boolean; seededAt: string }>("demo.reset", { body: {} }),
  demoFlags: (body: Record<string, unknown>) => api<{ latencyMs: number; forcePaymentFailure: boolean; offlineMode: boolean }>("demo.flags", { body }),
  demoScenario: (scenario: string) => api<Record<string, unknown>>("demo.scenario", { body: { scenario } }),
};

/* Contract request types re-exported for callers that build payloads
   programmatically (future React Native clients reuse these directly). */
export type {
  AiGenerateResponse,
  AiReviewResponse,
  AssistantResponse,
  BudgetBasketResponse,
  FulfilmentOrderCard,
  CompleteOrderRequest,
  PaymentOutcomeRequest,
  PosCompleteRequest,
  PosHoldRequest,
  StocktakeCountRequest,
  StocktakeOpenRequest,
  StocktakeCloseRequest,
  SessionOpenRequest,
  SessionMovementRequest,
  SessionCloseRequest,
  ReceiveRequest,
  AdjustmentCreateRequest,
  DispatchAssignRequest,
  DispatchJobActionRequest,
  ReturnActionRequest,
  RefundActionRequest,
  RiderActionRequest,
  PurchaseCreateRequest,
  RiderToggleRequest,
  AiReviewRequest,
  CreateReturnRequest,
  CartLineInput,
  QuoteResponse,
} from "./contracts";
