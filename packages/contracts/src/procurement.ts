import {z} from "zod";
export const supplierCodeSchema=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/);
const supplierFields={
 name:z.string().trim().min(2).max(160),
 phone:z.string().trim().min(7).max(24).regex(/^[+0-9 ()-]+$/).refine(v=>v.replace(/[^0-9]/g,"").length>=7),
 email:z.union([z.string().trim().email().max(254),z.literal("")]).transform(v=>v||null),
 notes:z.string().trim().max(1000),
 isActive:z.boolean(),
};
export const procurementSupplierCreateSchema=z.strictObject({code:supplierCodeSchema,...supplierFields});
export const procurementSupplierUpdateSchema=z.strictObject({version:z.number().int().positive().max(2147483646),...supplierFields});
export type ProcurementSupplierCreate=z.infer<typeof procurementSupplierCreateSchema>;
export type ProcurementSupplierUpdate=z.infer<typeof procurementSupplierUpdateSchema>;
export interface ProcurementSupplierRow{
 id:string;code:string;name:string;phone:string;email:string|null;notes:string;
 isActive:boolean;version:number;createdAt:string;updatedAt:string;
}
export interface ProcurementSupplierPage{
 rows:ProcurementSupplierRow[];page:number;pageSize:number;hasNext:boolean;limitReached:boolean;status:"all"|"active"|"inactive";q:string;
}
export interface ProcurementSupplierOutcome{id:string;version:number}

export const procurementPoStatuses=["draft","submitted","approved","rejected","cancelled"] as const;
export type ProcurementPoStatus=typeof procurementPoStatuses[number];
export const procurementPoLineSchema=z.strictObject({
 variantId:z.string().min(1).max(128),
 quantity:z.string().regex(/^\d{1,7}(\.\d{1,3})?$/).refine(v=>Number(v)>0&&Number(v)<=1000000),
 unitCostMinor:z.number().int().min(0).max(100000000),
});
export const procurementPoCreateSchema=z.strictObject({
 supplierId:z.string().uuid(),
 expectedOn:z.iso.date().refine(v=>v>="2000-01-01"&&v<="2099-12-31").nullable(),
 note:z.string().trim().max(1000),
 lines:z.array(procurementPoLineSchema).min(1).max(50).refine(v=>new Set(v.map(l=>l.variantId)).size===v.length,"Duplicate variant"),
});
export const procurementPoUpdateSchema=procurementPoCreateSchema.extend({version:z.number().int().positive().max(2147483646)});
export const procurementTransmissionChannels=["email","whatsapp","paper","supplier_portal","other"] as const;
export const procurementPoActionSchema=z.union([
 z.strictObject({
  version:z.number().int().positive().max(2147483646),
  action:z.enum(["submit","approve","reject","cancel"]),
  note:z.string().trim().min(3).max(500),
 }),
 z.strictObject({
  version:z.number().int().positive().max(2147483646),
  action:z.literal("record_sent"),
  note:z.string().trim().min(3).max(500),
  channel:z.enum(procurementTransmissionChannels),
  reference:z.string().trim().min(3).max(120),
  sentAt:z.iso.datetime(),
  confirmedSent:z.literal(true),
 }),
]);
export type ProcurementPoInput=z.infer<typeof procurementPoCreateSchema>;
export type ProcurementPoUpdate=z.infer<typeof procurementPoUpdateSchema>;
export type ProcurementPoAction=z.infer<typeof procurementPoActionSchema>;
export interface ProcurementPoLine{
 variantId:string;sku:string;productName:string;variantName:string;unit:string;quantity:string;unitCostMinor:number;lineTotalMinor:number;receivedQuantity:string;remainingQuantity:string;
}
export interface ProcurementPoRow{
 id:string;reference:string;supplierId:string;supplierCode:string;supplierName:string;locationId:string;locationName:string;
 currency:"GHS";status:ProcurementPoStatus;version:number;expectedOn:string|null;note:string;totalMinor:number;createdAt:string;
 submittedAt:string|null;submissionNote:string|null;decidedAt:string|null;decisionNote:string|null;lines:ProcurementPoLine[];
 transmission:{channel:typeof procurementTransmissionChannels[number];reference:string;sentAt:string;recordedAt:string}|null;
 receivingStatus:"not_received"|"partial"|"complete";
 canReceive:boolean;
 canEdit:boolean;canSubmit:boolean;canCancel:boolean;canDecide:boolean;canRecordSent:boolean;
}
export interface ProcurementPoPage{
 locationId:string;locationName:string;rows:ProcurementPoRow[];page:number;pageSize:number;hasNext:boolean;limitReached:boolean;status:"all"|ProcurementPoStatus;q:string;
}
export interface ProcurementPoOptions{
 locationId:string;locationName:string;
 suppliers:{id:string;code:string;name:string}[];
 variants:{id:string;sku:string;name:string;productName:string;unit:string}[];
 moreSuppliers:boolean;moreVariants:boolean;
}
export interface ProcurementPoOutcome{id:string;reference:string;version:number;status:ProcurementPoStatus}

