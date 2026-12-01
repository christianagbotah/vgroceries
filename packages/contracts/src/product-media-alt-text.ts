import {z} from "zod";
const clean=z.string().trim().min(1).max(1000).refine(v=>!/[\u0000-\u001f\u007f]/.test(v),"Use plain text.");
export const productMediaAltTextCorrectionSchema=z.strictObject({expectedAltText:z.string().max(1000),altText:clean,note:z.string().trim().min(8).max(500).refine(v=>!/[\u0000-\u001f\u007f]/.test(v)),confirmedAccurate:z.literal(true)});
export type ProductMediaAltTextCorrection=z.infer<typeof productMediaAltTextCorrectionSchema>;
export const productMediaAltTextOutcomeSchema=z.strictObject({mediaId:z.string().min(1).max(128),productId:z.string().min(1).max(128),altText:clean,status:z.enum(["draft","ready_for_review","approved"])});
export type ProductMediaAltTextOutcome=z.infer<typeof productMediaAltTextOutcomeSchema>;
