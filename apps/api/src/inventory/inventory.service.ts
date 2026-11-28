import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { ReceiveRequest, InventoryOverviewRow, ExpiryCategory, VerifiedExpiryPage } from "@variety/contracts";
import { API_CONFIG, ApiConfig } from "../config";
import { Database } from "../database/database";
import { ApiProblem } from "../http/errors";
import { AuthRequest } from "../identity/identity.service";
import { tokenHash } from "../identity/crypto";
import { randomUUID } from "node:crypto";

@Injectable()
export class InventoryService {
  constructor(
    private readonly db: Database,
    @Inject(API_CONFIG) private readonly config: ApiConfig,
  ) {}
  private authorize(req: AuthRequest, locationId: string) {
    if (
      req.actor.role !== "admin" &&
      !req.actor.locationIds.includes(locationId)
    )
      throw new ApiProblem(403, "FORBIDDEN", "Location access denied.");
  }
  async overview(
    req: AuthRequest,
    locationId = this.config.stockLocationId,
    page = 1,
    perPage = 48,
  ) {
    this.authorize(req, locationId);
    const location = await this.db.location.findUnique({
      where: { id: locationId },
    });
    if (!location?.active)
      throw new ApiProblem(
        404,
        "NOT_FOUND",
        "Active stock location not found.",
      );
    type Row = {
      variantId: string;
      productId: string;
      productName: string;
      variantName: string;
      unit: string;
      image: string;
      sellablePhysical: Prisma.Decimal;
      reserved: Prisma.Decimal;
      safetyStock: Prisma.Decimal;
      availableToSell: Prisma.Decimal;
      lotCount: bigint;
    };
    const rows = await this.db.$queryRaw<
      Row[]
    >`SELECT a.*,v."productId",p.name AS "productName",v.name AS "variantName",v.unit,p.image,
      (SELECT count(*) FROM "StockLot" l WHERE l."positionId"=a."positionId") AS "lotCount"
      FROM variant_availability a JOIN "Variant" v ON v.id=a."variantId" JOIN "Product" p ON p.id=v."productId"
      WHERE a."locationId"=${locationId} AND v.active ORDER BY p.name,v.id LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`;
    const [count] = await this.db.$queryRaw<
      { total: bigint }[]
    >`SELECT count(*) AS total FROM "StockPosition" s JOIN "Variant" v ON v.id=s."variantId" WHERE s."locationId"=${locationId} AND v.active`;
    return {
      rows: rows.map(
        (r): InventoryOverviewRow => ({
          variantId: r.variantId,
          productId: r.productId,
          productName: r.productName,
          variantName: r.variantName,
          unit: r.unit,
          image: r.image,
          sellablePhysical: r.sellablePhysical.toString(),
          reserved: r.reserved.toString(),
          safetyStock: r.safetyStock.toString(),
          availableToSell: r.availableToSell.toString(),
          isAvailable: r.availableToSell.gt(0),
          lotCount: Number(r.lotCount),
        }),
      ),
      total: Number(count.total),
      page,
      perPage,
      locationId,
    };
  }
  async expiry(req:AuthRequest,filters:{locationId?:string;category:ExpiryCategory;q?:string;page?:number}):Promise<VerifiedExpiryPage> {
    const locationId=filters.locationId??this.config.stockLocationId;
    this.authorize(req,locationId);
    const category=filters.category,page=filters.page??1,pageSize=50;
    const asOfDate=new Date().toISOString().slice(0,10);
    const today=new Date(asOfDate+"T00:00:00.000Z");
    const lastDay=new Date(today.getTime()+7*86400000);
    const categories:Record<ExpiryCategory,Prisma.StockLotWhereInput>={
      soon:{kind:"regular",quarantined:false,expiryDate:{gt:today,lte:lastDay}},
      expired:{kind:{not:"disposal"},expiryDate:{lte:today}},
      quarantined:{kind:{not:"disposal"},OR:[{quarantined:true},{kind:"returns_quarantine"}]},
      damaged:{kind:"damaged"},
    };
    return this.db.$transaction(async tx=>{
      const location=await tx.location.findUnique({where:{id:locationId},select:{name:true,active:true}});
      if(!location?.active)throw new ApiProblem(404,"NOT_FOUND","Active stock location not found.");
      const q=filters.q;
      const where:Prisma.StockLotWhereInput={position:{locationId},quantity:{gt:0},AND:[categories[category],...(q?[{OR:[
        {lotNumber:{contains:q,mode:"insensitive" as const}},
        {position:{variant:{sku:{contains:q,mode:"insensitive" as const}}}},
        {position:{variant:{name:{contains:q,mode:"insensitive" as const}}}},
        {position:{variant:{product:{name:{contains:q,mode:"insensitive" as const}}}}},
      ]}]:[])]};
      const found=await tx.stockLot.findMany({where,orderBy:[{expiryDate:{sort:"asc",nulls:"last"}},{id:"asc"}],skip:(page-1)*pageSize,take:pageSize+1,
        select:{id:true,lotNumber:true,quantity:true,kind:true,quarantined:true,expiryDate:true,
          position:{select:{variant:{select:{id:true,name:true,unit:true,product:{select:{name:true}}}}}}}});
      return {locationId,locationName:location.name,asOfDate,category,page,pageSize,hasNext:found.length>pageSize&&page<1000,limitReached:found.length>pageSize&&page===1000,
        rows:found.slice(0,pageSize).map(l=>({id:l.id,lotNumber:l.lotNumber,quantity:l.quantity.toString(),kind:l.kind,isQuarantined:l.quarantined||l.kind==="returns_quarantine",
          expiryDate:l.expiryDate?.toISOString().slice(0,10),daysLeft:l.expiryDate?(l.expiryDate.getTime()-today.getTime())/86400000:null,
          variantId:l.position.variant.id,variantName:l.position.variant.name,unit:l.position.variant.unit,productName:l.position.variant.product.name,location:location.name}))};
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:10000});
  }
  async receive(req: AuthRequest, input: ReceiveRequest, key: string) {
    if (input.supplierId)
      throw new ApiProblem(
        422,
        "RULE_VIOLATION",
        "Supplier receiving awaits the purchasing module.",
      );
    const lines = input.lines.map((l) => ({
      ...l,
      quantity: new Prisma.Decimal(l.quantity).toString(),
      location: l.location ?? this.config.stockLocationId,
    }));
    for (const line of lines) this.authorize(req, line.location);
    const requestHash = tokenHash(
      JSON.stringify({ lines, note: input.note, poRef: input.poRef }),
    );
    const scope = JSON.stringify([req.actor.id, "inventory.receive", key]);
    return this.db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope},0))`;
        const where = {
          actorId_operation_key: {
            actorId: req.actor.id,
            operation: "inventory.receive",
            key,
          },
        };
        const existing = await tx.idempotency.findUnique({ where });
        if (existing) {
          if (existing.requestHash !== requestHash)
            throw new ApiProblem(
              409,
              "IDEMPOTENCY_CONFLICT",
              "This key was already used for different receipt data.",
            );
          return existing.outcome as unknown as { receiptId: string };
        }
        for (const line of lines) {
          const variant = await tx.variant.findUnique({
            where: { id: line.variantId },
          });
          if (!variant)
            throw new ApiProblem(404, "NOT_FOUND", "Variant not found.");
          if (!variant.active)
            throw new ApiProblem(
              409,
              "CONFLICT",
              "Cannot receive an inactive variant.",
            );
          if (
            !["kg", "litre"].includes(variant.unit) &&
            !new Prisma.Decimal(line.quantity).isInteger()
          )
            throw new ApiProblem(
              400,
              "VALIDATION_FAILED",
              "This variant requires whole base units.",
            );
          const location = await tx.location.findUnique({
            where: { id: line.location },
          });
          if (!location)
            throw new ApiProblem(404, "NOT_FOUND", "Location not found.");
          if (!location.active)
            throw new ApiProblem(
              409,
              "CONFLICT",
              "Cannot receive at an inactive location.",
            );
        }
        const sorted = [
          ...new Map(
            lines.map((l) => [JSON.stringify([l.variantId, l.location]), l]),
          ).values(),
        ].sort(
          (a, b) =>
            a.variantId.localeCompare(b.variantId) ||
            a.location.localeCompare(b.location),
        );
        const positions = new Map<string, string>();
        for (const line of sorted) {
          // A Prisma empty-update upsert races before the row exists. Let the
          // unique index arbitrate creation, then lock the durable position.
          await tx.$executeRaw`INSERT INTO "StockPosition" (id,"variantId","locationId")
            VALUES (${randomUUID()},${line.variantId},${line.location})
            ON CONFLICT ("variantId","locationId") DO NOTHING`;
          const [p] = await tx.$queryRaw<
            { id: string }[]
          >`SELECT id FROM "StockPosition"
            WHERE "variantId"=${line.variantId} AND "locationId"=${line.location} FOR UPDATE`;
          positions.set(JSON.stringify([line.variantId, line.location]), p.id);
        }
        const receipt = await tx.stockReceipt.create({
          data: {
            receivedBy: req.actor.id,
            note: input.note,
            poRef: input.poRef,
          },
        });
        for (const [i, line] of lines.entries()) {
          const positionId = positions.get(
            JSON.stringify([line.variantId, line.location]),
          )!;
          const expiryDate = line.expiryDate ? new Date(line.expiryDate) : null;
          const lot = await tx.stockLot.create({
            data: {
              positionId,
              receiptId: receipt.id,
              quantity: line.quantity,
              lotNumber: line.lotNumber ?? `${receipt.id}-${i + 1}`,
              expiryDate,
              quarantined:
                !!expiryDate &&
                line.expiryDate! <= new Date().toISOString().slice(0, 10),
              unitCostMinor: line.unitCostMinor,
            },
          });
          await tx.stockMovement.create({
            data: {
              lotId: lot.id,
              receiptId: receipt.id,
              delta: line.quantity,
              resultingQty: line.quantity,
              actorId: req.actor.id,
              reason: "receive",
            },
          });
        }
        const outcome = { receiptId: receipt.id };
        await tx.idempotency.create({
          data: {
            actorId: req.actor.id,
            operation: "inventory.receive",
            key,
            requestHash,
            outcome,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorId: req.actor.id,
            action: "inventory.received",
            entityId: receipt.id,
            requestId: req.requestId,
            details: {
              lineCount: lines.length,
              locationIds: [...new Set(lines.map((l) => l.location))],
            },
          },
        });
        await tx.outboxEvent.create({
          data: {
            type: "inventory.received",
            aggregateId: receipt.id,
            payload: {
              receiptId: receipt.id,
              variantIds: [...new Set(lines.map((l) => l.variantId))],
            },
          },
        });
        return outcome;
      },
      { maxWait: 5000, timeout: 10000 },
    );
  }
}
