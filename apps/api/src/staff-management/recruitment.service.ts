import {Inject,Injectable} from "@nestjs/common";
import {Database} from "../database/database";
import {ApiProblem} from "../http/errors";
import {API_CONFIG,type ApiConfig} from "../config";
import {hashPassword,randomToken,tokenHash} from "../identity/crypto";
import {normalizeGhanaPhone,recruitmentTransitions,recruitmentInterviewApprovalReady,type VacancyInput,type RecruitmentApplication,type RecruitmentReview,type RecruitmentHiring,type DirectStaffHireInput,type RecruitmentInvitationAction} from "@variety/contracts";
const conflict=(message:string)=>new ApiProblem(409,"RECRUITMENT_CONFLICT",message);
const missing=()=>new ApiProblem(404,"NOT_FOUND","Vacancy or application not found.");
const publicSelect={id:true,title:true,role:true,locationName:true,description:true,requirements:true,employmentType:true,closingAt:true} as const;

@Injectable()
export class RecruitmentService {
 constructor(private readonly db:Database,@Inject(API_CONFIG) private readonly config:ApiConfig){}
 async publicVacancies(){
  if(!this.config.recruitmentPublicIntakeEnabled)return [];
  const locations=await this.db.location.findMany({where:{active:true},select:{id:true}});
  return this.db.recruitmentVacancy.findMany({where:{status:"open",closingAt:{gt:new Date()},locationId:{in:locations.map(location=>location.id)}},select:publicSelect,orderBy:[{closingAt:"asc"},{id:"asc"}],take:100});
 }
 async throttle(ip:string,email:string){
  const buckets=[{key:tokenHash("recruitment:ip:"+ip),limit:15},{key:tokenHash("recruitment:email:"+email),limit:5},{key:tokenHash("recruitment:global"),limit:500}].sort((a,b)=>a.key.localeCompare(b.key));
  const counts=await this.db.$transaction(async tx=>{
   const results:number[]=[];
   for(const b of buckets){
    const rows=await tx.$queryRaw<{attempts:number}[]>`
     INSERT INTO "LoginThrottle"(key,"windowStart",attempts) VALUES(${b.key},now(),1)
     ON CONFLICT(key) DO UPDATE SET
      attempts=CASE WHEN "LoginThrottle"."windowStart"<=now()-interval '1 hour' THEN 1 ELSE "LoginThrottle".attempts+1 END,
      "windowStart"=CASE WHEN "LoginThrottle"."windowStart"<=now()-interval '1 hour' THEN now() ELSE "LoginThrottle"."windowStart" END
     RETURNING attempts
    `;
    results.push(rows[0].attempts);
   }return results;
  });
  if(counts.some((n,i)=>n>buckets[i].limit))throw new ApiProblem(429,"RATE_LIMITED","Too many application attempts. Try again later.");
 }
 async apply(vacancyId:string,body:RecruitmentApplication,ip:string){
  if(!this.config.recruitmentPublicIntakeEnabled)throw new ApiProblem(503,"FEATURE_DISABLED","Applications are not open at this time.");
  const email=body.email.toLowerCase();
  await this.throttle(ip,email);
  const phone=normalizeGhanaPhone(body.phone);
  if(!phone)throw new ApiProblem(400,"VALIDATION_FAILED","Enter a valid Ghana mobile number.");
  return this.db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM "RecruitmentVacancy" WHERE id=${vacancyId} FOR UPDATE`;
   const v=await tx.recruitmentVacancy.findUnique({where:{id:vacancyId}});
   if(!v||v.status!=="open"||v.closingAt<=new Date()||!await tx.location.findFirst({where:{id:v.locationId,active:true},select:{id:true}}))throw missing();
   // Duplicate contact for a vacancy is deliberately not disclosed to public applicants.
   await tx.recruitmentApplication.createMany({data:[{vacancyId,name:body.name,email,phone,locality:body.locality,experience:body.experience,consentAt:new Date()}],skipDuplicates:true});
   return {received:true};
  });
 }
 async list(){
  const [vacancies,locations]=await Promise.all([
   this.db.recruitmentVacancy.findMany({orderBy:[{createdAt:"desc"},{id:"asc"}],take:100,include:{_count:{select:{applications:true}}}}),
   this.db.location.findMany({where:{active:true},select:{id:true,name:true},orderBy:{name:"asc"},take:100}),
  ]);
  return {vacancies,locations};
 }
 async save(id:string|null,body:VacancyInput,version:number|null,actorId:string,requestId:string){
  return this.db.$transaction(async tx=>{
   const branch=await tx.location.findFirst({where:{id:body.locationId,active:true},select:{id:true,name:true}});
   if(!branch)throw new ApiProblem(400,"INVALID_LOCATION","Select an active branch.");
   if(body.status==="open"&&!this.config.recruitmentPublicIntakeEnabled)throw new ApiProblem(503,"FEATURE_DISABLED","Public recruitment must be authorized before publishing vacancies.");
   if(body.status==="open"&&new Date(body.closingAt)<=new Date())throw new ApiProblem(400,"VALIDATION_FAILED","Closing date must be in the future.");
   const fields={...body,locationName:branch.name,closingAt:new Date(body.closingAt)};
   let vacancy;
   if(id){
    await tx.$queryRaw`SELECT id FROM "RecruitmentVacancy" WHERE id=${id} FOR UPDATE`;
    const prior=await tx.recruitmentVacancy.findUnique({where:{id}});
    if(!prior)throw missing();
    if(prior.version!==version)throw conflict("Vacancy changed. Refresh before editing.");
    if(await tx.recruitmentApplication.count({where:{vacancyId:id}}) && (prior.role!==body.role||prior.locationId!==body.locationId))throw conflict("Create a new vacancy to change the role or branch after applications arrive.");
    vacancy=await tx.recruitmentVacancy.update({where:{id},data:{...fields,version:{increment:1}}});
   }else vacancy=await tx.recruitmentVacancy.create({data:fields});
   await tx.auditEvent.create({data:{actorId,requestId,entityId:vacancy.id,action:"recruitment.vacancy_saved",details:{status:vacancy.status,role:vacancy.role,locationId:vacancy.locationId}}});
   return vacancy;
  });
 }
 async applications(vacancyId:string){
  if(!await this.db.recruitmentVacancy.findUnique({where:{id:vacancyId},select:{id:true}}))throw missing();
  const rows=await this.db.recruitmentApplication.findMany({where:{vacancyId},orderBy:[{createdAt:"desc"},{id:"asc"}],take:501});
  const applications=rows.slice(0,500);
  // Audit history is bounded and uses only IDs of candidates in this
  // vacancy. Do not expose arbitrary audit payloads, actor contact details,
  // activation codes or operational logs to the recruitment view.
  const events=applications.length?await this.db.auditEvent.findMany({
   where:{entityId:{in:applications.map(row=>row.id)},action:{in:[
    "recruitment.shortlisted","recruitment.interview","recruitment.approved","recruitment.rejected","recruitment.converted"
   ]}},select:{id:true,entityId:true,action:true,createdAt:true,details:true},
   orderBy:[{createdAt:"desc"},{id:"desc"}],take:2001,
  }):[];
  const history=events.slice(0,2000).map(event=>{
   const detail=event.details;
   const fields:Record<string,unknown>=detail&&typeof detail==="object"&&!Array.isArray(detail)?detail:{};
   const timestamp=(key:string)=>typeof fields[key]==="string"&&Number.isFinite(Date.parse(fields[key] as string))?fields[key] as string:null;
   return {id:event.id,applicationId:event.entityId,status:event.action.slice("recruitment.".length),createdAt:event.createdAt,
    previousInterviewAt:timestamp("previousInterviewAt"),interviewAt:timestamp("interviewAt")};
  });
  return {applications,capped:rows.length>500,history,historyCapped:events.length>2000};
 }
 async review(id:string,body:RecruitmentReview,actorId:string,requestId:string){
  return this.db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM "RecruitmentApplication" WHERE id=${id} FOR UPDATE`;
   const row=await tx.recruitmentApplication.findUnique({where:{id}});
   if(!row)throw missing();
   if(row.version!==body.version||!recruitmentTransitions[row.status]?.includes(body.status))throw conflict("Application changed or this review transition is not allowed.");
   const now=new Date();
   if(body.status==="interview"&&(!body.interviewAt||new Date(body.interviewAt)<=now))throw new ApiProblem(400,"VALIDATION_FAILED","Schedule a future interview.");
   if(body.status==="approved"&&!recruitmentInterviewApprovalReady(row.interviewAt,now))throw conflict("The scheduled interview has not taken place yet. Complete the interview before approving.");
   if(body.status==="approved"&&body.interviewCompleted!==true)throw new ApiProblem(400,"VALIDATION_FAILED","Confirm that the interview actually took place before approving.");
   if(body.status!=="approved"&&body.interviewCompleted!==undefined)throw new ApiProblem(400,"VALIDATION_FAILED","Interview completion is only valid for approval.");
   const updated=await tx.recruitmentApplication.update({where:{id},data:{status:body.status,reviewNote:body.note,interviewAt:body.status==="interview"?new Date(body.interviewAt!):row.interviewAt,version:{increment:1}}});
   await tx.auditEvent.create({data:{actorId,requestId,entityId:id,action:"recruitment."+body.status,details:{from:row.status,to:body.status,previousInterviewAt:row.interviewAt?.toISOString()??null,interviewAt:updated.interviewAt?.toISOString()??null,interviewCompleted:body.status==="approved"&&body.interviewCompleted===true}}});
   return updated;
  });
 }

 async invitations(){
  if(!this.config.staffManagementEnabled)throw new ApiProblem(503,"FEATURE_DISABLED","Secure staff activation is not enabled.");
  const rows=await this.db.$queryRaw<Array<{userId:string;name:string;role:string;locationId:string;expiresAt:Date;revision:Date;revokedAt:Date|null}>>`
   SELECT u.id AS "userId",u.name,u.role::text AS role,COALESCE(d."locationId",v."locationId") AS "locationId",
    i."expiresAt",GREATEST(i."createdAt",i."revokedAt") AS revision,i."revokedAt"
   FROM "StaffInvitation" i JOIN "User" u ON u.id=i."userId"
   LEFT JOIN "DirectStaffHire" d ON d."userId"=u.id
   LEFT JOIN "RecruitmentApplication" a ON a."hiredUserId"=u.id
   LEFT JOIN "RecruitmentVacancy" v ON v.id=a."vacancyId"
   WHERE NOT u.active AND i."acceptedAt" IS NULL AND
    ((d."userId" IS NOT NULL AND a.id IS NULL AND d.role=u.role) OR
     (d."userId" IS NULL AND a.status='converted' AND v.role=u.role))
   ORDER BY i."createdAt" DESC,u.id ASC LIMIT 101
  `;
  const now=Date.now();
  return {invitations:rows.slice(0,100).map(({revokedAt,...row})=>({...row,status:revokedAt?"revoked":row.expiresAt.getTime()<=now?"expired":"pending"})),capped:rows.length>100};
 }
 async invitationAction(userId:string,body:RecruitmentInvitationAction,actorId:string,requestId:string){
  if(!this.config.staffManagementEnabled)throw new ApiProblem(503,"FEATURE_DISABLED","Secure staff activation is not enabled.");
  const code=body.action==="reissue"?randomToken():null;
  return this.db.$transaction(async tx=>{
   // Same lock order as activation: invitation before identity.
   await tx.$queryRaw`SELECT id FROM "StaffInvitation" WHERE "userId"=${userId} FOR UPDATE`;
   const invitation=await tx.staffInvitation.findUnique({where:{userId}});
   if(!invitation||invitation.acceptedAt)throw conflict("No unaccepted recruitment invitation is available.");
   const revision=Math.max(invitation.createdAt.getTime(),invitation.revokedAt?.getTime()??0);
   if(new Date(body.revision).getTime()!==revision)throw conflict("Invitation changed. Refresh before continuing.");
   await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
   const user=await tx.user.findUnique({where:{id:userId},select:{role:true,active:true}});
   const direct=await tx.directStaffHire.findUnique({where:{userId}});
   const candidate=await tx.recruitmentApplication.findUnique({where:{hiredUserId:userId},include:{vacancy:true}});
   const provenance=direct??(candidate?.status==="converted"?candidate.vacancy:null);
   if(!user||user.active||!provenance||(direct&&candidate)||user.role!==provenance.role||
    !["cashier","inventory_manager","rider"].includes(user.role))throw conflict("Account is not eligible for recruitment invitation management.");
   const now=new Date(Math.max(Date.now(),revision+1));
   if(body.action==="revoke"){
    if(invitation.revokedAt)throw conflict("Invitation is already revoked.");
    await tx.staffInvitation.update({where:{userId},data:{revokedAt:now}});
    await tx.auditEvent.create({data:{actorId,requestId,entityId:userId,action:"recruitment.invitation_revoked",details:{role:user.role,locationId:provenance.locationId}}});
    return {action:"revoke",userId,status:"revoked",revision:now.toISOString()};
   }
   const grants=await tx.userLocation.findMany({where:{userId},select:{locationId:true,location:{select:{active:true}}}});
   if(grants.length!==1||grants[0].locationId!==provenance.locationId||!grants[0].location.active)throw conflict("Original approved branch is unavailable or changed.");
   if(user.role==="rider"&&(provenance.locationId!==this.config.commerce?.locationId||!await tx.riderProfile.findUnique({where:{userId},select:{userId:true}})))throw conflict("Rider profile or approved commerce branch is unavailable.");
   const expiresAt=new Date(now.getTime()+48*3600_000);
   await tx.staffInvitation.update({where:{userId},data:{tokenHash:tokenHash(code!),createdAt:now,createdByUserId:actorId,expiresAt,revokedAt:null}});
   await tx.auditEvent.create({data:{actorId,requestId,entityId:userId,action:"recruitment.invitation_reissued",details:{role:user.role,locationId:provenance.locationId,expiresAt:expiresAt.toISOString()}}});
   return {action:"reissue",userId,status:"pending",revision:now.toISOString(),code,expiresAt:expiresAt.toISOString()};
  });
 }
 async directHire(body:DirectStaffHireInput,actorId:string,requestId:string){
  if(!this.config.staffManagementEnabled)throw new ApiProblem(503,"FEATURE_DISABLED","Secure staff activation is not enabled.");
  const email=body.email.trim().toLowerCase(),phone=normalizeGhanaPhone(body.phone);
  if(!phone)throw new ApiProblem(400,"VALIDATION_FAILED","Enter a valid Ghana mobile number.");
  if(body.role==="rider"&&body.locationId!==this.config.commerce?.locationId)throw conflict("Rider onboarding currently supports the active commerce branch only.");
  const code=randomToken(),passwordHash=await hashPassword(randomToken());
  try{return await this.db.$transaction(async tx=>{
   // Serialize direct registrations of the same normalized mobile number.
   await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(hashtextextended(${"staff-hire-phone:"+phone},0))`;
   if(!await tx.location.findFirst({where:{id:body.locationId,active:true},select:{id:true}}))throw conflict("Select an active branch.");
   if(await tx.user.findFirst({where:{OR:[{email},{phone}]},select:{id:true}}))throw conflict("An account already exists for this email or mobile number. Resolve the identity separately.");
   const expiresAt=new Date(Date.now()+48*3600_000);
   const user=await tx.user.create({data:{
    name:body.name,email,phone,role:body.role,active:false,passwordHash,
    locations:{create:{locationId:body.locationId}},
    staffInvitation:{create:{tokenHash:tokenHash(code),expiresAt,createdByUserId:actorId}},
    directStaffHire:{create:{role:body.role,locationId:body.locationId,approvedByUserId:actorId,reviewNote:body.reviewNote}},
   },select:{id:true}});
   if(body.role==="rider")await tx.riderProfile.create({data:{userId:user.id,phone,kind:body.riderKind!,vehicle:body.vehicle!,availabilityState:"offline",lastAvailabilityChangedAt:new Date()}});
   await tx.auditEvent.create({data:{actorId,requestId,entityId:user.id,action:"recruitment.direct_hire",details:{role:body.role,locationId:body.locationId,identityVerified:true}}});
   return {userId:user.id,role:body.role,active:false,code,expiresAt:expiresAt.toISOString()};
  });}catch(e){if((e as {code?:string})?.code==="P2002")throw conflict("An account already exists. Refresh before proceeding.");throw e;}
 }
 async hire(id:string,body:RecruitmentHiring,actorId:string,requestId:string){
  if(!this.config.staffManagementEnabled)throw new ApiProblem(503,"FEATURE_DISABLED","Secure staff activation is not enabled.");
  const code=randomToken(),passwordHash=await hashPassword(randomToken());
  try{return await this.db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM "RecruitmentApplication" WHERE id=${id} FOR UPDATE`;
   const row=await tx.recruitmentApplication.findUnique({where:{id},include:{vacancy:true}});
   if(!row)throw missing();
   if(row.status!=="approved"||row.version!==body.version||row.hiredUserId)throw conflict("Only an approved, unconverted application may be hired.");
   const v=row.vacancy;
   // Do not activate branch-specific riders until dispatch branch routing is ready.
   if(v.role==="rider"&&v.locationId!==this.config.commerce?.locationId)throw conflict("Rider onboarding currently supports the active commerce branch only.");
   if(v.role==="rider"&&(!body.riderKind||!body.vehicle))throw new ApiProblem(400,"VALIDATION_FAILED","Select rider category and vehicle.");
   if(!["cashier","rider","inventory_manager"].includes(v.role))throw conflict("Role cannot be provisioned through recruitment.");
   if(!await tx.location.findFirst({where:{id:v.locationId,active:true}}))throw conflict("The vacancy branch is no longer active.");
   // Never overwrite an existing customer or employee identity.
   await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(hashtextextended(${"staff-hire-phone:"+row.phone},0))`;
   if(await tx.user.findFirst({where:{OR:[{email:row.email},{phone:row.phone}]},select:{id:true}}))throw conflict("An account already exists for this email or mobile number. Resolve the identity separately.");
   if(v.role!=="rider"&&(body.riderKind!==undefined||body.vehicle!==undefined))throw new ApiProblem(400,"VALIDATION_FAILED","Rider details are only valid for a rider.");
   const expiresAt=new Date(Date.now()+48*3600_000);
   const user=await tx.user.create({data:{
    name:row.name,email:row.email,phone:row.phone,role:v.role,active:false,passwordHash,
    locations:{create:{locationId:v.locationId}},
    staffInvitation:{create:{tokenHash:tokenHash(code),expiresAt,createdByUserId:actorId}},
   },select:{id:true}});
   if(v.role==="rider")await tx.riderProfile.create({data:{userId:user.id,phone:row.phone,kind:body.riderKind!,vehicle:body.vehicle!,availabilityState:"offline",lastAvailabilityChangedAt:new Date()}});
   await tx.recruitmentApplication.update({where:{id},data:{status:"converted",hiredUserId:user.id,version:{increment:1}}});
   await tx.auditEvent.create({data:{actorId,requestId,entityId:id,action:"recruitment.converted",details:{userId:user.id,role:v.role,locationId:v.locationId,identityVerified:body.identityVerified}}});
   return {userId:user.id,role:v.role,active:false,code,expiresAt:expiresAt.toISOString()};
  });}catch(e){if((e as {code?:string})?.code==="P2002")throw conflict("An account or conversion already exists. Refresh before proceeding.");throw e;}
 }
}
