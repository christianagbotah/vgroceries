"use client";
import {apiOps} from "@/services/client";
import {useCart} from "./cart-store";
import {addQty,qtyToScaled,cmpQty} from "@/lib/quantity";
import type {CartLine} from "@/types/domain";

// POST by-variants is uncached in the browser transport. This is an advisory
// live read; checkout still has the atomic reservation authority.
export async function checkCartStock(variantId:string,requested:string){
 const quantity=qtyToScaled(requested);
 if(!Number.isSafeInteger(quantity)||quantity<=0)throw new Error("Enter a valid positive quantity.");
 const products=await apiOps.byVariants([variantId]);
 const product=products.find(p=>p.variants.some(v=>v.id===variantId));
 const variant=product?.variants.find(v=>v.id===variantId);
 if(!variant||!variant.isAvailable)throw new Error("This item is no longer available. Please remove it or choose another item.");
 if(!["kg","litre"].includes(variant.unit)&&quantity%1000!==0)throw new Error("Please enter a whole number of pieces.");
 if(cmpQty(requested,variant.availableToSell)>0)throw new Error("You requested "+requested+", but only "+variant.availableToSell+" "+variant.unit+" available. Please choose a lower quantity.");
 return variant;
}
const pending=new Set<string>();
async function locked<T>(variantId:string,work:()=>Promise<T>):Promise<T>{
 if(pending.has(variantId))throw new Error("Stock is being checked. Please try again in a moment.");
 pending.add(variantId);
 try{return await work();}finally{pending.delete(variantId);}
}
const current=(variantId:string)=>useCart.getState().lines.find(l=>l.variantId===variantId)?.quantity??"0";
export async function checkedCartAdd(line:Omit<CartLine,"addedAt">){
 return locked(line.variantId,async()=>{
  const before=current(line.variantId);
  const variant=await checkCartStock(line.variantId,addQty(before,line.quantity));
  if(current(line.variantId)!==before)throw new Error("Your cart changed. Please try again.");
  useCart.getState().add({...line,priceMinor:variant.priceMinor});
 });
}
export async function checkedCartQuantity(variantId:string,quantity:string){
 return locked(variantId,async()=>{
  const before=current(variantId);
  // A decrease must remain possible even when the old quantity is no longer
  // available. Keep the requested lower amount only if it is actually sellable.
  await checkCartStock(variantId,quantity);
  if(current(variantId)!==before||before==="0")throw new Error("Your cart changed. Please try again.");
  useCart.getState().setQty(variantId,quantity);
 });
}
export async function checkAdditionalCartStock(variantId:string,quantity:string){
 await checkCartStock(variantId,addQty(current(variantId),quantity));
}
