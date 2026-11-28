import {Controller,Get,Query,Req,UseGuards} from "@nestjs/common";
import {ApiExcludeController} from "@nestjs/swagger";
import {z} from "zod";
import {AccessGuard} from "../identity/access.guard";
import type {AuthRequest} from "../identity/identity.service";
import {ApiProblem} from "../http/errors";
import {AdminAuditService} from "./admin-audit.service";

const filters=z.strictObject({
 q:z.string().trim().max(100).optional(),
 page:z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().max(1000)).optional(),
});
@ApiExcludeController()
@Controller("admin/audit")
@UseGuards(AccessGuard)
export class AdminAuditController {
 constructor(private readonly audit:AdminAuditService){}
 @Get() async list(@Req() request:AuthRequest,@Query() raw:unknown){
  if(request.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");
  const parsed=filters.safeParse(raw);
  if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Invalid audit filters or page.");
  return {ok:true,data:await this.audit.list(parsed.data.q??"",parsed.data.page??1)};
 }
}
