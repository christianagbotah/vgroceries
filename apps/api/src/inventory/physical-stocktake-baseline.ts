import {Prisma} from "@prisma/client";
import type {PhysicalCountLot} from "@variety/contracts";
import {tokenHash} from "../identity/crypto";
export const stocktakeLotInclude={position:{include:{variant:{include:{product:{select:{name:true}}}}}},_count:{select:{movements:true}}} as const;
export type StocktakeLot=Prisma.StockLotGetPayload<{include:typeof stocktakeLotInclude}>;
export function stocktakeLot(l:StocktakeLot):PhysicalCountLot{
 const v=l.position.variant;
 return {lotId:l.id,sku:v.sku,productName:v.product.name,variantName:v.name,unit:v.unit,lotNumber:l.lotNumber,kind:l.kind,quarantined:l.quarantined,expiryDate:l.expiryDate?.toISOString().slice(0,10)??null,quantity:l.quantity.toString()};
}
export function stocktakeFingerprint(l:StocktakeLot){return tokenHash(JSON.stringify({lot:stocktakeLot(l),position:l.positionId,variantId:l.position.variantId,movementCount:l._count.movements}));}
