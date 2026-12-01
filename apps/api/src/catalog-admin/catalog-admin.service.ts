import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AdminCategoryRow, AdminProductDetail, AdminProductRow, CatalogueIntegrityPage, CatalogueIntegrityRow, CatalogueProductSetupInput, CatalogueProductSetupOutcome } from "@variety/contracts";
import {catalogueLaunchReviewSchema,type CatalogueLaunchReview} from "@variety/contracts";
import { API_CONFIG, type ApiConfig } from "../config";
import { Database } from "../database/database";
import { ApiProblem } from "../http/errors";
import {tokenHash} from "../identity/crypto";
import type {AuthRequest} from "../identity/identity.service";

const money = (minor: number) => `₵${(minor / 100).toFixed(2)}`;
type AvailabilityRow = {
  variantId: string;
  sellablePhysical: Prisma.Decimal;
  reserved: Prisma.Decimal;
  safetyStock: Prisma.Decimal;
  availableToSell: Prisma.Decimal;
};

@Injectable()
export class CatalogAdminService {
  constructor(
    private readonly db: Database,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}

  async updateVariantPrice(actorId: string, requestId: string, input: { variantId: string; priceMinor: number; reason: string; expectedPriceMinor?: number }) {
    await this.db.$transaction(async (tx) => {
      const variant = await tx.variant.findUnique({ where: { id: input.variantId } });
      if (!variant) throw new ApiProblem(404, "NOT_FOUND", "Product variant not found.");
      if (input.expectedPriceMinor !== undefined && variant.priceMinor !== input.expectedPriceMinor) throw new ApiProblem(409, "VERSION_CONFLICT", "The selling price changed. Reload before retrying.");
      if (variant.priceMinor === input.priceMinor) throw new ApiProblem(409, "CONFLICT", "The selling price has not changed.");
      const changed = await tx.variant.updateMany({ where: { id: input.variantId, priceMinor: variant.priceMinor }, data: { priceMinor: input.priceMinor } });
      if (changed.count !== 1) throw new ApiProblem(409, "VERSION_CONFLICT", "The selling price changed. Reload before retrying.");
      await tx.auditEvent.create({ data: {
        actorId, requestId, action: "catalog.variant.price.updated", entityId: input.variantId,
        details: { productId: variant.productId, beforePriceMinor: variant.priceMinor, afterPriceMinor: input.priceMinor, reason: input.reason },
      } });
    });
  }

  private async availability(variantIds: string[]) {
    if (!variantIds.length) return new Map<string, AvailabilityRow>();
    const rows = await this.db.$queryRaw<AvailabilityRow[]>`
      SELECT "variantId","sellablePhysical",reserved,"safetyStock","availableToSell"
      FROM variant_availability
      WHERE "variantId" IN (${Prisma.join(variantIds)}) AND "locationId"=${this.config.stockLocationId}`;
    return new Map(rows.map((row) => [row.variantId, row]));
  }

  private image(product: { image: string; featuredMedia: { status: string; archivedAt: Date | null; publicUrl: string | null } | null }) {
    const featured = product.featuredMedia;
    return featured?.status === "approved" && featured.archivedAt === null && featured.publicUrl
      ? featured.publicUrl
      : product.image || "/logo.svg";
  }


