import {z} from "zod";
import {branchProviderSchema,branchCountrySchema,branchMarkets} from "./branch-market-draft";
import {marketProviderCoverage} from "./market-payment-eligibility";

export const branchMerchantProviderSchema=branchProviderSchema.exclude(["paygate_global"]);
export type BranchMerchantProvider=z.infer<typeof branchMerchantProviderSchema>;
const secret=z.string().min(1).max(4096).refine(v=>v.trim()===v&&!/[\u0000-\u001f\u007f]/.test(v));
const revision=z.number().int().min(0).max(2147483646);
const envelope={branchVersion:revision.min(1),version:revision};
export const branchMerchantDraftSchema=z.discriminatedUnion("provider",[
 z.strictObject({...envelope,provider:z.literal("hubtel"),credentials:z.strictObject({clientId:secret,clientSecret:secret,merchantAccountNumber:z.string().regex(/^\d{3,32}$/)})}),
 z.strictObject({...envelope,provider:z.literal("paystack"),credentials:z.strictObject({secretKey:secret})}),
 z.strictObject({...envelope,provider:z.literal("flutterwave"),credentials:z.strictObject({secretKey:secret,webhookSecret:secret})}),
]);
export type BranchMerchantDraftInput=z.infer<typeof branchMerchantDraftSchema>;
export interface BranchMerchantStatus {
 provider:string;
 credentialsSupported:boolean;
 draft:{version:number;branchVersion:number;country:string;currency:string;updatedAt:string}|null;
 current:boolean;
 activationSupported:false;
}
export interface BranchMerchantStatusResponse {
 branchId:string;branchVersion:number;vaultReady:boolean;providers:BranchMerchantStatus[];
}
export function branchMerchantAllowed(branch:{country:string;currency:string;primaryProvider:string|null;fallbackProvider:string|null},provider:string):boolean{
 const country=branchCountrySchema.safeParse(branch.country);
 return country.success && branchMarkets[country.data].currency===branch.currency &&
  branchMerchantProviderSchema.safeParse(provider).success &&
  [branch.primaryProvider,branch.fallbackProvider].includes(provider) &&
  marketProviderCoverage(branch.country,branch.currency,provider)!=="unsupported";
}
/** Bind ciphertext to the immutable branch identity, branch revision, market and provider. */
export function branchMerchantVaultIdentity(branch:{id:string;version:number;country:string;currency:string},provider:string):string{
 return JSON.stringify(["branch-merchant-v1",branch.id,branch.version,branch.country,branch.currency,provider]);
}
