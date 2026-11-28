import {z} from "zod";
export const supplierCodeSchema=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/);
const supplierFields={
 name:z.string().trim().min(2).max(160),
 phone:z.string().trim().min(7).max(24).regex(/^[+0-9 ()-]+$/).refine(v=>v.replace(/[^0-9]/g,"").length>=7),
 email:z.union([z.string().trim().email().max(254),z.literal("")]).transform(v=>v||null),
 notes:z.string().trim().max(1000),
 isActive:z.boolean(),
};
export const procurementSupplierCreateSchema=z.strictObject({code:supplierCodeSchema,...supplierFields});
export const procurementSupplierUpdateSchema=z.strictObject({version:z.number().int().positive().max(2147483646),...supplierFields});
export type ProcurementSupplierCreate=z.infer<typeof procurementSupplierCreateSchema>;
export type ProcurementSupplierUpdate=z.infer<typeof procurementSupplierUpdateSchema>;
export interface ProcurementSupplierRow{
 id:string;code:string;name:string;phone:string;email:string|null;notes:string;
 isActive:boolean;version:number;createdAt:string;updatedAt:string;
}
export interface ProcurementSupplierPage{
 rows:ProcurementSupplierRow[];page:number;pageSize:number;hasNext:boolean;limitReached:boolean;status:"all"|"active"|"inactive";q:string;
}
export interface ProcurementSupplierOutcome{id:string;version:number}
