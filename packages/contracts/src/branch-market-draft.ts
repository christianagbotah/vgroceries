import { z } from "zod";
import { marketProviderCoverage } from "./market-payment-eligibility";

export const branchMarkets = {
  GH: { name:"Ghana",currency:"GHS",symbol:"₵",timezone:"Africa/Accra",callingCode:"+233",phoneExample:"024 123 4567",minorDigits:2 },
  NG: { name:"Nigeria",currency:"NGN",symbol:"₦",timezone:"Africa/Lagos",callingCode:"+234",phoneExample:"0801 234 5678",minorDigits:2 },
  TG: { name:"Togo",currency:"XOF",symbol:"CFA",timezone:"Africa/Lome",callingCode:"+228",phoneExample:"90 12 34 56",minorDigits:0 },
  CI: { name:"Côte d'Ivoire",currency:"XOF",symbol:"CFA",timezone:"Africa/Abidjan",callingCode:"+225",phoneExample:"07 12 34 56 78",minorDigits:0 },
} as const;
export const branchCountrySchema = z.enum(["GH","NG","TG","CI"]);
export const branchProviderSchema = z.enum(["hubtel","paystack","flutterwave","paygate_global"]);
export const branchProviderLabels = { hubtel:"Hubtel",paystack:"Paystack",flutterwave:"Flutterwave",paygate_global:"PayGate Global" } as const;
const draftFields = z.strictObject({
  code:z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9-]{1,23}$/),
  name:z.string().trim().min(1).max(160).refine(v=>!/[\u0000-\u001f\u007f]/.test(v)),
  kind:z.enum(["head_office","branch"]),
  country:branchCountrySchema,
  primaryProvider:branchProviderSchema.nullable(),
  fallbackProvider:branchProviderSchema.nullable(),
});
function checkProviders(v:z.infer<typeof draftFields>,ctx:z.RefinementCtx){
  const currency=branchMarkets[v.country].currency;
  for(const key of ["primaryProvider","fallbackProvider"] as const){
    if(v[key] && marketProviderCoverage(v.country,currency,v[key]!)==="unsupported")
      ctx.addIssue({code:"custom",path:[key],message:"Provider is not eligible for this country and currency."});
  }
  if(v.fallbackProvider && (!v.primaryProvider || v.fallbackProvider===v.primaryProvider))
    ctx.addIssue({code:"custom",path:["fallbackProvider"],message:"Select a different fallback after choosing a primary provider."});
}
export const branchMarketDraftCreateSchema=draftFields.superRefine(checkProviders);
export const branchMarketDraftUpdateSchema=draftFields.extend({version:z.number().int().min(1).max(2147483646)}).superRefine(checkProviders);
export type BranchMarketDraftInput=z.infer<typeof branchMarketDraftCreateSchema>;
export type BranchMarketDraftView=BranchMarketDraftInput & {
  id:string;currency:string;timezone:string;version:number;updatedAt:string;
  activationSupported:false;mode:"planning_only";
};
export function deriveBranchDraft(input:BranchMarketDraftInput){
  const parsed=branchMarketDraftCreateSchema.parse(input);
  const market=branchMarkets[parsed.country];
  return {...parsed,currency:market.currency,timezone:market.timezone};
}
