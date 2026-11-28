import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {recruitmentTransitions,recruitmentInterviewApprovalReady,recruitmentApplicationSchema,recruitmentHiringSchema,vacancyInputSchema} from "../packages/contracts/src/recruitment";
test("public applications require consent and cannot supply privileged fields",()=>{
 const body={name:"Test Applicant",email:"candidate@example.test",phone:"0241234567",locality:"Accra",experience:"Relevant retail experience",consent:true};
 expect(recruitmentApplicationSchema.safeParse(body).success).toBe(true);
 expect(recruitmentApplicationSchema.safeParse({...body,role:"admin"}).success).toBe(false);
 expect(recruitmentApplicationSchema.safeParse({...body,consent:false}).success).toBe(false);
 expect(recruitmentHiringSchema.safeParse({version:1,role:"admin"}).success).toBe(false);
});
test("approved or converted applicants cannot be advanced by generic review",()=>{
 expect(recruitmentTransitions.submitted).not.toContain("approved");
 expect(recruitmentTransitions.approved).toEqual([]);
 expect(recruitmentTransitions.converted).toEqual([]);
 expect(vacancyInputSchema.shape.role.safeParse("admin").success).toBe(false);
});

test("careers and recruitment have discoverable navigation from the storefront and rider directory",()=>{
 const storefront=readFileSync("src/components/layout/storefront-shell.tsx","utf8");
 const riders=readFileSync("src/features/staff/configuration/verified-riders.tsx","utf8");
 expect(storefront.match(/href="\/careers"/g)?.length).toBeGreaterThanOrEqual(2);
 expect(riders).toContain('href="/admin/recruitment"');
 expect(riders).toContain("Recruit riders");
});
test("review forms offer real date and employment controls and no free-text role selection",()=>{
 const view=readFileSync("src/app/admin/recruitment/page.tsx","utf8");
 expect(view).toContain('type="datetime-local"');
 expect(view).toContain('value="in_house"');
 expect(view).toContain('value="contracted"');
 expect(view).toContain('hireForm.checked');
 expect(view).toContain("await askConfirmation(");
 expect(view).not.toContain("requestText(");
});
test("public vacancy filtering and intake remain independent of account registration",()=>{
 const view=readFileSync("src/app/(storefront)/careers/page.tsx","utf8");
 expect(view).toContain('aria-label="Search vacancies"');
 expect(view).toContain('aria-label="Employment type"');
 expect(view).toContain("pending.current");
 expect(view).toContain('"careers.apply"');
 expect(view).not.toContain('"admin.recruitment.hire"');
 expect(view).toContain("This is not an offer of employment or a staff account.");
});

test("interview scheduling does not authorize early approval",()=>{
 const now=new Date("2026-12-05T10:00:00Z");
 expect(recruitmentInterviewApprovalReady("2026-12-05T10:01:00Z",now)).toBe(false);
 expect(recruitmentInterviewApprovalReady(null,now)).toBe(false);
 expect(recruitmentInterviewApprovalReady("invalid",now)).toBe(false);
 expect(recruitmentInterviewApprovalReady("2026-12-05T09:00:00Z",now)).toBe(true);
 expect(recruitmentInterviewApprovalReady("2026-12-05T10:00:00Z",now)).toBe(true);
 expect(recruitmentTransitions.interview).toContain("interview");
 expect(recruitmentTransitions.shortlisted).not.toContain("approved");
 const service=readFileSync("apps/api/src/staff-management/recruitment.service.ts","utf8");
 expect(service).toContain('body.status==="approved"&&!recruitmentInterviewApprovalReady(row.interviewAt,now)');
 expect(service).toContain("previousInterviewAt");
 expect(service).toContain('body.status==="approved"&&body.interviewCompleted!==true');
 expect(readFileSync("src/app/admin/recruitment/page.tsx","utf8")).toContain("reviewForm.completed");
});

test("applicant history is scoped to the selected vacancy and returns only explicit safe fields",()=>{
 const service=readFileSync("apps/api/src/staff-management/recruitment.service.ts","utf8");
 const controller=readFileSync("apps/api/src/staff-management/recruitment.controller.ts","utf8");
 const view=readFileSync("src/app/admin/recruitment/page.tsx","utf8");
 expect(service).toContain("entityId:{in:applications.map(row=>row.id)}");
 expect(service).toContain("take:2001");
 expect(service).toContain("historyCapped:events.length>2000");
 expect(service).toContain('previousInterviewAt:timestamp("previousInterviewAt")');
 expect(controller).toContain('res.setHeader("Cache-Control","no-store")');
 expect(view).toContain("Review history");
 expect(view).toContain("event.applicationId===r.id");
 expect(view).toContain("setHistory([])");
});

test("conversion requires explicit server-validated identity attestation",()=>{
 expect(recruitmentHiringSchema.safeParse({version:1}).success).toBe(false);
 expect(recruitmentHiringSchema.safeParse({version:1,identityVerified:false}).success).toBe(false);
 expect(recruitmentHiringSchema.safeParse({version:1,identityVerified:true}).success).toBe(true);
});
