import type { INestApplication } from "@nestjs/common";
import type {
  OpenAPIObject,
  OperationObject,
  ParameterObject,
  ResponseObject,
  SchemaObject,
  SecurityRequirementObject,
} from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
import {
  notificationItemSchema, notificationListResponseSchema, notificationReadResponseSchema, notificationReadAllResponseSchema,
  checkoutPickupOptionsResponseSchema, checkoutCompleteRestRequestSchema,
  dispatchActionResponseSchema,
  dispatchAssignRequestSchema,
  dispatchJobDetailResponseSchema,
  dispatchProviderTransitionRequestSchema,
  dispatchQueueResponseSchema,
  codExceptionInboxSchema,
  codCashDeclarationRequestSchema,
  codCashDeclarationViewSchema,
  codSupervisorCountRequestSchema,
  codSupervisorCountViewSchema,
  dispatchReassignRequestSchema,
  dispatchRescheduleRequestSchema,
  dispatchReturnRequestSchema,
  dispatchReturnedRequestSchema,
  dispatchRiderDetailResponseSchema,
  dispatchRiderFleetResponseSchema,
  dispatchUnassignRequestSchema,
  fulfilmentActionResponseSchema,
  fulfilmentConfirmRequestSchema,
  fulfilmentDetailResponseSchema,
  fulfilmentHandoverRequestSchema,
  fulfilmentPackRequestSchema,
  fulfilmentPickRequestSchema,
  fulfilmentQueueResponseSchema,
  fulfilmentStartPickingRequestSchema,
  riderAcceptRequestSchema,
  riderActionResponseSchema,
  riderAvailabilityRequestSchema,
  riderAvailabilityResponseSchema,
  riderDeliverRequestSchema,
  riderFailRequestSchema,
  riderJobResponseSchema,
  riderJobsResponseSchema,
  riderNoteRequestSchema,
  riderOutRequestSchema,
  riderPickupRequestSchema,
  riderSelfResponseSchema,
  createGenerationRequestSchema,
  createProductDraftRequestSchema,
  reorderGalleryRequestSchema,
  setFeaturedMediaRequestSchema,
  setProductBrandModeRequestSchema,
  createLogisticsNodeRequestSchema,
  updateLogisticsNodeRequestSchema,
  logisticsNodeViewSchema,
  createLogisticsLaneRequestSchema,
  updateLogisticsLaneRequestSchema,
  logisticsLaneViewSchema,
  createDeliveryWorkflowRequestSchema,
  saveDeliveryWorkflowDraftRequestSchema,
  publishDeliveryWorkflowRequestSchema,
  deliveryWorkflowViewSchema,
  deliveryWorkflowVersionViewSchema,
  createDeliveryRouteRuleRequestSchema,
  updateDeliveryRouteRuleRequestSchema,
  activateDeliveryRouteRuleRequestSchema,
  deliveryRouteRuleViewSchema,
  routeSimulationRequestSchema,
  routeSimulationResponseSchema,
  planShipmentRequestSchema,
  shipmentDepartRequestSchema,
  shipmentArriveRequestSchema,
  shipmentRerouteRequestSchema,
  shipmentCheckpointRequestSchema,
  pickupCollectRequestSchema, pickupCollectResponseSchema,
  pickupAppointmentPolicyInputSchema, pickupAppointmentPolicyViewSchema,
  pickupAppointmentOptionsSchema, bookPickupAppointmentRequestSchema,
  cancelPickupAppointmentRequestSchema, pickupAppointmentMutationResponseSchema,
  pickupCentreClosureInputSchema,pickupCentreClosureViewSchema,pickupCentreClosureListSchema,
  physicalReturnReceiveSchema,physicalReturnInspectSchema,
  physicalReturnViewSchema,physicalReturnListSchema,
  physicalReturnQuarantineRequestSchema,physicalReturnCustodyViewSchema,
  physicalReturnResaleProposeSchema,physicalReturnResaleDecisionSchema,physicalReturnResaleReviewViewSchema,
  customerReturnClaimRequestSchema,customerReturnClaimCancelSchema,
  customerReturnClaimDecisionSchema,customerReturnClaimViewSchema,
  customerReturnClaimsListSchema,customerReturnClaimEligibilitySchema,
  cashierTillOpenSchema,cashierTillMoveSchema,cashierTillCloseSchema,
  cashierTillSessionViewSchema,cashierTillListSchema,
  cashierWorkspaceSchema,
  posCustomerSearchResultSchema,
  inviteCashierSchema, acceptCashierInvitationSchema,
  manageCashierSchema, staffListSchema, staffRowSchema,
  requestPasswordResetSchema, completePasswordResetSchema, passwordRecoveryNoticeSchema,
  requestAdjustmentSchema, decideAdjustmentSchema,
  adjustmentOutcomeSchema, adjustmentHistorySchema,
  stockAdjustmentLotOptionsSchema,
  posTillReconciliationViewSchema,
  posQuoteRequestSchema,posQuoteViewSchema,
  posHoldCreateSchema,posHoldReleaseSchema,posHoldViewSchema,posHoldListSchema,
  posCashSaleCompleteSchema,posCashSaleViewSchema,posCashSaleListSchema,posCashSaleHistoryPageSchema,
  shipmentStatusSchema,
  shipmentListItemSchema,
  shipmentDetailViewSchema,
  shipmentActionResponseSchema,
  cmsHomepageContentSchema,
  cmsHomepageDraftSchema,
  cmsHomepageAdminViewSchema,
  cmsContentPageViewSchema,
  cmsContentPageDraftRequestSchema,
  cmsContentPageAdminViewSchema,
  cmsOverviewViewSchema,
} from "@variety/contracts";
import { z } from "zod";
import { foundationOpenApi } from "./openapi";
import { updatePriceSchema } from "../catalog-admin/catalog-admin.controller";

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: z.ZodType): SchemaObject =>
  z.toJSONSchema(schema, { target: "openapi-3.0" }) as SchemaObject;
const security: SecurityRequirementObject[] = [{ cookieAuth: [] }, { bearerAuth: [] }];
const errorResponse: ResponseObject = {
  description: "Safe error envelope",
  content: { "application/json": { schema: ref("ApiError") } },
};
const orderId: ParameterObject = {
  name: "orderId",
  in: "path",
  required: true,
  schema: { type: "string", minLength: 1 },
};
const replay: ParameterObject = {
  name: "Idempotency-Key",
  in: "header",
  required: true,
  description: "Durable actor-scoped replay key for this mutation.",
  schema: { type: "string", minLength: 8, maxLength: 128 },
};
const csrf: ParameterObject = {
  name: "X-CSRF-Token",
  in: "header",
  required: false,
  description: "Required for web-cookie mutation flows alongside a trusted Origin.",
  schema: { type: "string", minLength: 1 },
};

function response(schemaName: string): ResponseObject {
  return {
    description: "Successful response",
    content: { "application/json": { schema: ref(schemaName) } },
  };
}

function mutation(
  description: string,
  requestSchema: string,
  extraParameters: ParameterObject[] = [],
): OperationObject {
  return {
    security,
    description,
    parameters: [orderId, ...extraParameters, replay, csrf],
    requestBody: {
      required: true,
      content: { "application/json": { schema: ref(requestSchema) } },
    },
    responses: {
      "200": response("FulfilmentActionResponseEnvelope"),
      "400": errorResponse,
      "401": errorResponse,
      "403": errorResponse,
      "404": errorResponse,
      "409": errorResponse,
      "413": errorResponse,
      "422": errorResponse,
      "429": errorResponse,
      "500": errorResponse,
      "503": errorResponse,
    },
  };
}

function authorityResponses(schemaName: string) {
  return {
    "200": response(schemaName),
    "400": errorResponse,
    "401": errorResponse,
    "403": errorResponse,
    "404": errorResponse,
    "409": errorResponse,
    "413": errorResponse,
    "422": errorResponse,
    "429": errorResponse,
    "500": errorResponse,
    "503": errorResponse,
  };
}

function authorityMutation(
  description: string,
  requestSchema: string,
  responseSchema: string,
  pathParameters: ParameterObject[] = [],
): OperationObject {
  return {
    security,
    description,
    parameters: [...pathParameters, replay, csrf],
    requestBody: { required: true, content: { "application/json": { schema: ref(requestSchema) } } },
    responses: authorityResponses(responseSchema),
  };
}

function readOperation(
  description: string,
  responseSchema: string,
  parameters: ParameterObject[] = [],
): OperationObject {
  return {
    security,
    description,
    parameters,
    responses: {
      "200": response(responseSchema),
      "400": errorResponse,
      "401": errorResponse,
      "403": errorResponse,
      "404": errorResponse,
      "500": errorResponse,
      "503": errorResponse,
    },
  };
}

function refinedAssignmentSchema(schema: z.ZodType): SchemaObject {
  const generated = json(schema) as SchemaObject & { properties?: Record<string, SchemaObject> };
  const properties = generated.properties ?? {};
  return { oneOf: [
    { type: "object", additionalProperties: false, required: ["riderProfileId"], properties: { riderProfileId: properties.riderProfileId, note: properties.note } },
    { type: "object", additionalProperties: false, required: ["manualProvider"], properties: { manualProvider: properties.manualProvider, note: properties.note } },
  ] };
}

const nonOtherFailureReasons = ["customer_unavailable", "customer_refused", "address_problem", "unable_to_contact", "access_or_safety_issue", "vehicle_or_operational_issue"];
function providerTransitionOpenApiSchema(): SchemaObject {
  const generated = json(dispatchProviderTransitionRequestSchema) as SchemaObject & { properties?: Record<string, SchemaObject> };
  const properties = generated.properties ?? {};
  const action = (value: string): SchemaObject => ({ type: "string", enum: [value] });
  return { oneOf: [
    { type: "object", additionalProperties: false, required: ["action"], properties: { action: action("picked_up"), note: properties.note } },
    { type: "object", additionalProperties: false, required: ["action"], properties: { action: action("out_for_delivery"), note: properties.note } },
    { type: "object", additionalProperties: false, required: ["action", "proof"], properties: { action: action("delivered"), proof: properties.proof, note: properties.note } },
    { type: "object", additionalProperties: false, required: ["action", "failureReason"], properties: { action: action("failed"), failureReason: { type: "string", enum: nonOtherFailureReasons }, note: properties.note } },
    { type: "object", additionalProperties: false, required: ["action", "failureReason", "note"], properties: { action: action("failed"), failureReason: { type: "string", enum: ["other"] }, note: properties.note } },
  ] };
}

function riderFailOpenApiSchema(): SchemaObject {
  const generated = json(riderFailRequestSchema) as SchemaObject & { properties?: Record<string, SchemaObject> };
  const properties = generated.properties ?? {};
  return { oneOf: [
    { type: "object", additionalProperties: false, required: ["reason"], properties: { reason: { type: "string", enum: nonOtherFailureReasons }, note: properties.note } },
    { type: "object", additionalProperties: false, required: ["reason", "note"], properties: { reason: { type: "string", enum: ["other"] }, note: properties.note } },
  ] };
}

