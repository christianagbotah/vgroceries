import {test,expect} from "bun:test";
import {readFileSync} from "node:fs";
import {dispatchRiderFleetResponseSchema} from "../packages/contracts/src/dispatch";
import {riderAvailabilityRequestSchema} from "../packages/contracts/src/rider";
test("production rider page uses verified directory rather than legacy demo operations",()=>{
 const page=readFileSync("src/app/admin/riders/page.tsx","utf8");
 const view=readFileSync("src/features/staff/configuration/verified-riders.tsx","utf8");
 expect(page).toContain("return demo?<DemoRidersPage/>:<VerifiedRiders/>");
 expect(view).toContain('api<unknown>("admin.verified.dispatch.fleet")');
 expect(view).toContain('api<unknown>("admin.verified.riders.availability"');
 expect(view).toContain("requireRealAdminTransport()");
 expect(view).toContain("idempotencyKey:intent.key");
 expect(view).toContain("await askConfirmation(");
 expect(view).not.toContain("apiOps.riders");
 expect(view).not.toContain("pendingRemittanceLabel");
 expect(view).toContain("No registered riders yet");
});
test("empty real fleet and declared availability follow production contract",()=>{
 expect(dispatchRiderFleetResponseSchema.parse({riders:[]})).toEqual({riders:[]});
 expect(riderAvailabilityRequestSchema.safeParse({availability:"available"}).success).toBe(true);
 expect(riderAvailabilityRequestSchema.safeParse({availability:"busy"}).success).toBe(false);
 const routes=readFileSync("src/services/contracts/endpoints.ts","utf8");
 expect(routes).toContain('method:"PUT",path:"/admin/riders/{riderProfileId}/availability",replayTransport:"headerOnly"');
});