export const matchedPurchaseReceiptSchema=z.strictObject({
 orderId:z.string().uuid(),
 version:z.number().int().positive().max(2147483646),
 deliveryReference:z.string().trim().toUpperCase().min(3).max(120).regex(/^[A-Z0-9][A-Z0-9 _./-]*$/),
 note:z.string().trim().min(3).max(500),
 inspected:z.literal(true),
 lines:z.array(z.strictObject({
   variantId:z.string().min(1).max(128),
   quantity:z.string().regex(/^\d{1,7}(\.\d{1,3})?$/).refine(v=>Number(v)>0&&Number(v)<=1000000),
   lotNumber:z.string().trim().min(1).max(120),
   expiryDate:z.iso.date().refine(v=>v>="2000-01-01"&&v<="2099-12-31").nullable(),
   quarantine:z.boolean(),
 })).min(1).max(50).refine(v=>new Set(v.map(l=>JSON.stringify([l.variantId,l.lotNumber.toUpperCase()]))).size===v.length,"Duplicate lot in receipt"),
});
export type MatchedPurchaseReceiptInput=z.infer<typeof matchedPurchaseReceiptSchema>;
export interface MatchedPurchaseReceiptOutcome{
 receiptId:string;orderId:string;version:number;receivingStatus:"partial"|"complete";quarantinedLots:number;
}

export const supplierInvoiceEvidenceSchema=z.strictObject({reference:z.string().trim().min(3).max(120).regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/),issuedOn:z.iso.date(),dueOn:z.iso.date().optional(),amountMinor:z.number().int().positive().max(2147483647),note:z.string().trim().min(8).max(500),confirmedSupplierInvoice:z.literal(true)});
export type SupplierInvoiceEvidenceInput=z.infer<typeof supplierInvoiceEvidenceSchema>;
export interface SupplierInvoiceEvidence{id:string;reference:string;issuedOn:string;dueOn:string|null;amountMinor:number;note:string;recordedAt:string}
export interface SupplierInvoiceEvidenceOutcome{id:string;reference:string;version:1;status:"recorded"}
export interface MatchedReceiptHistoryRow{
 id:string;stockReceiptId:string;orderId:string;orderReference:string;supplierName:string;supplierCode:string;deliveryReference:string;orderVersion:number;receivedAt:string;note:string;matchedInvoiceMinor:number;canRecordInvoice:boolean;invoiceEvidence:SupplierInvoiceEvidence|null;
 lines:{id:string;stockLotId:string;variantId:string;sku:string;productName:string;variantName:string;unit:string;quantity:string;unitCostMinor:number;lotNumber:string;expiryDate:string|null;quarantinedAtReceipt:boolean;currentLot:{quantity:string;activeReservedQuantity:string;kind:string;quarantined:boolean;expiryDate:string|null}}[];
}
export interface MatchedReceiptHistoryPage{
 locationId:string;locationName:string;q:string;orderId:string|null;observedAt:string;page:number;pageSize:number;hasNext:boolean;limitReached:boolean;rows:MatchedReceiptHistoryRow[];
}

