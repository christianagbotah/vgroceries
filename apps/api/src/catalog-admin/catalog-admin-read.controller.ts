import { Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiExcludeEndpoint } from "@nestjs/swagger";
import { ApiProblem } from "../http/errors";
import { AccessGuard } from "../identity/access.guard";
import type { AuthRequest } from "../identity/identity.service";
import { CatalogAdminService } from "./catalog-admin.service";
import {z} from "zod";

@ApiTags("admin-catalogue")
@ApiCookieAuth()
@Controller("admin")
@UseGuards(AccessGuard)
export class CatalogAdminReadController {
  constructor(private readonly catalog: CatalogAdminService) {}
  private requireReader(req: AuthRequest) {
    if (!new Set(["admin", "inventory_manager"]).has(req.actor.role))
      throw new ApiProblem(403, "FORBIDDEN", "Catalogue access required.");
  }

  @Get("catalog/integrity/launch-review")
  @ApiExcludeEndpoint()
  async launchReview(@Req() req:AuthRequest,@Query() raw:unknown){
    if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");
    const parsed=z.strictObject({q:z.string().trim().max(100).default(""),page:z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().max(1000)).optional()}).safeParse(raw);
    if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Invalid launch review filters.");
    return {ok:true,data:await this.catalog.launchReview(parsed.data.q,parsed.data.page??1)};
  }
  @Get("catalog/integrity/test-labelled")
  @ApiExcludeEndpoint()
  async integrity(@Req() req:AuthRequest,@Query() raw:unknown){
    if(req.actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");
    const parsed=z.strictObject({q:z.string().trim().max(100).default(""),page:z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().max(1000)).optional()}).safeParse(raw);
    if(!parsed.success)throw new ApiProblem(400,"VALIDATION_FAILED","Invalid integrity review filters.");
    return {ok:true,data:await this.catalog.integrityReview(parsed.data.q,parsed.data.page??1)};
  }
  @Get("products")
  @ApiOperation({ summary: "List administrator catalogue products" })
  async products(@Req() req: AuthRequest, @Query("q") q = "") {
    this.requireReader(req);
    return { ok: true, data: await this.catalog.listProducts(q) };
  }

  @Get("products/:productId")
  @ApiOperation({ summary: "Read administrator catalogue product" })
  async product(@Req() req: AuthRequest, @Param("productId") productId: string) {
    this.requireReader(req);
    return { ok: true, data: await this.catalog.productDetail(productId) };
  }

  @Get("categories")
  @ApiOperation({ summary: "List administrator catalogue categories" })
  async categories(@Req() req: AuthRequest) {
    this.requireReader(req);
    return { ok: true, data: await this.catalog.categories() };
  }
}
