import {describe,expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {branchMarkets,deriveBranchDraft,branchMarketDraftCreateSchema,branchMarketDraftUpdateSchema} from "../packages/contracts/src/branch-market-draft";
import {restEndpoints} from "../src/services/contracts/endpoints";
describe("branch market onboarding planning boundary",()=>{
 test("local display is derived from country and XOF has zero fractional digits",()=>{
   expect(branchMarkets.GH.phoneExample).toBe("024 123 4567");
   expect(branchMarkets.NG.currency).toBe("NGN");
   expect(branchMarkets.TG.minorDigits).toBe(0);
   const base={code:"lome-01",name:"Lomé",kind:"branch" as const,country:"TG" as const,primaryProvider:"paygate_global" as const,fallbackProvider:null};
   expect(deriveBranchDraft(base)).toMatchObject({code:"LOME-01",currency:"XOF",timezone:"Africa/Lome"});
   expect(branchMarketDraftCreateSchema.safeParse({...base,primaryProvider:"paystack"}).success).toBe(false);
   expect(branchMarketDraftUpdateSchema.safeParse({...base,version:1,liveApproved:true}).success).toBe(false);
 });
 test("admin route wiring is explicit and form does not request merchant secrets",()=>{
   expect(restEndpoints["admin.branch-market.list"]).toEqual({method:"GET",path:"/admin/settings/branch-markets"});
   const ui=readFileSync("src/features/staff/configuration/branch-market-drafts.tsx","utf8");
   expect(ui).toContain("primaryProvider:null,fallbackProvider:null");
   expect(ui).toContain("Save branch draft");
   expect(ui).not.toContain("secretKey");
   expect(ui).not.toContain("Activate payments");
   const controller=readFileSync("apps/api/src/admin-configuration/admin-configuration.controller.ts","utf8");
   expect(controller).toContain('mode:"planning_only",activationSupported:false');
   expect(controller).toContain('action:"branch_market_draft.updated"');
 });
});