export function productionOpenApi(app: INestApplication): OpenAPIObject {
  const doc = foundationOpenApi(app);
  const schemas = doc.components!.schemas as Record<string, SchemaObject>;

  Object.assign(schemas, {
    VariantPriceUpdateRequest: json(updatePriceSchema),
    VariantPriceUpdateEnvelope: json(z.object({ok:z.literal(true),data:z.object({success:z.literal(true)}).strict()}).strict()),
    StockAdjustmentLotOptionsEnvelope: json(z.object({ok:z.literal(true),data:stockAdjustmentLotOptionsSchema}).strict()),
    StockAdjustmentRequest: json(requestAdjustmentSchema),
    StockAdjustmentDecide: json(decideAdjustmentSchema),
    StockAdjustmentOutcomeEnvelope: json(z.object({
      ok: z.literal(true), data: adjustmentOutcomeSchema,
    }).strict()),
    StockAdjustmentHistoryEnvelope: json(z.object({
      ok: z.literal(true), data: adjustmentHistorySchema,
    }).strict()),
    PasswordResetRequest: json(requestPasswordResetSchema),
    PasswordResetComplete: json(completePasswordResetSchema),
    PasswordRecoveryNoticeEnvelope: json(z.object({
      ok: z.literal(true),
      data: passwordRecoveryNoticeSchema,
    }).strict()),
    InviteCashierRequest: json(inviteCashierSchema),
    AcceptCashierInvitationRequest: json(acceptCashierInvitationSchema),
    ManageCashierRequest: json(manageCashierSchema),
    IssuedCashierInvitationEnvelope: json(z.object({
      ok: z.literal(true),
      data: z.object({
        cashier: z.object({
          id: z.string(), name: z.string(), email: z.string(),
          phone: z.string(), role: z.literal("cashier"),
          active: z.literal(false), createdAt: z.iso.datetime(),
          locationIds: z.array(z.string()),
          invitationStatus: z.literal("pending"),
          invitationExpiresAt: z.iso.datetime(),
        }).strict(),
        code: z.string().regex(/^[a-f0-9]{64}$/),
        expiresAt: z.iso.datetime(),
      }).strict(),
    }).strict()),
    CashierInvitationAcceptedEnvelope: json(z.object({
      ok: z.literal(true), data: z.object({ activated: z.literal(true) }).strict(),
    }).strict()),
    StaffListEnvelope: json(z.object({ ok: z.literal(true), data: staffListSchema }).strict()),
    StaffRowEnvelope: json(z.object({ ok: z.literal(true), data: staffRowSchema }).strict()),
    FulfilmentConfirmRequest: json(fulfilmentConfirmRequestSchema),
    FulfilmentStartPickingRequest: json(fulfilmentStartPickingRequestSchema),
    FulfilmentPickRequest: json(fulfilmentPickRequestSchema),
    FulfilmentPackRequest: json(fulfilmentPackRequestSchema),
    FulfilmentHandoverRequest: json(fulfilmentHandoverRequestSchema),
    FulfilmentQueueResponse: json(fulfilmentQueueResponseSchema),
    FulfilmentDetailResponse: json(fulfilmentDetailResponseSchema),
    FulfilmentActionResponse: json(fulfilmentActionResponseSchema),
    DispatchAssignRequest: refinedAssignmentSchema(dispatchAssignRequestSchema),
    DispatchUnassignRequest: json(dispatchUnassignRequestSchema),
    DispatchReassignRequest: refinedAssignmentSchema(dispatchReassignRequestSchema),
    DispatchRescheduleRequest: json(dispatchRescheduleRequestSchema),
    DispatchReturnRequest: json(dispatchReturnRequestSchema),
    DispatchReturnedRequest: json(dispatchReturnedRequestSchema),
    DispatchProviderTransitionRequest: providerTransitionOpenApiSchema(),
    DispatchQueueResponse: json(dispatchQueueResponseSchema),
    CodExceptionInbox: json(codExceptionInboxSchema),
    CodCashDeclarationRequest: json(codCashDeclarationRequestSchema),
    CodCashDeclarationView: json(codCashDeclarationViewSchema),
    CodSupervisorCountRequest: json(codSupervisorCountRequestSchema),
    CodSupervisorCountView: json(codSupervisorCountViewSchema),
    DispatchJobDetailResponse: json(dispatchJobDetailResponseSchema),
    DispatchRiderFleetResponse: json(dispatchRiderFleetResponseSchema),
    DispatchRiderDetailResponse: json(dispatchRiderDetailResponseSchema),
    DispatchActionResponse: json(dispatchActionResponseSchema),
    RiderAvailabilityRequest: json(riderAvailabilityRequestSchema),
    RiderAvailabilityResponse: json(riderAvailabilityResponseSchema),
    RiderAcceptRequest: json(riderAcceptRequestSchema),
    RiderPickupRequest: json(riderPickupRequestSchema),
    RiderOutRequest: json(riderOutRequestSchema),
    RiderDeliverRequest: json(riderDeliverRequestSchema),
    RiderFailRequest: riderFailOpenApiSchema(),
    RiderNoteRequest: json(riderNoteRequestSchema),
    RiderSelfResponse: json(riderSelfResponseSchema),
    RiderJobResponse: json(riderJobResponseSchema),
    RiderJobsResponse: json(riderJobsResponseSchema),
    RiderActionResponse: json(riderActionResponseSchema),
    CheckoutPickupOptionsResponse: json(checkoutPickupOptionsResponseSchema),
    CheckoutCompleteRestRequest: json(checkoutCompleteRestRequestSchema),
    NotificationItem: json(notificationItemSchema),
    NotificationListResponse: json(notificationListResponseSchema),
    NotificationReadResponse: json(notificationReadResponseSchema),
    NotificationReadAllResponse: json(notificationReadAllResponseSchema),
    CreateGenerationRequest: json(createGenerationRequestSchema),
    CreateProductDraftRequest: json(createProductDraftRequestSchema),
    SetFeaturedMediaRequest: json(setFeaturedMediaRequestSchema),
    ReorderGalleryRequest: json(reorderGalleryRequestSchema),
    SetProductBrandModeRequest: json(setProductBrandModeRequestSchema),
    CreateLogisticsNodeRequest: json(createLogisticsNodeRequestSchema),
    UpdateLogisticsNodeRequest: json(updateLogisticsNodeRequestSchema),
    LogisticsNodeView: json(logisticsNodeViewSchema),
    LogisticsNodeList: json(z.array(logisticsNodeViewSchema)),
    CreateLogisticsLaneRequest: json(createLogisticsLaneRequestSchema),
    UpdateLogisticsLaneRequest: json(updateLogisticsLaneRequestSchema),
    LogisticsLaneView: json(logisticsLaneViewSchema),
    LogisticsLaneList: json(z.array(logisticsLaneViewSchema)),
    CreateDeliveryWorkflowRequest: json(createDeliveryWorkflowRequestSchema),
    SaveDeliveryWorkflowDraftRequest: json(saveDeliveryWorkflowDraftRequestSchema),
    PublishDeliveryWorkflowRequest: json(publishDeliveryWorkflowRequestSchema),
    DeliveryWorkflowView: json(deliveryWorkflowViewSchema),
    DeliveryWorkflowVersionView: json(deliveryWorkflowVersionViewSchema),
    DeliveryWorkflowList: json(z.array(deliveryWorkflowViewSchema)),
    CreateDeliveryRouteRuleRequest: json(createDeliveryRouteRuleRequestSchema),
    UpdateDeliveryRouteRuleRequest: json(updateDeliveryRouteRuleRequestSchema),
    ActivateDeliveryRouteRuleRequest: json(activateDeliveryRouteRuleRequestSchema),
    DeliveryRouteRuleView: json(deliveryRouteRuleViewSchema),
    DeliveryRouteRuleList: json(z.array(deliveryRouteRuleViewSchema)),
    RouteSimulationRequest: json(routeSimulationRequestSchema),
    RouteSimulationResponse: json(routeSimulationResponseSchema),
    PlanShipmentRequest: json(planShipmentRequestSchema),
    ShipmentDepartRequest: json(shipmentDepartRequestSchema),
    ShipmentArriveRequest: json(shipmentArriveRequestSchema),
    ShipmentRerouteRequest: json(shipmentRerouteRequestSchema),
    ShipmentCheckpointRequest: json(shipmentCheckpointRequestSchema),
    PickupCollectRequest: json(pickupCollectRequestSchema),
    PickupCollectResponse: json(pickupCollectResponseSchema),
    PickupAppointmentPolicyInput: json(pickupAppointmentPolicyInputSchema),
    PickupAppointmentPolicyView: json(pickupAppointmentPolicyViewSchema),
    PickupAppointmentOptions: json(pickupAppointmentOptionsSchema),
    BookPickupAppointmentRequest: json(bookPickupAppointmentRequestSchema),
    CancelPickupAppointmentRequest: json(cancelPickupAppointmentRequestSchema),
    PickupAppointmentMutationResponse: json(pickupAppointmentMutationResponseSchema),
    PickupCentreClosureInput: json(pickupCentreClosureInputSchema),
    PickupCentreClosureView: json(pickupCentreClosureViewSchema),
    PickupCentreClosureList: json(pickupCentreClosureListSchema),
    PhysicalReturnReceive: json(physicalReturnReceiveSchema),
    PhysicalReturnInspect: json(physicalReturnInspectSchema),
    PhysicalReturnView: json(physicalReturnViewSchema),
    PhysicalReturnList: json(physicalReturnListSchema),
    PhysicalReturnQuarantineRequest: json(physicalReturnQuarantineRequestSchema),
    PhysicalReturnCustodyView: json(physicalReturnCustodyViewSchema),
    PhysicalReturnResalePropose:json(physicalReturnResaleProposeSchema),
    PhysicalReturnResaleDecision:json(physicalReturnResaleDecisionSchema),
    PhysicalReturnResaleReviewView:json(physicalReturnResaleReviewViewSchema),
    CustomerReturnClaimRequest:json(customerReturnClaimRequestSchema),
    CustomerReturnClaimCancel:json(customerReturnClaimCancelSchema),
    CustomerReturnClaimDecision:json(customerReturnClaimDecisionSchema),
    CustomerReturnClaimView:json(customerReturnClaimViewSchema),
    CustomerReturnClaimsList:json(customerReturnClaimsListSchema),
    CustomerReturnClaimEligibility:json(customerReturnClaimEligibilitySchema),
    CashierTillOpen:json(cashierTillOpenSchema),
    CashierTillMove:json(cashierTillMoveSchema),
    CashierTillClose:json(cashierTillCloseSchema),
    CashierTillSessionView:json(cashierTillSessionViewSchema),
    CashierTillList:json(cashierTillListSchema),
    CashierWorkspace:json(cashierWorkspaceSchema),
    PosCustomerSearchResult:json(posCustomerSearchResultSchema),
    PosTillReconciliationView:json(posTillReconciliationViewSchema),
    PosQuoteRequest:json(posQuoteRequestSchema),
    PosQuoteView:json(posQuoteViewSchema),
    PosHoldCreate:json(posHoldCreateSchema),
    PosHoldRelease:json(posHoldReleaseSchema),
    PosHoldView:json(posHoldViewSchema),
    PosHoldList:json(posHoldListSchema),
    PosCashSaleComplete:json(posCashSaleCompleteSchema),
    PosCashSaleView:json(posCashSaleViewSchema),
    PosCashSaleList:json(posCashSaleListSchema),
    PosCashSaleHistoryPage:json(posCashSaleHistoryPageSchema),
    ShipmentListResponse: json(z.object({ items: z.array(shipmentListItemSchema), page: z.number().int().positive(), perPage: z.number().int().positive().max(100), total: z.number().int().nonnegative() }).strict()),
    ShipmentDetailView: json(shipmentDetailViewSchema),
    ShipmentActionResponse: json(shipmentActionResponseSchema),
    CmsHomepage: json(cmsHomepageContentSchema),
    CmsHomepageDraft: json(cmsHomepageDraftSchema),
    CmsHomepageAdminView: json(cmsHomepageAdminViewSchema),
    CmsContentPage: json(cmsContentPageViewSchema),
    CmsContentPageDraftRequest: json(cmsContentPageDraftRequestSchema),
    CmsContentPageAdminView: json(cmsContentPageAdminViewSchema),
    CmsOverviewView: json(cmsOverviewViewSchema),
    CmsEmptyRequest: json(z.strictObject({})),
    ArchiveProductMediaRequest: json(z.strictObject({ replacementFeaturedMediaId: z.string().min(1).nullable().optional() })),
    ProductDraftResponse: {
      type: "object", required: ["productId", "editorPath"], additionalProperties: false,
      properties: { productId: { type: "string" }, editorPath: { type: "string" } },
    },
    ProductMediaView: {
      type: "object",
      required: ["id","productId","source","status","previewUrl","mimeType","width","height","byteSize","sha256","altText","createdBy","createdAt","updatedAt"],
      additionalProperties: false,
      properties: {
        id:{type:"string"}, productId:{type:"string"},
        source:{type:"string",enum:["upload","ai_generated","ai_edited","legacy_import"]},
        status:{type:"string",enum:["draft","ready_for_review","approved","rejected","archived"]},
        previewUrl:{type:"string"}, publicUrl:{type:"string"},
        mimeType:{type:"string",enum:["image/jpeg","image/png","image/webp"]},
        width:{type:"integer",minimum:1}, height:{type:"integer",minimum:1}, byteSize:{type:"integer",minimum:1},
        sha256:{type:"string",pattern:"^[0-9a-f]{64}$"}, altText:{type:"string"}, galleryOrder:{type:"integer",minimum:0},
        originalFilename:{type:"string"}, generationJobId:{type:"string"}, createdBy:{type:"string"}, approvedBy:{type:"string"},
        approvedAt:{type:"string",format:"date-time"}, rejectedAt:{type:"string",format:"date-time"}, archivedAt:{type:"string",format:"date-time"},
        createdAt:{type:"string",format:"date-time"}, updatedAt:{type:"string",format:"date-time"},
      },
    },
    ImageGenerationJobView: {
      type:"object", required:["id","productId","requestedBy","mode","stylePreset","status","provider","model","candidateCount","attemptCount","candidateMediaIds","createdAt","updatedAt"],
      additionalProperties:false,
      properties:{
        id:{type:"string"}, productId:{type:"string"}, requestedBy:{type:"string"},
        mode:{type:"string",enum:["unbranded_generation","branded_packshot_edit"]},
        stylePreset:{type:"string",enum:["clean_studio","fresh_market","lifestyle_kitchen","ghana_market"]},
        status:{type:"string",enum:["queued","generating","succeeded","failed","cancelled"]},
        provider:{type:"string"},model:{type:"string"},candidateCount:{type:"integer",minimum:1,maximum:4},attemptCount:{type:"integer",minimum:0,maximum:3},
        referenceMediaId:{type:"string"},candidateMediaIds:{type:"array",items:{type:"string"}},errorCode:{type:"string"},errorMessage:{type:"string"},
        startedAt:{type:"string",format:"date-time"},completedAt:{type:"string",format:"date-time"},createdAt:{type:"string",format:"date-time"},updatedAt:{type:"string",format:"date-time"},
      },
    },
    AdminProductMediaView: {
      type:"object", required:["productId","brandMode","resolvedBrandMode","approvedGallery","reviewCandidates","generationJobs"], additionalProperties:false,
      properties:{
        productId:{type:"string"},brandMode:{type:"string",enum:["auto","unbranded","branded"]},resolvedBrandMode:{type:"string",enum:["unbranded","branded"]},
        featuredMedia:ref("ProductMediaView"),approvedGallery:{type:"array",items:ref("ProductMediaView")},reviewCandidates:{type:"array",items:ref("ProductMediaView")},generationJobs:{type:"array",items:ref("ImageGenerationJobView")},
      },
    },
  });
  for (const name of [
    "FulfilmentQueueResponse", "FulfilmentDetailResponse", "FulfilmentActionResponse",
    "DispatchQueueResponse",
    "CodExceptionInbox", "CodCashDeclarationView", "CodSupervisorCountView", "DispatchJobDetailResponse", "DispatchRiderFleetResponse", "DispatchRiderDetailResponse", "DispatchActionResponse",
    "RiderAvailabilityResponse", "RiderSelfResponse", "RiderJobResponse", "RiderJobsResponse", "RiderActionResponse",
    "NotificationListResponse", "NotificationReadResponse", "NotificationReadAllResponse",
    "CheckoutPickupOptionsResponse",
    "ProductDraftResponse", "ProductMediaView", "ImageGenerationJobView", "AdminProductMediaView",
    "LogisticsNodeView", "LogisticsNodeList", "LogisticsLaneView", "LogisticsLaneList",
    "DeliveryWorkflowView", "DeliveryWorkflowVersionView", "DeliveryWorkflowList",
    "DeliveryRouteRuleView", "DeliveryRouteRuleList", "RouteSimulationResponse",
    "ShipmentListResponse", "ShipmentDetailView", "ShipmentActionResponse",
    "PickupCollectResponse",
    "PickupAppointmentPolicyView", "PickupAppointmentOptions", "PickupAppointmentMutationResponse",
    "PickupCentreClosureView","PickupCentreClosureList",
    "PhysicalReturnView","PhysicalReturnList",
    "PhysicalReturnCustodyView",
    "PhysicalReturnResaleReviewView",
    "CustomerReturnClaimView","CustomerReturnClaimsList",
    "CustomerReturnClaimEligibility",
    "CashierTillSessionView","CashierTillList","CashierWorkspace","PosCustomerSearchResult","PosTillReconciliationView","PosQuoteView",
    "PosHoldView","PosHoldList","PosCashSaleView","PosCashSaleList","PosCashSaleHistoryPage",
    "CmsHomepage", "CmsHomepageAdminView", "CmsContentPage", "CmsContentPageAdminView", "CmsOverviewView",
  ])
    schemas[name + "Envelope"] = {
      type: "object",
      required: ["ok", "data"],
      additionalProperties: false,
      properties: { ok: { type: "boolean", enum: [true] }, data: ref(name) },
    };

  doc.info.description =
    "Implemented production subset: identity, catalogue, Product Media upload/review plus queued image-generation authority, inventory receiving, delivery configuration, authoritative checkout/orders, provider-neutral Payments Authority, provider-neutral Refunds Authority, Fulfilment + Stock Handover Authority, Dispatch + Rider Authority, Logistics L1 network/workflow/route configuration plus L2 Shipment Execution authority, and PostgreSQL-backed Storefront CMS draft/publish authority. L2 records server-owned shipment planning and movement evidence. L3 adds a read-only customer-safe route journey to the existing secured PublicOrder response; courier-provider connectivity and notification delivery remain closed. COD cash collection/remittance, physical returns/restocking, POS cash authority, live courier providers, GPS/ETA/route optimization, external email/SMS/WhatsApp notification delivery and complete public storefront cutover remain closed. Customer-only in-app inbox authority is phase 1 of L4.";

  const cmsSlug: ParameterObject = { name: "slug", in: "path", required: true, schema: { type: "string", enum: ["help", "returns-policy", "privacy", "terms"] } };
  const cmsMutation = (description: string, requestSchema: string, responseSchema: string, parameters: ParameterObject[] = []): OperationObject => ({
    security, description, parameters: [...parameters, csrf],
    requestBody: { required: true, content: { "application/json": { schema: ref(requestSchema) } } },
    responses: authorityResponses(responseSchema),
  });
  doc.paths["/api/v1/checkout/payment-availability"] = {
    get: {
      security: [],
      description: "Read-only server payment/refund readiness for storefront display; not evidence of provider IP allowlisting, a successful charge or bank settlement.",
      responses: {
        "200": { description: "Current electronic checkout availability (never a payment receipt)", content: { "application/json": { schema: {
          type:"object", additionalProperties:false, required:["ok","data"],
          properties:{
            ok:{type:"boolean",enum:[true]},
            data:{type:"object",additionalProperties:false,required:["electronicAvailable","mode"],
              properties:{electronicAvailable:{type:"boolean"},mode:{type:"string",enum:["production"]}}},
          },
        } } } },
        "500": errorResponse,
      },
    },
  };

  // Only configured customer-visible nodes from active server-validated routes.
  // No remote pickup is exposed unless the dedicated customer pickup flag is enabled.
  doc.paths["/api/v1/checkout/zones/{zoneId}/pickup-points"] = {
    get: {
      security: [],
      description: "List safe pickup-centre options for this zone. Default-off remote pickup is independent of L2 shipment execution; disabled returns enabled=false and no options. This does not claim that customer collection authority is operational.",
      parameters: [
        { name: "zoneId", in: "path", required: true, schema: { type: "string", minLength: 1 } },
        { name: "locality", in: "query", required: false, schema: { type: "string", maxLength: 120 } },
      ],
      responses: {
        "200": response("CheckoutPickupOptionsResponseEnvelope"),
        "400": errorResponse, "404": errorResponse, "500": errorResponse,
      },
    },
  };
  const guestAppointmentSecurity: SecurityRequirementObject[] = [
    { cookieAuth: [] }, { bearerAuth: [] }, { guestAuth: [] },
  ];
  const appointmentRead = (description: string): OperationObject => ({
    security: guestAppointmentSecurity, description, parameters: [orderId],
    responses: authorityResponses("PickupAppointmentOptionsEnvelope"),
  });
  const appointmentWrite = (description: string, requestName: string): OperationObject => ({
    security: guestAppointmentSecurity, description,
    parameters: [orderId, replay, csrf],
    requestBody: { required: true, content: {
      "application/json": { schema: ref(requestName) },
    } },
    responses: authorityResponses("PickupAppointmentMutationResponseEnvelope"),
  });
  doc.paths["/api/v1/orders/{orderId}/pickup-appointments"] = {
    get: appointmentRead("Customer or guest-owned collection appointment options and booked status. No options before verified paid shipment arrival; all times Africa/Accra. No public order enumeration."),
    post: appointmentWrite("Customer/guest-owned, idempotent collection appointment booking or rescheduling within active centre hours and capacity. Never changes payment, transport slots or stock.", "BookPickupAppointmentRequest"),
  };
  doc.paths["/api/v1/orders/{orderId}/pickup-appointments/cancel"] = {
    post: appointmentWrite("Customer/guest-owned, idempotent cancellation of a booked collection appointment. This does not cancel the paid order or shipment.", "CancelPickupAppointmentRequest"),
  };

  // Explicitly document the new input; the header remains authoritative for replay.
  const checkoutComplete = doc.paths["/api/v1/checkout/complete"]?.post;
  if (checkoutComplete) {
    checkoutComplete.requestBody = { required: true, content: {
      "application/json": { schema: ref("CheckoutCompleteRestRequest") },
    } };
  }
  doc.paths["/api/v1/account/notifications"] = {
    get: readOperation("Customer-owned in-app inbox, projected only from committed order events. No email/SMS/WhatsApp delivery is implied.", "NotificationListResponseEnvelope", [
      { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
      { name: "cursor", in: "query", schema: { type: "string", maxLength: 512 } },
    ]),
  };
  doc.paths["/api/v1/account/notifications/read-all"] = {
    post: { security, description: "Mark the authenticated customer's existing inbox as read. Web sessions require trusted Origin and CSRF.",
      parameters: [csrf], responses: authorityResponses("NotificationReadAllResponseEnvelope") },
  };
  doc.paths["/api/v1/account/notifications/{notificationId}/read"] = {
    post: { security, description: "Idempotent customer-owned notification read; web mutations require trusted Origin and CSRF.", parameters: [
      { name: "notificationId", in: "path", required: true, schema: { type: "string", minLength: 1 } }, csrf,
    ], responses: authorityResponses("NotificationReadResponseEnvelope") },
  };
  doc.paths["/api/v1/content/homepage"] = {
    get: { security: [], description: "Public read of the currently published storefront homepage content. Draft content is never exposed here.", responses: { "200": response("CmsHomepageEnvelope"), "500": errorResponse, "503": errorResponse } },
  };
  doc.paths["/api/v1/content/pages/{slug}"] = {
    get: { security: [], description: "Public read of one published structured support/policy page. Draft content is never exposed here.", parameters: [cmsSlug], responses: { "200": response("CmsContentPageEnvelope"), "404": errorResponse, "500": errorResponse, "503": errorResponse } },
  };
  doc.paths["/api/v1/admin/content"] = {
    get: readOperation("Administrator-only CMS overview of draft/publication status.", "CmsOverviewViewEnvelope"),
  };
  doc.paths["/api/v1/admin/content/homepage"] = {
    get: readOperation("Administrator-only homepage CMS record containing separate published and draft versions.", "CmsHomepageAdminViewEnvelope"),
  };
  doc.paths["/api/v1/admin/content/homepage/draft"] = {
    post: cmsMutation("Administrator-only audited homepage draft save. Actor identity comes from the authenticated session and this command does not publish.", "CmsHomepageDraft", "CmsHomepageAdminViewEnvelope"),
  };
  doc.paths["/api/v1/admin/content/homepage/publish"] = {
    post: cmsMutation("Administrator-only atomic homepage publish after server validation of the current draft.", "CmsEmptyRequest", "CmsHomepageAdminViewEnvelope"),
  };
  doc.paths["/api/v1/admin/content/pages/{slug}"] = {
    get: readOperation("Administrator-only structured page CMS record containing separate published and draft versions.", "CmsContentPageAdminViewEnvelope", [cmsSlug]),
  };
  doc.paths["/api/v1/admin/content/pages/{slug}/draft"] = {
    post: cmsMutation("Administrator-only audited structured page draft save. Incomplete drafts are allowed and remain private.", "CmsContentPageDraftRequest", "CmsContentPageAdminViewEnvelope", [cmsSlug]),
  };
  doc.paths["/api/v1/admin/content/pages/{slug}/publish"] = {
    post: cmsMutation("Administrator-only atomic structured page publish. Required title and section content are validated before promotion.", "CmsEmptyRequest", "CmsContentPageAdminViewEnvelope", [cmsSlug]),
  };

  const productId: ParameterObject = { name: "productId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const mediaId: ParameterObject = { name: "mediaId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const mediaErrors = { "400": errorResponse, "401": errorResponse, "403": errorResponse, "404": errorResponse, "409": errorResponse, "413": errorResponse, "500": errorResponse, "503": errorResponse };

  doc.paths["/api/v1/admin/variants/update"] = {
    post: {
      security, description: "Administrator-only audited selling price change. Authenticated actor is authoritative; stale prices are rejected and no inventory is changed.",
      parameters: [csrf],
      requestBody: { required: true, content: { "application/json": { schema: ref("VariantPriceUpdateRequest") } } },
      responses: { "201": response("VariantPriceUpdateEnvelope"), ...mediaErrors },
    },
  };
  doc.paths["/api/v1/admin/catalog/products"] = {
    post: {
      security,
      description: "Administrator-only creation of an unpublished catalogue product draft. Publication, pricing and stock are not implied by this command.",
      parameters: [csrf],
      requestBody: { required: true, content: { "application/json": { schema: ref("CreateProductDraftRequest") } } },
      responses: { "201": response("ProductDraftResponseEnvelope"), ...mediaErrors },
    },
  };
  doc.paths["/api/v1/admin/catalog/products/{productId}/media"] = {
    get: {
      security,
      description: "Authorized catalogue staff view one product's featured media, approved gallery, private review candidates and recent generation jobs.",
      parameters: [productId],
      responses: { "200": response("AdminProductMediaViewEnvelope"), ...mediaErrors },
    },
  };
  doc.paths["/api/v1/admin/catalog/products/{productId}/media/uploads"] = {
    post: {
      security,
      description: "Authorized catalogue staff upload a JPEG, PNG or WebP candidate. The server decodes and normalizes bytes into private storage; upload never publishes storefront media.",
      parameters: [productId, csrf],
      requestBody: {
        required: true,
        content: { "multipart/form-data": { schema: { type:"object", required:["file"], properties:{ file:{type:"string",format:"binary"}, altText:{type:"string",maxLength:1000} } } } },
      },
      responses: { "201": response("ProductMediaViewEnvelope"), ...mediaErrors },
    },
  };
  const mediaReplay: ParameterObject = {
    name: "Idempotency-Key",
    in: "header",
    required: true,
    description: "Durable staff-scoped replay key for one product image-generation request.",
    schema: { type: "string", minLength: 8, maxLength: 128, pattern: "^[A-Za-z0-9:_-]{8,128}$" },
  };
  const jobId: ParameterObject = { name: "jobId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const riderProfileId: ParameterObject = { name: "riderProfileId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  doc.paths["/api/v1/admin/catalog/products/{productId}/media/generations"] = {
    post: {
      security,
      description: "Authorized catalogue staff queue an asynchronous product-image generation job. The server builds the final truth-bounded prompt, persists one durable job, and never publishes generated media automatically.",
      parameters: [productId, mediaReplay, csrf],
      requestBody: { required: true, content: { "application/json": { schema: ref("CreateGenerationRequest") } } },
      responses: { "201": response("ImageGenerationJobViewEnvelope"), ...mediaErrors },
    },
  };
  doc.paths["/api/v1/admin/catalog/media/generations/{jobId}"] = {
    get: {
      security,
      description: "Authorized catalogue staff poll durable image-generation status. Candidate media IDs appear only after candidate rows are persisted.",
      parameters: [jobId],
      responses: { "200": response("ImageGenerationJobViewEnvelope"), ...mediaErrors },
    },
  };

  doc.paths["/api/v1/admin/catalog/media/{mediaId}/content"] = {
    get: {
      security,
      description: "Authenticated preview of Variety-controlled product media bytes, including private review candidates. This route is never a public storefront hotlink.",
      parameters: [mediaId],
      responses: {
        "200": { description:"Image bytes", content:{ "image/webp":{ schema:{type:"string",format:"binary"} }, "image/jpeg":{ schema:{type:"string",format:"binary"} }, "image/png":{ schema:{type:"string",format:"binary"} } } },
        ...mediaErrors,
      },
    },
  };

  const mediaAction = (
    description: string,
    responseSchema: "ProductMediaViewEnvelope" | "AdminProductMediaViewEnvelope",
    parameters: ParameterObject[],
    requestSchema?: string,
    requestRequired = true,
  ): OperationObject => ({
    security,
    description,
    parameters: [...parameters, csrf],
    ...(requestSchema ? {
      requestBody: {
        required: requestRequired,
        content: { "application/json": { schema: ref(requestSchema) } },
      },
    } : {}),
    responses: { "200": response(responseSchema), ...mediaErrors },
  });

  doc.paths["/api/v1/admin/catalog/media/{mediaId}/approve"] = {
    post: mediaAction(
      "Administrator-only approval. Promotes one private review candidate into immutable public Variety-controlled storage; it does not publish the product itself.",
      "ProductMediaViewEnvelope",
      [mediaId],
    ),
  };
  doc.paths["/api/v1/admin/catalog/media/{mediaId}/reject"] = {
    post: mediaAction(
      "Administrator-only rejection of a draft/review candidate. Rejected media is never storefront-visible.",
      "ProductMediaViewEnvelope",
      [mediaId],
    ),
  };
  doc.paths["/api/v1/admin/catalog/media/{mediaId}/archive"] = {
    post: mediaAction(
      "Administrator-only archival. Archiving the current featured media requires an approved same-product replacement or explicit null removal in the same transaction.",
      "ProductMediaViewEnvelope",
      [mediaId],
      "ArchiveProductMediaRequest",
      false,
    ),
  };
  doc.paths["/api/v1/admin/catalog/products/{productId}/media/featured"] = {
    post: mediaAction(
      "Administrator-only featured-image change. The target must be approved, active and owned by the product; null explicitly removes the featured image.",
      "AdminProductMediaViewEnvelope",
      [productId],
      "SetFeaturedMediaRequest",
    ),
  };
  doc.paths["/api/v1/admin/catalog/products/{productId}/media/reorder"] = {
    post: mediaAction(
      "Administrator-only gallery ordering. IDs must be unique approved active media owned by the product; omitted approved media is removed from the ordered gallery.",
      "AdminProductMediaViewEnvelope",
      [productId],
      "ReorderGalleryRequest",
    ),
  };
  doc.paths["/api/v1/admin/catalog/products/{productId}/media/brand-mode"] = {
    post: mediaAction(
      "Administrator-only audited override of branded/unbranded product classification used by future image-generation truth rules.",
      "AdminProductMediaViewEnvelope",
      [productId],
      "SetProductBrandModeRequest",
    ),
  };

  const logisticsNodeId: ParameterObject = { name: "nodeId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const logisticsLaneId: ParameterObject = { name: "laneId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const logisticsTemplateId: ParameterObject = { name: "templateId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const logisticsVersionId: ParameterObject = { name: "versionId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const logisticsRuleId: ParameterObject = { name: "ruleId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const shipmentId: ParameterObject = { name: "shipmentId", in: "path", required: true, schema: { type: "string", minLength: 1 } };
  const logisticsMutation = (description: string, requestSchema: string, responseSchema: string, parameters: ParameterObject[] = []): OperationObject =>
    authorityMutation(description, requestSchema, responseSchema, parameters);
  const logisticsBodylessMutation = (description: string, responseSchema: string, parameters: ParameterObject[] = []): OperationObject => ({
    security,
    description,
    parameters: [...parameters, replay, csrf],
    responses: authorityResponses(responseSchema),
  });

  doc.paths["/api/v1/admin/logistics/nodes"] = {
    get: readOperation("Administrator-only Logistics L1 node configuration read. Configuration does not prove shipment movement or physical custody.", "LogisticsNodeListEnvelope"),
    post: logisticsMutation("Administrator-only Logistics L1 node configuration creation. This does not move stock or prove shipment movement.", "CreateLogisticsNodeRequest", "LogisticsNodeViewEnvelope"),
  };
  doc.paths["/api/v1/admin/logistics/nodes/{nodeId}"] = {
    get: readOperation("Administrator-only Logistics L1 node configuration detail. Configuration is not shipment-location evidence.", "LogisticsNodeViewEnvelope", [logisticsNodeId]),
    post: logisticsMutation("Administrator-only Logistics L1 node configuration update. This does not move stock or record parcel arrival.", "UpdateLogisticsNodeRequest", "LogisticsNodeViewEnvelope", [logisticsNodeId]),
  };
  doc.paths["/api/v1/admin/logistics/nodes/{nodeId}/pickup-appointment-policy"] = {
    get: readOperation("Administrator-only centre collection appointment operating hours, service days, capacity, lead time and booking horizon. Configuration does not activate shipment execution.", "PickupAppointmentPolicyViewEnvelope", [logisticsNodeId]),
    post: logisticsMutation("Administrator-only audited centre appointment policy update. A disabled policy stops new bookings without modifying existing bookings. Does not override remote-pickup release flags.", "PickupAppointmentPolicyInput", "PickupAppointmentPolicyViewEnvelope", [logisticsNodeId]),
  };
  doc.paths["/api/v1/admin/logistics/nodes/{nodeId}/pickup-closures"] = {
    get: readOperation("Administrator-only local-calendar pickup centre closures. Closed days never alter booked appointments or delivery transport windows.", "PickupCentreClosureListEnvelope", [logisticsNodeId]),
    post: logisticsMutation("Administrator-only, replay-safe centre closure and reopening. Closing a date fails if customer appointments are already booked. No silent cancellation, inventory or payment changes.", "PickupCentreClosureInput", "PickupCentreClosureViewEnvelope", [logisticsNodeId]),
  };
  // Physical Returns R1: physical possession and inspection evidence only.
  // Nothing here creates a refund, restores stock, or marks COD as collected.
  const physicalReturnId:ParameterObject={
    name:"returnId",in:"path",required:true,
    schema:{type:"string",minLength:1},
  };
  const physicalReturnMutation=(description:string,input:string,output:string,parameters:ParameterObject[]=[]):OperationObject=>({
    security,description,parameters:[...parameters,replay,csrf],
    requestBody:{required:true,content:{"application/json":{schema:ref(input)}}},
    responses:authorityResponses(output),
  });
  // R3a: authenticated customer request history and final staff decisions.
  // These operations do not create a refund, stock lot or physical receipt.
  const returnClaimId:ParameterObject={name:"claimId",in:"path",required:true,
    schema:{type:"string",minLength:1}};
  const returnClaimOrderId:ParameterObject={name:"orderId",in:"path",required:true,
    schema:{type:"string",minLength:1}};
  doc.paths["/api/v1/account/return-claims"]={
    get:readOperation("Authenticated customer-only return requests; no refund/payment or physical stock authority.",
      "CustomerReturnClaimsListEnvelope",[
        {name:"page",in:"query",schema:{type:"integer",minimum:1,default:1}},
        {name:"perPage",in:"query",schema:{type:"integer",minimum:1,maximum:50,default:20}},
      ]),
    post:physicalReturnMutation(
      "Customer-owned completed order and stock-depletion proof required; request quantity is capped against all pending/accepted claims and actual physical returns. No refund is created.",
      "CustomerReturnClaimRequest","CustomerReturnClaimViewEnvelope"),
  };
  doc.paths["/api/v1/account/return-claims/orders/{orderId}/eligibility"]={
    get:readOperation("Authenticated customer-only source-order line balances; completed delivery, depletion and prior requests determine eligible units. No refund quote.",
      "CustomerReturnClaimEligibilityEnvelope",[returnClaimOrderId]),
  };
  doc.paths["/api/v1/account/return-claims/{claimId}"]={
    get:readOperation("Return request detail exclusively for its authenticated customer owner.",
      "CustomerReturnClaimViewEnvelope",[returnClaimId]),
  };
  doc.paths["/api/v1/account/return-claims/{claimId}/cancel"]={
    post:physicalReturnMutation(
      "Customer-only cancellation while requested. Rejected/accepted requests are final; no inventory or refund mutation.",
      "CustomerReturnClaimCancel","CustomerReturnClaimViewEnvelope",[returnClaimId]),
  };
  doc.paths["/api/v1/admin/return-claims"]={
    get:readOperation("Administrator-only paginated customer claim queue; no unverified refund projections.",
      "CustomerReturnClaimsListEnvelope",[
        {name:"page",in:"query",schema:{type:"integer",minimum:1,default:1}},
        {name:"perPage",in:"query",schema:{type:"integer",minimum:1,maximum:50,default:20}},
      ]),
  };
  doc.paths["/api/v1/admin/return-claims/{claimId}/decision"]={
    post:physicalReturnMutation(
      "Admin-only final accept/reject of pending customer claim, with required note and replay-safe audit. Acceptance is NOT physical receipt or money/refund approval.",
      "CustomerReturnClaimDecision","CustomerReturnClaimViewEnvelope",[returnClaimId]),
  };
  doc.paths["/api/v1/cashier/pos/workspace"]={
    get:readOperation(
      "Cashier-only read of current assigned active branches, open till codes and own completed cash-sale summaries. No drawer balances, customer identity, stock reservations, sale mutations, refund or payment authority. All branch and ownership filters are enforced by the server.",
      "CashierWorkspaceEnvelope"),
  };
  doc.paths["/api/v1/admin/pos/customers"] = {
    get: readOperation(
      "Default-OFF, rate-limited cashier/admin registered customer selector. A cashier is restricted to registered customers with completed POS sales in currently granted active branches. At most 15 rows; returns only ID, name and last four phone digits; no email, full phone, password, transaction, or account roster.",
      "PosCustomerSearchResultEnvelope", [
        { name: "q", in: "query", required: true, schema: { type: "string", minLength: 2, maxLength: 80 } },
      ]),
  };
  // POS P0a: administrator-only cash-drawer session preparation. These
  // operations do not create sale/payment authority or decrement stock.
  const tillId:ParameterObject={name:"sessionId",in:"path",required:true,
    schema:{type:"string",minLength:1}};
  // P0b1 previews use online checkout's exact pricing and available-to-sell stock.
  // POST contains item lines but deliberately has no idempotency key: no mutation.
  doc.paths["/api/v1/admin/pos/quote"]={
    post:{
      security,
      description:"Admin-only quote for one open till at the shared commerce stock location. No order, reservation, cash movement, captured payment or handover. Availability is a non-binding snapshot.",
      parameters:[csrf],
      requestBody:{required:true,content:{"application/json":{schema:ref("PosQuoteRequest")}}},
      responses:authorityResponses("PosQuoteViewEnvelope"),
    },
  };
  // P0b2: temporary stock holds allocated through the same lot engine
  // as storefront checkout; they cannot be paid, handed over or invoiced.
  const posHoldId:ParameterObject={
    name:"holdId",in:"path",required:true,schema:{type:"string",format:"uuid"},
  };
  // P0c1: physical cash only. Atomic stock handover and immutable
  // till cash evidence. Never represent this as electronic settlement.
  const posSaleId:ParameterObject={
    name:"saleId",in:"path",required:true,schema:{type:"string",format:"uuid"},
  };
  doc.paths["/api/v1/admin/pos/cash-sales"]={
    get:readOperation("Administrator-only completed physical CASH sales and immutable receipt facts.",
      "PosCashSaleListEnvelope"),
    post:physicalReturnMutation(
      "One-time, cash-counted sale and physical handover of a reserved POS cart. Requires cash count and handover attestation; no MoMo/card claim or tax invoice.",
      "PosCashSaleComplete","PosCashSaleViewEnvelope"),
  };
  doc.paths["/api/v1/admin/pos/cash-sales/history"]={
    get:readOperation(
      "Administrator-only read-only history of physical cash sales, bounded to 50 records per keyset page. Cursor encodes timestamp and sale ID; no settlement, refund, tax invoice, mutation or unbounded export.",
      "PosCashSaleHistoryPageEnvelope",[
        {name:"cursor",in:"query",required:false,
          schema:{type:"string",minLength:1,maxLength:256,pattern:"^[A-Za-z0-9_-]+$"}},
        {name:"limit",in:"query",required:false,
          schema:{type:"integer",minimum:1,maximum:50,default:25}},
      ]),
  };
  doc.paths["/api/v1/admin/pos/cash-sales/{saleId}"]={
    get:readOperation("Administrator-only cash sale receipt facts, original server price snapshots and stock depletion reference.",
      "PosCashSaleViewEnvelope",[posSaleId]),
  };
  doc.paths["/api/v1/admin/pos/cash-sales/{saleId}/print"]={
    get:{
      security,
      description:"Administrator-only, no-store 80mm HTML cash receipt using immutable product labels as at sale completion. Internal cash confirmation only; NOT a tax invoice.",
      parameters:[posSaleId],
      responses:{
        "200":{
          description:"Escaped, print-ready HTML receipt without active scripts or external resources.",
          content:{"text/html":{schema:{type:"string"}}},
        },
        "401":errorResponse,
        "403":errorResponse,
        "404":errorResponse,
        "409":errorResponse,
        "503":errorResponse,
      },
    },
  };
  doc.paths["/api/v1/admin/pos/holds"]={
    get:readOperation("Administrator-only recent POS cart reservations. No payment or sale authority.",
      "PosHoldListEnvelope"),
    post:physicalReturnMutation(
      "Reserve up to five minutes of shared online/counter inventory in one open till. No order, tender, printed receipt, or physical handover.",
      "PosHoldCreate","PosHoldViewEnvelope"),
  };
  doc.paths["/api/v1/admin/pos/holds/{holdId}"]={
    get:readOperation("Administrator-only POS reservation status and exact immutable server-priced lines.",
      "PosHoldViewEnvelope",[posHoldId]),
  };
  doc.paths["/api/v1/admin/pos/holds/{holdId}/release"]={
    post:physicalReturnMutation(
      "Release a POS cart reservation, or record its expiry. No refund, cash or stock receipt.",
      "PosHoldRelease","PosHoldViewEnvelope",[posHoldId]),
  };
  doc.paths["/api/v1/admin/pos/tills"]={
    get:readOperation(
      "Administrator-only till records; preliminary drawer movements exclude POS sales and merchant settlements.",
      "CashierTillListEnvelope"),
    post:physicalReturnMutation(
      "Administrator-only idempotent till opening at an active location. Feature gate is default OFF; this does not confirm payment or reserve goods.",
      "CashierTillOpen","CashierTillSessionViewEnvelope"),
  };
  doc.paths["/api/v1/admin/pos/tills/{sessionId}"]={
    get:readOperation("Administrator-only immutable till detail, including cash movements but no sale totals.",
      "CashierTillSessionViewEnvelope",[tillId]),
  };
  doc.paths["/api/v1/admin/pos/tills/{sessionId}/reconciliation.csv"]={
    get:{
      security,
      description:"Administrator-only, no-store CSV export of the same read-only cash drawer reconciliation. Amounts are exact integer pesewas and dynamic text is spreadsheet-formula protected. Not verified electronic settlement, refunds, tax, or bank/GL data.",
      parameters:[tillId],
      responses:{
        "200":{
          description:"UTF-8 CSV, one metric/value per row and up to 20 recent cash-sale references; aggregates include all completed cash sales.",
          content:{"text/csv":{schema:{type:"string"}}},
        },
        "401":errorResponse,
        "403":errorResponse,
        "404":errorResponse,
        "409":errorResponse,
        "503":errorResponse,
      },
    },
  };
  doc.paths["/api/v1/admin/pos/tills/{sessionId}/reconciliation"]={
    get:readOperation("Administrator-only, read-only same-snapshot CASH drawer reconciliation: opening float, manual cash in/out/drops, completed counter cash sales, recent receipt references, active holds and any closing difference. Excludes electronic payments, refunds, tax and general ledger.",
      "PosTillReconciliationViewEnvelope",[tillId]),
  };
  doc.paths["/api/v1/admin/pos/tills/{sessionId}/movements"]={
    post:physicalReturnMutation("Administrator-only cash-in/out/drop recording with immutable evidence and replay safety; no POS payment truth.",
      "CashierTillMove","CashierTillSessionViewEnvelope",[tillId]),
  };
  doc.paths["/api/v1/admin/pos/tills/{sessionId}/close"]={
    post:physicalReturnMutation("Administrator-only preliminary drawer close using float and cash movements only; this explicitly excludes sales and is not full financial reconciliation.",
      "CashierTillClose","CashierTillSessionViewEnvelope",[tillId]),
  };
  doc.paths["/api/v1/admin/physical-returns"]={
    get:readOperation("Administrator-only physical return receipts with bounded pagination and optional source order filter; never a customer-facing refund promise.","PhysicalReturnListEnvelope",[
      {name:"orderId",in:"query",schema:{type:"string"}},
      {name:"page",in:"query",schema:{type:"integer",minimum:1,default:1}},
      {name:"perPage",in:"query",schema:{type:"integer",minimum:1,maximum:50,default:20}},
    ]),
    post:physicalReturnMutation("Administrator-only, exactly-once staff physical intake. Requires completed stock-depleted order and prevents over-return across receipts. No sellable inventory or money mutation.","PhysicalReturnReceive","PhysicalReturnViewEnvelope"),
  };
  doc.paths["/api/v1/admin/physical-returns/{returnId}"]={
    get:readOperation("Administrator-only immutable return receipt, original quantities and inspection outcomes. No stock claim implied.","PhysicalReturnViewEnvelope",[physicalReturnId]),
  };
  doc.paths["/api/v1/admin/physical-returns/items/{itemId}/quarantine"]={
    post:physicalReturnMutation(
      "Administrator-only, idempotent storage of inspected returned goods in quarantined inventory. Requires single original depleted lot; creates non-saleable lot, immutable custody and a balancing inventory receipt. No resale, automatic restock approval, refund, payout or customer financial claim.",
      "PhysicalReturnQuarantineRequest","PhysicalReturnCustodyViewEnvelope",
      [{name:"itemId",in:"path",required:true,schema:{type:"string",minLength:1}}],
    ),
  };
  doc.paths["/api/v1/admin/physical-returns/items/{itemId}/resale-review"]={
    post:physicalReturnMutation(
      "Admin-only non-food factory-sealed returned-goods safety proposal: audited, immutable evidence; original quarantine and saleable inventory remain unchanged. Requires an explicitly allowlisted variant, approved non-food category, verified intact seal and source expiry at least 30 days ahead.",
      "PhysicalReturnResalePropose","PhysicalReturnResaleReviewViewEnvelope",
      [{name:"itemId",in:"path",required:true,schema:{type:"string",minLength:1}}],
    ),
  };
  doc.paths["/api/v1/admin/physical-returns/items/{itemId}/resale-decision"]={
    post:physicalReturnMutation(
      "Independent second administrator must approve or reject a pending review. Approval atomically transfers all held quantity from immutable quarantine into a new, traceable regular lot; no refund, COD collection or external payment action.",
      "PhysicalReturnResaleDecision","PhysicalReturnResaleReviewViewEnvelope",
      [{name:"itemId",in:"path",required:true,schema:{type:"string",minLength:1}}],
    ),
  };
  doc.paths["/api/v1/admin/physical-returns/{returnId}/inspect"]={
    post:physicalReturnMutation("Administrator-only terminal inspection into quarantine or destroy. Receipt evidence is immutable; no automatic stock restoration or refund.","PhysicalReturnInspect","PhysicalReturnViewEnvelope",[physicalReturnId]),
  };
  doc.paths["/api/v1/admin/logistics/lanes"] = {
    get: readOperation("Administrator-only Logistics L1 network-lane configuration read. A configured lane does not prove provider connectivity or a shipment transfer.", "LogisticsLaneListEnvelope"),
    post: logisticsMutation("Administrator-only Logistics L1 network-lane configuration creation. This does not move or hand over any shipment.", "CreateLogisticsLaneRequest", "LogisticsLaneViewEnvelope"),
  };
  doc.paths["/api/v1/admin/logistics/lanes/{laneId}"] = {
    get: readOperation("Administrator-only Logistics L1 network-lane configuration detail. Configuration does not prove route execution.", "LogisticsLaneViewEnvelope", [logisticsLaneId]),
    post: logisticsMutation("Administrator-only Logistics L1 network-lane configuration update. This does not record departure, arrival or provider evidence.", "UpdateLogisticsLaneRequest", "LogisticsLaneViewEnvelope", [logisticsLaneId]),
  };
  doc.paths["/api/v1/admin/logistics/workflows"] = {
    get: readOperation("Administrator-only Logistics L1 workflow configuration read. Workflow stages are presentation/configuration and do not prove runtime shipment events.", "DeliveryWorkflowListEnvelope"),
    post: logisticsMutation("Administrator-only Logistics L1 workflow-template creation with an initial draft. It does not record customer or shipment milestones.", "CreateDeliveryWorkflowRequest", "DeliveryWorkflowViewEnvelope"),
  };
  doc.paths["/api/v1/admin/logistics/workflows/{templateId}"] = {
    get: readOperation("Administrator-only Logistics L1 workflow configuration detail with immutable published history.", "DeliveryWorkflowViewEnvelope", [logisticsTemplateId]),
  };
  doc.paths["/api/v1/admin/logistics/workflows/{templateId}/drafts"] = {
    post: logisticsBodylessMutation("Administrator-only Logistics L1 draft clone of the current published workflow configuration. No shipment state is changed.", "DeliveryWorkflowVersionViewEnvelope", [logisticsTemplateId]),
  };
  doc.paths["/api/v1/admin/logistics/workflows/{templateId}/versions/{versionId}"] = {
    post: logisticsMutation("Administrator-only Logistics L1 draft workflow configuration save with optimistic revision protection. This does not prove runtime events.", "SaveDeliveryWorkflowDraftRequest", "DeliveryWorkflowVersionViewEnvelope", [logisticsTemplateId, logisticsVersionId]),
  };
  doc.paths["/api/v1/admin/logistics/workflows/{templateId}/publish"] = {
    post: logisticsMutation("Administrator-only Logistics L1 workflow publication. Publication makes configuration selectable; it does not move a shipment or notify a customer.", "PublishDeliveryWorkflowRequest", "DeliveryWorkflowViewEnvelope", [logisticsTemplateId]),
  };
  doc.paths["/api/v1/admin/logistics/route-rules"] = {
    get: readOperation("Administrator-only Logistics L1 route-rule configuration read. Rules are plans, not shipment movement evidence.", "DeliveryRouteRuleListEnvelope"),
    post: logisticsMutation("Administrator-only Logistics L1 inactive route-rule configuration creation. The server owns activation and selection authority.", "CreateDeliveryRouteRuleRequest", "DeliveryRouteRuleViewEnvelope"),
  };
  doc.paths["/api/v1/admin/logistics/route-rules/{ruleId}"] = {
    get: readOperation("Administrator-only Logistics L1 route-rule configuration detail.", "DeliveryRouteRuleViewEnvelope", [logisticsRuleId]),
    post: logisticsMutation("Administrator-only Logistics L1 inactive route-rule configuration update or explicit deactivation. It does not move shipments.", "UpdateDeliveryRouteRuleRequest", "DeliveryRouteRuleViewEnvelope", [logisticsRuleId]),
  };
  doc.paths["/api/v1/admin/logistics/route-rules/{ruleId}/activate"] = {
    post: logisticsMutation("Administrator-only Logistics L1 route-rule activation with dependency and ambiguity preflight. Activation does not prove route execution.", "ActivateDeliveryRouteRuleRequest", "DeliveryRouteRuleViewEnvelope", [logisticsRuleId]),
  };
  doc.paths["/api/v1/admin/logistics/route-rules/simulate"] = {
    post: {
      security,
      description: "Administrator-only Logistics L1 route configuration simulation. It is diagnostic only and does not move a shipment, persist selection, call a courier provider or prove runtime movement.",
      parameters: [csrf],
      requestBody: { required: true, content: { "application/json": { schema: ref("RouteSimulationRequest") } } },
      responses: authorityResponses("RouteSimulationResponseEnvelope"),
    },
  };

  doc.paths["/api/v1/admin/logistics/shipments"] = {
    get: readOperation("Administrator-only bounded Logistics L2 shipment execution list. This is operational evidence, not customer tracking or financial authority.", "ShipmentListResponseEnvelope", [
      { name: "page", in: "query", schema: { type: "integer", minimum: 1, maximum: 1000000, default: 1 } },
      { name: "perPage", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 25 } },
      { name: "status", in: "query", schema: json(shipmentStatusSchema) },
    ]),
  };
  doc.paths["/api/v1/admin/logistics/shipments/{shipmentId}"] = {
    get: readOperation("Administrator-only Logistics L2 shipment detail with immutable route snapshots, movement events and server-derived actions.", "ShipmentDetailViewEnvelope", [shipmentId]),
  };
  doc.paths["/api/v1/admin/logistics/orders/{orderId}/plan"] = {
    post: logisticsMutation("Administrator-only Logistics L2 legacy-order planning. The server resolves and snapshots the route; clients cannot submit stops or lanes.", "PlanShipmentRequest", "ShipmentActionResponseEnvelope", [orderId]),
  };
  doc.paths["/api/v1/admin/logistics/shipments/{shipmentId}/depart"] = {
    post: logisticsMutation("Administrator-only Logistics L2 departure evidence for the exact server-selected ready leg. It does not mutate inventory or payment authority.", "ShipmentDepartRequest", "ShipmentActionResponseEnvelope", [shipmentId]),
  };
  doc.paths["/api/v1/admin/logistics/shipments/{shipmentId}/arrive"] = {
    post: logisticsMutation("Administrator-only Logistics L2 arrival evidence for the exact active leg and destination stop.", "ShipmentArriveRequest", "ShipmentActionResponseEnvelope", [shipmentId]),
  };
  doc.paths["/api/v1/admin/logistics/shipments/{shipmentId}/reroute"] = {
    post: logisticsMutation("Administrator-only Logistics L2 reroute request. The server resolves a replacement route and preserves prior route revisions; clients cannot submit route graphs.", "ShipmentRerouteRequest", "ShipmentActionResponseEnvelope", [shipmentId]),
  };
  doc.paths["/api/v1/admin/logistics/shipments/{shipmentId}/collect"] = {
    post: logisticsMutation("Administrator-only verified customer collection at the shipment's terminal pickup node. Requires confirmed payment, code and physical ID attestation, appends an immutable private receipt and customer-safe event. Does not collect payment, modify stock or create a delivery job.", "PickupCollectRequest", "PickupCollectResponseEnvelope", [shipmentId]),
  };
  doc.paths["/api/v1/admin/logistics/shipments/{shipmentId}/checkpoints"] = {
    post: logisticsMutation("Administrator-only informational Logistics L2 checkpoint. It appends evidence without changing shipment movement, custody, inventory or payment truth.", "ShipmentCheckpointRequest", "ShipmentActionResponseEnvelope", [shipmentId]),
  };

  doc.paths["/api/v1/admin/fulfilment"] = {
    get: {
      security,
      description: "Administrator-only bounded fulfilment queue with operational blockers and server-derived next actions.",
      parameters: [
        { name: "page", in: "query", schema: { type: "integer", minimum: 1, maximum: 1000000, default: 1 } },
        { name: "perPage", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 25 } },
        { name: "status", in: "query", schema: { type: "string", enum: ["awaiting_confirmation", "confirmed", "picking", "packed", "dispatched", "delivered", "ready_for_collection", "collected", "cancelled"] } },
      ],
      responses: { "200": response("FulfilmentQueueResponseEnvelope"), "400": errorResponse, "401": errorResponse, "403": errorResponse, "500": errorResponse, "503": errorResponse },
    },
  };
  doc.paths["/api/v1/admin/fulfilment/orders/{orderId}"] = {
    get: {
      security,
      description: "Administrator-only fulfilment detail with reservation-lot provenance, pick state, timeline, blockers and safe next actions.",
      parameters: [orderId],
      responses: { "200": response("FulfilmentDetailResponseEnvelope"), "401": errorResponse, "403": errorResponse, "404": errorResponse, "500": errorResponse, "503": errorResponse },
    },
  };
  doc.paths["/api/v1/admin/fulfilment/orders/{orderId}/confirm"] = {
    post: mutation(
      "Administrator-only confirmation command. Creates the operational fulfilment run without consuming physical or reserved stock.",
      "FulfilmentConfirmRequest",
    ),
  };
  doc.paths["/api/v1/admin/fulfilment/orders/{orderId}/start-picking"] = {
    post: mutation(
      "Administrator-only start-picking command. Advances operational state without consuming stock.",
      "FulfilmentStartPickingRequest",
    ),
  };
  doc.paths["/api/v1/admin/fulfilment/orders/{orderId}/recover-reservation"] = {
    post: mutation(
      "Administrator-only idempotent recovery of a wholly expired verified paid reservation before packing. Rechecks original payment and stock location; never creates a new charge or overrides recorded physical picks.",
      "FulfilmentStartPickingRequest",
    ),
  };
  doc.paths["/api/v1/admin/fulfilment/orders/{orderId}/picks/{reservationId}"] = {
    put: mutation(
      "Administrator-only idempotent pick recording/correction against one Inventory-owned reservation and its immutable lot provenance. Picking never depletes stock.",
      "FulfilmentPickRequest",
      [{ name: "reservationId", in: "path", required: true, schema: { type: "string", minLength: 1 } }],
    ),
  };
  doc.paths["/api/v1/admin/fulfilment/orders/{orderId}/pack"] = {
    post: mutation(
      "Administrator-only pack command. Requires exact complete picks and preserves physical/reserved stock until handover.",
      "FulfilmentPackRequest",
    ),
  };
  doc.paths["/api/v1/admin/fulfilment/orders/{orderId}/handover"] = {
    post: mutation(
      "Administrator-only irreversible handover boundary. Inventory consumes the order reservation and physical lot stock exactly once, atomically recording depletion provenance. Delivery COD authorization is policy-only here; cash collection and remittance remain outside this authority.",
      "FulfilmentHandoverRequest",
    ),
  };

  doc.paths["/api/v1/admin/dispatch"] = { get: readOperation("Administrator-only bounded dispatch queue after authoritative fulfilment handover. Assignment and delivery operations never deplete stock again.", "DispatchQueueResponseEnvelope", [
    { name: "page", in: "query", schema: { type: "integer", minimum: 1, maximum: 1000000, default: 1 } },
    { name: "perPage", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 25 } },
    { name: "status", in: "query", schema: { type: "string", enum: ["unassigned", "assigned", "accepted", "picked_up", "out_for_delivery", "delivered", "failed", "rescheduled", "return_to_store"] } },
  ]) };
  doc.paths["/api/v1/admin/dispatch/cod-exceptions"] = {
    get: readOperation(
      "Administrator-only, read-only COD exception queue. Gross order face values are not verified collected cash, rider liabilities or remittances. Delivery proof and payment status do not settle COD; no external payment action or stock mutation occurs.",
      "CodExceptionInboxEnvelope", [
        { name: "page", in: "query", schema: { type: "integer", minimum: 1, maximum: 1000000, default: 1 } },
        { name: "perPage", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 25 } },
        { name: "phase", in: "query", schema: { type: "string", enum: ["all", "delivered", "in_transit"], default: "all" } },
        { name: "evidence", in: "query", schema: { type: "string", enum: ["all", "rider_declared_unverified", "not_recorded_in_variety"], default: "all" } },
      ]),
  };
  doc.paths["/api/v1/admin/dispatch/cod-declarations/{declarationId}/supervisor-counts"] = {
    post: authorityMutation(
      "Default-disabled administrator-only independent physical cash count attestation. Two DISTINCT administrators may each record one immutable witnessed count. Even matching counts are not accepted cash, payment, rider debt, refund, settlement or remittance.",
      "CodSupervisorCountRequest", "CodSupervisorCountViewEnvelope", [{ name: "declarationId", in: "path", required: true, schema: { type: "string", minLength: 1 } }],
    ),
  };
  doc.paths["/api/v1/admin/dispatch/jobs/{jobId}"] = { get: readOperation("Administrator-only delivery job detail with custody, proof metadata, timeline, blockers and server-derived actions.", "DispatchJobDetailResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/admin/dispatch/orders/{orderId}/assign"] = { post: authorityMutation("Administrator-only assignment after fulfilment handover. This operation does not change inventory or payment state.", "DispatchAssignRequest", "DispatchActionResponseEnvelope", [orderId]) };
  doc.paths["/api/v1/admin/dispatch/jobs/{jobId}/unassign"] = { post: authorityMutation("Administrator-only custody-safe pre-pickup unassignment.", "DispatchUnassignRequest", "DispatchActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/admin/dispatch/jobs/{jobId}/reassign"] = { post: authorityMutation("Administrator-only custody-safe rider or manual-provider reassignment.", "DispatchReassignRequest", "DispatchActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/admin/dispatch/jobs/{jobId}/reschedule"] = { post: authorityMutation("Administrator-only reschedule of a failed delivery without inventory reversal.", "DispatchRescheduleRequest", "DispatchActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/admin/dispatch/jobs/{jobId}/return-to-store"] = { post: authorityMutation("Administrator-only return-to-store instruction. Goods remain outside sellable inventory pending future Returns inspection.", "DispatchReturnRequest", "DispatchActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/admin/dispatch/jobs/{jobId}/returned-to-store"] = { post: authorityMutation("Administrator-only acknowledgement that goods physically returned to store. This does not restock inventory.", "DispatchReturnedRequest", "DispatchActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/admin/dispatch/jobs/{jobId}/provider-transition"] = { post: authorityMutation("Administrator-only manually evidenced courier-provider milestone. No live provider network call is made.", "DispatchProviderTransitionRequest", "DispatchActionResponseEnvelope", [jobId]) };

  doc.paths["/api/v1/admin/riders"] = { get: readOperation("Administrator-only rider fleet with declared availability and server-derived busy state.", "DispatchRiderFleetResponseEnvelope") };
  doc.paths["/api/v1/admin/riders/{riderProfileId}"] = { get: readOperation("Administrator-only rider operational profile detail.", "DispatchRiderDetailResponseEnvelope", [riderProfileId]) };
  doc.paths["/api/v1/admin/riders/{riderProfileId}/availability"] = { put: authorityMutation("Administrator-only rider declared availability change. Busy remains derived from active delivery ownership.", "RiderAvailabilityRequest", "RiderAvailabilityResponseEnvelope", [riderProfileId]) };

  doc.paths["/api/v1/rider/me"] = { get: readOperation("Rider-only authenticated self profile. Identity comes from the session, never a browser-supplied rider id.", "RiderSelfResponseEnvelope") };
  doc.paths["/api/v1/rider/me/availability"] = { put: authorityMutation("Rider-only declared availability change for the authenticated rider.", "RiderAvailabilityRequest", "RiderAvailabilityResponseEnvelope") };
  doc.paths["/api/v1/rider/jobs"] = { get: readOperation("Rider-only jobs for the authenticated rider. Use scope=history for completed/returned history without a separate identity-bearing route.", "RiderJobsResponseEnvelope", [
    { name: "scope", in: "query", schema: { type: "string", enum: ["active", "history"], default: "active" } },
  ]) };
  doc.paths["/api/v1/rider/jobs/{jobId}"] = { get: readOperation("Rider-only owned job detail; guessed foreign job identifiers are not disclosed.", "RiderJobResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/rider/jobs/{jobId}/accept"] = { post: authorityMutation("Rider-only acceptance of the authenticated rider's assigned job.", "RiderAcceptRequest", "RiderActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/rider/jobs/{jobId}/pickup"] = { post: authorityMutation("Rider-only physical pickup acknowledgement. Stock was already consumed at fulfilment handover and is not deducted here.", "RiderPickupRequest", "RiderActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/rider/jobs/{jobId}/out-for-delivery"] = { post: authorityMutation("Rider-only transition to out for delivery for the authenticated rider's job.", "RiderOutRequest", "RiderActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/rider/jobs/{jobId}/deliver"] = { post: authorityMutation("Rider-only delivery completion with server-allowed proof. COD payment state is not settled by this delivery action.", "RiderDeliverRequest", "RiderActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/rider/jobs/{jobId}/cod-cash-declaration"] = {
    post: authorityMutation(
      "Feature-gated rider-only immutable self-declaration of exact physical COD cash counted and held after completed verified delivery. NOT verified payment capture, rider liability, supervisor reconciliation, remittance, refund, or order payment-state change.",
      "CodCashDeclarationRequest", "CodCashDeclarationViewEnvelope", [jobId],
    ),
  };
  doc.paths["/api/v1/rider/jobs/{jobId}/fail"] = { post: authorityMutation("Rider-only delivery failure with a bounded reason. Failure neither restores stock nor changes payment truth.", "RiderFailRequest", "RiderActionResponseEnvelope", [jobId]) };
  doc.paths["/api/v1/rider/jobs/{jobId}/notes"] = { post: authorityMutation("Rider-only idempotent operational note for the authenticated rider's job.", "RiderNoteRequest", "RiderActionResponseEnvelope", [jobId]) };

  // Restricted staff invitation / branch-grant authority. Default OFF.
  // All requests are authenticated except the one-time code redemption.
  doc.paths["/api/v1/admin/staff"] = {
    get: readOperation("Administrator-only staff list and current branch grants; no password hashes.", "StaffListEnvelope"),
  };
  doc.paths["/api/v1/admin/staff/invitations"] = {
    post: {
      security,
      description: "Administrator-only one-time, 48-hour cashier invitation. Activation code is returned once; only a digest is persisted. The account remains inactive until accepted.",
      parameters: [csrf],
      requestBody: { required: true, content: { "application/json": { schema: ref("InviteCashierRequest") } } },
      responses: authorityResponses("IssuedCashierInvitationEnvelope"),
    },
  };
  doc.paths["/api/v1/auth/staff-invitations/accept"] = {
    post: {
      security: [],
      description: "Approved-Origin single-use staff activation for legacy cashier invitations or approved recruitment/direct hiring provenance; staff-selected password, 15-minute IP throttle. No authenticated session issued.",
      requestBody: { required: true, content: { "application/json": { schema: ref("AcceptCashierInvitationRequest") } } },
      responses: authorityResponses("CashierInvitationAcceptedEnvelope"),
    },
  };
  doc.paths["/api/v1/admin/staff/{staffId}/actions"] = {
    post: {
      security,
      description: "Administrator-only location reassignment for existing cashiers and inventory managers; suspension/reactivation remains cashier-only. Revokes the account's active sessions.",
      parameters: [
        { name: "staffId", in: "path", required: true, schema: { type: "string", minLength: 1 } },
        csrf,
      ],
      requestBody: { required: true, content: { "application/json": { schema: ref("ManageCashierRequest") } } },
      responses: authorityResponses("StaffRowEnvelope"),
    },
  };
  doc.paths["/api/v1/auth/password-reset/request"] = {
    post: {
      security: [],
      description: "Opt-in email password recovery, account-neutral response and Origin+IP throttling. Password reset URL is only sent by configured mail gateway.",
      requestBody: { required: true, content: { "application/json": { schema: ref("PasswordResetRequest") } } },
      responses: authorityResponses("PasswordRecoveryNoticeEnvelope"),
    },
  };
  doc.paths["/api/v1/auth/password-reset/complete"] = {
    post: {
      security: [],
      description: "Opt-in, single-use credential reset via browser fragment token; consumed atomically with password update and all-session revocation.",
      requestBody: { required: true, content: { "application/json": { schema: ref("PasswordResetComplete") } } },
      responses: authorityResponses("PasswordRecoveryNoticeEnvelope"),
    },
  };
  doc.paths["/api/v1/inventory/adjustments/lots"] = {
    get: readOperation("Server-scoped active branch and lot selection for supervised stock corrections. No customer or financial information, max 150 lots. Feature default OFF.", "StockAdjustmentLotOptionsEnvelope", [
      {name:"locationId",in:"query",required:false,schema:{type:"string",minLength:1,maxLength:128}},
      {name:"q",in:"query",required:false,schema:{type:"string",maxLength:120}},
    ]),
  };
  doc.paths["/api/v1/inventory/adjustments"] = {
    get: readOperation(
      "Administrator and assigned inventory-manager adjustment history for an active branch. Default OFF.",
      "StockAdjustmentHistoryEnvelope", [
        { name: "locationId", in: "query", required: false,
          schema: { type: "string", minLength: 1, maxLength: 128 } },
      ]),
  };
  doc.paths["/api/v1/inventory/adjustments/create"] = {
    post: {
      security,
      description: "Maker-only audited physical lot correction request with actor-scoped idempotency. Does not change stock until independently approved. Default OFF.",
      parameters: [replay, csrf],
      requestBody: { required: true, content: {
        "application/json": { schema: ref("StockAdjustmentRequest") },
      } },
      responses: authorityResponses("StockAdjustmentOutcomeEnvelope"),
    },
  };
  doc.paths["/api/v1/inventory/adjustments/decide"] = {
    post: {
      security,
      description: "Independent administrator decision; requester cannot approve or reject own request. Approval atomically checks active stock reservations and writes stock movement, audit and outbox. Default OFF.",
      parameters: [csrf],
      requestBody: { required: true, content: {
        "application/json": { schema: ref("StockAdjustmentDecide") },
      } },
      responses: authorityResponses("StockAdjustmentOutcomeEnvelope"),
    },
  };
  doc.paths["/api/v1/orders/{orderId}"].post = {
    security: [{ cookieAuth: [] }, { bearerAuth: [] }, { guestAuth: [] }],
    description: "Owner-scoped Hubtel status refresh for the existing pending payment attempt. Requires customer or owning guest credentials, CSRF for cookie mutations, and server-side provider evidence. Rate-limited; never initiates a new payment.",
    parameters: [orderId, csrf],
    responses: authorityResponses("PublicOrderEnvelope"),
  };
  Object.assign(schemas, {
  "OrderEmailUpdatesAction": {
    "oneOf": [
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "action"
        ],
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "request"
            ]
          }
        }
      },
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "action",
          "challengeId",
          "code"
        ],
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "verify"
            ]
          },
          "challengeId": {
            "type": "string",
            "format": "uuid"
          },
          "code": {
            "type": "string",
            "pattern": "^\\d{6}$"
          }
        }
      },
      {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "action"
        ],
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "revoke"
            ]
          }
        }
      }
    ]
  },
  "OrderEmailUpdatesStatusEnvelope": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "ok",
      "data"
    ],
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "state",
          "verificationAvailable"
        ],
        "properties": {
          "state": {
            "type": "string",
            "enum": [
              "not_requested",
              "verification_required",
              "verified",
              "revoked"
            ]
          },
          "verificationAvailable": {
            "type": "boolean"
          }
        }
      }
    }
  },
  "OrderEmailUpdatesResultEnvelope": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "ok",
      "data"
    ],
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "oneOf": [
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "verified"
            ],
            "properties": {
              "verified": {
                "type": "boolean",
                "enum": [
                  true
                ]
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "verified",
              "challengeId",
              "expiresAt"
            ],
            "properties": {
              "verified": {
                "type": "boolean",
                "enum": [
                  false
                ]
              },
              "challengeId": {
                "type": "string",
                "format": "uuid"
              },
              "expiresAt": {
                "type": "string",
                "format": "date-time"
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "revoked"
            ],
            "properties": {
              "revoked": {
                "type": "boolean",
                "enum": [
                  true
                ]
              }
            }
          }
        ]
      }
    }
  }
});
  doc.paths["/api/v1/orders/{orderId}/email-updates"] = {
    get: {
      security: [{ cookieAuth: [] }, { bearerAuth: [] }, { guestAuth: [] }],
      description: "Owner-only order email preference status. Does not expose the mailbox or verification secret.",
      parameters: [orderId],
      responses: authorityResponses("OrderEmailUpdatesStatusEnvelope"),
    },
    post: {
      security: [{ cookieAuth: [] }, { bearerAuth: [] }, { guestAuth: [] }],
      description: "Owner-only email verification request, code verification or consent revocation. Uses the order contact snapshot; no caller-supplied destination. Requires CSRF for cookie mutations.",
      parameters: [orderId, csrf],
      requestBody: { required: true, content: { "application/json": { schema: ref("OrderEmailUpdatesAction") } } },
      responses: authorityResponses("OrderEmailUpdatesResultEnvelope"),
    },
  };
  Object.assign(schemas, {
  "OrderSmsUpdatesAction": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "action"
    ],
    "properties": {
      "action": {
        "type": "string",
        "enum": [
          "revoke"
        ]
      }
    }
  },
  "OrderSmsUpdatesStatusEnvelope": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "ok",
      "data"
    ],
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "state"
        ],
        "properties": {
          "state": {
            "type": "string",
            "enum": [
              "not_requested",
              "requested",
              "revoked"
            ]
          }
        }
      }
    }
  },
  "OrderSmsUpdatesResultEnvelope": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "ok",
      "data"
    ],
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "revoked"
        ],
        "properties": {
          "revoked": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        }
      }
    }
  }
});
  doc.paths["/api/v1/orders/{orderId}/sms-updates"] = {
    get: {
      security: [{ cookieAuth: [] }, { bearerAuth: [] }, { guestAuth: [] }],
      description: "Owner-only order SMS preference status without recipient information.",
      parameters: [orderId],
      responses: authorityResponses("OrderSmsUpdatesStatusEnvelope"),
    },
    post: {
      security: [{ cookieAuth: [] }, { bearerAuth: [] }, { guestAuth: [] }],
      description: "Owner-only, idempotent SMS consent revocation; requires CSRF for cookie mutations. Does not change payment or fulfilment.",
      parameters: [orderId, csrf],
      requestBody: { required: true, content: { "application/json": { schema: ref("OrderSmsUpdatesAction") } } },
      responses: authorityResponses("OrderSmsUpdatesResultEnvelope"),
    },
  };
  // Recruitment routes have explicit request/response authority and match the checked-in snapshot.
  Object.assign(doc.components!.schemas!, {
  "RecruitmentVacancyInput": {
    "type": "object",
    "properties": {
      "title": {
        "type": "string",
        "minLength": 3,
        "maxLength": 120
      },
      "role": {
        "type": "string",
        "enum": [
          "rider",
          "cashier",
          "inventory_manager"
        ]
      },
      "locationId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      },
      "description": {
        "type": "string",
        "minLength": 20,
        "maxLength": 6000
      },
      "requirements": {
        "type": "string",
        "minLength": 10,
        "maxLength": 4000
      },
      "employmentType": {
        "type": "string",
        "enum": [
          "full_time",
          "part_time",
          "contract"
        ]
      },
      "closingAt": {
        "type": "string",
        "format": "date-time"
      },
      "status": {
        "type": "string",
        "enum": [
          "draft",
          "open",
          "closed"
        ]
      }
    },
    "required": [
      "title",
      "role",
      "locationId",
      "description",
      "requirements",
      "employmentType",
      "closingAt",
      "status"
    ],
    "additionalProperties": false
  },
  "RecruitmentVacancyUpdate": {
    "type": "object",
    "properties": {
      "title": {
        "type": "string",
        "minLength": 3,
        "maxLength": 120
      },
      "role": {
        "type": "string",
        "enum": [
          "rider",
          "cashier",
          "inventory_manager"
        ]
      },
      "locationId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      },
      "description": {
        "type": "string",
        "minLength": 20,
        "maxLength": 6000
      },
      "requirements": {
        "type": "string",
        "minLength": 10,
        "maxLength": 4000
      },
      "employmentType": {
        "type": "string",
        "enum": [
          "full_time",
          "part_time",
          "contract"
        ]
      },
      "closingAt": {
        "type": "string",
        "format": "date-time"
      },
      "status": {
        "type": "string",
        "enum": [
          "draft",
          "open",
          "closed"
        ]
      },
      "version": {
        "type": "integer",
        "minimum": 1
      }
    },
    "required": [
      "title",
      "role",
      "locationId",
      "description",
      "requirements",
      "employmentType",
      "closingAt",
      "status",
      "version"
    ],
    "additionalProperties": false
  },
  "RecruitmentApplicationInput": {
    "type": "object",
    "properties": {
      "name": {
        "type": "string",
        "minLength": 2,
        "maxLength": 120
      },
      "email": {
        "type": "string",
        "format": "email",
        "maxLength": 254
      },
      "phone": {
        "type": "string",
        "minLength": 9,
        "maxLength": 20
      },
      "locality": {
        "type": "string",
        "minLength": 2,
        "maxLength": 160
      },
      "experience": {
        "type": "string",
        "minLength": 10,
        "maxLength": 3000
      },
      "consent": {
        "type": "boolean",
        "enum": [
          true
        ]
      }
    },
    "required": [
      "name",
      "email",
      "phone",
      "locality",
      "experience",
      "consent"
    ],
    "additionalProperties": false
  },
  "RecruitmentReviewInput": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "minimum": 1
      },
      "status": {
        "type": "string",
        "enum": [
          "shortlisted",
          "interview",
          "approved",
          "rejected"
        ]
      },
      "note": {
        "type": "string",
        "minLength": 3,
        "maxLength": 1000
      },
      "interviewAt": {
        "type": "string",
        "format": "date-time",
        "nullable": true
      },
      "interviewCompleted": {
        "type": "boolean",
        "enum": [
          true
        ],
        "description": "Required when approving; confirms the interview actually took place. Omit for other review actions."
      }
    },
    "required": [
      "version",
      "status",
      "note",
      "interviewAt"
    ],
    "additionalProperties": false
  },
  "RecruitmentHireInput": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "minimum": 1
      },
      "identityVerified": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "riderKind": {
        "type": "string",
        "enum": [
          "in_house",
          "contracted"
        ]
      },
      "vehicle": {
        "type": "string",
        "enum": [
          "motorcycle",
          "bicycle",
          "car"
        ]
      }
    },
    "required": [
      "version",
      "identityVerified"
    ],
    "additionalProperties": false
  },
  "DirectStaffHireInput": {
    "type": "object",
    "properties": {
      "name": {
        "type": "string",
        "minLength": 2,
        "maxLength": 120
      },
      "email": {
        "type": "string",
        "format": "email",
        "maxLength": 254
      },
      "phone": {
        "type": "string",
        "minLength": 9,
        "maxLength": 20
      },
      "role": {
        "type": "string",
        "enum": [
          "rider",
          "cashier",
          "inventory_manager"
        ]
      },
      "locationId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      },
      "identityVerified": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "reviewNote": {
        "type": "string",
        "minLength": 10,
        "maxLength": 1000
      },
      "riderKind": {
        "type": "string",
        "enum": [
          "in_house",
          "contracted"
        ]
      },
      "vehicle": {
        "type": "string",
        "enum": [
          "motorcycle",
          "bicycle",
          "car"
        ]
      }
    },
    "required": [
      "name",
      "email",
      "phone",
      "role",
      "locationId",
      "identityVerified",
      "reviewNote"
    ],
    "additionalProperties": false
  },
  "CareersVacanciesEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "minLength": 1,
              "maxLength": 128
            },
            "title": {
              "type": "string",
              "minLength": 3,
              "maxLength": 120
            },
            "role": {
              "type": "string",
              "enum": [
                "rider",
                "cashier",
                "inventory_manager"
              ]
            },
            "locationName": {
              "type": "string"
            },
            "description": {
              "type": "string",
              "minLength": 20,
              "maxLength": 6000
            },
            "requirements": {
              "type": "string",
              "minLength": 10,
              "maxLength": 4000
            },
            "employmentType": {
              "type": "string",
              "enum": [
                "full_time",
                "part_time",
                "contract"
              ]
            },
            "closingAt": {
              "type": "string",
              "format": "date-time"
            }
          },
          "required": [
            "id",
            "title",
            "role",
            "locationName",
            "description",
            "requirements",
            "employmentType",
            "closingAt"
          ],
          "additionalProperties": false
        }
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "RecruitmentReceivedEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "received": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "received"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "RecruitmentVacancyEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "title": {
            "type": "string",
            "minLength": 3,
            "maxLength": 120
          },
          "role": {
            "type": "string",
            "enum": [
              "rider",
              "cashier",
              "inventory_manager"
            ]
          },
          "locationId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "description": {
            "type": "string",
            "minLength": 20,
            "maxLength": 6000
          },
          "requirements": {
            "type": "string",
            "minLength": 10,
            "maxLength": 4000
          },
          "employmentType": {
            "type": "string",
            "enum": [
              "full_time",
              "part_time",
              "contract"
            ]
          },
          "closingAt": {
            "type": "string",
            "format": "date-time"
          },
          "status": {
            "type": "string",
            "enum": [
              "draft",
              "open",
              "closed"
            ]
          },
          "locationName": {
            "type": "string"
          },
          "version": {
            "type": "integer",
            "minimum": 1
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "id",
          "title",
          "role",
          "locationId",
          "description",
          "requirements",
          "employmentType",
          "closingAt",
          "status",
          "locationName",
          "version",
          "createdAt",
          "updatedAt"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "RecruitmentDirectoryEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "vacancies": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "title": {
                  "type": "string",
                  "minLength": 3,
                  "maxLength": 120
                },
                "role": {
                  "type": "string",
                  "enum": [
                    "rider",
                    "cashier",
                    "inventory_manager"
                  ]
                },
                "locationId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "description": {
                  "type": "string",
                  "minLength": 20,
                  "maxLength": 6000
                },
                "requirements": {
                  "type": "string",
                  "minLength": 10,
                  "maxLength": 4000
                },
                "employmentType": {
                  "type": "string",
                  "enum": [
                    "full_time",
                    "part_time",
                    "contract"
                  ]
                },
                "closingAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "draft",
                    "open",
                    "closed"
                  ]
                },
                "locationName": {
                  "type": "string"
                },
                "version": {
                  "type": "integer",
                  "minimum": 1
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "updatedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "_count": {
                  "type": "object",
                  "properties": {
                    "applications": {
                      "type": "integer",
                      "minimum": 0
                    }
                  },
                  "required": [
                    "applications"
                  ],
                  "additionalProperties": false
                }
              },
              "required": [
                "id",
                "title",
                "role",
                "locationId",
                "description",
                "requirements",
                "employmentType",
                "closingAt",
                "status",
                "locationName",
                "version",
                "createdAt",
                "updatedAt",
                "_count"
              ],
              "additionalProperties": false
            }
          },
          "locations": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "name": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "name"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "vacancies",
          "locations"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "RecruitmentApplicationsEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "applications": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "vacancyId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "name": {
                  "type": "string",
                  "minLength": 2,
                  "maxLength": 120
                },
                "email": {
                  "type": "string",
                  "format": "email",
                  "maxLength": 254
                },
                "phone": {
                  "type": "string",
                  "minLength": 9,
                  "maxLength": 20
                },
                "locality": {
                  "type": "string",
                  "minLength": 2,
                  "maxLength": 160
                },
                "experience": {
                  "type": "string",
                  "minLength": 10,
                  "maxLength": 3000
                },
                "consentAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "submitted",
                    "shortlisted",
                    "interview",
                    "approved",
                    "rejected",
                    "converted"
                  ]
                },
                "reviewNote": {
                  "type": "string"
                },
                "interviewAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "hiredUserId": {
                  "type": "string",
                  "nullable": true
                },
                "version": {
                  "type": "integer",
                  "minimum": 1
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "updatedAt": {
                  "type": "string",
                  "format": "date-time"
                }
              },
              "required": [
                "id",
                "vacancyId",
                "name",
                "email",
                "phone",
                "locality",
                "experience",
                "consentAt",
                "status",
                "reviewNote",
                "interviewAt",
                "hiredUserId",
                "version",
                "createdAt",
                "updatedAt"
              ],
              "additionalProperties": false
            }
          },
          "capped": {
            "type": "boolean"
          },
          "history": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "applicationId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "shortlisted",
                    "interview",
                    "approved",
                    "rejected",
                    "converted"
                  ]
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "previousInterviewAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "interviewAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                }
              },
              "required": [
                "id",
                "applicationId",
                "status",
                "createdAt",
                "previousInterviewAt",
                "interviewAt"
              ],
              "additionalProperties": false
            }
          },
          "historyCapped": {
            "type": "boolean"
          }
        },
        "required": [
          "applications",
          "capped",
          "history",
          "historyCapped"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "RecruitmentCandidateEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "vacancyId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "name": {
            "type": "string",
            "minLength": 2,
            "maxLength": 120
          },
          "email": {
            "type": "string",
            "format": "email",
            "maxLength": 254
          },
          "phone": {
            "type": "string",
            "minLength": 9,
            "maxLength": 20
          },
          "locality": {
            "type": "string",
            "minLength": 2,
            "maxLength": 160
          },
          "experience": {
            "type": "string",
            "minLength": 10,
            "maxLength": 3000
          },
          "consentAt": {
            "type": "string",
            "format": "date-time"
          },
          "status": {
            "type": "string",
            "enum": [
              "submitted",
              "shortlisted",
              "interview",
              "approved",
              "rejected",
              "converted"
            ]
          },
          "reviewNote": {
            "type": "string"
          },
          "interviewAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "hiredUserId": {
            "type": "string",
            "nullable": true
          },
          "version": {
            "type": "integer",
            "minimum": 1
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "updatedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "id",
          "vacancyId",
          "name",
          "email",
          "phone",
          "locality",
          "experience",
          "consentAt",
          "status",
          "reviewNote",
          "interviewAt",
          "hiredUserId",
          "version",
          "createdAt",
          "updatedAt"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "RecruitmentInvitationEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "userId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "role": {
            "type": "string",
            "enum": [
              "rider",
              "cashier",
              "inventory_manager"
            ]
          },
          "active": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "code": {
            "type": "string",
            "pattern": "^[a-f0-9]{64}$"
          },
          "expiresAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "userId",
          "role",
          "active",
          "code",
          "expiresAt"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/careers": {
    "get": {
      "security": [],
      "description": "Public published, unexpired vacancies at active branches; no applicant information.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CareersVacanciesEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/careers/{id}/apply": {
    "post": {
      "security": [],
      "description": "Public consent-based intake from trusted web origins. Duplicate-safe and rate limited; does not create a user.",
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/RecruitmentApplicationInput"
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentReceivedEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/recruitment": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only vacancy and active-branch directory.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentDirectoryEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/recruitment/vacancies": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only vacancy creation; draft, open or closed.",
      "parameters": [
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "description": "Required for web-cookie mutation flows alongside a trusted Origin.",
          "schema": {
            "type": "string",
            "minLength": 1
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/RecruitmentVacancyInput"
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentVacancyEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/recruitment/vacancies/{id}": {
    "put": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only version-checked vacancy editing; preserve role and branch once applications exist.",
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "description": "Required for web-cookie mutation flows alongside a trusted Origin.",
          "schema": {
            "type": "string",
            "minLength": 1
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/RecruitmentVacancyUpdate"
            }
          }
        }
      },
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentVacancyEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/recruitment/vacancies/{id}/applications": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only bounded applicant list and allowlisted review history; Cache-Control no-store.",
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentApplicationsEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/recruitment/applications/{id}/review": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only version-checked shortlist, interview scheduling/rescheduling, post-interview approval or rejection.",
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "description": "Required for web-cookie mutation flows alongside a trusted Origin.",
          "schema": {
            "type": "string",
            "minLength": 1
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/RecruitmentReviewInput"
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentCandidateEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/recruitment/applications/{id}/hire": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only atomic conversion of an approved candidate after identity attestation. Role and branch come from the vacancy. Rider category and vehicle required only for riders. Inactive user and single-use invitation; staff-management gate applies.",
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "description": "Required for web-cookie mutation flows alongside a trusted Origin.",
          "schema": {
            "type": "string",
            "minLength": 1
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/RecruitmentHireInput"
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentInvitationEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/recruitment/direct-hires": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only direct hiring after explicit identity review; no public application. Rider category and vehicle required only for riders at the active commerce branch. Inactive user and single-use invitation; staff-management gate applies.",
      "parameters": [
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "description": "Required for web-cookie mutation flows alongside a trusted Origin.",
          "schema": {
            "type": "string",
            "minLength": 1
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/DirectStaffHireInput"
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentInvitationEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "RecruitmentInvitationDirectoryEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "invitations": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "userId": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                },
                "role": {
                  "type": "string",
                  "enum": [
                    "rider",
                    "cashier",
                    "inventory_manager"
                  ]
                },
                "locationId": {
                  "type": "string"
                },
                "expiresAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "revision": {
                  "type": "string",
                  "format": "date-time"
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "pending",
                    "expired",
                    "revoked"
                  ]
                }
              },
              "required": [
                "userId",
                "name",
                "role",
                "locationId",
                "expiresAt",
                "revision",
                "status"
              ],
              "additionalProperties": false
            }
          },
          "capped": {
            "type": "boolean"
          }
        },
        "required": [
          "invitations",
          "capped"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "RecruitmentInvitationActionInput": {
    "type": "object",
    "properties": {
      "action": {
        "type": "string",
        "enum": [
          "reissue",
          "revoke"
        ]
      },
      "revision": {
        "type": "string",
        "format": "date-time"
      }
    },
    "required": [
      "action",
      "revision"
    ],
    "additionalProperties": false
  },
  "RecruitmentInvitationActionEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "reissue",
              "revoke"
            ]
          },
          "userId": {
            "type": "string"
          },
          "status": {
            "type": "string",
            "enum": [
              "pending",
              "expired",
              "revoked"
            ]
          },
          "revision": {
            "type": "string",
            "format": "date-time"
          },
          "code": {
            "type": "string"
          },
          "expiresAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "action",
          "userId",
          "status",
          "revision"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/recruitment/invitations": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only bounded unaccepted recruitment invitation metadata; no activation codes or token hashes.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentInvitationDirectoryEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/recruitment/invitations/{id}/actions": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only revision-bound revoke or reissue; original role and branch retained. A replacement code is returned once only.",
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "description": "Required for web-cookie mutation flows alongside a trusted Origin.",
          "schema": {
            "type": "string",
            "minLength": 1
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/RecruitmentInvitationActionInput"
            }
          }
        }
      },
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/RecruitmentInvitationActionEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "AdminAuditPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "atLabel": {
                  "type": "string",
                  "format": "date-time"
                },
                "actorId": {
                  "type": "string"
                },
                "action": {
                  "type": "string"
                },
                "entityId": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "atLabel",
                "actorId",
                "action",
                "entityId"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "page",
          "pageSize",
          "hasNext",
          "limitReached",
          "rows"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/audit": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only read-only bounded audit metadata. No arbitrary details, request IDs, or contact records.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/AdminAuditPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000,
            "default": 1
          }
        }
      ]
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "AdminOperationalReportEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "salesByDay": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "date": {
                  "type": "string",
                  "format": "date"
                },
                "onlineMinor": {
                  "type": "integer"
                },
                "posMinor": {
                  "type": "integer"
                },
                "orders": {
                  "type": "integer"
                }
              },
              "required": [
                "date",
                "onlineMinor",
                "posMinor",
                "orders"
              ],
              "additionalProperties": false
            }
          },
          "topProducts": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string"
                },
                "variant": {
                  "type": "string"
                },
                "qty": {
                  "type": "number"
                },
                "revenueMinor": {
                  "type": "integer"
                }
              },
              "required": [
                "name",
                "variant",
                "qty",
                "revenueMinor"
              ],
              "additionalProperties": false
            }
          },
          "fulfilmentCounts": {
            "type": "object",
            "additionalProperties": {
              "type": "integer"
            }
          },
          "deliveryCounts": {
            "type": "object",
            "additionalProperties": {
              "type": "integer"
            }
          },
          "returnsSummary": {
            "type": "object",
            "properties": {
              "total": {
                "type": "integer"
              },
              "pending": {
                "type": "integer"
              },
              "resolved": {
                "type": "integer"
              },
              "refundedMinor": {
                "type": "integer"
              }
            },
            "required": [
              "total",
              "pending",
              "resolved",
              "refundedMinor"
            ],
            "additionalProperties": false
          },
          "cashSummary": {
            "type": "object",
            "properties": {
              "openSessions": {
                "type": "integer"
              },
              "expectedMinor": {
                "type": "integer"
              },
              "lastClosedDiffMinor": {
                "type": "integer"
              }
            },
            "required": [
              "openSessions",
              "expectedMinor",
              "lastClosedDiffMinor"
            ],
            "additionalProperties": false
          },
          "stockValue": {
            "type": "object",
            "properties": {
              "costBasisMinor": {
                "type": "integer"
              },
              "sellableUnits": {
                "type": "number"
              },
              "zeroVariants": {
                "type": "integer"
              },
              "lowVariants": {
                "type": "integer"
              }
            },
            "required": [
              "costBasisMinor",
              "sellableUnits",
              "zeroVariants",
              "lowVariants"
            ],
            "additionalProperties": false
          },
          "paymentsReconciliation": {
            "type": "object",
            "properties": {
              "settled": {
                "type": "integer"
              },
              "unsettled": {
                "type": "integer"
              },
              "exceptions": {
                "type": "integer"
              }
            },
            "required": [
              "settled",
              "unsettled",
              "exceptions"
            ],
            "additionalProperties": false
          },
          "reportScope": {
            "type": "object",
            "properties": {
              "from": {
                "type": "string",
                "format": "date"
              },
              "to": {
                "type": "string",
                "format": "date"
              },
              "generatedAt": {
                "type": "string",
                "format": "date-time"
              },
              "country": {
                "type": "string",
                "enum": [
                  "GH"
                ]
              },
              "currency": {
                "type": "string",
                "enum": [
                  "GHS"
                ]
              },
              "stockLocationId": {
                "type": "string"
              },
              "posLocationId": {
                "type": "string"
              },
              "unknownCostLots": {
                "type": "integer"
              },
              "missingPosReceiptCount": {
                "type": "integer"
              },
              "lastClosedExists": {
                "type": "boolean"
              },
              "undatedRefundCount": {
                "type": "integer"
              }
            },
            "required": [
              "from",
              "to",
              "generatedAt",
              "country",
              "currency",
              "stockLocationId",
              "posLocationId",
              "unknownCostLots",
              "missingPosReceiptCount",
              "lastClosedExists",
              "undatedRefundCount"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "salesByDay",
          "topProducts",
          "fulfilmentCounts",
          "deliveryCounts",
          "returnsSummary",
          "cashSummary",
          "stockValue",
          "paymentsReconciliation",
          "reportScope"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/reports": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only Ghana operational report, bounded inclusive UTC dates, gross online order and verified counter cash values, current configured branch snapshots, no personal records or settlement claim.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/AdminOperationalReportEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "from",
          "in": "query",
          "required": true,
          "schema": {
            "type": "string",
            "format": "date"
          }
        },
        {
          "name": "to",
          "in": "query",
          "required": true,
          "schema": {
            "type": "string",
            "format": "date"
          }
        }
      ]
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "VerifiedExpiryPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "asOfDate": {
            "type": "string",
            "format": "date"
          },
          "category": {
            "type": "string",
            "enum": [
              "soon",
              "expired",
              "quarantined",
              "damaged"
            ]
          },
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "productName": {
                  "type": "string"
                },
                "variantName": {
                  "type": "string"
                },
                "lotNumber": {
                  "type": "string"
                },
                "quantity": {
                  "type": "string"
                },
                "kind": {
                  "type": "string"
                },
                "isQuarantined": {
                  "type": "boolean"
                },
                "expiryDate": {
                  "type": "string",
                  "format": "date"
                },
                "variantId": {
                  "type": "string"
                },
                "location": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                },
                "daysLeft": {
                  "type": "integer",
                  "nullable": true
                }
              },
              "required": [
                "id",
                "productName",
                "variantName",
                "lotNumber",
                "quantity",
                "kind",
                "isQuarantined",
                "variantId",
                "location",
                "unit",
                "daysLeft"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "locationId",
          "locationName",
          "asOfDate",
          "category",
          "page",
          "pageSize",
          "hasNext",
          "limitReached",
          "rows"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/expiry": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Read-only inventory manager or administrator stock lot register scoped to authorized active location; UTC expiry excludes the expiry date itself from sale. Categories may overlap.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/VerifiedExpiryPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "locationId",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 128
          }
        },
        {
          "name": "category",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "enum": [
              "soon",
              "expired",
              "quarantined",
              "damaged"
            ],
            "default": "soon"
          }
        },
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000,
            "default": 1
          }
        }
      ]
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "ProcurementSupplierPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "code": {
                  "type": "string",
                  "pattern": "^[A-Z0-9][A-Z0-9_-]{1,31}$"
                },
                "name": {
                  "type": "string",
                  "minLength": 2,
                  "maxLength": 160
                },
                "phone": {
                  "type": "string",
                  "minLength": 7,
                  "maxLength": 24
                },
                "email": {
                  "type": "string",
                  "nullable": true
                },
                "notes": {
                  "type": "string",
                  "maxLength": 1000
                },
                "isActive": {
                  "type": "boolean"
                },
                "version": {
                  "type": "integer"
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "updatedAt": {
                  "type": "string",
                  "format": "date-time"
                }
              },
              "required": [
                "id",
                "code",
                "name",
                "phone",
                "email",
                "notes",
                "isActive",
                "version",
                "createdAt",
                "updatedAt"
              ],
              "additionalProperties": false
            }
          },
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "status": {
            "type": "string",
            "enum": [
              "all",
              "active",
              "inactive"
            ]
          },
          "q": {
            "type": "string"
          }
        },
        "required": [
          "rows",
          "page",
          "pageSize",
          "hasNext",
          "limitReached",
          "status",
          "q"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "ProcurementSupplierCreate": {
    "type": "object",
    "properties": {
      "code": {
        "type": "string",
        "minLength": 2,
        "maxLength": 32
      },
      "name": {
        "type": "string",
        "minLength": 2,
        "maxLength": 160
      },
      "phone": {
        "type": "string",
        "minLength": 7,
        "maxLength": 24
      },
      "email": {
        "type": "string",
        "maxLength": 254
      },
      "notes": {
        "type": "string",
        "maxLength": 1000
      },
      "isActive": {
        "type": "boolean"
      }
    },
    "required": [
      "code",
      "name",
      "phone",
      "email",
      "notes",
      "isActive"
    ],
    "additionalProperties": false
  },
  "ProcurementSupplierUpdate": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "minimum": 1
      },
      "name": {
        "type": "string",
        "minLength": 2,
        "maxLength": 160
      },
      "phone": {
        "type": "string",
        "minLength": 7,
        "maxLength": 24
      },
      "email": {
        "type": "string",
        "maxLength": 254
      },
      "notes": {
        "type": "string",
        "maxLength": 1000
      },
      "isActive": {
        "type": "boolean"
      }
    },
    "required": [
      "version",
      "name",
      "phone",
      "email",
      "notes",
      "isActive"
    ],
    "additionalProperties": false
  },
  "ProcurementSupplierOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "version": {
            "type": "integer"
          }
        },
        "required": [
          "id",
          "version"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/suppliers": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only persistent supplier directory, bounded search by name or code; private business contacts.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProcurementSupplierPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "status",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "enum": [
              "all",
              "active",
              "inactive"
            ]
          }
        },
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000,
            "default": 1
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Idempotent registration with normalized permanent unique supplier code.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProcurementSupplierOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Duplicate supplier code, stale version or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ProcurementSupplierCreate"
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/suppliers/{id}/update": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Idempotent supplier update with expected revision; permanent supplier code, no deletion.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProcurementSupplierOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Supplier not found."
        },
        "409": {
          "description": "Duplicate supplier code, stale version or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ProcurementSupplierUpdate"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "ProcurementPoCreate": {
    "type": "object",
    "properties": {
      "supplierId": {
        "type": "string",
        "format": "uuid"
      },
      "expectedOn": {
        "type": "string",
        "format": "date",
        "nullable": true
      },
      "note": {
        "type": "string",
        "maxLength": 1000
      },
      "lines": {
        "type": "array",
        "minItems": 1,
        "maxItems": 50,
        "items": {
          "type": "object",
          "properties": {
            "variantId": {
              "type": "string"
            },
            "quantity": {
              "type": "string",
              "pattern": "^\\\\d{1,7}(\\\\.\\\\d{1,3})?$"
            },
            "unitCostMinor": {
              "type": "integer",
              "minimum": 0,
              "maximum": 100000000
            }
          },
          "required": [
            "variantId",
            "quantity",
            "unitCostMinor"
          ],
          "additionalProperties": false
        }
      }
    },
    "required": [
      "supplierId",
      "expectedOn",
      "note",
      "lines"
    ],
    "additionalProperties": false
  },
  "ProcurementPoUpdate": {
    "type": "object",
    "properties": {
      "supplierId": {
        "type": "string",
        "format": "uuid"
      },
      "expectedOn": {
        "type": "string",
        "format": "date",
        "nullable": true
      },
      "note": {
        "type": "string",
        "maxLength": 1000
      },
      "lines": {
        "type": "array",
        "minItems": 1,
        "maxItems": 50,
        "items": {
          "type": "object",
          "properties": {
            "variantId": {
              "type": "string"
            },
            "quantity": {
              "type": "string",
              "pattern": "^\\\\d{1,7}(\\\\.\\\\d{1,3})?$"
            },
            "unitCostMinor": {
              "type": "integer",
              "minimum": 0,
              "maximum": 100000000
            }
          },
          "required": [
            "variantId",
            "quantity",
            "unitCostMinor"
          ],
          "additionalProperties": false
        }
      },
      "version": {
        "type": "integer",
        "minimum": 1
      }
    },
    "required": [
      "supplierId",
      "expectedOn",
      "note",
      "lines",
      "version"
    ],
    "additionalProperties": false
  },
  "ProcurementPoAction": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "version": {
            "type": "integer",
            "minimum": 1
          },
          "action": {
            "type": "string",
            "enum": [
              "submit",
              "approve",
              "reject",
              "cancel"
            ]
          },
          "note": {
            "type": "string",
            "minLength": 3,
            "maxLength": 500
          }
        },
        "required": [
          "version",
          "action",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "version": {
            "type": "integer",
            "minimum": 1
          },
          "action": {
            "type": "string",
            "enum": [
              "record_sent"
            ]
          },
          "note": {
            "type": "string",
            "minLength": 3,
            "maxLength": 500
          },
          "channel": {
            "type": "string",
            "enum": [
              "email",
              "whatsapp",
              "paper",
              "supplier_portal",
              "other"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 3,
            "maxLength": 120
          },
          "sentAt": {
            "type": "string",
            "format": "date-time"
          },
          "confirmedSent": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "version",
          "action",
          "note",
          "channel",
          "reference",
          "sentAt",
          "confirmedSent"
        ],
        "additionalProperties": false
      }
    ]
  },
  "ProcurementPoOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "reference": {
            "type": "string"
          },
          "version": {
            "type": "integer"
          },
          "status": {
            "type": "string",
            "enum": [
              "draft",
              "submitted",
              "approved",
              "rejected",
              "cancelled"
            ]
          }
        },
        "required": [
          "id",
          "reference",
          "version",
          "status"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "ProcurementPoPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "format": "uuid"
                },
                "reference": {
                  "type": "string"
                },
                "supplierId": {
                  "type": "string",
                  "format": "uuid"
                },
                "supplierCode": {
                  "type": "string"
                },
                "supplierName": {
                  "type": "string"
                },
                "locationId": {
                  "type": "string"
                },
                "locationName": {
                  "type": "string"
                },
                "currency": {
                  "type": "string",
                  "enum": [
                    "GHS"
                  ]
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "draft",
                    "submitted",
                    "approved",
                    "rejected",
                    "cancelled"
                  ]
                },
                "version": {
                  "type": "integer"
                },
                "expectedOn": {
                  "type": "string",
                  "format": "date",
                  "nullable": true
                },
                "note": {
                  "type": "string"
                },
                "totalMinor": {
                  "type": "integer"
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "submittedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "decidedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "decisionNote": {
                  "type": "string",
                  "nullable": true
                },
                "lines": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "variantId": {
                        "type": "string"
                      },
                      "sku": {
                        "type": "string"
                      },
                      "productName": {
                        "type": "string"
                      },
                      "variantName": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      },
                      "quantity": {
                        "type": "string"
                      },
                      "unitCostMinor": {
                        "type": "integer"
                      },
                      "lineTotalMinor": {
                        "type": "integer"
                      },
                      "receivedQuantity": {
                        "type": "string"
                      },
                      "remainingQuantity": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "variantId",
                      "sku",
                      "productName",
                      "variantName",
                      "unit",
                      "quantity",
                      "unitCostMinor",
                      "lineTotalMinor",
                      "receivedQuantity",
                      "remainingQuantity"
                    ],
                    "additionalProperties": false
                  }
                },
                "canEdit": {
                  "type": "boolean"
                },
                "canSubmit": {
                  "type": "boolean"
                },
                "canCancel": {
                  "type": "boolean"
                },
                "canDecide": {
                  "type": "boolean"
                },
                "submissionNote": {
                  "type": "string",
                  "nullable": true
                },
                "transmission": {
                  "type": "object",
                  "properties": {
                    "channel": {
                      "type": "string",
                      "enum": [
                        "email",
                        "whatsapp",
                        "paper",
                        "supplier_portal",
                        "other"
                      ]
                    },
                    "reference": {
                      "type": "string"
                    },
                    "sentAt": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "recordedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "channel",
                    "reference",
                    "sentAt",
                    "recordedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "canRecordSent": {
                  "type": "boolean"
                },
                "receivingStatus": {
                  "type": "string",
                  "enum": [
                    "not_received",
                    "partial",
                    "complete"
                  ]
                },
                "canReceive": {
                  "type": "boolean"
                }
              },
              "required": [
                "id",
                "reference",
                "supplierId",
                "supplierCode",
                "supplierName",
                "locationId",
                "locationName",
                "currency",
                "status",
                "version",
                "expectedOn",
                "note",
                "totalMinor",
                "createdAt",
                "submittedAt",
                "decidedAt",
                "decisionNote",
                "lines",
                "canEdit",
                "canSubmit",
                "canCancel",
                "canDecide",
                "submissionNote",
                "transmission",
                "canRecordSent",
                "receivingStatus",
                "canReceive"
              ],
              "additionalProperties": false
            }
          },
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "status": {
            "type": "string",
            "enum": [
              "all",
              "draft",
              "submitted",
              "approved",
              "rejected",
              "cancelled"
            ]
          },
          "q": {
            "type": "string"
          }
        },
        "required": [
          "locationId",
          "locationName",
          "rows",
          "page",
          "pageSize",
          "hasNext",
          "limitReached",
          "status",
          "q"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "ProcurementPoOptionsEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "suppliers": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "format": "uuid"
                },
                "code": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "code",
                "name"
              ],
              "additionalProperties": false
            }
          },
          "variants": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "sku": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                },
                "productName": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "sku",
                "name",
                "productName",
                "unit"
              ],
              "additionalProperties": false
            }
          },
          "moreSuppliers": {
            "type": "boolean"
          },
          "moreVariants": {
            "type": "boolean"
          }
        },
        "required": [
          "locationId",
          "locationName",
          "suppliers",
          "variants",
          "moreSuppliers",
          "moreVariants"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Configured Ghana stock branch purchase drafts and approval history, administrator or branch-assigned inventory manager.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProcurementPoPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "status",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "enum": [
              "all",
              "draft",
              "submitted",
              "approved",
              "rejected",
              "cancelled"
            ]
          }
        },
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000,
            "default": 1
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Create internal purchase draft; no stock or payment action.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProcurementPoOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ProcurementPoCreate"
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/purchases/options": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Bounded active supplier and variant options for authorized configured branch; no supplier contacts.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProcurementPoOptionsEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "supplierQ",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "variantQ",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        }
      ]
    }
  },
  "/api/v1/admin/purchases/{id}/update": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Creator-only draft edit with expected revision.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProcurementPoOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ProcurementPoUpdate"
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/purchases/{id}/actions": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Creator submits or cancels; independent administrator approves or rejects. Approval does not transmit or receive.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProcurementPoOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ProcurementPoAction"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "MatchedPurchaseReceiptInput": {
    "type": "object",
    "properties": {
      "orderId": {
        "type": "string",
        "format": "uuid"
      },
      "version": {
        "type": "integer",
        "minimum": 1
      },
      "deliveryReference": {
        "type": "string",
        "minLength": 3,
        "maxLength": 120
      },
      "note": {
        "type": "string",
        "minLength": 3,
        "maxLength": 500
      },
      "inspected": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "lines": {
        "type": "array",
        "minItems": 1,
        "maxItems": 50,
        "items": {
          "type": "object",
          "properties": {
            "variantId": {
              "type": "string"
            },
            "quantity": {
              "type": "string",
              "pattern": "^\\d{1,7}(\\.\\d{1,3})?$"
            },
            "lotNumber": {
              "type": "string",
              "minLength": 1,
              "maxLength": 120
            },
            "expiryDate": {
              "type": "string",
              "format": "date",
              "nullable": true
            },
            "quarantine": {
              "type": "boolean"
            }
          },
          "required": [
            "variantId",
            "quantity",
            "lotNumber",
            "expiryDate",
            "quarantine"
          ],
          "additionalProperties": false
        }
      }
    },
    "required": [
      "orderId",
      "version",
      "deliveryReference",
      "note",
      "inspected",
      "lines"
    ],
    "additionalProperties": false
  },
  "MatchedPurchaseReceiptOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "receiptId": {
            "type": "string"
          },
          "orderId": {
            "type": "string",
            "format": "uuid"
          },
          "version": {
            "type": "integer"
          },
          "receivingStatus": {
            "type": "string",
            "enum": [
              "partial",
              "complete"
            ]
          },
          "quarantinedLots": {
            "type": "integer"
          }
        },
        "required": [
          "receiptId",
          "orderId",
          "version",
          "receivingStatus",
          "quarantinedLots"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/receive-purchase": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Record inspected supplier goods against a transmitted, approved purchase order in the authorized configured stock location. Atomic revision, remaining quantity, approved unit cost, stock movement, receipt linkage and quarantine checks.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/MatchedPurchaseReceiptOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Invalid order state, stale revision, duplicate delivery, excess quantity or replay conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/MatchedPurchaseReceiptInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "MatchedReceiptHistoryPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "q": {
            "type": "string"
          },
          "orderId": {
            "type": "string",
            "format": "uuid",
            "nullable": true
          },
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "stockReceiptId": {
                  "type": "string"
                },
                "orderId": {
                  "type": "string",
                  "format": "uuid"
                },
                "orderReference": {
                  "type": "string"
                },
                "supplierName": {
                  "type": "string"
                },
                "supplierCode": {
                  "type": "string"
                },
                "deliveryReference": {
                  "type": "string"
                },
                "orderVersion": {
                  "type": "integer"
                },
                "receivedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "note": {
                  "type": "string"
                },
                "lines": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string"
                      },
                      "stockLotId": {
                        "type": "string"
                      },
                      "variantId": {
                        "type": "string"
                      },
                      "sku": {
                        "type": "string"
                      },
                      "productName": {
                        "type": "string"
                      },
                      "variantName": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      },
                      "quantity": {
                        "type": "string"
                      },
                      "unitCostMinor": {
                        "type": "integer"
                      },
                      "lotNumber": {
                        "type": "string"
                      },
                      "expiryDate": {
                        "type": "string",
                        "format": "date",
                        "nullable": true
                      },
                      "quarantinedAtReceipt": {
                        "type": "boolean"
                      },
                      "currentLot": {
                        "type": "object",
                        "properties": {
                          "quantity": {
                            "type": "string"
                          },
                          "activeReservedQuantity": {
                            "type": "string"
                          },
                          "kind": {
                            "type": "string"
                          },
                          "quarantined": {
                            "type": "boolean"
                          },
                          "expiryDate": {
                            "type": "string",
                            "format": "date",
                            "nullable": true
                          }
                        },
                        "required": [
                          "quantity",
                          "activeReservedQuantity",
                          "kind",
                          "quarantined",
                          "expiryDate"
                        ],
                        "additionalProperties": false
                      }
                    },
                    "required": [
                      "id",
                      "stockLotId",
                      "variantId",
                      "sku",
                      "productName",
                      "variantName",
                      "unit",
                      "quantity",
                      "unitCostMinor",
                      "lotNumber",
                      "expiryDate",
                      "quarantinedAtReceipt",
                      "currentLot"
                    ],
                    "additionalProperties": false
                  }
                },
                "matchedInvoiceMinor": {
                  "type": "integer"
                },
                "canRecordInvoice": {
                  "type": "boolean"
                },
                "invoiceEvidence": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string"
                    },
                    "reference": {
                      "type": "string"
                    },
                    "issuedOn": {
                      "type": "string",
                      "format": "date"
                    },
                    "dueOn": {
                      "type": "string",
                      "format": "date",
                      "nullable": true
                    },
                    "amountMinor": {
                      "type": "integer"
                    },
                    "note": {
                      "type": "string"
                    },
                    "recordedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "reference",
                    "issuedOn",
                    "dueOn",
                    "amountMinor",
                    "note",
                    "recordedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                }
              },
              "required": [
                "id",
                "stockReceiptId",
                "orderId",
                "orderReference",
                "supplierName",
                "supplierCode",
                "deliveryReference",
                "orderVersion",
                "receivedAt",
                "note",
                "lines",
                "matchedInvoiceMinor",
                "canRecordInvoice",
                "invoiceEvidence"
              ],
              "additionalProperties": false
            }
          },
          "observedAt": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "locationId",
          "locationName",
          "q",
          "orderId",
          "page",
          "pageSize",
          "hasNext",
          "limitReached",
          "rows",
          "observedAt"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases/receipts": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Read-only, branch-scoped history of immutable matched purchase receipts and their original quantities, cost and quarantine condition; excludes legacy unlinked receipts.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/MatchedReceiptHistoryPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "orderId",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000,
            "default": 1
          }
        }
      ]
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "PhysicalStocktakeOpen": {
    "type": "object",
    "properties": {
      "lotIds": {
        "type": "array",
        "minItems": 1,
        "maxItems": 50,
        "items": {
          "type": "string"
        }
      },
      "note": {
        "type": "string",
        "minLength": 3,
        "maxLength": 500
      }
    },
    "required": [
      "lotIds",
      "note"
    ],
    "additionalProperties": false
  },
  "PhysicalStocktakeAction": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "version": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483646
          },
          "action": {
            "type": "string",
            "enum": [
              "submit"
            ]
          },
          "note": {
            "type": "string",
            "minLength": 3,
            "maxLength": 500
          },
          "confirmedCount": {
            "type": "boolean",
            "enum": [
              true
            ]
          },
          "counts": {
            "type": "array",
            "minItems": 1,
            "maxItems": 50,
            "items": {
              "type": "object",
              "properties": {
                "lotId": {
                  "type": "string"
                },
                "quantity": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                }
              },
              "required": [
                "lotId",
                "quantity"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "version",
          "action",
          "note",
          "confirmedCount",
          "counts"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "version": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483646
          },
          "action": {
            "type": "string",
            "enum": [
              "review",
              "reject",
              "cancel"
            ]
          },
          "note": {
            "type": "string",
            "minLength": 3,
            "maxLength": 500
          }
        },
        "required": [
          "version",
          "action",
          "note"
        ],
        "additionalProperties": false
      }
    ]
  },
  "PhysicalStocktakeOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "reference": {
            "type": "string"
          },
          "version": {
            "type": "integer"
          },
          "status": {
            "type": "string",
            "enum": [
              "open",
              "submitted",
              "reviewed",
              "rejected",
              "cancelled"
            ]
          }
        },
        "required": [
          "id",
          "reference",
          "version",
          "status"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "PhysicalStocktakePageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "q": {
            "type": "string"
          },
          "status": {
            "type": "string",
            "enum": [
              "all",
              "open",
              "submitted",
              "reviewed",
              "rejected",
              "cancelled"
            ]
          },
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "format": "uuid"
                },
                "reference": {
                  "type": "string"
                },
                "locationId": {
                  "type": "string"
                },
                "locationName": {
                  "type": "string"
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "open",
                    "submitted",
                    "reviewed",
                    "rejected",
                    "cancelled"
                  ]
                },
                "version": {
                  "type": "integer"
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "note": {
                  "type": "string"
                },
                "submittedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "submissionNote": {
                  "type": "string",
                  "nullable": true
                },
                "reviewedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "reviewNote": {
                  "type": "string",
                  "nullable": true
                },
                "lines": {
                  "type": "array",
                  "minItems": 1,
                  "maxItems": 50,
                  "items": {
                    "type": "object",
                    "properties": {
                      "lotId": {
                        "type": "string"
                      },
                      "sku": {
                        "type": "string"
                      },
                      "productName": {
                        "type": "string"
                      },
                      "variantName": {
                        "type": "string"
                      },
                      "unit": {
                        "type": "string"
                      },
                      "lotNumber": {
                        "type": "string"
                      },
                      "kind": {
                        "type": "string"
                      },
                      "quarantined": {
                        "type": "boolean"
                      },
                      "expiryDate": {
                        "type": "string",
                        "format": "date",
                        "nullable": true
                      },
                      "expectedQty": {
                        "type": "string"
                      },
                      "countedQty": {
                        "type": "string",
                        "nullable": true
                      },
                      "variance": {
                        "type": "string",
                        "nullable": true
                      },
                      "correction": {
                        "type": "object",
                        "properties": {
                          "adjustmentId": {
                            "type": "string",
                            "format": "uuid"
                          },
                          "status": {
                            "type": "string",
                            "enum": [
                              "pending_approval",
                              "approved",
                              "rejected"
                            ]
                          }
                        },
                        "required": [
                          "adjustmentId",
                          "status"
                        ],
                        "additionalProperties": false,
                        "nullable": true
                      },
                      "canRequestCorrection": {
                        "type": "boolean"
                      }
                    },
                    "required": [
                      "lotId",
                      "sku",
                      "productName",
                      "variantName",
                      "unit",
                      "lotNumber",
                      "kind",
                      "quarantined",
                      "expiryDate",
                      "expectedQty",
                      "countedQty",
                      "variance",
                      "correction",
                      "canRequestCorrection"
                    ],
                    "additionalProperties": false
                  }
                },
                "canSubmit": {
                  "type": "boolean"
                },
                "canReview": {
                  "type": "boolean"
                },
                "canCancel": {
                  "type": "boolean"
                },
                "correctionsEnabled": {
                  "type": "boolean"
                }
              },
              "required": [
                "id",
                "reference",
                "locationId",
                "locationName",
                "status",
                "version",
                "createdAt",
                "note",
                "submittedAt",
                "submissionNote",
                "reviewedAt",
                "reviewNote",
                "lines",
                "canSubmit",
                "canReview",
                "canCancel",
                "correctionsEnabled"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "locationId",
          "locationName",
          "q",
          "status",
          "page",
          "pageSize",
          "hasNext",
          "limitReached",
          "rows"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "PhysicalCountOptionsEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "q": {
            "type": "string"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "lotId": {
                  "type": "string"
                },
                "sku": {
                  "type": "string"
                },
                "productName": {
                  "type": "string"
                },
                "variantName": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                },
                "lotNumber": {
                  "type": "string"
                },
                "kind": {
                  "type": "string"
                },
                "quarantined": {
                  "type": "boolean"
                },
                "expiryDate": {
                  "type": "string",
                  "format": "date",
                  "nullable": true
                },
                "quantity": {
                  "type": "string"
                }
              },
              "required": [
                "lotId",
                "sku",
                "productName",
                "variantName",
                "unit",
                "lotNumber",
                "kind",
                "quarantined",
                "expiryDate",
                "quantity"
              ],
              "additionalProperties": false
            }
          },
          "capped": {
            "type": "boolean"
          }
        },
        "required": [
          "locationId",
          "locationName",
          "q",
          "rows",
          "capped"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/verified-stocktakes": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Branch-scoped persistent lot count evidence; read-only projection, no stock balance correction.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PhysicalStocktakePageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "status",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "enum": [
              "all",
              "open",
              "submitted",
              "reviewed",
              "rejected",
              "cancelled"
            ]
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Capture selected physical lot baseline with idempotency and overlap prevention.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PhysicalStocktakeOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Overlapping count, stale version/baseline, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/PhysicalStocktakeOpen"
            }
          }
        }
      }
    }
  },
  "/api/v1/inventory/verified-stocktakes/lots": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Bounded branch-specific physical lot selection.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PhysicalCountOptionsEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        }
      ]
    }
  },
  "/api/v1/inventory/verified-stocktakes/{id}/actions": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Submit actual counts, independently review/reject, or cancel at expected revision. Reject changed baselines. Does not modify stock.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PhysicalStocktakeOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Overlapping count, stale version/baseline, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/PhysicalStocktakeAction"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "PhysicalStocktakeCorrectionInput": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "minimum": 1,
        "maximum": 2147483646
      },
      "lotId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      },
      "note": {
        "type": "string",
        "minLength": 8,
        "maxLength": 500
      }
    },
    "required": [
      "version",
      "lotId",
      "note"
    ],
    "additionalProperties": false
  },
  "PhysicalStocktakeCorrectionOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "reference": {
            "type": "string"
          },
          "version": {
            "type": "integer"
          },
          "status": {
            "type": "string",
            "enum": [
              "reviewed"
            ]
          },
          "adjustmentId": {
            "type": "string",
            "format": "uuid"
          }
        },
        "required": [
          "id",
          "reference",
          "version",
          "status",
          "adjustmentId"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/verified-stocktakes/{id}/corrections": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Feature-gated correction request derived from an independently reviewed physical count and unchanged lot baseline. Creates pending adjustment only. Separate independent approval, reservation coverage and exact baseline checks required to modify stock.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PhysicalStocktakeCorrectionOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Overlapping count, stale version/baseline, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Stock correction commands disabled."
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/PhysicalStocktakeCorrectionInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "CatalogueIntegrityPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "q": {
            "type": "string"
          },
          "page": {
            "type": "integer",
            "minimum": 0
          },
          "pageSize": {
            "type": "integer",
            "minimum": 0
          },
          "total": {
            "type": "integer",
            "minimum": 0
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "variantId": {
                  "type": "string"
                },
                "productId": {
                  "type": "string"
                },
                "sku": {
                  "type": "string"
                },
                "productName": {
                  "type": "string"
                },
                "variantName": {
                  "type": "string"
                },
                "active": {
                  "type": "boolean"
                },
                "published": {
                  "type": "boolean"
                },
                "positiveLots": {
                  "type": "integer",
                  "minimum": 0
                },
                "activeClaims": {
                  "type": "integer",
                  "minimum": 0
                },
                "unexpiredClaims": {
                  "type": "integer",
                  "minimum": 0
                },
                "orderLines": {
                  "type": "integer",
                  "minimum": 0
                },
                "posReceiptLines": {
                  "type": "integer",
                  "minimum": 0
                },
                "purchaseLines": {
                  "type": "integer",
                  "minimum": 0
                },
                "transferLines": {
                  "type": "integer",
                  "minimum": 0
                },
                "posHoldLines": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "variantId",
                "productId",
                "sku",
                "productName",
                "variantName",
                "active",
                "published",
                "positiveLots",
                "activeClaims",
                "unexpiredClaims",
                "orderLines",
                "posReceiptLines",
                "purchaseLines",
                "transferLines",
                "posHoldLines"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "q",
          "page",
          "pageSize",
          "total",
          "hasNext",
          "limitReached",
          "rows"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/catalog/integrity/test-labelled": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only read-only review of test-labelled SKU candidates with stock and transaction dependency counts, not a retirement command.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CatalogueIntegrityPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          }
        }
      ]
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "CatalogueProductSetupInput": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "add_variant"
            ]
          },
          "sku": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "unit": {
            "type": "string",
            "enum": [
              "piece",
              "pack",
              "bottle",
              "box",
              "bag",
              "kg",
              "litre"
            ]
          },
          "unitSize": {
            "type": "string"
          },
          "priceMinor": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000000000
          },
          "barcode": {
            "type": "string",
            "pattern": "^[0-9]{8,14}$"
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "sku",
          "name",
          "unit",
          "unitSize",
          "priceMinor",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "publish"
            ]
          },
          "confirmedCatalogue": {
            "type": "boolean",
            "enum": [
              true
            ]
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "confirmedCatalogue",
          "note"
        ],
        "additionalProperties": false
      }
    ]
  },
  "CatalogueProductSetupOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "productId": {
            "type": "string"
          },
          "published": {
            "type": "boolean"
          },
          "variantId": {
            "type": "string"
          }
        },
        "required": [
          "productId",
          "published"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/catalog/products/{id}/setup": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Idempotent administrator-only setup of unpublished genuine products: add a unique variant without creating stock, or publish with approved featured image and confirmed catalogue evidence.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CatalogueProductSetupOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/CatalogueProductSetupInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "SupplierReturnRequest": {
    "type": "object",
    "properties": {
      "receiptLineId": {
        "type": "string",
        "format": "uuid"
      },
      "quantity": {
        "type": "string",
        "pattern": "^\\d{1,7}(\\.\\d{1,3})?$"
      },
      "reason": {
        "type": "string",
        "enum": [
          "damaged",
          "expired",
          "quality",
          "wrong_item",
          "supplier_agreement",
          "other"
        ]
      },
      "note": {
        "type": "string",
        "minLength": 8,
        "maxLength": 500
      },
      "confirmedPhysicalInspection": {
        "type": "boolean",
        "enum": [
          true
        ]
      }
    },
    "required": [
      "receiptLineId",
      "quantity",
      "reason",
      "note",
      "confirmedPhysicalInspection"
    ],
    "additionalProperties": false
  },
  "SupplierReturnAction": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "minimum": 1,
        "maximum": 2147483646
      },
      "action": {
        "type": "string",
        "enum": [
          "approve",
          "reject",
          "cancel"
        ]
      },
      "note": {
        "type": "string",
        "minLength": 3,
        "maxLength": 500
      }
    },
    "required": [
      "version",
      "action",
      "note"
    ],
    "additionalProperties": false
  },
  "SupplierReturnOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "reference": {
            "type": "string"
          },
          "version": {
            "type": "integer"
          },
          "status": {
            "type": "string",
            "enum": [
              "submitted",
              "approved",
              "rejected",
              "cancelled",
              "handed_over"
            ]
          }
        },
        "required": [
          "id",
          "reference",
          "version",
          "status"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "SupplierReturnPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "q": {
            "type": "string"
          },
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "reference": {
                  "type": "string"
                },
                "receiptLineId": {
                  "type": "string"
                },
                "orderReference": {
                  "type": "string"
                },
                "supplierName": {
                  "type": "string"
                },
                "deliveryReference": {
                  "type": "string"
                },
                "sku": {
                  "type": "string"
                },
                "productName": {
                  "type": "string"
                },
                "variantName": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                },
                "lotNumber": {
                  "type": "string"
                },
                "quantity": {
                  "type": "string"
                },
                "note": {
                  "type": "string"
                },
                "unitCostMinor": {
                  "type": "integer"
                },
                "estimatedMinor": {
                  "type": "integer"
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "submitted",
                    "approved",
                    "rejected",
                    "cancelled",
                    "handed_over"
                  ]
                },
                "version": {
                  "type": "integer"
                },
                "reason": {
                  "type": "string",
                  "enum": [
                    "damaged",
                    "expired",
                    "quality",
                    "wrong_item",
                    "supplier_agreement",
                    "other"
                  ]
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decidedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "decisionNote": {
                  "type": "string",
                  "nullable": true
                },
                "canDecide": {
                  "type": "boolean"
                },
                "canCancel": {
                  "type": "boolean"
                },
                "canHandover": {
                  "type": "boolean"
                },
                "handover": {
                  "type": "object",
                  "properties": {
                    "custodyReference": {
                      "type": "string"
                    },
                    "handedOverAt": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "recordedAt": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "beforeQuantity": {
                      "type": "string"
                    },
                    "afterQuantity": {
                      "type": "string"
                    },
                    "note": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "custodyReference",
                    "handedOverAt",
                    "recordedAt",
                    "beforeQuantity",
                    "afterQuantity",
                    "note"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "canRecordCredit": {
                  "type": "boolean"
                },
                "creditedMinor": {
                  "type": "integer"
                },
                "creditNotes": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string"
                      },
                      "reference": {
                        "type": "string"
                      },
                      "issuedOn": {
                        "type": "string",
                        "format": "date"
                      },
                      "amountMinor": {
                        "type": "integer"
                      },
                      "recordedAt": {
                        "type": "string",
                        "format": "date-time"
                      },
                      "note": {
                        "type": "string"
                      }
                    },
                    "required": [
                      "id",
                      "reference",
                      "issuedOn",
                      "amountMinor",
                      "recordedAt",
                      "note"
                    ],
                    "additionalProperties": false
                  }
                }
              },
              "required": [
                "id",
                "reference",
                "receiptLineId",
                "orderReference",
                "supplierName",
                "deliveryReference",
                "sku",
                "productName",
                "variantName",
                "unit",
                "lotNumber",
                "quantity",
                "note",
                "unitCostMinor",
                "estimatedMinor",
                "status",
                "version",
                "reason",
                "createdAt",
                "decidedAt",
                "decisionNote",
                "canDecide",
                "canCancel",
                "canHandover",
                "handover",
                "canRecordCredit",
                "creditedMinor",
                "creditNotes"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "locationId",
          "locationName",
          "q",
          "page",
          "pageSize",
          "hasNext",
          "limitReached",
          "rows"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases/returns": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Branch-scoped supplier return authorization history; no physical or financial movement.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SupplierReturnPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000,
            "default": 1
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Create a matched-lot supplier return request or independently decide it. Does not hold or deduct stock or authorize supplier credit.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SupplierReturnOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/SupplierReturnRequest"
            }
          }
        }
      }
    }
  },
  "/api/v1/admin/purchases/returns/{id}/actions": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Create a matched-lot supplier return request or independently decide it. Does not hold or deduct stock or authorize supplier credit.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SupplierReturnOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/SupplierReturnAction"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "SupplierHandoverInput": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "minimum": 1,
        "maximum": 2147483646
      },
      "custodyReference": {
        "type": "string",
        "minLength": 3,
        "maxLength": 120
      },
      "handedOverAt": {
        "type": "string",
        "format": "date-time"
      },
      "note": {
        "type": "string",
        "minLength": 8,
        "maxLength": 500
      },
      "confirmedHandover": {
        "type": "boolean",
        "enum": [
          true
        ]
      }
    },
    "required": [
      "version",
      "custodyReference",
      "handedOverAt",
      "note",
      "confirmedHandover"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases/returns/{id}/handover": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Feature-gated witnessed branch inventory manager handover of approved supplier returns, with atomic deduction and claim protection. No supplier credit or settlement.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SupplierReturnOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Supplier handover commands disabled."
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/SupplierHandoverInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "SupplierCreditNoteInput": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "minimum": 1,
        "maximum": 2147483646
      },
      "reference": {
        "type": "string",
        "minLength": 3,
        "maxLength": 120,
        "pattern": "^[A-Za-z0-9][A-Za-z0-9 ._/-]*$"
      },
      "issuedOn": {
        "type": "string",
        "format": "date"
      },
      "amountMinor": {
        "type": "integer",
        "minimum": 1,
        "maximum": 2147483647
      },
      "note": {
        "type": "string",
        "minLength": 8,
        "maxLength": 500
      },
      "confirmedSupplierDocument": {
        "type": "boolean",
        "enum": [
          true
        ]
      }
    },
    "required": [
      "version",
      "reference",
      "issuedOn",
      "amountMinor",
      "note",
      "confirmedSupplierDocument"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases/returns/{id}/credit-notes": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator records actual supplier credit-note evidence for completed physical return; unique supplier reference and cumulative original-cost cap. No payable, journal or payment posting.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SupplierReturnOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/SupplierCreditNoteInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "SupplierInvoiceEvidenceInput": {
    "type": "object",
    "properties": {
      "reference": {
        "type": "string",
        "minLength": 3,
        "maxLength": 120,
        "pattern": "^[A-Za-z0-9][A-Za-z0-9 ._/-]*$"
      },
      "issuedOn": {
        "type": "string",
        "format": "date"
      },
      "dueOn": {
        "type": "string",
        "format": "date"
      },
      "amountMinor": {
        "type": "integer",
        "minimum": 1,
        "maximum": 2147483647
      },
      "note": {
        "type": "string",
        "minLength": 8,
        "maxLength": 500
      },
      "confirmedSupplierInvoice": {
        "type": "boolean",
        "enum": [
          true
        ]
      }
    },
    "required": [
      "reference",
      "issuedOn",
      "amountMinor",
      "note",
      "confirmedSupplierInvoice"
    ],
    "additionalProperties": false
  },
  "SupplierInvoiceEvidenceOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "reference": {
            "type": "string"
          },
          "version": {
            "type": "integer",
            "enum": [
              1
            ]
          },
          "status": {
            "type": "string",
            "enum": [
              "recorded"
            ]
          }
        },
        "required": [
          "id",
          "reference",
          "version",
          "status"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases/receipts/{id}/invoice": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Admin-only single matched receipt supplier invoice evidence, exact approved cost, unique supplier reference. No payable or journal posting.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SupplierInvoiceEvidenceOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/SupplierInvoiceEvidenceInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "SupplierDocumentReconciliationPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "q": {
            "type": "string"
          },
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "observedOn": {
            "type": "string",
            "format": "date"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "invoiceId": {
                  "type": "string"
                },
                "receiptId": {
                  "type": "string"
                },
                "invoiceReference": {
                  "type": "string"
                },
                "supplierName": {
                  "type": "string"
                },
                "supplierCode": {
                  "type": "string"
                },
                "orderReference": {
                  "type": "string"
                },
                "deliveryReference": {
                  "type": "string"
                },
                "issuedOn": {
                  "type": "string",
                  "format": "date"
                },
                "dueOn": {
                  "type": "string",
                  "format": "date",
                  "nullable": true
                },
                "invoiceMinor": {
                  "type": "integer"
                },
                "creditEvidenceMinor": {
                  "type": "string",
                  "pattern": "^\\d+$"
                },
                "creditDocumentCount": {
                  "type": "integer"
                },
                "documentAgeDays": {
                  "type": "integer"
                },
                "dueDatePassed": {
                  "type": "boolean"
                },
                "ledgerState": {
                  "type": "string",
                  "enum": [
                    "unposted",
                    "open",
                    "settled",
                    "reversed"
                  ]
                },
                "postedBalanceMinor": {
                  "type": "integer",
                  "nullable": true,
                  "minimum": 0
                },
                "pendingPostingCount": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 500
                },
                "overduePosted": {
                  "type": "boolean"
                }
              },
              "required": [
                "invoiceId",
                "receiptId",
                "invoiceReference",
                "supplierName",
                "supplierCode",
                "orderReference",
                "deliveryReference",
                "issuedOn",
                "dueOn",
                "invoiceMinor",
                "creditEvidenceMinor",
                "creditDocumentCount",
                "documentAgeDays",
                "dueDatePassed",
                "ledgerState",
                "postedBalanceMinor",
                "pendingPostingCount",
                "overduePosted"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "locationId",
          "locationName",
          "q",
          "page",
          "pageSize",
          "observedOn",
          "hasNext",
          "limitReached",
          "rows"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases/documents": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only read-only invoice and same-receipt supplier credit document evidence; does not infer payment or payable balances.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SupplierDocumentReconciliationPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000,
            "default": 1
          }
        }
      ]
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "PayablePolicyPageEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "locationId": {
            "type": "string"
          },
          "locationName": {
            "type": "string"
          },
          "q": {
            "type": "string"
          },
          "page": {
            "type": "integer"
          },
          "pageSize": {
            "type": "integer"
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "format": "uuid"
                },
                "reference": {
                  "type": "string"
                },
                "version": {
                  "type": "integer"
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "submitted",
                    "open",
                    "closed",
                    "rejected",
                    "cancelled"
                  ]
                },
                "from": {
                  "type": "string",
                  "format": "date"
                },
                "to": {
                  "type": "string",
                  "format": "date"
                },
                "purchaseClearing": {
                  "type": "string",
                  "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
                },
                "supplierPayable": {
                  "type": "string",
                  "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
                },
                "returnClearing": {
                  "type": "string",
                  "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
                },
                "bank": {
                  "type": "string",
                  "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
                },
                "cash": {
                  "type": "string",
                  "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
                },
                "note": {
                  "type": "string"
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decisionNote": {
                  "type": "string",
                  "nullable": true
                },
                "decidedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "closedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "closeNote": {
                  "type": "string",
                  "nullable": true
                },
                "canDecide": {
                  "type": "boolean"
                },
                "canCancel": {
                  "type": "boolean"
                },
                "canClose": {
                  "type": "boolean"
                }
              },
              "required": [
                "id",
                "reference",
                "version",
                "status",
                "from",
                "to",
                "purchaseClearing",
                "supplierPayable",
                "returnClearing",
                "bank",
                "cash",
                "note",
                "createdAt",
                "decisionNote",
                "decidedAt",
                "closedAt",
                "closeNote",
                "canDecide",
                "canCancel",
                "canClose"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "locationId",
          "locationName",
          "q",
          "page",
          "pageSize",
          "hasNext",
          "limitReached",
          "rows"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "PayablePolicyCommand": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit"
            ]
          },
          "from": {
            "type": "string",
            "format": "date"
          },
          "to": {
            "type": "string",
            "format": "date"
          },
          "purchaseClearing": {
            "type": "string",
            "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
          },
          "supplierPayable": {
            "type": "string",
            "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
          },
          "returnClearing": {
            "type": "string",
            "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
          },
          "bank": {
            "type": "string",
            "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
          },
          "cash": {
            "type": "string",
            "pattern": "^[A-Z0-9][A-Z0-9._-]{0,31}$"
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmedAccountMapping": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "from",
          "to",
          "purchaseClearing",
          "supplierPayable",
          "returnClearing",
          "bank",
          "cash",
          "note",
          "confirmedAccountMapping"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "approve",
              "reject",
              "cancel",
              "close"
            ]
          },
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "version": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483646
          },
          "note": {
            "type": "string",
            "minLength": 3,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "id",
          "version",
          "note"
        ],
        "additionalProperties": false
      }
    ]
  },
  "PayablePolicyOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "reference": {
            "type": "string"
          },
          "version": {
            "type": "integer"
          },
          "status": {
            "type": "string",
            "enum": [
              "submitted",
              "open",
              "closed",
              "rejected",
              "cancelled"
            ]
          }
        },
        "required": [
          "id",
          "reference",
          "version",
          "status"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases/accounting-policy": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only branch accounting policy and period register; no financial posting.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PayablePolicyPageEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000,
            "default": 1
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator submits verified account mappings and period; independent administrator approves/rejects/closes, maker cancels; no financial posting.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PayablePolicyOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/PayablePolicyCommand"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "SupplierPayableLedgerEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "invoiceId": {
            "type": "string",
            "format": "uuid"
          },
          "invoiceReference": {
            "type": "string"
          },
          "supplierName": {
            "type": "string"
          },
          "invoiceMinor": {
            "type": "integer"
          },
          "balanceMinor": {
            "type": "integer"
          },
          "invoicePosted": {
            "type": "boolean"
          },
          "postingEnabled": {
            "type": "boolean"
          },
          "creditOptions": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "format": "uuid"
                },
                "reference": {
                  "type": "string"
                },
                "amountMinor": {
                  "type": "integer"
                },
                "issuedOn": {
                  "type": "string",
                  "format": "date"
                }
              },
              "required": [
                "id",
                "reference",
                "amountMinor",
                "issuedOn"
              ],
              "additionalProperties": false
            }
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "format": "uuid"
                },
                "reference": {
                  "type": "string"
                },
                "version": {
                  "type": "integer"
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "submitted",
                    "posted",
                    "rejected",
                    "cancelled"
                  ]
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "invoice",
                    "credit",
                    "payment",
                    "reversal"
                  ]
                },
                "postingOn": {
                  "type": "string",
                  "format": "date"
                },
                "amountMinor": {
                  "type": "integer"
                },
                "debitCode": {
                  "type": "string"
                },
                "creditCode": {
                  "type": "string"
                },
                "note": {
                  "type": "string"
                },
                "decisionNote": {
                  "type": "string",
                  "nullable": true
                },
                "paymentReference": {
                  "type": "string",
                  "nullable": true
                },
                "paymentOn": {
                  "type": "string",
                  "format": "date",
                  "nullable": true
                },
                "settlementAccount": {
                  "type": "string",
                  "nullable": true
                },
                "reversalOfId": {
                  "type": "string",
                  "nullable": true
                },
                "creditNoteId": {
                  "type": "string",
                  "nullable": true
                },
                "sequence": {
                  "type": "integer",
                  "nullable": true
                },
                "canDecide": {
                  "type": "boolean"
                },
                "canCancel": {
                  "type": "boolean"
                },
                "canReverse": {
                  "type": "boolean"
                }
              },
              "required": [
                "id",
                "reference",
                "version",
                "status",
                "kind",
                "postingOn",
                "amountMinor",
                "debitCode",
                "creditCode",
                "note",
                "decisionNote",
                "paymentReference",
                "paymentOn",
                "settlementAccount",
                "reversalOfId",
                "creditNoteId",
                "sequence",
                "canDecide",
                "canCancel",
                "canReverse"
              ],
              "additionalProperties": false
            }
          }
        },
        "required": [
          "invoiceId",
          "invoiceReference",
          "supplierName",
          "invoiceMinor",
          "balanceMinor",
          "invoicePosted",
          "postingEnabled",
          "creditOptions",
          "rows"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "PayablePostingCommand": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "invoice"
            ]
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "postingOn",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "credit"
            ]
          },
          "creditNoteId": {
            "type": "string",
            "format": "uuid"
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "creditNoteId",
          "postingOn",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "payment"
            ]
          },
          "paymentReference": {
            "type": "string",
            "minLength": 3,
            "maxLength": 120
          },
          "paymentOn": {
            "type": "string",
            "format": "date"
          },
          "settlementAccount": {
            "type": "string",
            "enum": [
              "bank",
              "cash"
            ]
          },
          "amountMinor": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483647
          },
          "confirmedActualPayment": {
            "type": "boolean",
            "enum": [
              true
            ]
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "paymentReference",
          "paymentOn",
          "settlementAccount",
          "amountMinor",
          "confirmedActualPayment",
          "postingOn",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "reversal"
            ]
          },
          "reversalOfId": {
            "type": "string",
            "format": "uuid"
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "reversalOfId",
          "postingOn",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "approve",
              "reject",
              "cancel"
            ]
          },
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "version": {
            "type": "integer",
            "minimum": 1,
            "maximum": 2147483646
          },
          "note": {
            "type": "string",
            "minLength": 3,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "id",
          "version",
          "note"
        ],
        "additionalProperties": false
      }
    ]
  },
  "PayablePostingOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "format": "uuid"
          },
          "reference": {
            "type": "string"
          },
          "version": {
            "type": "integer"
          },
          "status": {
            "type": "string",
            "enum": [
              "submitted",
              "posted",
              "rejected",
              "cancelled"
            ]
          }
        },
        "required": [
          "id",
          "reference",
          "version",
          "status"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/purchases/documents/{id}/postings": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only invoice-specific supplier payable posting register; balance based exclusively on posted journals.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/SupplierPayableLedgerEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off independently approved invoice, credit, actual payment evidence or reversal posting. No transfer of funds.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/PayablePostingOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Supplier payable posting commands disabled."
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/PayablePostingCommand"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "InternalTransferListEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "destinationId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "sourceId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "requested",
                    "authorized",
                    "reserved",
                    "cancelled",
                    "rejected",
                    "in_transit"
                  ]
                },
                "version": {
                  "type": "integer"
                },
                "requestedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string"
                },
                "decidedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "decisionNote": {
                  "type": "string",
                  "nullable": true
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decidedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "lines": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "variantId": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "quantity": {
                        "type": "string",
                        "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                      }
                    },
                    "required": [
                      "id",
                      "variantId",
                      "quantity"
                    ],
                    "additionalProperties": false
                  },
                  "maxItems": 100
                },
                "reservedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "reservedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "reservationExpiresAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "cancelledBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "cancelledAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "cancellationNote": {
                  "type": "string",
                  "nullable": true
                },
                "dispatch": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "dispatchedAt": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "dispatchedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "handoverReference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "currency": {
                      "type": "string",
                      "enum": [
                        "GHS"
                      ]
                    },
                    "totalValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "lots": {
                      "type": "array",
                      "items": {
                        "type": "object",
                        "properties": {
                          "id": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "lotId": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "variantId": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "quantity": {
                            "type": "string",
                            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                          },
                          "lotNumber": {
                            "type": "string"
                          },
                          "expiryDate": {
                            "type": "string",
                            "format": "date",
                            "nullable": true
                          },
                          "unitCostMinor": {
                            "type": "integer"
                          },
                          "valueMinor": {
                            "type": "string",
                            "pattern": "^\\d{1,19}$"
                          }
                        },
                        "required": [
                          "id",
                          "lotId",
                          "variantId",
                          "quantity",
                          "lotNumber",
                          "expiryDate",
                          "unitCostMinor",
                          "valueMinor"
                        ],
                        "additionalProperties": false
                      }
                    }
                  },
                  "required": [
                    "id",
                    "dispatchedAt",
                    "dispatchedBy",
                    "handoverReference",
                    "currency",
                    "totalValueMinor",
                    "lots"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "receiptCommandsEnabled": {
                  "type": "boolean"
                },
                "receiptProgress": {
                  "type": "object",
                  "properties": {
                    "state": {
                      "type": "string",
                      "enum": [
                        "not_received",
                        "partial",
                        "fully_received_pending_close",
                        "closed"
                      ]
                    },
                    "acceptedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "outstandingValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "lots": {
                      "type": "array",
                      "items": {
                        "type": "object",
                        "properties": {
                          "dispatchLotId": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "acceptedQuantity": {
                            "type": "string",
                            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                          },
                          "remainingQuantity": {
                            "type": "string",
                            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                          },
                          "acceptedValueMinor": {
                            "type": "string",
                            "pattern": "^\\d{1,19}$"
                          },
                          "outstandingValueMinor": {
                            "type": "string",
                            "pattern": "^\\d{1,19}$"
                          }
                        },
                        "required": [
                          "dispatchLotId",
                          "acceptedQuantity",
                          "remainingQuantity",
                          "acceptedValueMinor",
                          "outstandingValueMinor"
                        ],
                        "additionalProperties": false
                      }
                    }
                  },
                  "required": [
                    "state",
                    "acceptedValueMinor",
                    "outstandingValueMinor",
                    "lots"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "reservationStatus": {
                  "type": "string",
                  "enum": [
                    "consumed",
                    "released",
                    "none",
                    "expired",
                    "active",
                    "inconsistent"
                  ]
                },
                "stockReserved": {
                  "type": "boolean"
                },
                "stockMoved": {
                  "type": "boolean"
                },
                "financialPostingCreated": {
                  "type": "boolean",
                  "enum": [
                    false
                  ]
                },
                "closureCommandsEnabled": {
                  "type": "boolean"
                },
                "closure": {
                  "type": "object",
                  "additionalProperties": false,
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "closedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "closeReference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reviewNote": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "acceptedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "receiptCount": {
                      "type": "integer",
                      "minimum": 1
                    },
                    "closedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "closedBy",
                    "closeReference",
                    "reviewNote",
                    "acceptedValueMinor",
                    "receiptCount",
                    "closedAt"
                  ],
                  "nullable": true
                }
              },
              "required": [
                "id",
                "destinationId",
                "sourceId",
                "status",
                "version",
                "requestedBy",
                "note",
                "decidedBy",
                "decisionNote",
                "createdAt",
                "decidedAt",
                "lines",
                "reservedBy",
                "reservedAt",
                "reservationExpiresAt",
                "cancelledBy",
                "cancelledAt",
                "cancellationNote",
                "dispatch",
                "receiptCommandsEnabled",
                "receiptProgress",
                "reservationStatus",
                "stockReserved",
                "stockMoved",
                "financialPostingCreated",
                "closureCommandsEnabled",
                "closure"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "capped": {
            "type": "boolean"
          }
        },
        "required": [
          "items",
          "capped"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "InternalTransferRowEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "destinationId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "sourceId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "nullable": true
          },
          "status": {
            "type": "string",
            "enum": [
              "requested",
              "authorized",
              "reserved",
              "cancelled",
              "rejected",
              "in_transit"
            ]
          },
          "version": {
            "type": "integer"
          },
          "requestedBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string"
          },
          "decidedBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "nullable": true
          },
          "decisionNote": {
            "type": "string",
            "nullable": true
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "decidedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "lines": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "variantId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "quantity": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                }
              },
              "required": [
                "id",
                "variantId",
                "quantity"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "reservedBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "nullable": true
          },
          "reservedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "reservationExpiresAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "cancelledBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "nullable": true
          },
          "cancelledAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "cancellationNote": {
            "type": "string",
            "nullable": true
          },
          "dispatch": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "dispatchedAt": {
                "type": "string",
                "format": "date-time"
              },
              "dispatchedBy": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "handoverReference": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "currency": {
                "type": "string",
                "enum": [
                  "GHS"
                ]
              },
              "totalValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "lots": {
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "lotId": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "variantId": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "quantity": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "lotNumber": {
                      "type": "string"
                    },
                    "expiryDate": {
                      "type": "string",
                      "format": "date",
                      "nullable": true
                    },
                    "unitCostMinor": {
                      "type": "integer"
                    },
                    "valueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    }
                  },
                  "required": [
                    "id",
                    "lotId",
                    "variantId",
                    "quantity",
                    "lotNumber",
                    "expiryDate",
                    "unitCostMinor",
                    "valueMinor"
                  ],
                  "additionalProperties": false
                }
              }
            },
            "required": [
              "id",
              "dispatchedAt",
              "dispatchedBy",
              "handoverReference",
              "currency",
              "totalValueMinor",
              "lots"
            ],
            "additionalProperties": false,
            "nullable": true
          },
          "receiptCommandsEnabled": {
            "type": "boolean"
          },
          "receiptProgress": {
            "type": "object",
            "properties": {
              "state": {
                "type": "string",
                "enum": [
                  "not_received",
                  "partial",
                  "fully_received_pending_close",
                  "closed"
                ]
              },
              "acceptedValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "outstandingValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "lots": {
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "dispatchLotId": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "acceptedQuantity": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "remainingQuantity": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "acceptedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "outstandingValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    }
                  },
                  "required": [
                    "dispatchLotId",
                    "acceptedQuantity",
                    "remainingQuantity",
                    "acceptedValueMinor",
                    "outstandingValueMinor"
                  ],
                  "additionalProperties": false
                }
              }
            },
            "required": [
              "state",
              "acceptedValueMinor",
              "outstandingValueMinor",
              "lots"
            ],
            "additionalProperties": false,
            "nullable": true
          },
          "reservationStatus": {
            "type": "string",
            "enum": [
              "consumed",
              "released",
              "none",
              "expired",
              "active",
              "inconsistent"
            ]
          },
          "stockReserved": {
            "type": "boolean"
          },
          "stockMoved": {
            "type": "boolean"
          },
          "financialPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "closureCommandsEnabled": {
            "type": "boolean"
          },
          "closure": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "id": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "closedBy": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "closeReference": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "reviewNote": {
                "type": "string",
                "minLength": 8,
                "maxLength": 500
              },
              "acceptedValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "receiptCount": {
                "type": "integer",
                "minimum": 1
              },
              "closedAt": {
                "type": "string",
                "format": "date-time"
              }
            },
            "required": [
              "id",
              "closedBy",
              "closeReference",
              "reviewNote",
              "acceptedValueMinor",
              "receiptCount",
              "closedAt"
            ],
            "nullable": true
          }
        },
        "required": [
          "id",
          "destinationId",
          "sourceId",
          "status",
          "version",
          "requestedBy",
          "note",
          "decidedBy",
          "decisionNote",
          "createdAt",
          "decidedAt",
          "lines",
          "reservedBy",
          "reservedAt",
          "reservationExpiresAt",
          "cancelledBy",
          "cancelledAt",
          "cancellationNote",
          "dispatch",
          "receiptCommandsEnabled",
          "receiptProgress",
          "reservationStatus",
          "stockReserved",
          "stockMoved",
          "financialPostingCreated",
          "closureCommandsEnabled",
          "closure"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "InternalTransferOptionsEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "role": {
            "type": "string",
            "enum": [
              "admin",
              "inventory_manager"
            ]
          },
          "locations": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "name": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "name"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "locationsCapped": {
            "type": "boolean"
          },
          "variants": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "name": {
                  "type": "string"
                },
                "sku": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                },
                "productName": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "name",
                "sku",
                "unit",
                "productName"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "variantsCapped": {
            "type": "boolean"
          }
        },
        "required": [
          "role",
          "locations",
          "locationsCapped",
          "variants",
          "variantsCapped"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "InternalTransferRequestInput": {
    "type": "object",
    "properties": {
      "destinationId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      },
      "note": {
        "type": "string",
        "maxLength": 500
      },
      "lines": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "variantId": {
              "type": "string",
              "minLength": 1,
              "maxLength": 128
            },
            "quantity": {
              "type": "string",
              "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
            }
          },
          "required": [
            "variantId",
            "quantity"
          ],
          "additionalProperties": false
        },
        "maxItems": 100,
        "minItems": 1
      }
    },
    "required": [
      "destinationId",
      "note",
      "lines"
    ],
    "additionalProperties": false
  },
  "InternalTransferDecisionInput": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "authorize"
            ]
          },
          "version": {
            "type": "integer",
            "enum": [
              1
            ]
          },
          "sourceId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "version",
          "sourceId",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "reject"
            ]
          },
          "version": {
            "type": "integer",
            "enum": [
              1
            ]
          },
          "note": {
            "type": "string",
            "maxLength": 500,
            "minLength": 1
          }
        },
        "required": [
          "action",
          "version",
          "note"
        ],
        "additionalProperties": false
      }
    ]
  },
  "InternalTransferReserveInput": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "enum": [
          2
        ]
      }
    },
    "required": [
      "version"
    ],
    "additionalProperties": false
  },
  "InternalTransferCancelInput": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "enum": [
          3
        ]
      },
      "note": {
        "type": "string",
        "maxLength": 500,
        "minLength": 1
      }
    },
    "required": [
      "version",
      "note"
    ],
    "additionalProperties": false
  },
  "InternalTransferDispatchInput": {
    "type": "object",
    "properties": {
      "version": {
        "type": "integer",
        "enum": [
          3
        ]
      },
      "handoverReference": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      }
    },
    "required": [
      "version",
      "handoverReference"
    ],
    "additionalProperties": false
  },
  "InternalTransferReceiptInput": {
    "type": "object",
    "properties": {
      "receiptReference": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      },
      "inspectionNote": {
        "type": "string",
        "maxLength": 500,
        "minLength": 8
      },
      "confirmedPhysicalInspection": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "lines": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "dispatchLotId": {
              "type": "string",
              "minLength": 1,
              "maxLength": 128
            },
            "quantity": {
              "type": "string",
              "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
            }
          },
          "required": [
            "dispatchLotId",
            "quantity"
          ],
          "additionalProperties": false
        },
        "maxItems": 100,
        "minItems": 1
      }
    },
    "required": [
      "receiptReference",
      "inspectionNote",
      "confirmedPhysicalInspection",
      "lines"
    ],
    "additionalProperties": false
  },
  "InternalTransferReceiptEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "transferId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "receiptReference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "inspectionNote": {
            "type": "string"
          },
          "receivedBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "lines": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "dispatchLotId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "destinationLotId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "quantity": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                },
                "valueMinor": {
                  "type": "string",
                  "pattern": "^\\d{1,19}$"
                },
                "roundingMinor": {
                  "type": "string",
                  "pattern": "^-?\\d+$"
                }
              },
              "required": [
                "dispatchLotId",
                "destinationLotId",
                "quantity",
                "valueMinor",
                "roundingMinor"
              ],
              "additionalProperties": false
            },
            "maxItems": 100,
            "minItems": 1
          },
          "financialPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "id",
          "transferId",
          "receiptReference",
          "inspectionNote",
          "receivedBy",
          "createdAt",
          "lines",
          "financialPostingCreated"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "InternalTransferCloseInput": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "version": {
        "type": "integer",
        "enum": [
          4
        ]
      },
      "closeReference": {
        "type": "string",
        "minLength": 1,
        "maxLength": 128
      },
      "reviewNote": {
        "type": "string",
        "minLength": 8,
        "maxLength": 500
      },
      "confirmedReconciliation": {
        "type": "boolean",
        "enum": [
          true
        ]
      }
    },
    "required": [
      "version",
      "closeReference",
      "reviewNote",
      "confirmedReconciliation"
    ]
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/transfer-requisitions": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off branch transfer authority. Scoped transfer history with actual destination acceptance progress.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferListEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": []
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off branch transfer authority. Submit a destination requisition without moving stock.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferRowEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferRequestInput"
            }
          }
        }
      }
    }
  },
  "/api/v1/inventory/transfer-requisitions/options": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off branch transfer authority. Permitted active branch and bounded variant options.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferOptionsEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        }
      ]
    }
  },
  "/api/v1/inventory/transfer-requisitions/{id}/decision": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off branch transfer authority. Head office authorizes or rejects a request.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferRowEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferDecisionInput"
            }
          }
        }
      }
    }
  },
  "/api/v1/inventory/transfer-requisitions/{id}/reserve": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off branch transfer authority. Reserve original source stock.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferRowEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferReserveInput"
            }
          }
        }
      }
    }
  },
  "/api/v1/inventory/transfer-requisitions/{id}/cancel-reservation": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off branch transfer authority. Release an unconsumed reservation.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferRowEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferCancelInput"
            }
          }
        }
      }
    }
  },
  "/api/v1/inventory/transfer-requisitions/{id}/dispatch": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off branch transfer authority. Confirm physical dispatch and immutable source depletion.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferRowEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferDispatchInput"
            }
          }
        }
      }
    }
  },
  "/api/v1/inventory/transfer-requisitions/{id}/receive": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off branch transfer authority. Independently gated destination receipt; actual inspected quantities and original carrying value, no financial posting or closure.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferReceiptEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferReceiptInput"
            }
          }
        }
      }
    }
  },
  "/api/v1/inventory/transfer-requisitions/{id}/close": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off independent head-office reconciliation of fully received original dispatch quantity and carrying value. No stock movement or financial posting.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferRowEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferCloseInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "InternalTransferDiscrepancyInput": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "observe"
            ]
          },
          "dispatchLotId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "kind": {
            "type": "string",
            "enum": [
              "missing",
              "damaged",
              "expired",
              "quantity_mismatch"
            ]
          },
          "quantity": {
            "type": "string",
            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "dispatchLotId",
          "kind",
          "quantity",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "resolve_missing"
            ]
          },
          "discrepancyId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "discrepancyId",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      }
    ]
  },
  "InternalTransferDiscrepancyEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "transferId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "commandsEnabled": {
            "type": "boolean"
          },
          "items": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "dispatchLotId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "missing",
                    "damaged",
                    "expired",
                    "quantity_mismatch"
                  ]
                },
                "quantity": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                },
                "acceptedAtObservation": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                },
                "observedValueMinor": {
                  "type": "string",
                  "pattern": "^\\d{1,19}$"
                },
                "observedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 500
                },
                "observedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "resolution": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reviewedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "acceptedAtResolution": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "resolvedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "reviewedBy",
                    "reference",
                    "note",
                    "acceptedAtResolution",
                    "resolvedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                }
              },
              "required": [
                "id",
                "dispatchLotId",
                "kind",
                "quantity",
                "acceptedAtObservation",
                "observedValueMinor",
                "observedBy",
                "reference",
                "note",
                "observedAt",
                "resolution"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "stockMovementCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "financialPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "transferId",
          "commandsEnabled",
          "items",
          "stockMovementCreated",
          "financialPostingCreated"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/transfer-requisitions/{id}/discrepancies": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Branch-scoped immutable transfer discrepancy and resolution evidence; private no-store.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferDiscrepancyEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off confirmed discrepancy observation or independent resolution of later-received missing stock. No stock movement or financial posting.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferDiscrepancyEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferDiscrepancyInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "InternalTransferListEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "destinationId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "sourceId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "status": {
                  "type": "string",
                  "enum": [
                    "requested",
                    "authorized",
                    "reserved",
                    "cancelled",
                    "rejected",
                    "in_transit"
                  ]
                },
                "version": {
                  "type": "integer"
                },
                "requestedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string"
                },
                "decidedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "decisionNote": {
                  "type": "string",
                  "nullable": true
                },
                "createdAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decidedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "lines": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "variantId": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "quantity": {
                        "type": "string",
                        "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                      }
                    },
                    "required": [
                      "id",
                      "variantId",
                      "quantity"
                    ],
                    "additionalProperties": false
                  },
                  "maxItems": 100
                },
                "reservedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "reservedAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "reservationExpiresAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "cancelledBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "cancelledAt": {
                  "type": "string",
                  "format": "date-time",
                  "nullable": true
                },
                "cancellationNote": {
                  "type": "string",
                  "nullable": true
                },
                "dispatch": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "dispatchedAt": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "dispatchedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "handoverReference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "currency": {
                      "type": "string",
                      "enum": [
                        "GHS"
                      ]
                    },
                    "totalValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "lots": {
                      "type": "array",
                      "items": {
                        "type": "object",
                        "properties": {
                          "id": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "lotId": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "variantId": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "quantity": {
                            "type": "string",
                            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                          },
                          "lotNumber": {
                            "type": "string"
                          },
                          "expiryDate": {
                            "type": "string",
                            "format": "date",
                            "nullable": true
                          },
                          "unitCostMinor": {
                            "type": "integer"
                          },
                          "valueMinor": {
                            "type": "string",
                            "pattern": "^\\d{1,19}$"
                          }
                        },
                        "required": [
                          "id",
                          "lotId",
                          "variantId",
                          "quantity",
                          "lotNumber",
                          "expiryDate",
                          "unitCostMinor",
                          "valueMinor"
                        ],
                        "additionalProperties": false
                      }
                    }
                  },
                  "required": [
                    "id",
                    "dispatchedAt",
                    "dispatchedBy",
                    "handoverReference",
                    "currency",
                    "totalValueMinor",
                    "lots"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "receiptCommandsEnabled": {
                  "type": "boolean"
                },
                "receiptProgress": {
                  "type": "object",
                  "properties": {
                    "state": {
                      "type": "string",
                      "enum": [
                        "not_received",
                        "partial",
                        "fully_received_pending_close",
                        "fully_accounted_pending_close",
                        "closed"
                      ]
                    },
                    "acceptedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "outstandingValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "lots": {
                      "type": "array",
                      "items": {
                        "type": "object",
                        "properties": {
                          "dispatchLotId": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "acceptedQuantity": {
                            "type": "string",
                            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                          },
                          "remainingQuantity": {
                            "type": "string",
                            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                          },
                          "acceptedValueMinor": {
                            "type": "string",
                            "pattern": "^\\d{1,19}$"
                          },
                          "outstandingValueMinor": {
                            "type": "string",
                            "pattern": "^\\d{1,19}$"
                          },
                          "quarantinedQuantity": {
                            "type": "string",
                            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                          },
                          "lostQuantity": {
                            "type": "string",
                            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                          },
                          "receiptRoundingMinor": {
                            "type": "string",
                            "pattern": "^-?\\d{1,19}$"
                          },
                          "quarantineRoundingMinor": {
                            "type": "string",
                            "pattern": "^-?\\d{1,19}$"
                          },
                          "quarantinedValueMinor": {
                            "type": "string",
                            "pattern": "^\\d{1,19}$"
                          },
                          "lossValueMinor": {
                            "type": "string",
                            "pattern": "^\\d{1,19}$"
                          }
                        },
                        "required": [
                          "dispatchLotId",
                          "acceptedQuantity",
                          "remainingQuantity",
                          "acceptedValueMinor",
                          "outstandingValueMinor",
                          "quarantinedQuantity",
                          "lostQuantity",
                          "quarantinedValueMinor",
                          "lossValueMinor"
                        ],
                        "additionalProperties": false
                      }
                    },
                    "quarantinedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "lossValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "dispositionCount": {
                      "type": "integer",
                      "minimum": 0
                    }
                  },
                  "required": [
                    "state",
                    "acceptedValueMinor",
                    "outstandingValueMinor",
                    "lots",
                    "quarantinedValueMinor",
                    "lossValueMinor",
                    "dispositionCount"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "reservationStatus": {
                  "type": "string",
                  "enum": [
                    "consumed",
                    "released",
                    "none",
                    "expired",
                    "active",
                    "inconsistent"
                  ]
                },
                "stockReserved": {
                  "type": "boolean"
                },
                "stockMoved": {
                  "type": "boolean"
                },
                "financialPostingCreated": {
                  "type": "boolean",
                  "enum": [
                    false
                  ]
                },
                "closureCommandsEnabled": {
                  "type": "boolean"
                },
                "closure": {
                  "type": "object",
                  "additionalProperties": false,
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "closedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "closeReference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reviewNote": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "acceptedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "receiptCount": {
                      "type": "integer",
                      "minimum": 0
                    },
                    "closedAt": {
                      "type": "string",
                      "format": "date-time"
                    },
                    "quarantinedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "lossValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "dispositionCount": {
                      "type": "integer",
                      "minimum": 0
                    }
                  },
                  "required": [
                    "id",
                    "closedBy",
                    "closeReference",
                    "reviewNote",
                    "acceptedValueMinor",
                    "receiptCount",
                    "closedAt",
                    "quarantinedValueMinor",
                    "lossValueMinor",
                    "dispositionCount"
                  ],
                  "nullable": true
                }
              },
              "required": [
                "id",
                "destinationId",
                "sourceId",
                "status",
                "version",
                "requestedBy",
                "note",
                "decidedBy",
                "decisionNote",
                "createdAt",
                "decidedAt",
                "lines",
                "reservedBy",
                "reservedAt",
                "reservationExpiresAt",
                "cancelledBy",
                "cancelledAt",
                "cancellationNote",
                "dispatch",
                "receiptCommandsEnabled",
                "receiptProgress",
                "reservationStatus",
                "stockReserved",
                "stockMoved",
                "financialPostingCreated",
                "closureCommandsEnabled",
                "closure"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "capped": {
            "type": "boolean"
          }
        },
        "required": [
          "items",
          "capped"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "InternalTransferRowEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "destinationId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "sourceId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "nullable": true
          },
          "status": {
            "type": "string",
            "enum": [
              "requested",
              "authorized",
              "reserved",
              "cancelled",
              "rejected",
              "in_transit"
            ]
          },
          "version": {
            "type": "integer"
          },
          "requestedBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string"
          },
          "decidedBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "nullable": true
          },
          "decisionNote": {
            "type": "string",
            "nullable": true
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "decidedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "lines": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "variantId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "quantity": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                }
              },
              "required": [
                "id",
                "variantId",
                "quantity"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "reservedBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "nullable": true
          },
          "reservedAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "reservationExpiresAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "cancelledBy": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128,
            "nullable": true
          },
          "cancelledAt": {
            "type": "string",
            "format": "date-time",
            "nullable": true
          },
          "cancellationNote": {
            "type": "string",
            "nullable": true
          },
          "dispatch": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "dispatchedAt": {
                "type": "string",
                "format": "date-time"
              },
              "dispatchedBy": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "handoverReference": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "currency": {
                "type": "string",
                "enum": [
                  "GHS"
                ]
              },
              "totalValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "lots": {
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "lotId": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "variantId": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "quantity": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "lotNumber": {
                      "type": "string"
                    },
                    "expiryDate": {
                      "type": "string",
                      "format": "date",
                      "nullable": true
                    },
                    "unitCostMinor": {
                      "type": "integer"
                    },
                    "valueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    }
                  },
                  "required": [
                    "id",
                    "lotId",
                    "variantId",
                    "quantity",
                    "lotNumber",
                    "expiryDate",
                    "unitCostMinor",
                    "valueMinor"
                  ],
                  "additionalProperties": false
                }
              }
            },
            "required": [
              "id",
              "dispatchedAt",
              "dispatchedBy",
              "handoverReference",
              "currency",
              "totalValueMinor",
              "lots"
            ],
            "additionalProperties": false,
            "nullable": true
          },
          "receiptCommandsEnabled": {
            "type": "boolean"
          },
          "receiptProgress": {
            "type": "object",
            "properties": {
              "state": {
                "type": "string",
                "enum": [
                  "not_received",
                  "partial",
                  "fully_received_pending_close",
                  "fully_accounted_pending_close",
                  "closed"
                ]
              },
              "acceptedValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "outstandingValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "lots": {
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "dispatchLotId": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "acceptedQuantity": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "remainingQuantity": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "acceptedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "outstandingValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "quarantinedQuantity": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "lostQuantity": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "receiptRoundingMinor": {
                      "type": "string",
                      "pattern": "^-?\\d{1,19}$"
                    },
                    "quarantineRoundingMinor": {
                      "type": "string",
                      "pattern": "^-?\\d{1,19}$"
                    },
                    "quarantinedValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    },
                    "lossValueMinor": {
                      "type": "string",
                      "pattern": "^\\d{1,19}$"
                    }
                  },
                  "required": [
                    "dispatchLotId",
                    "acceptedQuantity",
                    "remainingQuantity",
                    "acceptedValueMinor",
                    "outstandingValueMinor",
                    "quarantinedQuantity",
                    "lostQuantity",
                    "quarantinedValueMinor",
                    "lossValueMinor"
                  ],
                  "additionalProperties": false
                }
              },
              "quarantinedValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "lossValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "dispositionCount": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "state",
              "acceptedValueMinor",
              "outstandingValueMinor",
              "lots",
              "quarantinedValueMinor",
              "lossValueMinor",
              "dispositionCount"
            ],
            "additionalProperties": false,
            "nullable": true
          },
          "reservationStatus": {
            "type": "string",
            "enum": [
              "consumed",
              "released",
              "none",
              "expired",
              "active",
              "inconsistent"
            ]
          },
          "stockReserved": {
            "type": "boolean"
          },
          "stockMoved": {
            "type": "boolean"
          },
          "financialPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "closureCommandsEnabled": {
            "type": "boolean"
          },
          "closure": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "id": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "closedBy": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "closeReference": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "reviewNote": {
                "type": "string",
                "minLength": 8,
                "maxLength": 500
              },
              "acceptedValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "receiptCount": {
                "type": "integer",
                "minimum": 0
              },
              "closedAt": {
                "type": "string",
                "format": "date-time"
              },
              "quarantinedValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "lossValueMinor": {
                "type": "string",
                "pattern": "^\\d{1,19}$"
              },
              "dispositionCount": {
                "type": "integer",
                "minimum": 0
              }
            },
            "required": [
              "id",
              "closedBy",
              "closeReference",
              "reviewNote",
              "acceptedValueMinor",
              "receiptCount",
              "closedAt",
              "quarantinedValueMinor",
              "lossValueMinor",
              "dispositionCount"
            ],
            "nullable": true
          }
        },
        "required": [
          "id",
          "destinationId",
          "sourceId",
          "status",
          "version",
          "requestedBy",
          "note",
          "decidedBy",
          "decisionNote",
          "createdAt",
          "decidedAt",
          "lines",
          "reservedBy",
          "reservedAt",
          "reservationExpiresAt",
          "cancelledBy",
          "cancelledAt",
          "cancellationNote",
          "dispatch",
          "receiptCommandsEnabled",
          "receiptProgress",
          "reservationStatus",
          "stockReserved",
          "stockMoved",
          "financialPostingCreated",
          "closureCommandsEnabled",
          "closure"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "InternalTransferDiscrepancyInput": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "observe"
            ]
          },
          "dispatchLotId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "kind": {
            "type": "string",
            "enum": [
              "missing",
              "damaged",
              "expired",
              "quantity_mismatch"
            ]
          },
          "quantity": {
            "type": "string",
            "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "dispatchLotId",
          "kind",
          "quantity",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "resolve_missing"
            ]
          },
          "discrepancyId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "discrepancyId",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "request_disposition"
            ]
          },
          "discrepancyId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "kind": {
            "type": "string",
            "enum": [
              "quarantine",
              "loss"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "discrepancyId",
          "kind",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "decide_disposition"
            ]
          },
          "requestId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "outcome": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "requestId",
          "outcome",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      }
    ]
  },
  "InternalTransferDiscrepancyEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "transferId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "commandsEnabled": {
            "type": "boolean"
          },
          "items": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "dispatchLotId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "missing",
                    "damaged",
                    "expired",
                    "quantity_mismatch"
                  ]
                },
                "quantity": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                },
                "acceptedAtObservation": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                },
                "observedValueMinor": {
                  "type": "string",
                  "pattern": "^\\d{1,19}$"
                },
                "observedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 500
                },
                "observedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "resolution": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reviewedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "acceptedAtResolution": {
                      "type": "string",
                      "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                    },
                    "resolvedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "reviewedBy",
                    "reference",
                    "note",
                    "acceptedAtResolution",
                    "resolvedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "dispositionRequests": {
                  "type": "array",
                  "maxItems": 20,
                  "items": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "kind": {
                        "type": "string",
                        "enum": [
                          "quarantine",
                          "loss"
                        ]
                      },
                      "quantity": {
                        "type": "string",
                        "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                      },
                      "acceptedQuantity": {
                        "type": "string",
                        "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                      },
                      "valueMinor": {
                        "type": "string",
                        "pattern": "^\\d{1,19}$"
                      },
                      "roundingMinor": {
                        "type": "string",
                        "pattern": "^-?\\d+$"
                      },
                      "requestedBy": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "reference": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "note": {
                        "type": "string",
                        "minLength": 8,
                        "maxLength": 500
                      },
                      "requestedAt": {
                        "type": "string",
                        "format": "date-time"
                      },
                      "decision": {
                        "type": "object",
                        "properties": {
                          "id": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "outcome": {
                            "type": "string",
                            "enum": [
                              "approved",
                              "rejected"
                            ]
                          },
                          "reviewedBy": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "reference": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "note": {
                            "type": "string",
                            "minLength": 8,
                            "maxLength": 500
                          },
                          "decidedAt": {
                            "type": "string",
                            "format": "date-time"
                          },
                          "quarantineLotId": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128,
                            "nullable": true
                          }
                        },
                        "required": [
                          "id",
                          "outcome",
                          "reviewedBy",
                          "reference",
                          "note",
                          "decidedAt",
                          "quarantineLotId"
                        ],
                        "additionalProperties": false,
                        "nullable": true
                      }
                    },
                    "required": [
                      "id",
                      "kind",
                      "quantity",
                      "acceptedQuantity",
                      "valueMinor",
                      "roundingMinor",
                      "requestedBy",
                      "reference",
                      "note",
                      "requestedAt",
                      "decision"
                    ],
                    "additionalProperties": false
                  }
                }
              },
              "required": [
                "id",
                "dispatchLotId",
                "kind",
                "quantity",
                "acceptedAtObservation",
                "observedValueMinor",
                "observedBy",
                "reference",
                "note",
                "observedAt",
                "resolution",
                "dispositionRequests"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "stockMovementCreated": {
            "type": "boolean"
          },
          "financialPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "dispositionCommandsEnabled": {
            "type": "boolean"
          }
        },
        "required": [
          "transferId",
          "commandsEnabled",
          "items",
          "stockMovementCreated",
          "financialPostingCreated",
          "dispositionCommandsEnabled"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/transfer-requisitions/{id}/discrepancies": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Branch-scoped immutable transfer discrepancy and resolution evidence; private no-store.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferDiscrepancyEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off discrepancy observation, located missing-stock resolution, or independently approved final quarantine/missing-stock loss disposition. No financial journal.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferDiscrepancyEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferDiscrepancyInput"
            }
          }
        }
      }
    }
  },
  "/api/v1/inventory/transfer-requisitions/{id}/close": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off independent head-office reconciliation of original saleable receipts and approved quarantine or loss disposition. No financial journal.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/InternalTransferRowEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/InternalTransferCloseInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "TransferJournalCommand": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit_period"
            ]
          },
          "from": {
            "type": "string",
            "format": "date"
          },
          "to": {
            "type": "string",
            "format": "date"
          },
          "accounts": {
            "type": "object",
            "properties": {
              "sourceInventory": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "destinationInventory": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "quarantineInventory": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "inventoryLoss": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "inventoryRounding": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              }
            },
            "required": [
              "sourceInventory",
              "destinationInventory",
              "quarantineInventory",
              "inventoryLoss",
              "inventoryRounding"
            ],
            "additionalProperties": false
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "from",
          "to",
          "accounts",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "decide_period"
            ]
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "outcome": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "periodId",
          "outcome",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "close_period"
            ]
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "periodId",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit_journal"
            ]
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "periodId",
          "postingOn",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit_reversal"
            ]
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "originalId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "periodId",
          "originalId",
          "postingOn",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "decide_journal"
            ]
          },
          "journalId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "outcome": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "journalId",
          "outcome",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      }
    ]
  },
  "TransferJournalWorkspaceEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "transferId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "sourceId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "destinationId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "actorId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "commandsEnabled": {
            "type": "boolean"
          },
          "closed": {
            "type": "boolean"
          },
          "periods": {
            "type": "array",
            "maxItems": 100,
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "from": {
                  "type": "string",
                  "format": "date"
                },
                "to": {
                  "type": "string",
                  "format": "date"
                },
                "accounts": {
                  "type": "object",
                  "properties": {
                    "sourceInventory": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "destinationInventory": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "quarantineInventory": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "inventoryLoss": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "inventoryRounding": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    }
                  },
                  "required": [
                    "sourceInventory",
                    "destinationInventory",
                    "quarantineInventory",
                    "inventoryLoss",
                    "inventoryRounding"
                  ],
                  "additionalProperties": false
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 500
                },
                "requestedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "requestedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decision": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "outcome": {
                      "type": "string",
                      "enum": [
                        "approved",
                        "rejected"
                      ]
                    },
                    "reviewedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "decidedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "outcome",
                    "reviewedBy",
                    "reference",
                    "note",
                    "decidedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "closure": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "closedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "closedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "closedBy",
                    "reference",
                    "note",
                    "closedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                }
              },
              "required": [
                "id",
                "from",
                "to",
                "accounts",
                "reference",
                "note",
                "requestedBy",
                "requestedAt",
                "decision",
                "closure"
              ],
              "additionalProperties": false
            }
          },
          "journals": {
            "type": "array",
            "maxItems": 100,
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "periodId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "original",
                    "reversal"
                  ]
                },
                "reversalOfId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "postingOn": {
                  "type": "string",
                  "format": "date"
                },
                "lines": {
                  "type": "array",
                  "maxItems": 5,
                  "items": {
                    "type": "object",
                    "properties": {
                      "role": {
                        "type": "string",
                        "enum": [
                          "sourceInventory",
                          "destinationInventory",
                          "quarantineInventory",
                          "inventoryLoss",
                          "inventoryRounding"
                        ]
                      },
                      "accountCode": {
                        "type": "string",
                        "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                      },
                      "debitMinor": {
                        "type": "string",
                        "pattern": "^\\d{1,19}$"
                      },
                      "creditMinor": {
                        "type": "string",
                        "pattern": "^\\d{1,19}$"
                      }
                    },
                    "required": [
                      "role",
                      "accountCode",
                      "debitMinor",
                      "creditMinor"
                    ],
                    "additionalProperties": false
                  }
                },
                "totalMinor": {
                  "type": "string",
                  "pattern": "^\\d{1,19}$"
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 500
                },
                "requestedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "requestedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decision": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "outcome": {
                      "type": "string",
                      "enum": [
                        "approved",
                        "rejected"
                      ]
                    },
                    "reviewedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "decidedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "outcome",
                    "reviewedBy",
                    "reference",
                    "note",
                    "decidedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                }
              },
              "required": [
                "id",
                "periodId",
                "kind",
                "reversalOfId",
                "postingOn",
                "lines",
                "totalMinor",
                "reference",
                "note",
                "requestedBy",
                "requestedAt",
                "decision"
              ],
              "additionalProperties": false
            }
          },
          "externalPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "fundsMoved": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "transferId",
          "sourceId",
          "destinationId",
          "actorId",
          "commandsEnabled",
          "closed",
          "periods",
          "journals",
          "externalPostingCreated",
          "fundsMoved"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/transfer-requisitions/{id}/journal": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only immutable accounting period, journal and reversal evidence; private no-store.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferJournalWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off internal accounting period and balanced journal maker/checker commands; actual chart codes required, no external GL or funds moved.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferJournalWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/TransferJournalCommand"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "TransferCustodyCommand": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "request"
            ]
          },
          "dispositionId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "resolution": {
            "type": "string",
            "enum": [
              "release",
              "dispose"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "dispositionId",
          "resolution",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "decide"
            ]
          },
          "requestId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "outcome": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "requestId",
          "outcome",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      }
    ]
  },
  "TransferCustodyWorkspaceEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "transferId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "actorId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "commandsEnabled": {
            "type": "boolean"
          },
          "closed": {
            "type": "boolean"
          },
          "items": {
            "type": "array",
            "maxItems": 100,
            "items": {
              "type": "object",
              "properties": {
                "dispositionId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "lotId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "lotNumber": {
                  "type": "string"
                },
                "expiryDate": {
                  "type": "string",
                  "format": "date",
                  "nullable": true
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "damaged",
                    "expired",
                    "quantity_mismatch"
                  ]
                },
                "quantity": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                },
                "heldQuantity": {
                  "type": "string",
                  "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                },
                "nominalValueMinor": {
                  "type": "string",
                  "pattern": "^\\d{1,19}$"
                },
                "originalValueMinor": {
                  "type": "string",
                  "pattern": "^\\d{1,19}$"
                },
                "releaseEligible": {
                  "type": "boolean"
                },
                "requests": {
                  "type": "array",
                  "maxItems": 20,
                  "items": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "action": {
                        "type": "string",
                        "enum": [
                          "release",
                          "dispose"
                        ]
                      },
                      "quantity": {
                        "type": "string",
                        "pattern": "^\\d{1,12}(\\.\\d{1,3})?$"
                      },
                      "nominalValueMinor": {
                        "type": "string",
                        "pattern": "^\\d{1,19}$"
                      },
                      "originalValueMinor": {
                        "type": "string",
                        "pattern": "^\\d{1,19}$"
                      },
                      "requestedBy": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "reference": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 128
                      },
                      "note": {
                        "type": "string",
                        "minLength": 8,
                        "maxLength": 500
                      },
                      "requestedAt": {
                        "type": "string",
                        "format": "date-time"
                      },
                      "decision": {
                        "type": "object",
                        "properties": {
                          "id": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "outcome": {
                            "type": "string",
                            "enum": [
                              "approved",
                              "rejected"
                            ]
                          },
                          "reviewedBy": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "reference": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128
                          },
                          "note": {
                            "type": "string",
                            "minLength": 8,
                            "maxLength": 500
                          },
                          "decidedAt": {
                            "type": "string",
                            "format": "date-time"
                          },
                          "releaseLotId": {
                            "type": "string",
                            "minLength": 1,
                            "maxLength": 128,
                            "nullable": true
                          }
                        },
                        "required": [
                          "id",
                          "outcome",
                          "reviewedBy",
                          "reference",
                          "note",
                          "decidedAt",
                          "releaseLotId"
                        ],
                        "additionalProperties": false,
                        "nullable": true
                      }
                    },
                    "required": [
                      "id",
                      "action",
                      "quantity",
                      "nominalValueMinor",
                      "originalValueMinor",
                      "requestedBy",
                      "reference",
                      "note",
                      "requestedAt",
                      "decision"
                    ],
                    "additionalProperties": false
                  }
                }
              },
              "required": [
                "dispositionId",
                "lotId",
                "lotNumber",
                "expiryDate",
                "kind",
                "quantity",
                "heldQuantity",
                "nominalValueMinor",
                "originalValueMinor",
                "releaseEligible",
                "requests"
              ],
              "additionalProperties": false
            }
          },
          "financialPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "transferId",
          "actorId",
          "commandsEnabled",
          "closed",
          "items",
          "financialPostingCreated"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/transfer-requisitions/{id}/custody": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Destination-scoped immutable quarantine custody history; private no-store.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferCustodyWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off whole-lot post-closure custody resolution, independent physical evidence, restricted release or verified disposal; no journal.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferCustodyWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/TransferCustodyCommand"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "TransferJournalReportEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "scope": {
            "type": "object",
            "properties": {
              "from": {
                "type": "string",
                "format": "date"
              },
              "to": {
                "type": "string",
                "format": "date"
              },
              "sourceId": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "destinationId": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              }
            },
            "required": [
              "from",
              "to"
            ],
            "additionalProperties": false
          },
          "currency": {
            "type": "string",
            "enum": [
              "GHS"
            ]
          },
          "items": {
            "type": "array",
            "maxItems": 500,
            "items": {
              "type": "object",
              "properties": {
                "journalId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "transferId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "periodId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "sourceId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "destinationId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "original",
                    "reversal"
                  ]
                },
                "reversalOfId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "postingOn": {
                  "type": "string",
                  "format": "date"
                },
                "approvedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "totalMinor": {
                  "type": "string",
                  "pattern": "^(0|[1-9]\\d{0,18})$"
                },
                "lines": {
                  "type": "array",
                  "maxItems": 5,
                  "items": {
                    "type": "object",
                    "properties": {
                      "role": {
                        "type": "string",
                        "enum": [
                          "sourceInventory",
                          "destinationInventory",
                          "quarantineInventory",
                          "inventoryLoss",
                          "inventoryRounding"
                        ]
                      },
                      "accountCode": {
                        "type": "string",
                        "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                      },
                      "debitMinor": {
                        "type": "string",
                        "pattern": "^(0|[1-9]\\d{0,18})$"
                      },
                      "creditMinor": {
                        "type": "string",
                        "pattern": "^(0|[1-9]\\d{0,18})$"
                      }
                    },
                    "required": [
                      "role",
                      "accountCode",
                      "debitMinor",
                      "creditMinor"
                    ],
                    "additionalProperties": false
                  }
                }
              },
              "required": [
                "journalId",
                "transferId",
                "periodId",
                "sourceId",
                "destinationId",
                "kind",
                "reversalOfId",
                "postingOn",
                "approvedAt",
                "reference",
                "totalMinor",
                "lines"
              ],
              "additionalProperties": false
            }
          },
          "debitMinor": {
            "type": "string",
            "pattern": "^(0|[1-9]\\d{0,23})$"
          },
          "creditMinor": {
            "type": "string",
            "pattern": "^(0|[1-9]\\d{0,23})$"
          },
          "zeroValueCount": {
            "type": "integer",
            "minimum": 0
          },
          "externalPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "scope",
          "currency",
          "items",
          "debitMinor",
          "creditMinor",
          "zeroValueCount",
          "externalPostingCreated"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/transfer-requisitions/accounting-report": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only approved journals, date range up to 93 days, ordered branch filters, at most 500 journals; no external posting.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferJournalReportEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "from",
          "in": "query",
          "required": true,
          "schema": {
            "type": "string",
            "format": "date"
          }
        },
        {
          "name": "to",
          "in": "query",
          "required": true,
          "schema": {
            "type": "string",
            "format": "date"
          }
        },
        {
          "name": "sourceId",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "destinationId",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ]
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "TransferEventCommand": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit_event"
            ]
          },
          "eventKey": {
            "type": "string",
            "pattern": "^(dispatch|receipt|disposition):[A-Za-z0-9._:-]{1,128}$"
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "eventKey",
          "periodId",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit_reversal"
            ]
          },
          "journalId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "journalId",
          "periodId",
          "postingOn",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "decide"
            ]
          },
          "journalId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "outcome": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "journalId",
          "outcome",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      }
    ]
  },
  "TransferEventWorkspaceEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "transferId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "actorId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "commandsEnabled": {
            "type": "boolean"
          },
          "closed": {
            "type": "boolean"
          },
          "aggregateAccountingExists": {
            "type": "boolean"
          },
          "sources": {
            "type": "array",
            "minItems": 1,
            "maxItems": 500,
            "items": {
              "type": "object",
              "properties": {
                "eventKey": {
                  "type": "string",
                  "pattern": "^(dispatch|receipt|disposition):[A-Za-z0-9._:-]{1,128}$"
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "dispatch",
                    "receipt",
                    "quarantine",
                    "loss"
                  ]
                },
                "occurredAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "postingOn": {
                  "type": "string",
                  "format": "date"
                },
                "valueMinor": {
                  "type": "string",
                  "pattern": "^(0|[1-9]\\d{0,18})$"
                },
                "nominalMinor": {
                  "type": "string",
                  "pattern": "^(0|[1-9]\\d{0,18})$"
                },
                "roundingMinor": {
                  "type": "string",
                  "pattern": "^(0|-?[1-9]\\d{0,18})$"
                },
                "activeJournalId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "periodId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                }
              },
              "required": [
                "eventKey",
                "kind",
                "occurredAt",
                "postingOn",
                "valueMinor",
                "nominalMinor",
                "roundingMinor",
                "activeJournalId",
                "periodId"
              ],
              "additionalProperties": false
            }
          },
          "periods": {
            "type": "array",
            "maxItems": 100,
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "from": {
                  "type": "string",
                  "format": "date"
                },
                "to": {
                  "type": "string",
                  "format": "date"
                },
                "clearingAccount": {
                  "type": "string",
                  "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                }
              },
              "required": [
                "id",
                "from",
                "to",
                "clearingAccount"
              ],
              "additionalProperties": false
            }
          },
          "journals": {
            "type": "array",
            "maxItems": 500,
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "eventKey": {
                  "type": "string",
                  "pattern": "^(dispatch|receipt|disposition):[A-Za-z0-9._:-]{1,128}$"
                },
                "periodId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "event",
                    "reversal"
                  ]
                },
                "reversalOfId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "postingOn": {
                  "type": "string",
                  "format": "date"
                },
                "lines": {
                  "type": "array",
                  "maxItems": 6,
                  "items": {
                    "type": "object",
                    "properties": {
                      "role": {
                        "type": "string",
                        "enum": [
                          "sourceInventory",
                          "destinationInventory",
                          "quarantineInventory",
                          "inventoryLoss",
                          "inventoryRounding",
                          "inventoryInTransit"
                        ]
                      },
                      "accountCode": {
                        "type": "string",
                        "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                      },
                      "debitMinor": {
                        "type": "string",
                        "pattern": "^(0|[1-9]\\d{0,18})$"
                      },
                      "creditMinor": {
                        "type": "string",
                        "pattern": "^(0|[1-9]\\d{0,18})$"
                      }
                    },
                    "required": [
                      "role",
                      "accountCode",
                      "debitMinor",
                      "creditMinor"
                    ],
                    "additionalProperties": false
                  }
                },
                "totalMinor": {
                  "type": "string",
                  "pattern": "^(0|[1-9]\\d{0,18})$"
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 500
                },
                "requestedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "requestedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decision": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "outcome": {
                      "type": "string",
                      "enum": [
                        "approved",
                        "rejected"
                      ]
                    },
                    "reviewedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "decidedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "outcome",
                    "reviewedBy",
                    "reference",
                    "note",
                    "decidedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                }
              },
              "required": [
                "id",
                "eventKey",
                "periodId",
                "kind",
                "reversalOfId",
                "postingOn",
                "lines",
                "totalMinor",
                "reference",
                "note",
                "requestedBy",
                "requestedAt",
                "decision"
              ],
              "additionalProperties": false
            }
          },
          "physicalTransitMinor": {
            "type": "string",
            "pattern": "^(0|[1-9]\\d{0,18})$"
          },
          "postedTransitMinor": {
            "type": "string",
            "pattern": "^(0|[1-9]\\d{0,18})$"
          },
          "externalPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "fundsMoved": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "transferId",
          "actorId",
          "commandsEnabled",
          "closed",
          "aggregateAccountingExists",
          "sources",
          "periods",
          "journals",
          "physicalTransitMinor",
          "postedTransitMinor",
          "externalPostingCreated",
          "fundsMoved"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "TransferJournalCommand": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit_period"
            ]
          },
          "from": {
            "type": "string",
            "format": "date"
          },
          "to": {
            "type": "string",
            "format": "date"
          },
          "accounts": {
            "type": "object",
            "properties": {
              "sourceInventory": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "destinationInventory": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "quarantineInventory": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "inventoryLoss": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "inventoryRounding": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              },
              "inventoryInTransit": {
                "type": "string",
                "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
              }
            },
            "required": [
              "sourceInventory",
              "destinationInventory",
              "quarantineInventory",
              "inventoryLoss",
              "inventoryRounding"
            ],
            "additionalProperties": false
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "from",
          "to",
          "accounts",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "decide_period"
            ]
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "outcome": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "periodId",
          "outcome",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "close_period"
            ]
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "periodId",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit_journal"
            ]
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "periodId",
          "postingOn",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit_reversal"
            ]
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "originalId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "periodId",
          "originalId",
          "postingOn",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "decide_journal"
            ]
          },
          "journalId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "outcome": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "journalId",
          "outcome",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      }
    ]
  },
  "TransferJournalWorkspaceEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "transferId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "sourceId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "destinationId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "actorId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "commandsEnabled": {
            "type": "boolean"
          },
          "closed": {
            "type": "boolean"
          },
          "periods": {
            "type": "array",
            "maxItems": 100,
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "from": {
                  "type": "string",
                  "format": "date"
                },
                "to": {
                  "type": "string",
                  "format": "date"
                },
                "accounts": {
                  "type": "object",
                  "properties": {
                    "sourceInventory": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "destinationInventory": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "quarantineInventory": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "inventoryLoss": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "inventoryRounding": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    },
                    "inventoryInTransit": {
                      "type": "string",
                      "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                    }
                  },
                  "required": [
                    "sourceInventory",
                    "destinationInventory",
                    "quarantineInventory",
                    "inventoryLoss",
                    "inventoryRounding"
                  ],
                  "additionalProperties": false
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 500
                },
                "requestedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "requestedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decision": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "outcome": {
                      "type": "string",
                      "enum": [
                        "approved",
                        "rejected"
                      ]
                    },
                    "reviewedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "decidedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "outcome",
                    "reviewedBy",
                    "reference",
                    "note",
                    "decidedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                },
                "closure": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "closedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "closedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "closedBy",
                    "reference",
                    "note",
                    "closedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                }
              },
              "required": [
                "id",
                "from",
                "to",
                "accounts",
                "reference",
                "note",
                "requestedBy",
                "requestedAt",
                "decision",
                "closure"
              ],
              "additionalProperties": false
            }
          },
          "journals": {
            "type": "array",
            "maxItems": 100,
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "periodId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "original",
                    "reversal"
                  ]
                },
                "reversalOfId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "postingOn": {
                  "type": "string",
                  "format": "date"
                },
                "lines": {
                  "type": "array",
                  "maxItems": 5,
                  "items": {
                    "type": "object",
                    "properties": {
                      "role": {
                        "type": "string",
                        "enum": [
                          "sourceInventory",
                          "destinationInventory",
                          "quarantineInventory",
                          "inventoryLoss",
                          "inventoryRounding"
                        ]
                      },
                      "accountCode": {
                        "type": "string",
                        "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                      },
                      "debitMinor": {
                        "type": "string",
                        "pattern": "^\\d{1,19}$"
                      },
                      "creditMinor": {
                        "type": "string",
                        "pattern": "^\\d{1,19}$"
                      }
                    },
                    "required": [
                      "role",
                      "accountCode",
                      "debitMinor",
                      "creditMinor"
                    ],
                    "additionalProperties": false
                  }
                },
                "totalMinor": {
                  "type": "string",
                  "pattern": "^\\d{1,19}$"
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 500
                },
                "requestedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "requestedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decision": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "outcome": {
                      "type": "string",
                      "enum": [
                        "approved",
                        "rejected"
                      ]
                    },
                    "reviewedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "decidedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "outcome",
                    "reviewedBy",
                    "reference",
                    "note",
                    "decidedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                }
              },
              "required": [
                "id",
                "periodId",
                "kind",
                "reversalOfId",
                "postingOn",
                "lines",
                "totalMinor",
                "reference",
                "note",
                "requestedBy",
                "requestedAt",
                "decision"
              ],
              "additionalProperties": false
            }
          },
          "externalPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "fundsMoved": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "transferId",
          "sourceId",
          "destinationId",
          "actorId",
          "commandsEnabled",
          "closed",
          "periods",
          "journals",
          "externalPostingCreated",
          "fundsMoved"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/transfer-requisitions/{id}/event-journal": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only exact event source and internal clearing journal evidence.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferEventWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off ordered immutable event recognition and latest-active reversal with independent approval, no external posting.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferEventWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/TransferEventCommand"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "TransferJournalReportEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "scope": {
            "type": "object",
            "properties": {
              "from": {
                "type": "string",
                "format": "date"
              },
              "to": {
                "type": "string",
                "format": "date"
              },
              "sourceId": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              },
              "destinationId": {
                "type": "string",
                "minLength": 1,
                "maxLength": 128
              }
            },
            "required": [
              "from",
              "to"
            ],
            "additionalProperties": false
          },
          "currency": {
            "type": "string",
            "enum": [
              "GHS"
            ]
          },
          "items": {
            "type": "array",
            "maxItems": 500,
            "items": {
              "type": "object",
              "properties": {
                "journalId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "transferId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "periodId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "sourceId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "destinationId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "original",
                    "reversal",
                    "event",
                    "event_reversal",
                    "custody",
                    "custody_reversal"
                  ]
                },
                "reversalOfId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "postingOn": {
                  "type": "string",
                  "format": "date"
                },
                "approvedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "totalMinor": {
                  "type": "string",
                  "pattern": "^(0|[1-9]\\d{0,18})$"
                },
                "lines": {
                  "type": "array",
                  "maxItems": 6,
                  "items": {
                    "type": "object",
                    "properties": {
                      "role": {
                        "type": "string",
                        "enum": [
                          "sourceInventory",
                          "destinationInventory",
                          "quarantineInventory",
                          "inventoryLoss",
                          "inventoryRounding",
                          "inventoryInTransit"
                        ]
                      },
                      "accountCode": {
                        "type": "string",
                        "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                      },
                      "debitMinor": {
                        "type": "string",
                        "pattern": "^(0|[1-9]\\d{0,18})$"
                      },
                      "creditMinor": {
                        "type": "string",
                        "pattern": "^(0|[1-9]\\d{0,18})$"
                      }
                    },
                    "required": [
                      "role",
                      "accountCode",
                      "debitMinor",
                      "creditMinor"
                    ],
                    "additionalProperties": false
                  }
                }
              },
              "required": [
                "journalId",
                "transferId",
                "periodId",
                "sourceId",
                "destinationId",
                "kind",
                "reversalOfId",
                "postingOn",
                "approvedAt",
                "reference",
                "totalMinor",
                "lines"
              ],
              "additionalProperties": false
            }
          },
          "debitMinor": {
            "type": "string",
            "pattern": "^(0|[1-9]\\d{0,23})$"
          },
          "creditMinor": {
            "type": "string",
            "pattern": "^(0|[1-9]\\d{0,23})$"
          },
          "zeroValueCount": {
            "type": "integer",
            "minimum": 0
          },
          "externalPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "scope",
          "currency",
          "items",
          "debitMinor",
          "creditMinor",
          "zeroValueCount",
          "externalPostingCreated"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.components!.schemas!, {
  "TransferCustodyJournalCommand": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "submit"
            ]
          },
          "custodyDecisionId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "custodyDecisionId",
          "periodId",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "reverse"
            ]
          },
          "journalId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "periodId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "postingOn": {
            "type": "string",
            "format": "date"
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "journalId",
          "periodId",
          "postingOn",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "decide"
            ]
          },
          "journalId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "outcome": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "reference": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmed": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "journalId",
          "outcome",
          "reference",
          "note",
          "confirmed"
        ],
        "additionalProperties": false
      }
    ]
  },
  "TransferCustodyJournalWorkspaceEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "transferId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "actorId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "commandsEnabled": {
            "type": "boolean"
          },
          "sources": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "custodyDecisionId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "dispositionId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "action": {
                  "type": "string",
                  "enum": [
                    "release",
                    "dispose"
                  ]
                },
                "nominalMinor": {
                  "type": "string",
                  "pattern": "^(0|[1-9]\\d{0,18})$"
                },
                "resolvedOn": {
                  "type": "string",
                  "format": "date"
                },
                "admissionId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "admissionKind": {
                  "type": "string",
                  "enum": [
                    "aggregate",
                    "event"
                  ],
                  "nullable": true
                },
                "periodId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "activeJournalId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                }
              },
              "required": [
                "custodyDecisionId",
                "dispositionId",
                "action",
                "nominalMinor",
                "resolvedOn",
                "admissionId",
                "admissionKind",
                "periodId",
                "activeJournalId"
              ],
              "additionalProperties": false
            },
            "maxItems": 500
          },
          "periods": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "from": {
                  "type": "string",
                  "format": "date"
                },
                "to": {
                  "type": "string",
                  "format": "date"
                },
                "quarantineAccount": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                }
              },
              "required": [
                "id",
                "from",
                "to",
                "quarantineAccount"
              ],
              "additionalProperties": false
            },
            "maxItems": 100
          },
          "journals": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "custodyDecisionId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "periodId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "admissionId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "admissionKind": {
                  "type": "string",
                  "enum": [
                    "aggregate",
                    "event"
                  ]
                },
                "kind": {
                  "type": "string",
                  "enum": [
                    "original",
                    "reversal"
                  ]
                },
                "reversalOfId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128,
                  "nullable": true
                },
                "postingOn": {
                  "type": "string",
                  "format": "date"
                },
                "lines": {
                  "type": "array",
                  "items": {
                    "type": "object",
                    "properties": {
                      "role": {
                        "type": "string",
                        "enum": [
                          "quarantineInventory",
                          "destinationInventory",
                          "inventoryLoss"
                        ]
                      },
                      "accountCode": {
                        "type": "string",
                        "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$"
                      },
                      "debitMinor": {
                        "type": "string",
                        "pattern": "^(0|[1-9]\\d{0,18})$"
                      },
                      "creditMinor": {
                        "type": "string",
                        "pattern": "^(0|[1-9]\\d{0,18})$"
                      }
                    },
                    "required": [
                      "role",
                      "accountCode",
                      "debitMinor",
                      "creditMinor"
                    ],
                    "additionalProperties": false
                  },
                  "maxItems": 2
                },
                "totalMinor": {
                  "type": "string",
                  "pattern": "^(0|[1-9]\\d{0,18})$"
                },
                "reference": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "note": {
                  "type": "string",
                  "minLength": 8,
                  "maxLength": 500
                },
                "requestedBy": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "requestedAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "decision": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "outcome": {
                      "type": "string",
                      "enum": [
                        "approved",
                        "rejected"
                      ]
                    },
                    "reviewedBy": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "reference": {
                      "type": "string",
                      "minLength": 1,
                      "maxLength": 128
                    },
                    "note": {
                      "type": "string",
                      "minLength": 8,
                      "maxLength": 500
                    },
                    "decidedAt": {
                      "type": "string",
                      "format": "date-time"
                    }
                  },
                  "required": [
                    "id",
                    "outcome",
                    "reviewedBy",
                    "reference",
                    "note",
                    "decidedAt"
                  ],
                  "additionalProperties": false,
                  "nullable": true
                }
              },
              "required": [
                "id",
                "custodyDecisionId",
                "periodId",
                "admissionId",
                "admissionKind",
                "kind",
                "reversalOfId",
                "postingOn",
                "lines",
                "totalMinor",
                "reference",
                "note",
                "requestedBy",
                "requestedAt",
                "decision"
              ],
              "additionalProperties": false
            },
            "maxItems": 500
          },
          "externalPostingCreated": {
            "type": "boolean",
            "enum": [
              false
            ]
          },
          "fundsMoved": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "transferId",
          "actorId",
          "commandsEnabled",
          "sources",
          "periods",
          "journals",
          "externalPostingCreated",
          "fundsMoved"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/inventory/transfer-requisitions/{id}/custody-journal": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only actual custody accounting evidence, including immutable admission references.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferCustodyJournalWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off independently reviewed custody journal request, reversal or decision. No external posting or money movement.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/TransferCustodyJournalWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/TransferCustodyJournalCommand"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "DeliverySlotScheduleCommand": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "schedule"
            ]
          },
          "zoneId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "startsAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:00(?:\\.000)?Z$"
          },
          "endsAt": {
            "type": "string",
            "format": "date-time",
            "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:00(?:\\.000)?Z$"
          },
          "capacity": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmedCapacity": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "zoneId",
          "startsAt",
          "endsAt",
          "capacity",
          "note",
          "confirmedCapacity"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "retire"
            ]
          },
          "zoneId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "slotId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "expectedCapacity": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          },
          "confirmedCapacity": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "action",
          "zoneId",
          "slotId",
          "expectedCapacity",
          "note",
          "confirmedCapacity"
        ],
        "additionalProperties": false
      }
    ]
  },
  "DeliverySlotScheduleWorkspaceEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "zoneId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "zoneName": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "zoneActive": {
            "type": "boolean"
          },
          "slotPolicy": {
            "type": "string",
            "enum": [
              "required",
              "optional",
              "none"
            ]
          },
          "serviceHours": {
            "type": "string"
          },
          "slotsPerDay": {
            "type": "integer",
            "minimum": 0
          },
          "commandsEnabled": {
            "type": "boolean"
          },
          "page": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "zoneId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "startsAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "endsAt": {
                  "type": "string",
                  "format": "date-time"
                },
                "capacity": {
                  "type": "integer",
                  "minimum": 0
                },
                "active": {
                  "type": "boolean"
                },
                "activeBookings": {
                  "type": "integer",
                  "minimum": 0
                }
              },
              "required": [
                "id",
                "zoneId",
                "startsAt",
                "endsAt",
                "capacity",
                "active",
                "activeBookings"
              ],
              "additionalProperties": false
            },
            "maxItems": 50
          },
          "nextPage": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          }
        },
        "required": [
          "zoneId",
          "zoneName",
          "zoneActive",
          "slotPolicy",
          "serviceHours",
          "slotsPerDay",
          "commandsEnabled",
          "page",
          "rows",
          "nextPage",
          "limitReached"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  },
  "DeliverySlotScheduleOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "slotId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "zoneId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "action": {
            "type": "string",
            "enum": [
              "schedule",
              "retire"
            ]
          },
          "capacity": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          },
          "active": {
            "type": "boolean"
          }
        },
        "required": [
          "slotId",
          "zoneId",
          "action",
          "capacity",
          "active"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/delivery-schedules/{zoneId}": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only current and future delivery capacity, including active booking counts.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/DeliverySlotScheduleWorkspaceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Delivery zone not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "zoneId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          }
        }
      ]
    },
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Default-off confirmed scheduling or retirement of an unbooked future slot. No cancellation of customer bookings.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/DeliverySlotScheduleOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Delivery zone not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "zoneId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/DeliverySlotScheduleCommand"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "CatalogueLaunchReviewEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "q": {
            "type": "string",
            "maxLength": 100
          },
          "page": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          },
          "total": {
            "type": "integer",
            "minimum": 0,
            "maximum": 2147483647
          },
          "summary": {
            "type": "object",
            "properties": {
              "withTestLabels": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "withoutNonTestPricedVariant": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "withoutApprovedFeatured": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "withoutAltText": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "inactiveCategory": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              }
            },
            "required": [
              "withTestLabels",
              "withoutNonTestPricedVariant",
              "withoutApprovedFeatured",
              "withoutAltText",
              "inactiveCategory"
            ],
            "additionalProperties": false
          },
          "rows": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "productId": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 128
                },
                "name": {
                  "type": "string",
                  "minLength": 1
                },
                "categoryName": {
                  "type": "string",
                  "minLength": 1
                },
                "categoryActive": {
                  "type": "boolean"
                },
                "variantCount": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "nonTestActivePriced": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "testLabelled": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "approvedFeatured": {
                  "type": "boolean"
                },
                "featuredAltText": {
                  "type": "boolean"
                },
                "positiveLots": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "activeClaims": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "orderLines": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "posReceiptLines": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "purchaseLines": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "transferLines": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "posHoldLines": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                }
              },
              "required": [
                "productId",
                "name",
                "categoryName",
                "categoryActive",
                "variantCount",
                "nonTestActivePriced",
                "testLabelled",
                "approvedFeatured",
                "featuredAltText",
                "positiveLots",
                "activeClaims",
                "orderLines",
                "posReceiptLines",
                "purchaseLines",
                "transferLines",
                "posHoldLines"
              ],
              "additionalProperties": false
            },
            "maxItems": 50
          },
          "hasNext": {
            "type": "boolean"
          },
          "limitReached": {
            "type": "boolean"
          }
        },
        "required": [
          "q",
          "page",
          "total",
          "summary",
          "rows",
          "hasNext",
          "limitReached"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/catalog/integrity/launch-review": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only published catalogue metadata and operational dependency review; no product authenticity or retirement authority.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CatalogueLaunchReviewEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order not found in the authorized location."
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "q",
          "in": "query",
          "required": false,
          "schema": {
            "type": "string",
            "maxLength": 100
          }
        },
        {
          "name": "page",
          "in": "query",
          "required": false,
          "schema": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000
          }
        }
      ]
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "ProductMediaAltTextCorrection": {
    "type": "object",
    "properties": {
      "expectedAltText": {
        "type": "string",
        "maxLength": 1000
      },
      "altText": {
        "type": "string",
        "minLength": 1,
        "maxLength": 1000
      },
      "note": {
        "type": "string",
        "minLength": 8,
        "maxLength": 500
      },
      "confirmedAccurate": {
        "type": "boolean",
        "enum": [
          true
        ]
      }
    },
    "required": [
      "expectedAltText",
      "altText",
      "note",
      "confirmedAccurate"
    ],
    "additionalProperties": false
  },
  "ProductMediaAltTextOutcomeEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "mediaId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "productId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 128
          },
          "altText": {
            "type": "string",
            "minLength": 1,
            "maxLength": 1000
          },
          "status": {
            "type": "string",
            "enum": [
              "draft",
              "ready_for_review",
              "approved"
            ]
          }
        },
        "required": [
          "mediaId",
          "productId",
          "altText",
          "status"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/catalog/media/{mediaId}/alt-text": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only reviewed alt text correction with exact prior value and idempotency. Image bytes, approval and publication unchanged.",
      "parameters": [
        {
          "name": "mediaId",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 1
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "description": "Required for web-cookie mutation flows alongside a trusted Origin.",
          "schema": {
            "type": "string",
            "minLength": 1
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128,
            "pattern": "^[A-Za-z0-9:_-]{8,128}$"
          }
        }
      ],
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ProductMediaAltTextOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/ProductMediaAltTextCorrection"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "CatalogueProductSetupInput": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "add_variant"
            ]
          },
          "sku": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "unit": {
            "type": "string",
            "enum": [
              "piece",
              "pack",
              "bottle",
              "box",
              "bag",
              "kg",
              "litre"
            ]
          },
          "unitSize": {
            "type": "string"
          },
          "priceMinor": {
            "type": "integer",
            "minimum": 1,
            "maximum": 1000000000
          },
          "barcode": {
            "type": "string",
            "pattern": "^[0-9]{8,14}$"
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "sku",
          "name",
          "unit",
          "unitSize",
          "priceMinor",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "publish"
            ]
          },
          "confirmedCatalogue": {
            "type": "boolean",
            "enum": [
              true
            ]
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "confirmedCatalogue",
          "note"
        ],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "withdraw"
            ]
          },
          "expectedPublished": {
            "type": "boolean",
            "enum": [
              true
            ]
          },
          "expectedProductName": {
            "type": "string",
            "minLength": 1,
            "maxLength": 300
          },
          "expectedVariantIds": {
            "type": "array",
            "maxItems": 100,
            "uniqueItems": true,
            "items": {
              "type": "string",
              "minLength": 1,
              "maxLength": 128
            }
          },
          "confirmedWithdrawal": {
            "type": "boolean",
            "enum": [
              true
            ]
          },
          "note": {
            "type": "string",
            "minLength": 8,
            "maxLength": 500
          }
        },
        "required": [
          "action",
          "expectedPublished",
          "expectedProductName",
          "expectedVariantIds",
          "confirmedWithdrawal",
          "note"
        ],
        "additionalProperties": false
      }
    ]
  },
  "AdminProductDetailResponse": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "id",
      "name",
      "slug",
      "description",
      "shortDescription",
      "tags",
      "isPublished",
      "image",
      "variants",
      "lots",
      "movements"
    ],
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "slug": {
        "type": "string"
      },
      "description": {
        "type": "string"
      },
      "shortDescription": {
        "type": "string"
      },
      "tags": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "isPublished": {
        "type": "boolean"
      },
      "categoryName": {
        "type": "string"
      },
      "image": {
        "type": "string"
      },
      "variants": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AdminVariantDetail"
        }
      },
      "lots": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "id",
            "lotNumber",
            "quantity",
            "kind",
            "isQuarantined"
          ],
          "properties": {
            "id": {
              "type": "string"
            },
            "lotNumber": {
              "type": "string"
            },
            "quantity": {
              "type": "string"
            },
            "kind": {
              "type": "string"
            },
            "expiryDate": {
              "type": "string"
            },
            "isQuarantined": {
              "type": "boolean"
            }
          }
        }
      },
      "movements": {
        "type": "array",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "id",
            "delta",
            "reason",
            "atLabel",
            "resultingQty"
          ],
          "properties": {
            "id": {
              "type": "string"
            },
            "delta": {
              "type": "string"
            },
            "reason": {
              "type": "string"
            },
            "atLabel": {
              "type": "string"
            },
            "note": {
              "type": "string"
            },
            "resultingQty": {
              "type": "string"
            }
          }
        }
      },
      "withdrawalEnabled": {
        "type": "boolean"
      }
    }
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/catalog/products/{id}/setup": {
    "post": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Idempotent administrator-only product setup: add a unique variant to an unpublished product, publish with approved image evidence, or default-off reviewed withdrawal without cancelling unresolved orders or changing stock.",
      "responses": {
        "201": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/CatalogueProductSetupOutcomeEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Order or active branch not found."
        },
        "409": {
          "description": "Stale version, invalid state or idempotency conflict."
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": [
        {
          "name": "id",
          "in": "path",
          "required": true,
          "schema": {
            "type": "string",
            "format": "uuid"
          }
        },
        {
          "name": "Idempotency-Key",
          "in": "header",
          "required": true,
          "schema": {
            "type": "string",
            "minLength": 8,
            "maxLength": 128
          }
        },
        {
          "name": "X-CSRF-Token",
          "in": "header",
          "required": false,
          "schema": {
            "type": "string"
          }
        }
      ],
      "requestBody": {
        "required": true,
        "content": {
          "application/json": {
            "schema": {
              "$ref": "#/components/schemas/CatalogueProductSetupInput"
            }
          }
        }
      }
    }
  }
});
  Object.assign(doc.components!.schemas!, {
  "OperationalEvidenceEnvelope": {
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean",
        "enum": [
          true
        ]
      },
      "data": {
        "type": "object",
        "properties": {
          "asOf": {
            "type": "string",
            "format": "date-time"
          },
          "scope": {
            "type": "string",
            "enum": [
              "connected_database_current"
            ]
          },
          "messages": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "channel": {
                  "type": "string",
                  "enum": [
                    "sms",
                    "email",
                    "whatsapp"
                  ]
                },
                "total": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "pending": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "acceptedAwaitingDelivery": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "outcomeUnknown": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "attemptStarted": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "otherSending": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "delivered": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "failed": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                },
                "suppressed": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 2147483647
                }
              },
              "required": [
                "channel",
                "total",
                "pending",
                "acceptedAwaitingDelivery",
                "outcomeUnknown",
                "attemptStarted",
                "otherSending",
                "delivered",
                "failed",
                "suppressed"
              ],
              "additionalProperties": false
            },
            "minItems": 3,
            "maxItems": 3
          },
          "expiredClaims": {
            "type": "object",
            "properties": {
              "reservationRows": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "paidProjectionOrders": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "pendingPaymentOrders": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "otherOrders": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "missingOrderRows": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "nonOrderRows": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              }
            },
            "required": [
              "reservationRows",
              "paidProjectionOrders",
              "pendingPaymentOrders",
              "otherOrders",
              "missingOrderRows",
              "nonOrderRows"
            ],
            "additionalProperties": false
          },
          "payments": {
            "type": "object",
            "properties": {
              "pendingAttempts": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "settlementExceptions": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              },
              "ordersRequiringReview": {
                "type": "integer",
                "minimum": 0,
                "maximum": 2147483647
              }
            },
            "required": [
              "pendingAttempts",
              "settlementExceptions",
              "ordersRequiringReview"
            ],
            "additionalProperties": false
          }
        },
        "required": [
          "asOf",
          "scope",
          "messages",
          "expiredClaims",
          "payments"
        ],
        "additionalProperties": false
      }
    },
    "required": [
      "ok",
      "data"
    ],
    "additionalProperties": false
  }
});
  Object.assign(doc.paths, {
  "/api/v1/admin/reports/operational-evidence": {
    "get": {
      "security": [
        {
          "cookieAuth": []
        },
        {
          "bearerAuth": []
        }
      ],
      "description": "Administrator-only current operational exception counts from the connected database; not a date-range report, independent payment proof, delivery receipt or mutation authority.",
      "responses": {
        "200": {
          "description": "Successful response",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/OperationalEvidenceEnvelope"
              }
            }
          }
        },
        "400": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "401": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "403": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "404": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "409": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "413": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "422": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "429": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "500": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        },
        "503": {
          "description": "Safe error envelope",
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/ApiError"
              }
            }
          }
        }
      },
      "parameters": []
    }
  }
});
  return doc;
}
