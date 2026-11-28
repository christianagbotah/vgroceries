import {expect,test} from "bun:test";
import {recruitmentTransitions,recruitmentApplicationSchema,recruitmentHiringSchema,vacancyInputSchema} from "../packages/contracts/src/recruitment";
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
