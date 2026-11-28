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
 return validateCartStock(products,variantId,requested);
}
function validateCartStock(products:Awaited<ReturnType<typeof apiOps.byVariants>>,variantId:string,requested:string){
 const quantity=qtyToScaled(requested);
 if(!Number.isSafeInteger(quantity)||quantity<=0)throw new Error("Enter a valid positive quantity.");
 const product=products.find(p=>p.variants.some(v=>v.id===variantId));
 const variant=product?.variants.find(v=>v.id===variantId);
 if(!variant||!variant.isAvailable)throw new Error("This item is no longer available. Please remove it or choose another item.");
 if(!["kg","litre"].includes(variant.unit)&&quantity%1000!==0)throw new Error("Please enter a whole number of pieces.");
 const available=qtyToScaled(variant.availableToSell);
 if(!Number.isSafeInteger(available)||available<=0||!Number.isSafeInteger(variant.priceMinor)||variant.priceMinor<0)throw new Error("Current stock or price could not be verified.");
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

/** All-or-nothing local basket update, with one fresh catalogue read. */
export async function checkedCartAddBatch(additions:Omit<CartLine,"addedAt">[],budgetMinor?:number){
 if(!additions.length)return {count:0,totalMinor:0};
 const ids=additions.map(line=>line.variantId);
 if(new Set(ids).size!==ids.length)throw new Error("The selected basket contains duplicate items. Refresh and try again.");
 if(ids.some(id=>pending.has(id)))throw new Error("Stock is being checked. Please try again.");
 ids.forEach(id=>pending.add(id));
 try{
  const before=new Map(ids.map(id=>[id,current(id)]));
  const products=await apiOps.byVariants(ids);
  const verified=additions.map(line=>{
   const requested=addQty(before.get(line.variantId)!,line.quantity);
   try{
    const variant=validateCartStock(products,line.variantId,requested);
    return {...line,priceMinor:variant.priceMinor};
   }catch(e){throw new Error(line.name+": "+(e instanceof Error?e.message:"Unable to verify stock."));}
  });
  const totalMinor=verified.reduce((total,line)=>total+Math.round(line.priceMinor*Number(line.quantity)),0);
  if(!Number.isSafeInteger(totalMinor)||(budgetMinor!==undefined&&(!Number.isSafeInteger(budgetMinor)||totalMinor>budgetMinor)))
   throw new Error("The basket exceeds the original budget at current prices. Review the selection.");
  if(ids.some(id=>current(id)!==before.get(id)))throw new Error("Your cart changed. Please try again.");
  useCart.setState(state=>{
   const lines=[...state.lines];
   for(const line of verified){
    const index=lines.findIndex(l=>l.variantId===line.variantId);
    if(index<0)lines.push({...line,addedAt:new Date().toISOString()});
    else lines[index]={...lines[index],...line,quantity:addQty(lines[index].quantity,line.quantity)};
   }
   return {lines};
  });
  return {count:verified.length,totalMinor};
 }finally{ids.forEach(id=>pending.delete(id));}
}
