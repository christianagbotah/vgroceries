import {z} from "zod";
const id=z.string().trim().min(1).max(128);
const note=z.string().trim().max(500).refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
export const transferRequestSchema=z.strictObject({
 destinationId:id,
 note,
 lines:z.array(z.strictObject({variantId:id,quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/).refine(s=>Number(s)>0)})).min(1).max(100)
 .refine(lines=>new Set(lines.map(l=>l.variantId)).size===lines.length),
});
export const transferDecisionSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("authorize"),version:z.literal(1),sourceId:id,note}),
 z.strictObject({action:z.literal("reject"),version:z.literal(1),note:note.refine(s=>s.length>0)}),
]);
export type TransferRequestInput=z.infer<typeof transferRequestSchema>;
export type TransferDecisionInput=z.infer<typeof transferDecisionSchema>;

export const transferReserveSchema=z.strictObject({version:z.literal(2)});
export const transferCancelSchema=z.strictObject({version:z.literal(3),note:note.refine(s=>s.length>0)});

export const transferDispatchSchema=z.strictObject({version:z.literal(3),handoverReference:z.string().trim().min(1).max(128).refine(s=>!/[\u0000-\u001f\u007f]/.test(s))});

export const transferReceiptSchema=z.strictObject({
 receiptReference:id.refine(s=>!/[\u0000-\u001f\u007f]/.test(s)), inspectionNote:note.refine(s=>s.length>=8),confirmedPhysicalInspection:z.literal(true),
 lines:z.array(z.strictObject({dispatchLotId:id,quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/).refine(s=>Number(s)>0)})).min(1).max(100)
 .refine(lines=>new Set(lines.map(l=>l.dispatchLotId)).size===lines.length),
});
export type TransferReceiptInput=z.infer<typeof transferReceiptSchema>;

export const transferCloseSchema=z.strictObject({version:z.literal(4),closeReference:id.refine(s=>!/[\u0000-\u001f\u007f]/.test(s)),reviewNote:note.refine(s=>s.length>=8),confirmedReconciliation:z.literal(true)});
export type TransferCloseInput=z.infer<typeof transferCloseSchema>;

export const discrepancyKindSchema=z.enum(["missing","damaged","expired","quantity_mismatch"]);
const discrepancyReference=id.refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
const discrepancyNote=note.refine(s=>s.length>=8);
export const transferDiscrepancyCommandSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("observe"),dispatchLotId:id,kind:discrepancyKindSchema,quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/).refine(s=>Number(s)>0),reference:discrepancyReference,note:discrepancyNote,confirmed:z.literal(true)}),
 z.strictObject({action:z.literal("resolve_missing"),discrepancyId:id,reference:discrepancyReference,note:discrepancyNote,confirmed:z.literal(true)}),
 z.strictObject({action:z.literal("request_disposition"),discrepancyId:id,kind:z.enum(["quarantine","loss"]),reference:discrepancyReference,note:discrepancyNote,confirmed:z.literal(true)}),
 z.strictObject({action:z.literal("decide_disposition"),requestId:id,outcome:z.enum(["approved","rejected"]),reference:discrepancyReference,note:discrepancyNote,confirmed:z.literal(true)}),
]);
export type TransferDiscrepancyCommand=z.infer<typeof transferDiscrepancyCommandSchema>;
