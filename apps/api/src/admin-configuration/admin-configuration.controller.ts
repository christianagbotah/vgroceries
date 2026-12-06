import { Prisma } from "@prisma/client";
import { brandPaletteUpdateSchema, branchMarketDraftCreateSchema, branchMarketDraftUpdateSchema, deriveBranchDraft, branchMerchantDraftSchema, branchMerchantAllowed, branchMerchantVaultIdentity } from "@variety/contracts";
import { Body, Controller, Get, Header, HttpCode, Inject, Module, Param, Post, Req, UseGuards, UseInterceptors, UploadedFile } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import { brandingView, MAX_LOGO_UPLOAD_BYTES, normalizeBusinessLogo, saveBusinessLogo, saveBusinessPalette } from "./business-branding";
import { ApiExcludeController } from "@nestjs/swagger";
import { Database } from "../database/database";
import { AccessGuard } from "../identity/access.guard";
import type { AuthRequest } from "../identity/identity.service";
import { ApiProblem } from "../http/errors";
import { API_CONFIG, type ApiConfig } from "../config";
import { businessProfileSchema, deliveryPartnerSchema, deliveryPartnerUpdateSchema, integrationIdSchema, parseCredentialDraft } from "./admin-configuration.schemas";
import { PublicBusinessController } from "./public-business.controller";
import { encryptCredentialDraft } from "./integration-vault";

const ok = <T>(data:T) => ({ok:true,data});
function requireAdmin(req:AuthRequest) {
  if(req.actor.role !== "admin") throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");
}
function invalid(): never { throw new ApiProblem(400,"VALIDATION_FAILED","Configuration fields are invalid."); }
function conflict(): never { throw new ApiProblem(409,"CONFLICT","Configuration changed. Reload before saving."); }

