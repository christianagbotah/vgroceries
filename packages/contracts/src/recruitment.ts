import {z} from "zod";
export const recruitmentRoleSchema=z.enum(["rider","cashier","inventory_manager"]);
export const vacancyInputSchema=z.strictObject({
 title:z.string().trim().min(3).max(120),role:recruitmentRoleSchema,
 locationId:z.string().min(1).max(128),description:z.string().trim().min(20).max(6000),
 requirements:z.string().trim().min(10).max(4000),
 employmentType:z.enum(["full_time","part_time","contract"]),
 closingAt:z.iso.datetime(),status:z.enum(["draft","open","closed"]),
});
export const vacancyUpdateSchema=vacancyInputSchema.extend({version:z.number().int().positive()});
export const recruitmentApplicationSchema=z.strictObject({
 name:z.string().trim().min(2).max(120),email:z.email().max(254),
 phone:z.string().trim().min(9).max(20),locality:z.string().trim().min(2).max(160),
 experience:z.string().trim().min(10).max(3000),consent:z.literal(true),
});
export const recruitmentReviewSchema=z.strictObject({
 version:z.number().int().positive(),status:z.enum(["shortlisted","interview","approved","rejected"]),
 note:z.string().trim().min(3).max(1000),interviewAt:z.iso.datetime().nullable(),
 interviewCompleted:z.literal(true).optional(),
});
export type VacancyInput=z.infer<typeof vacancyInputSchema>;
export type RecruitmentApplication=z.infer<typeof recruitmentApplicationSchema>;
export type RecruitmentReview=z.infer<typeof recruitmentReviewSchema>;
export const recruitmentTransitions:Record<string,readonly string[]>={
 submitted:["shortlisted","rejected"],shortlisted:["interview","rejected"],
 interview:["interview","approved","rejected"],approved:[],rejected:[],converted:[],
};
export const recruitmentHiringSchema=z.strictObject({
 version:z.number().int().positive(),identityVerified:z.literal(true),riderKind:z.enum(["in_house","contracted"]).optional(),
 vehicle:z.enum(["motorcycle","bicycle","car"]).optional(),
});
export type RecruitmentHiring=z.infer<typeof recruitmentHiringSchema>;

/** Scheduling an interview is not evidence that it has taken place. */
export function recruitmentInterviewApprovalReady(interviewAt:Date|string|null, now:Date):boolean {
 if(interviewAt===null)return false;
 const scheduled=new Date(interviewAt).getTime(), current=now.getTime();
 return Number.isFinite(scheduled)&&Number.isFinite(current)&&scheduled<=current;
}

export const directStaffHireSchema=z.strictObject({
 name:z.string().trim().min(2).max(120),email:z.email().max(254),
 phone:z.string().trim().min(9).max(20),role:recruitmentRoleSchema,
 locationId:z.string().min(1).max(128),identityVerified:z.literal(true),
 reviewNote:z.string().trim().min(10).max(1000),
 riderKind:z.enum(["in_house","contracted"]).optional(),
 vehicle:z.enum(["motorcycle","bicycle","car"]).optional(),
}).superRefine((value,ctx)=>{
 if(value.role==="rider"&&(!value.riderKind||!value.vehicle))
  ctx.addIssue({code:"custom",message:"Choose rider category and vehicle",path:["vehicle"]});
 if(value.role!=="rider"&&(value.riderKind!==undefined||value.vehicle!==undefined))
  ctx.addIssue({code:"custom",message:"Rider details are only valid for a rider",path:["vehicle"]});
});
export type DirectStaffHireInput=z.infer<typeof directStaffHireSchema>;

export const recruitmentInvitationActionSchema=z.strictObject({
 action:z.enum(["reissue","revoke"]),revision:z.iso.datetime(),
});
export type RecruitmentInvitationAction=z.infer<typeof recruitmentInvitationActionSchema>;