export const physicalStocktakeStatuses=["open","submitted","reviewed","rejected","cancelled"] as const;
export type PhysicalStocktakeStatus=typeof physicalStocktakeStatuses[number];
const lotIdSchema=z.string().min(1).max(128);
const countQtySchema=z.string().regex(/^\d{1,12}(\.\d{1,3})?$/);
export const physicalStocktakeOpenSchema=z.strictObject({
 lotIds:z.array(lotIdSchema).min(1).max(50).refine(v=>new Set(v).size===v.length,"Duplicate lot"),
 note:z.string().trim().min(3).max(500),
});
export const physicalStocktakeActionSchema=z.union([
 z.strictObject({version:z.number().int().positive().max(2147483646),action:z.literal("submit"),note:z.string().trim().min(3).max(500),confirmedCount:z.literal(true),
 counts:z.array(z.strictObject({lotId:lotIdSchema,quantity:countQtySchema})).min(1).max(50).refine(v=>new Set(v.map(l=>l.lotId)).size===v.length,"Duplicate lot")}),
 z.strictObject({version:z.number().int().positive().max(2147483646),action:z.enum(["review","reject","cancel"]),note:z.string().trim().min(3).max(500)}),
]);
export type PhysicalStocktakeOpen=z.infer<typeof physicalStocktakeOpenSchema>;
export type PhysicalStocktakeAction=z.infer<typeof physicalStocktakeActionSchema>;
export interface PhysicalCountLot {
 lotId:string;sku:string;productName:string;variantName:string;unit:string;lotNumber:string;kind:string;quarantined:boolean;expiryDate:string|null;quantity:string;
}
export interface PhysicalCountOptions{locationId:string;locationName:string;q:string;rows:PhysicalCountLot[];capped:boolean}
export interface PhysicalStocktakeRow{
 id:string;reference:string;locationId:string;locationName:string;status:PhysicalStocktakeStatus;version:number;createdAt:string;note:string;
 submittedAt:string|null;submissionNote:string|null;reviewedAt:string|null;reviewNote:string|null;
 lines:(Omit<PhysicalCountLot,"quantity">&{expectedQty:string;countedQty:string|null;variance:string|null;correction:{adjustmentId:string;status:"pending_approval"|"approved"|"rejected"}|null;canRequestCorrection:boolean})[];
 canSubmit:boolean;canReview:boolean;canCancel:boolean;correctionsEnabled:boolean;
}
export interface PhysicalStocktakePage{locationId:string;locationName:string;q:string;status:"all"|PhysicalStocktakeStatus;page:number;pageSize:number;hasNext:boolean;limitReached:boolean;rows:PhysicalStocktakeRow[]}
export interface PhysicalStocktakeOutcome{id:string;reference:string;version:number;status:PhysicalStocktakeStatus}

export const physicalStocktakeCorrectionSchema=z.strictObject({version:z.number().int().positive().max(2147483646),lotId:lotIdSchema,note:z.string().trim().min(8).max(500)});
export type PhysicalStocktakeCorrectionInput=z.infer<typeof physicalStocktakeCorrectionSchema>;
export interface PhysicalStocktakeCorrectionOutcome extends PhysicalStocktakeOutcome{adjustmentId:string}

export const supplierReturnReasons=["damaged","expired","quality","wrong_item","supplier_agreement","other"] as const;
export const supplierReturnRequestSchema=z.strictObject({receiptLineId:z.string().uuid(),quantity:procurementPoLineSchema.shape.quantity,reason:z.enum(supplierReturnReasons),note:z.string().trim().min(8).max(500),confirmedPhysicalInspection:z.literal(true)});
export const supplierReturnActionSchema=z.strictObject({version:z.number().int().positive().max(2147483646),action:z.enum(["approve","reject","cancel"]),note:z.string().trim().min(3).max(500)});
export type SupplierReturnInput=z.infer<typeof supplierReturnRequestSchema>;
export type SupplierReturnAction=z.infer<typeof supplierReturnActionSchema>;
export type SupplierReturnStatus="submitted"|"approved"|"rejected"|"cancelled"|"handed_over";
export interface SupplierReturnOutcome{id:string;reference:string;version:number;status:SupplierReturnStatus}
export const supplierHandoverSchema=z.strictObject({version:z.number().int().positive().max(2147483646),custodyReference:z.string().trim().min(3).max(120),handedOverAt:z.iso.datetime(),note:z.string().trim().min(8).max(500),confirmedHandover:z.literal(true)});
export type SupplierHandoverInput=z.infer<typeof supplierHandoverSchema>;
export const supplierCreditNoteSchema=z.strictObject({version:z.number().int().positive().max(2147483646),reference:z.string().trim().min(3).max(120).regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/),issuedOn:z.iso.date(),amountMinor:z.number().int().positive().max(2147483647),note:z.string().trim().min(8).max(500),confirmedSupplierDocument:z.literal(true)});
export type SupplierCreditNoteInput=z.infer<typeof supplierCreditNoteSchema>;
export interface SupplierCreditNoteEvidence{id:string;reference:string;issuedOn:string;amountMinor:number;recordedAt:string;note:string;}

export interface SupplierReturnRow{id:string;reference:string;receiptLineId:string;orderReference:string;supplierName:string;deliveryReference:string;sku:string;productName:string;variantName:string;unit:string;lotNumber:string;quantity:string;unitCostMinor:number;estimatedMinor:number;status:SupplierReturnStatus;version:number;reason:typeof supplierReturnReasons[number];note:string;createdAt:string;decidedAt:string|null;decisionNote:string|null;canDecide:boolean;canCancel:boolean;canHandover:boolean;canRecordCredit:boolean;creditedMinor:number;creditNotes:SupplierCreditNoteEvidence[];handover:{custodyReference:string;handedOverAt:string;recordedAt:string;beforeQuantity:string;afterQuantity:string;note:string}|null;}
export interface SupplierReturnPage{locationId:string;locationName:string;q:string;page:number;pageSize:number;hasNext:boolean;limitReached:boolean;rows:SupplierReturnRow[]}

