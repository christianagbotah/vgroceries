import {Prisma} from "@prisma/client";

/** Lock product publication before creating a new checkout or counter hold.
 * A withdrawal takes the exclusive lock on the same product. Existing
 * fulfilment, returns, payments and inventory custody do not use this gate.
 */
export async function lockSalePublication(tx:Prisma.TransactionClient,variantIds:string[]){
 if(!variantIds.length)return;
 await tx.$queryRaw`SELECT p.id FROM "Product" p
   WHERE EXISTS(SELECT 1 FROM "Variant" v WHERE v."productId"=p.id AND v.id IN (${Prisma.join(variantIds)}))
   ORDER BY p.id FOR SHARE`;
}
