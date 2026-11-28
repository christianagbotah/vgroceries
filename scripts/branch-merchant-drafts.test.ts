import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {branchMerchantAllowed,branchMerchantDraftSchema,branchMerchantVaultIdentity} from "../packages/contracts/src/branch-merchant-draft";
test("merchant credentials cannot be used in an incompatible branch or stale revision",()=>{
 const b={id:"a",version:1,country:"NG",currency:"NGN",primaryProvider:"paystack",fallbackProvider:"flutterwave"};
 expect(branchMerchantAllowed(b,"paystack")).toBe(true);
 expect(branchMerchantAllowed(b,"hubtel")).toBe(false);
 expect(branchMerchantAllowed({...b,country:"TG",currency:"XOF"},"paystack")).toBe(false);
 expect(branchMerchantVaultIdentity(b,"paystack")).not.toBe(branchMerchantVaultIdentity({...b,version:2},"paystack"));
 expect(branchMerchantDraftSchema.safeParse({provider:"paystack",branchVersion:1,version:0,credentials:{secretKey:"test"},activate:true}).success).toBe(false);
});
test("write-only merchant UI uses password fields and real admin transport",()=>{
 const ui=readFileSync("src/features/staff/configuration/branch-merchant-drafts.tsx","utf8");
 expect(ui).toContain('type={f.secret?"password":"text"}');
 expect(ui).toContain('setValues({})');
 expect(ui).not.toContain("localStorage");
 const client=readFileSync("src/features/staff/configuration/client.ts","utf8");
 expect(client).toContain('requireRealAdminTransport();return api<{version:number;activationSupported:false}>("admin.branch-merchant.save"');
});