export interface SupplierDocumentReconciliationRow {
 invoiceId:string;receiptId:string;invoiceReference:string;supplierName:string;supplierCode:string;orderReference:string;deliveryReference:string;issuedOn:string;dueOn:string|null;invoiceMinor:number;creditEvidenceMinor:string;creditDocumentCount:number;documentAgeDays:number;dueDatePassed:boolean;ledgerState:"unposted"|"open"|"settled"|"reversed";postedBalanceMinor:number|null;pendingPostingCount:number;overduePosted:boolean;
}
export interface SupplierDocumentReconciliationPage {
 locationId:string;locationName:string;q:string;page:number;pageSize:number;observedOn:string;hasNext:boolean;limitReached:boolean;rows:SupplierDocumentReconciliationRow[];
}

export const payableAccountRoles=["purchaseClearing","supplierPayable","returnClearing","bank","cash"] as const;
const payableAccountCode=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._-]{0,31}$/);
export const payablePolicyInputSchema=z.strictObject({
 action:z.literal("submit"),from:z.iso.date(),to:z.iso.date(),
 purchaseClearing:payableAccountCode,supplierPayable:payableAccountCode,returnClearing:payableAccountCode,bank:payableAccountCode,cash:payableAccountCode,
 note:z.string().trim().min(8).max(500),confirmedAccountMapping:z.literal(true)
}).refine(v=>v.from<=v.to&&new Set(payableAccountRoles.map(k=>v[k])).size===5,"Period dates and distinct verified account codes are required.");
export const payablePolicyDecisionSchema=z.strictObject({action:z.enum(["approve","reject","cancel","close"]),id:z.string().uuid(),version:z.number().int().positive().max(2147483646),note:z.string().trim().min(3).max(500)});
export const payablePolicyCommandSchema=z.union([payablePolicyInputSchema,payablePolicyDecisionSchema]);
export type PayablePolicyCommand=z.infer<typeof payablePolicyCommandSchema>;
export type PayablePolicyStatus="submitted"|"open"|"closed"|"rejected"|"cancelled";
export interface PayablePolicyOutcome{id:string;reference:string;version:number;status:PayablePolicyStatus}
export interface PayablePolicyRow extends PayablePolicyOutcome{from:string;to:string;purchaseClearing:string;supplierPayable:string;returnClearing:string;bank:string;cash:string;note:string;createdAt:string;decisionNote:string|null;decidedAt:string|null;closedAt:string|null;closeNote:string|null;canDecide:boolean;canCancel:boolean;canClose:boolean}
export interface PayablePolicyPage{locationId:string;locationName:string;q:string;page:number;pageSize:number;hasNext:boolean;limitReached:boolean;rows:PayablePolicyRow[]}

const postingCommon={postingOn:z.iso.date(),note:z.string().trim().min(8).max(500)};
export const payablePostingCommandSchema=z.union([
 z.strictObject({action:z.literal("invoice"),...postingCommon}),
 z.strictObject({action:z.literal("credit"),creditNoteId:z.string().uuid(),...postingCommon}),
 z.strictObject({action:z.literal("payment"),paymentReference:z.string().trim().min(3).max(120).regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/),paymentOn:z.iso.date(),settlementAccount:z.enum(["bank","cash"]),amountMinor:z.number().int().positive().max(2147483647),confirmedActualPayment:z.literal(true),...postingCommon}),
 z.strictObject({action:z.literal("reversal"),reversalOfId:z.string().uuid(),...postingCommon}),
 z.strictObject({action:z.enum(["approve","reject","cancel"]),id:z.string().uuid(),version:z.number().int().positive().max(2147483646),note:z.string().trim().min(3).max(500)})
]);
export type PayablePostingCommand=z.infer<typeof payablePostingCommandSchema>;
export type PayablePostingStatus="submitted"|"posted"|"rejected"|"cancelled";
export type PayablePostingKind="invoice"|"credit"|"payment"|"reversal";
export interface PayablePostingOutcome{id:string;reference:string;version:number;status:PayablePostingStatus}
export interface PayablePostingRow extends PayablePostingOutcome{kind:PayablePostingKind;postingOn:string;amountMinor:number;debitCode:string;creditCode:string;note:string;decisionNote:string|null;paymentReference:string|null;paymentOn:string|null;settlementAccount:string|null;reversalOfId:string|null;creditNoteId:string|null;sequence:number|null;canDecide:boolean;canCancel:boolean;canReverse:boolean}
export interface SupplierPayableLedger{invoiceId:string;invoiceReference:string;supplierName:string;invoiceMinor:number;balanceMinor:number;invoicePosted:boolean;postingEnabled:boolean;creditOptions:{id:string;reference:string;amountMinor:number;issuedOn:string}[];rows:PayablePostingRow[]}
