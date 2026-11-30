import {z} from "zod";
const id=z.string().trim().min(1).max(128),reference=id.refine(s=>!/[\u0000-\u001f\u007f]/.test(s)),note=z.string().trim().min(8).max(500).refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
const evidence={reference,note,confirmed:z.literal(true)};
export const transferCustodyCommandSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("request"),dispositionId:id,resolution:z.enum(["release","dispose"]),...evidence}),
 z.strictObject({action:z.literal("decide"),requestId:id,outcome:z.enum(["approved","rejected"]),...evidence})
]);
export type TransferCustodyCommand=z.infer<typeof transferCustodyCommandSchema>;
const qty=z.string().regex(/^\d{1,12}(\.\d{1,3})?$/),minor=z.string().regex(/^\d{1,19}$/);
export const transferCustodyWorkspaceSchema=z.object({transferId:id,actorId:id,commandsEnabled:z.boolean(),closed:z.boolean(),items:z.array(z.object({
 dispositionId:id,lotId:id,lotNumber:z.string(),expiryDate:z.iso.date().nullable(),kind:z.enum(["damaged","expired","quantity_mismatch"]),quantity:qty,heldQuantity:qty,nominalValueMinor:minor,originalValueMinor:minor,releaseEligible:z.boolean(),
 requests:z.array(z.object({id,action:z.enum(["release","dispose"]),quantity:qty,nominalValueMinor:minor,originalValueMinor:minor,requestedBy:id,reference,note,requestedAt:z.iso.datetime(),decision:z.object({id,outcome:z.enum(["approved","rejected"]),reviewedBy:id,reference,note,decidedAt:z.iso.datetime(),releaseLotId:id.nullable()}).nullable()})).max(20)
})).max(100),financialPostingCreated:z.literal(false)});
export type TransferCustodyWorkspace=z.infer<typeof transferCustodyWorkspaceSchema>;