@ApiExcludeController()
@Controller("admin")
@UseGuards(AccessGuard)
export class AdminConfigurationController {
  constructor(private readonly db:Database,@Inject(API_CONFIG) private readonly config:ApiConfig) {}
  @Get("settings/business")
  async business(@Req() req:AuthRequest) {
    requireAdmin(req);
    return ok({...await this.db.businessProfile.findUniqueOrThrow({where:{id:"main"}}),currency:"GHS"});
  }
  @Post("settings/business/update") @HttpCode(200)
  async updateBusiness(@Req() req:AuthRequest,@Body() body:unknown) {
    requireAdmin(req);
    const parsed=businessProfileSchema.safeParse(body); if(!parsed.success) return invalid();
    const {version,...fields}=parsed.data;
    return ok(await this.db.$transaction(async tx=>{
      const changed=await tx.businessProfile.updateMany({where:{id:"main",version},data:{...fields,version:{increment:1}}});
      if(changed.count!==1) return conflict();
      await tx.auditEvent.create({data:{actorId:req.actor.id,requestId:req.requestId,action:"business_profile.updated",entityId:"main",details:{version:version+1,fields:Object.keys(fields)}}});
      return {...await tx.businessProfile.findUniqueOrThrow({where:{id:"main"}}),currency:"GHS"};
    }));
  }
  @Get("settings/branding") @Header("Cache-Control","no-store")
  async branding(@Req() req:AuthRequest) {
    requireAdmin(req);
    return ok(brandingView(await this.db.businessBranding.findUnique({where:{id:"main"}})));
  }
  @Post("settings/branding/logo") @HttpCode(200)
  @UseInterceptors(FileInterceptor("file",{limits:{fileSize:MAX_LOGO_UPLOAD_BYTES,files:1,fields:1,parts:2}}))
  async uploadLogo(@Req() req:AuthRequest,@UploadedFile() file:Express.Multer.File|undefined,@Body() body:unknown){
    requireAdmin(req);
    const parsed=z.strictObject({version:z.string().regex(/^(0|[1-9][0-9]{0,9})$/).transform(Number).pipe(z.number().int().min(0).max(2147483646))}).safeParse(body);
    if(!parsed.success||!file)return invalid();
    const logo=await normalizeBusinessLogo(file.buffer);
    return ok(await saveBusinessLogo(this.db,parsed.data.version,logo,req.actor.id,req.requestId));
  }
  @Post("settings/branding/logo/remove") @HttpCode(200)
  async removeLogo(@Req() req:AuthRequest,@Body() body:unknown){
    requireAdmin(req);
    const parsed=z.strictObject({version:z.number().int().min(0).max(2147483646)}).safeParse(body);
    if(!parsed.success)return invalid();
    return ok(await saveBusinessLogo(this.db,parsed.data.version,null,req.actor.id,req.requestId));
  }
  @Post("settings/branding/palette") @HttpCode(200) @Header("Cache-Control","no-store")
  async updatePalette(@Req() req:AuthRequest,@Body() body:unknown){
    requireAdmin(req);
    const parsed=brandPaletteUpdateSchema.safeParse(body);
    if(!parsed.success)return invalid();
    return ok(await saveBusinessPalette(this.db,parsed.data.version,parsed.data.palette,req.actor.id,req.requestId));
  }
  // Draft-only administrative onboarding. No stock location, merchant or storefront is activated.
  @Get("settings/branch-markets")
  async branchMarkets(@Req() req:AuthRequest) {
    requireAdmin(req);
    const rows=await this.db.branchMarketDraft.findMany({orderBy:[{kind:"desc"},{name:"asc"},{id:"asc"}]});
    return ok(rows.map(row=>({...row,mode:"planning_only",activationSupported:false})));
  }
  @Post("settings/branch-markets")
  async createBranchMarket(@Req() req:AuthRequest,@Body() body:unknown) {
    requireAdmin(req);
    const parsed=branchMarketDraftCreateSchema.safeParse(body); if(!parsed.success) return invalid();
    const fields=deriveBranchDraft(parsed.data);
    try {
      return ok(await this.db.$transaction(async tx=>{
        const row=await tx.branchMarketDraft.create({data:fields});
        await tx.auditEvent.create({data:{actorId:req.actor.id,requestId:req.requestId,action:"branch_market_draft.created",entityId:row.id,details:{country:row.country,currency:row.currency,kind:row.kind,version:row.version}}});
        return {...row,mode:"planning_only",activationSupported:false};
      }));
    } catch(error) {
      if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==="P2002") throw new ApiProblem(409,"CONFLICT","Branch code or head office draft already exists. Reload your list.");
      throw error;
    }
  }
  @Post("settings/branch-markets/:id/update") @HttpCode(200)
  async updateBranchMarket(@Req() req:AuthRequest,@Param("id") id:string,@Body() body:unknown) {
    requireAdmin(req);
    const parsed=branchMarketDraftUpdateSchema.safeParse(body); if(!parsed.success) return invalid();
    const {version,...input}=parsed.data;
    const fields=deriveBranchDraft(input);
    try {
      return ok(await this.db.$transaction(async tx=>{
        const changed=await tx.branchMarketDraft.updateMany({where:{id,version},data:{...fields,version:{increment:1}}});
        if(changed.count!==1) return conflict();
        const row=await tx.branchMarketDraft.findUniqueOrThrow({where:{id}});
        await tx.auditEvent.create({data:{actorId:req.actor.id,requestId:req.requestId,action:"branch_market_draft.updated",entityId:id,details:{country:row.country,currency:row.currency,kind:row.kind,version:row.version}}});
        return {...row,mode:"planning_only",activationSupported:false};
      }));
    } catch(error) {
      if(error instanceof Prisma.PrismaClientKnownRequestError && error.code==="P2002") throw new ApiProblem(409,"CONFLICT","Branch code or head office draft already exists. Reload your list.");
      throw error;
    }
  }
  @Get("settings/branch-markets/:id/merchants") @Header("Cache-Control","no-store")
  async branchMerchants(@Req() req:AuthRequest,@Param("id") id:string) {
    requireAdmin(req);
    const branch=await this.db.branchMarketDraft.findUnique({where:{id},include:{merchants:{select:{provider:true,version:true,branchVersion:true,country:true,currency:true,updatedAt:true}}}});
    if(!branch) throw new ApiProblem(404,"NOT_FOUND","Branch market draft not found.");
    const providers=[branch.primaryProvider,branch.fallbackProvider].filter((p):p is string=>Boolean(p));
    return ok({branchId:branch.id,branchVersion:branch.version,vaultReady:/^[0-9a-f]{64}$/i.test(process.env.ADMIN_INTEGRATION_VAULT_KEY??""),providers:providers.map(provider=>{
      const draft=branch.merchants.find(row=>row.provider===provider)??null;
      const metadata=draft?{version:draft.version,branchVersion:draft.branchVersion,country:draft.country,currency:draft.currency,updatedAt:draft.updatedAt}:null;
      return {provider,credentialsSupported:branchMerchantAllowed(branch,provider),draft:metadata,current:Boolean(draft&&draft.branchVersion===branch.version&&draft.country===branch.country&&draft.currency===branch.currency),activationSupported:false};
    })});
  }
  @Post("settings/branch-markets/:id/merchants/draft") @HttpCode(200) @Header("Cache-Control","no-store")
  async saveBranchMerchant(@Req() req:AuthRequest,@Param("id") id:string,@Body() body:unknown) {
    requireAdmin(req);
    const parsed=branchMerchantDraftSchema.safeParse(body); if(!parsed.success) return invalid();
    const {provider,branchVersion,version,credentials}=parsed.data;
    const key=process.env.ADMIN_INTEGRATION_VAULT_KEY??"";
    if(!/^[0-9a-f]{64}$/i.test(key)) throw new ApiProblem(503,"UNAVAILABLE","Credential vault is not provisioned.");
    return ok(await this.db.$transaction(async tx=>{
      // Same row lock serializes branch edits and credential writes, including first write.
      await tx.$queryRaw`SELECT id FROM "BranchMarketDraft" WHERE id=${id} FOR UPDATE`;
      const branch=await tx.branchMarketDraft.findUnique({where:{id}});
      if(!branch) throw new ApiProblem(404,"NOT_FOUND","Branch market draft not found.");
      if(branch.version!==branchVersion) return conflict();
      if(!branchMerchantAllowed(branch,provider)) return invalid();
      const identity={branchId:id,provider};
      const prior=await tx.branchMerchantDraft.findUnique({where:{branchId_provider:identity},select:{version:true}});
      if((prior?.version??0)!==version) return conflict();
      const next=version+1;
      const fields={branchVersion,country:branch.country,currency:branch.currency,version:next,ciphertext:encryptCredentialDraft(branchMerchantVaultIdentity(branch,provider),next,credentials,key)};
      const stored=await tx.branchMerchantDraft.upsert({where:{branchId_provider:identity},create:{...identity,...fields},update:fields,select:{provider:true,version:true,branchVersion:true,country:true,currency:true,updatedAt:true}});
      await tx.auditEvent.create({data:{actorId:req.actor.id,requestId:req.requestId,action:"branch_merchant_draft.saved",entityId:id,details:{provider,country:branch.country,currency:branch.currency,branchVersion,version:next}}});
      return {...stored,activationSupported:false};
    }));
  }
  @Get("delivery-providers")
  async partners(@Req() req:AuthRequest) {
    requireAdmin(req);
    return ok((await this.db.deliveryPartner.findMany({orderBy:[{name:"asc"},{id:"asc"}]})).map(p=>({...p,integrationMode:"manual",apiConnected:false})));
  }
  @Post("delivery-providers")
  async createPartner(@Req() req:AuthRequest,@Body() body:unknown) {
    requireAdmin(req);
    const parsed=deliveryPartnerSchema.safeParse(body); if(!parsed.success) return invalid();
    return ok(await this.db.$transaction(async tx=>{
      const p=await tx.deliveryPartner.create({data:parsed.data});
      await tx.auditEvent.create({data:{actorId:req.actor.id,requestId:req.requestId,action:"delivery_partner.created",entityId:p.id,details:{version:p.version,active:p.active}}});
      return {...p,integrationMode:"manual",apiConnected:false};
    }));
  }
  @Post("delivery-providers/:id/update") @HttpCode(200)
  async updatePartner(@Req() req:AuthRequest,@Param("id") id:string,@Body() body:unknown) {
    requireAdmin(req);
    const parsed=deliveryPartnerUpdateSchema.safeParse(body); if(!parsed.success) return invalid();
    const {version,...fields}=parsed.data;
    return ok(await this.db.$transaction(async tx=>{
      const changed=await tx.deliveryPartner.updateMany({where:{id,version},data:{...fields,version:{increment:1}}});
      if(changed.count!==1) return conflict();
      await tx.auditEvent.create({data:{actorId:req.actor.id,requestId:req.requestId,action:"delivery_partner.updated",entityId:id,details:{version:version+1,active:fields.active}}});
      return {...await tx.deliveryPartner.findUniqueOrThrow({where:{id}}),integrationMode:"manual",apiConnected:false};
    }));
  }
  @Get("integrations/credentials")
  async integrations(@Req() req:AuthRequest) {
    requireAdmin(req);
    const drafts=await this.db.integrationCredentialDraft.findMany({select:{id:true,version:true,updatedAt:true}});
    return ok({vaultReady:/^[0-9a-f]{64}$/i.test(process.env.ADMIN_INTEGRATION_VAULT_KEY??""),providers:integrationIdSchema.options.map(id=>({
      id,draft:drafts.find(d=>d.id===id)??null,
      runtimeConfigured:id==="hubtel-checkout"?Boolean(this.config.hubtelPayment?.onlineCheckout):id==="paystack-payment"?Boolean(this.config.paystack):Boolean(process.env.HUBTEL_SMS_CLIENT_ID&&process.env.HUBTEL_SMS_CLIENT_SECRET&&process.env.HUBTEL_SMS_SENDER_ID),
      activationSupported:false,
    }))});
  }
  @Post("integrations/credentials/:id/draft") @HttpCode(200)
  async saveDraft(@Req() req:AuthRequest,@Param("id") rawId:string,@Body() body:unknown) {
    requireAdmin(req);
    const idResult=integrationIdSchema.safeParse(rawId); if(!idResult.success) return invalid();
    const id=idResult.data;
    const draft=parseCredentialDraft(id,body); if(!draft) return invalid();
    const key=process.env.ADMIN_INTEGRATION_VAULT_KEY??"";
    if(!/^[0-9a-f]{64}$/i.test(key)) throw new ApiProblem(503,"UNAVAILABLE","Credential vault is not provisioned.");
    const next=draft.version+1;
    const ciphertext=encryptCredentialDraft(id,next,draft.credentials,key);
    return ok(await this.db.$transaction(async tx=>{
      // Serialize even first-write races. No provider calls or runtime changes.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"credential-draft:"+id},0))`;
      const prior=await tx.integrationCredentialDraft.findUnique({where:{id},select:{version:true}});
      if((prior?.version??0)!==draft.version) return conflict();
      const stored=await tx.integrationCredentialDraft.upsert({where:{id},create:{id,ciphertext,version:next},update:{ciphertext,version:next},select:{id:true,version:true,updatedAt:true}});
      await tx.auditEvent.create({data:{actorId:req.actor.id,requestId:req.requestId,action:"integration_credentials.draft_saved",entityId:id,details:{version:next}}});
      return {...stored,activationSupported:false};
    }));
  }
}
@Module({controllers:[AdminConfigurationController,PublicBusinessController]})
export class AdminConfigurationModule {}