  async launchReview(q:string,page:number):Promise<CatalogueLaunchReview>{
    return this.db.$transaction(async tx=>{
      const where=Prisma.sql`p.published ${q?Prisma.sql`AND (p.name ILIKE ${"%"+q+"%"} OR EXISTS(SELECT 1 FROM "Variant" x WHERE x."productId"=p.id AND x.sku ILIKE ${"%"+q+"%"}))`:Prisma.empty}`;
      const base=Prisma.sql`
        SELECT p.id AS "productId",p.name,c.name AS "categoryName",c.active AS "categoryActive",
          (SELECT count(*)::int FROM "Variant" v WHERE v."productId"=p.id) AS "variantCount",
          (SELECT count(*)::int FROM "Variant" v WHERE v."productId"=p.id AND v.active AND v."priceMinor">0 AND v.sku !~* '^(UAT|DEMO|TEST)([-_]|$)') AS "nonTestActivePriced",
          (SELECT count(*)::int FROM "Variant" v WHERE v."productId"=p.id AND v.sku ~* '^(UAT|DEMO|TEST)([-_]|$)') AS "testLabelled",
          coalesce(m.status='approved' AND m."productId"=p.id AND m."archivedAt" IS NULL AND m."approvedAt" IS NOT NULL AND nullif(btrim(m."approvedBy"),'') IS NOT NULL AND nullif(btrim(m."publicUrl"),'') IS NOT NULL,false) AS "approvedFeatured",
          coalesce(m.status='approved' AND m."productId"=p.id AND m."archivedAt" IS NULL AND nullif(btrim(m."altText"),'') IS NOT NULL,false) AS "featuredAltText"
        FROM "Product" p JOIN "Category" c ON c.id=p."categoryId" LEFT JOIN "ProductMedia" m ON m.id=p."featuredMediaId" WHERE ${where}`;
      const [counts]=await tx.$queryRaw<Array<CatalogueLaunchReview["summary"]&{total:number}>>`
        WITH selected AS (${base})
        SELECT count(*)::int AS total,count(*) FILTER(WHERE "testLabelled">0)::int AS "withTestLabels",
          count(*) FILTER(WHERE "nonTestActivePriced"=0)::int AS "withoutNonTestPricedVariant",
          count(*) FILTER(WHERE NOT "approvedFeatured")::int AS "withoutApprovedFeatured",
          count(*) FILTER(WHERE NOT "approvedFeatured" OR NOT "featuredAltText")::int AS "withoutAltText",
          count(*) FILTER(WHERE NOT "categoryActive")::int AS "inactiveCategory" FROM selected`;
      const rows=await tx.$queryRaw<CatalogueLaunchReview["rows"]>`
        WITH selected AS (${base} ORDER BY p.name,p.id LIMIT 50 OFFSET ${(page-1)*50})
        SELECT s.*,
          (SELECT count(*)::int FROM "StockLot" l JOIN "StockPosition" sp ON sp.id=l."positionId" JOIN "Variant" v ON v.id=sp."variantId" WHERE v."productId"=s."productId" AND l.quantity>0) AS "positiveLots",
          (SELECT count(*)::int FROM "Reservation" r JOIN "StockPosition" sp ON sp.id=r."positionId" JOIN "Variant" v ON v.id=sp."variantId" WHERE v."productId"=s."productId" AND r.state='active') AS "activeClaims",
          (SELECT count(*)::int FROM "OrderLine" l JOIN "Variant" v ON v.id=l."variantId" WHERE v."productId"=s."productId") AS "orderLines",
          (SELECT count(*)::int FROM "PosCashReceiptLine" l JOIN "Variant" v ON v.id=l."variantId" WHERE v."productId"=s."productId") AS "posReceiptLines",
          (SELECT count(*)::int FROM "ProcurementPurchaseLine" l JOIN "Variant" v ON v.id=l."variantId" WHERE v."productId"=s."productId") AS "purchaseLines",
          (SELECT count(*)::int FROM "InternalTransferRequestLine" l JOIN "Variant" v ON v.id=l."variantId" WHERE v."productId"=s."productId") AS "transferLines",
          (SELECT count(*)::int FROM "PosStockHoldLine" l JOIN "Variant" v ON v.id=l."variantId" WHERE v."productId"=s."productId") AS "posHoldLines"
        FROM selected s ORDER BY s.name,s."productId"`;
      const {total,...summary}=counts;
      return catalogueLaunchReviewSchema.parse({q,page,total,summary,rows,hasNext:page<1000&&page*50<total,limitReached:page===1000&&page*50<total});
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
  }

  async integrityReview(q:string,page:number):Promise<CatalogueIntegrityPage>{
    const pageSize=50;
    return this.db.$transaction(async tx=>{
      const filter=Prisma.sql`v.sku ~* '^(UAT|DEMO|TEST)([-_]|$)' ${q?Prisma.sql`AND (v.sku ILIKE ${"%"+q+"%"} OR p.name ILIKE ${"%"+q+"%"} OR v.name ILIKE ${"%"+q+"%"})`:Prisma.empty}`;
      const [count]=await tx.$queryRaw<{total:number}[]>`SELECT count(*)::int AS total FROM "Variant" v JOIN "Product" p ON p.id=v."productId" WHERE ${filter}`;
      const rows=await tx.$queryRaw<CatalogueIntegrityRow[]>`
        WITH selected AS (
          SELECT v.id AS "variantId",p.id AS "productId",v.sku,p.name AS "productName",v.name AS "variantName",v.active,p.published
          FROM "Variant" v JOIN "Product" p ON p.id=v."productId" WHERE ${filter}
          ORDER BY v.sku,v.id LIMIT ${pageSize} OFFSET ${(page-1)*pageSize}
        )
        SELECT s.*,
          (SELECT count(*)::int FROM "StockPosition" sp JOIN "StockLot" l ON l."positionId"=sp.id WHERE sp."variantId"=s."variantId" AND l.quantity>0) AS "positiveLots",
          (SELECT count(*)::int FROM "StockPosition" sp JOIN "Reservation" r ON r."positionId"=sp.id WHERE sp."variantId"=s."variantId" AND r.state='active') AS "activeClaims",
          (SELECT count(*)::int FROM "StockPosition" sp JOIN "Reservation" r ON r."positionId"=sp.id WHERE sp."variantId"=s."variantId" AND r.state='active' AND r."expiresAt">now()) AS "unexpiredClaims",
          (SELECT count(*)::int FROM "OrderLine" l WHERE l."variantId"=s."variantId") AS "orderLines",
          (SELECT count(*)::int FROM "PosCashReceiptLine" l WHERE l."variantId"=s."variantId") AS "posReceiptLines",
          (SELECT count(*)::int FROM "ProcurementPurchaseLine" l WHERE l."variantId"=s."variantId") AS "purchaseLines",
          (SELECT count(*)::int FROM "InternalTransferRequestLine" l WHERE l."variantId"=s."variantId") AS "transferLines",
          (SELECT count(*)::int FROM "PosStockHoldLine" l WHERE l."variantId"=s."variantId") AS "posHoldLines"
        FROM selected s ORDER BY s.sku,s."variantId"`;
      return {q,page,pageSize,total:count.total,hasNext:page<1000&&page*pageSize<count.total,limitReached:page===1000&&page*pageSize<count.total,rows};
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
  }

  async listProducts(search = ""): Promise<AdminProductRow[]> {
    const q = search.trim();
    const products = await this.db.product.findMany({
      where: q ? { OR:[{ name: { contains: q, mode: "insensitive" } },{variants:{some:{OR:[{sku:{contains:q,mode:"insensitive"}},{barcode:{contains:q,mode:"insensitive"}}]}}}] } : undefined,
      include: { category: true, variants: { orderBy: { id: "asc" } }, featuredMedia: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const available = await this.availability(products.flatMap((product) => product.variants.map((variant) => variant.id)));
    return products.map((product) => {
      const variants = product.variants.map((variant) => {
        const row = available.get(variant.id);
        const availableToSell = row?.availableToSell.toString() ?? "0";
        return {
          id: variant.id,
          name: variant.name,
          priceLabel: money(variant.priceMinor),
          priceMinor: variant.priceMinor,
          ...(variant.barcode ? { barcode: variant.barcode } : {}),
          unit: variant.unit,
          availableToSell,
          isAvailable: variant.active && new Prisma.Decimal(availableToSell).gt(0),
          safetyStock: row?.safetyStock.toString() ?? "0",
          isActive: variant.active,
        };
      });
      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        categoryName: product.category.name,
        categoryId: product.categoryId,
        isPublished: product.published,
        shortDescription: product.shortDescription,
        image: this.image(product),
        variants,
        anyAvailable: variants.some((variant) => variant.isAvailable),
      };
    });
  }

  async productDetail(productId: string): Promise<AdminProductDetail> {
    const product = await this.db.product.findUnique({
      where: { id: productId },
      include: { category: true, variants: { orderBy: { id: "asc" } }, featuredMedia: true },
    });
    if (!product) throw new ApiProblem(404, "NOT_FOUND", "Product not found.");

    const variantIds = product.variants.map((variant) => variant.id);
    const available = await this.availability(variantIds);
    const lots = variantIds.length
      ? await this.db.stockLot.findMany({
          where: { position: { variantId: { in: variantIds }, locationId: this.config.stockLocationId } },
          include: { position: { select: { variantId: true } } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        })
      : [];
    const movements = variantIds.length
      ? await this.db.stockMovement.findMany({
          where: { lot: { position: { variantId: { in: variantIds }, locationId: this.config.stockLocationId } } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 20,
        })
      : [];
    const lotsByVariant = new Map<string, typeof lots>();
    for (const lot of lots) {
      const bucket = lotsByVariant.get(lot.position.variantId) ?? [];
      bucket.push(lot);
      lotsByVariant.set(lot.position.variantId, bucket);
    }

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      shortDescription: product.shortDescription,
      tags: product.tags,
      isPublished: product.published,
      withdrawalEnabled:process.env.CATALOGUE_WITHDRAWAL_ENABLED==="true",
      categoryName: product.category.name,
      image: this.image(product),
      variants: product.variants.map((variant) => {
        const row = available.get(variant.id);
        const sellablePhysical = row?.sellablePhysical.toString() ?? "0";
        const reserved = row?.reserved.toString() ?? "0";
        const availableToSell = row?.availableToSell.toString() ?? "0";
        return {
          id: variant.id,
          name: variant.name,
          unit: variant.unit,
          unitSize: variant.unitSize,
          priceMinor: variant.priceMinor,
          priceLabel: money(variant.priceMinor),
          ...(variant.compareAtPriceMinor !== null ? { compareAtPriceMinor: variant.compareAtPriceMinor } : {}),
          ...(variant.barcode ? { barcode: variant.barcode } : {}),
          safetyStock: row?.safetyStock.toString() ?? "0",
          isActive: variant.active,
          availability: {
            sellablePhysical,
            reserved,
            availableToSell,
            isAvailable: variant.active && new Prisma.Decimal(availableToSell).gt(0),
          },
          lots: (lotsByVariant.get(variant.id) ?? []).map((lot) => ({
            lotId: lot.id,
            lotNumber: lot.lotNumber,
            quantity: lot.quantity.toString(),
            ...(lot.expiryDate ? { expiryDate: lot.expiryDate.toISOString().slice(0, 10) } : {}),
            quarantined: lot.quarantined,
            kind: lot.kind,
          })),
        };
      }),
      lots: lots.map((lot) => ({
        id: lot.id,
        lotNumber: lot.lotNumber,
        quantity: lot.quantity.toString(),
        kind: lot.kind,
        ...(lot.expiryDate ? { expiryDate: lot.expiryDate.toISOString().slice(0, 10) } : {}),
        isQuarantined: lot.quarantined,
      })),
      movements: movements.map((movement) => ({
        id: movement.id,
        delta: movement.delta.toString(),
        reason: movement.reason,
        atLabel: movement.createdAt.toISOString(),
        resultingQty: movement.resultingQty.toString(),
      })),
    };
  }

  async categories(): Promise<AdminCategoryRow[]> {
    const rows = await this.db.$queryRaw<{
      id: string; slug: string; name: string; description: string; active: boolean; sortOrder: number; productCount: bigint; availableCount: bigint;
    }[]>`
      SELECT c.id,c.slug,c.name,c.description,c.active,c."sortOrder",
        (SELECT count(*) FROM "Product" p WHERE p."categoryId"=c.id) AS "productCount",
        (SELECT count(*) FROM "Product" p WHERE p."categoryId"=c.id AND p.published
          AND EXISTS (SELECT 1 FROM "Variant" v JOIN variant_availability a ON a."variantId"=v.id
            WHERE v."productId"=p.id AND v.active AND a."locationId"=${this.config.stockLocationId} AND a."availableToSell">0)) AS "availableCount"
      FROM "Category" c ORDER BY c."sortOrder",c.name,c.id`;
    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      isActive: row.active,
      sortOrder: row.sortOrder,
      productCount: Number(row.productCount),
      availableCount: row.active ? Number(row.availableCount) : 0,
    }));
  }

  async setupProduct(req:AuthRequest,id:string,input:CatalogueProductSetupInput,key:string):Promise<CatalogueProductSetupOutcome>{
    const actorId=req.actor.id,operation="catalog.product.setup",hash=tokenHash(JSON.stringify({id,input}));
    try{
      return await this.db.$transaction(async tx=>{
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([actorId,operation,key])},0))`;
        const where={actorId_operation_key:{actorId,operation,key}};
        const prior=await tx.idempotency.findUnique({where});
        if(prior){if(prior.requestHash!==hash)throw new ApiProblem(409,"IDEMPOTENCY_CONFLICT","This key belongs to different catalogue details.");return prior.outcome as CatalogueProductSetupOutcome;}
        await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${id} FOR UPDATE`;
        const product=await tx.product.findUnique({where:{id},include:{category:true,variants:true,featuredMedia:true}});
        if(!product)throw new ApiProblem(404,"NOT_FOUND","Product not found.");

        if(input.action==="withdraw"){
          const actor=await tx.user.findUnique({where:{id:actorId},select:{active:true,role:true}});
          if(!actor?.active||actor.role!=="admin")throw new ApiProblem(403,"FORBIDDEN","Administrator access required.");
          if(process.env.CATALOGUE_WITHDRAWAL_ENABLED!=="true")throw new ApiProblem(503,"FEATURE_DISABLED","Catalogue withdrawal is not enabled.");
          const variants=product.variants.map(v=>v.id).sort();
          if(!product.published||input.expectedProductName!==product.name||JSON.stringify(variants)!==JSON.stringify(input.expectedVariantIds))
            throw new ApiProblem(409,"CONFLICT","Publication or product identity changed. Refresh and review.");
          // Do not silently cancel any order, hold, or stock claim. A checkout
          // or new POS hold shares this product lock until its transaction commits.
          const [claims,orders,holds]=await Promise.all([
            tx.reservation.count({where:{state:"active",position:{variant:{productId:id}}}}),
            tx.orderLine.count({where:{OR:[{productId:id},{variantId:{in:variants}}],order:{cancelledAt:null,stockConsumedAt:null}}}),
            tx.posStockHoldLine.count({where:{variantId:{in:variants},hold:{status:"held"}}}),
          ]);
          if(claims||orders||holds)throw new ApiProblem(409,"CONFLICT","Unresolved orders or stock claims prevent withdrawal. Complete or release them through their existing authority.");
          await tx.product.update({where:{id},data:{published:false}});
          const result:CatalogueProductSetupOutcome={productId:id,published:false};
          await tx.auditEvent.create({data:{actorId,requestId:req.requestId,action:"catalog.product.withdrawn",entityId:id,details:{beforePublished:true,afterPublished:false,variantIds:variants,note:input.note}}});
          await tx.idempotency.create({data:{actorId,operation,key,requestHash:hash,outcome:{...result}}});
          return result;
        }
        if(product.published)throw new ApiProblem(409,"CONFLICT","Setup is limited to unpublished products. Existing live products require a separate reviewed change.");
        if(!product.category.active)throw new ApiProblem(409,"CONFLICT","Select an active category before completing setup.");
        await tx.$queryRaw`SELECT id FROM "Category" WHERE id=${product.categoryId} FOR SHARE`;
        if(!(await tx.category.findUnique({where:{id:product.categoryId}}))?.active)throw new ApiProblem(409,"CONFLICT","The category is inactive.");
        let result:CatalogueProductSetupOutcome;
        if(input.action==="add_variant"){
          if(product.variants.length>=100)throw new ApiProblem(409,"CONFLICT","Product variant limit reached.");
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"catalog-sku:"+input.sku},0))`;
          const [collision]=await tx.$queryRaw<{id:string}[]>`SELECT id FROM "Variant" WHERE lower(sku)=lower(${input.sku}) LIMIT 1`;
          if(collision)throw new ApiProblem(409,"CONFLICT","This SKU already exists.");
          const variant=await tx.variant.create({data:{productId:id,sku:input.sku,name:input.name,unit:input.unit,unitSize:input.unitSize,priceMinor:input.priceMinor,barcode:input.barcode??null,active:true}});
          result={productId:id,published:false,variantId:variant.id};
        }else{
          if(!product.variants.length||!product.variants.some(v=>v.active&&v.priceMinor>0)||product.variants.some(v=>/^(UAT|DEMO|TEST)([-_]|$)/i.test(v.sku)))throw new ApiProblem(409,"CONFLICT","Add genuine active variants and resolve test-labelled variants before publishing.");
          if(!product.featuredMediaId)throw new ApiProblem(409,"CONFLICT","Approve and select a genuine featured product image first.");
          await tx.$queryRaw`SELECT id FROM "ProductMedia" WHERE id=${product.featuredMediaId} FOR SHARE`;
          const image=await tx.productMedia.findUnique({where:{id:product.featuredMediaId}});
          if(!image||image.productId!==id||image.status!=="approved"||image.archivedAt!==null||!image.publicUrl?.trim()||!image.approvedAt||!image.approvedBy?.trim())throw new ApiProblem(409,"CONFLICT","An approved featured image with recorded approval evidence is required.");
          if(!image.altText.trim())throw new ApiProblem(409,"CONFLICT","Add accurate featured image alt text before publishing.");
          await tx.product.update({where:{id},data:{published:true}});
          result={productId:id,published:true};
        }
        await tx.idempotency.create({data:{actorId,operation,key,requestHash:hash,outcome:{...result}}});
        await tx.auditEvent.create({data:{actorId,requestId:req.requestId,action:input.action==="publish"?"catalog.product.published":"catalog.variant.created",entityId:id,details:{...result,note:input.note}}});
        return result;
      },{maxWait:5000,timeout:15000});
    }catch(error){
      if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new ApiProblem(409,"CONFLICT","This SKU or barcode is already registered.");
      throw error;
    }
  }

  async createDraft(actorId: string, requestId: string, input: import("@variety/contracts").CreateProductDraftRequest): Promise<{ productId: string; editorPath: string }> {
    const category = await this.db.category.findUnique({ where: { id: input.categoryId } });
    if (!category?.active) throw new ApiProblem(404, "CATEGORY_NOT_FOUND", "Active category not found.");
    try {
      return await this.db.$transaction(async (tx) => {
        const product = await tx.product.create({ data: { name: input.name, slug: input.slug, categoryId: input.categoryId, shortDescription: input.shortDescription ?? "", description: input.description ?? "", tags: input.tags ?? [], image: "", published: false, brandMode: "auto" } });
        await tx.auditEvent.create({ data: { actorId, action: "catalog.product.draft.created", entityId: product.id, requestId, details: { slug: product.slug, categoryId: product.categoryId } } });
        return { productId: product.id, editorPath: `/admin/products/${product.id}` };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ApiProblem(409, "PRODUCT_SLUG_CONFLICT", "A product already uses that slug.");
      throw error;
    }
  }
}
