import {z} from "zod";
const count=z.number().int().nonnegative().max(2147483647);
const row=z.strictObject({productId:z.string().min(1).max(128),name:z.string().min(1),categoryName:z.string().min(1),categoryActive:z.boolean(),variantCount:count,nonTestActivePriced:count,testLabelled:count,approvedFeatured:z.boolean(),featuredAltText:z.boolean(),positiveLots:count,activeClaims:count,orderLines:count,posReceiptLines:count,purchaseLines:count,transferLines:count,posHoldLines:count});
export const catalogueLaunchReviewSchema=z.strictObject({q:z.string().max(100),page:z.number().int().min(1).max(1000),total:count,summary:z.strictObject({withTestLabels:count,withoutNonTestPricedVariant:count,withoutApprovedFeatured:count,withoutAltText:count,inactiveCategory:count}),rows:z.array(row).max(50),hasNext:z.boolean(),limitReached:z.boolean()});
export type CatalogueLaunchReview=z.infer<typeof catalogueLaunchReviewSchema>;
