import {assertCommercialAdmission} from "../commercial-admission";
import {lockSalePublication} from "../catalog/sale-publication-lock";
import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { CompleteOrderRequest, CompleteOrderResponse, ElectronicPaymentMethod, GuestAddressInput } from "@variety/contracts";
import { API_CONFIG, ApiConfig } from "../config";
import { Database } from "../database/database";
import { AllocationService } from "../inventory/allocation.service";
import { DeliveryConfigService } from "../delivery-config/delivery-config.service";
import { ApiProblem, ApiRequest } from "../http/errors";
import type { CheckoutPrincipal } from "../commerce-identity/checkout-principal.service";
import { PaymentPolicyService } from "../payments/payment-policy.service";
import { ShipmentPlanningService } from "../logistics/shipment-planning.service";
import { checkoutRequestHash, normalizeGhanaPhone, roundLineTotalMinor, validateCheckoutContact, validateCheckoutLines } from "./checkout.values";
import { VerificationCodeService } from "./verification-code.service";
import { customerDestinationFingerprint } from "../notifications/customer-message-crypto";
import { normalizeOrderEmail } from "../notifications/order-email-policy";

const electronic = new Set(["electronic","mobile_money","card_hosted","bank_transfer"]);
@Injectable()
export class CheckoutCommandService {
  constructor(private readonly db:Database,@Inject(API_CONFIG) private readonly config:ApiConfig,private readonly allocation:AllocationService,private readonly delivery:DeliveryConfigService,private readonly verification:VerificationCodeService,private readonly paymentPolicy:PaymentPolicyService,private readonly shipmentPlanning:ShipmentPlanningService) {}
  private commerce(){ if(!this.config.commerce) throw new ApiProblem(503,"UNAVAILABLE","Commerce is not configured."); return this.config.commerce; }
  private async replay(tx:Prisma.TransactionClient,actorScope:string,key:string,hash:string):Promise<CompleteOrderResponse|null>{
    const row=await tx.idempotency.findUnique({where:{actorId_operation_key:{actorId:actorScope,operation:"checkout.complete",key}}});
    if(!row)return null; if(row.requestHash!==hash)throw new ApiProblem(409,"IDEMPOTENCY_CONFLICT","Idempotency key was already used with different checkout input.");
    const o=row.outcome as {orderId:string;reference:string;paymentRequired:boolean;verificationKeyVersion:number};
    return {orderId:o.orderId,reference:o.reference,paymentRequired:o.paymentRequired,verificationCode:this.verification.codeFor(o.orderId,o.verificationKeyVersion)};
  }
  async complete(req:ApiRequest,principal:CheckoutPrincipal,input:CompleteOrderRequest,key:string):Promise<CompleteOrderResponse>{
    const commerce=this.commerce(); validateCheckoutContact(input);
    const destinationKind = input.destinationKind ?? "doorstep";
    if (input.fulfilment === "collection" && (input.destinationKind || input.finalPickupNodeId))
      throw new ApiProblem(400, "VALIDATION_FAILED", "Source collection cannot specify a remote pickup destination.");
    if (destinationKind === "pickup_point" && !input.finalPickupNodeId)
      throw new ApiProblem(400, "VALIDATION_FAILED", "Select a configured pickup centre.");
    if (destinationKind === "doorstep" && input.finalPickupNodeId)
      throw new ApiProblem(400, "VALIDATION_FAILED", "Pickup node is not valid for doorstep delivery.");
    if (destinationKind === "pickup_point" && !this.config.customerPickupEnabled)
      throw new ApiProblem(503, "UNAVAILABLE", "Remote customer pickup is not enabled.");
    if(principal.kind==="customer" && input.customerId && input.customerId!==principal.userId) throw new ApiProblem(403,"FORBIDDEN","Customer ownership does not match authenticated identity.");
    if(principal.kind==="guest" && input.customerId) throw new ApiProblem(403,"FORBIDDEN","Guest checkout cannot claim a customer identity.");
    const hash=checkoutRequestHash(input);
    return this.db.$transaction(async tx=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([principal.actorScope,"checkout.complete",key])},0))`;
      const replay=await this.replay(tx,principal.actorScope,key,hash); if(replay)return replay;
      await assertCommercialAdmission(this.config,"storefront");
      if(input.emailUpdatesOptIn===true && process.env.CUSTOMER_ORDER_EMAIL_CONSENT_ENABLED!=="true")
        throw new ApiProblem(503,"FEATURE_DISABLED","Order email updates are not available yet.");
      const location=await tx.location.findUnique({where:{id:commerce.locationId},select:{active:true}});
      if(!location?.active) throw new ApiProblem(503,"UNAVAILABLE","Commerce stock location is unavailable.");
      const ids=[...new Set(input.lines.map(x=>x.variantId))];
      await lockSalePublication(tx,ids);
      const variants=await tx.variant.findMany({where:{id:{in:ids},active:true,product:{published:true,category:{active:true}}},include:{product:true}});
      if(variants.length!==ids.length)throw new ApiProblem(404,"NOT_FOUND","One or more products are unavailable.");
      const byId=new Map(variants.map(v=>[v.id,v])); validateCheckoutLines(input.lines,new Map(variants.map(v=>[v.id,v.unit])));
      let zone:null|Awaited<ReturnType<DeliveryConfigService["requireZone"]>>=null; let address:GuestAddressInput|null=null;
      if(input.fulfilment==="collection"){
        if(input.zoneId||input.slotId||input.addressId||input.guestAddress)throw new ApiProblem(400,"VALIDATION_FAILED","Collection checkout cannot include delivery configuration.");
        if(input.paymentMethod==="cash_on_delivery")throw new ApiProblem(400,"VALIDATION_FAILED","Cash on delivery requires delivery fulfilment.");
      }else{
        if(!input.zoneId)throw new ApiProblem(400,"VALIDATION_FAILED","Delivery zone is required."); zone=await this.delivery.requireZone(tx,input.zoneId);
        if(input.paymentMethod==="cash_counter")throw new ApiProblem(400,"VALIDATION_FAILED","Cash counter payment requires collection.");
        if(input.paymentMethod==="cash_on_delivery"&&!zone.codEnabled)throw new ApiProblem(400,"VALIDATION_FAILED","Cash on delivery is unavailable for this zone.");
        if(destinationKind==="pickup_point"&&input.paymentMethod==="cash_on_delivery")
          throw new ApiProblem(400,"VALIDATION_FAILED","Cash-on-delivery is not supported at remote pickup centres.");
        if(zone.slotPolicy==="required"&&!input.slotId)throw new ApiProblem(400,"VALIDATION_FAILED","A delivery slot is required for this zone.");
        if(zone.slotPolicy==="none"&&input.slotId)throw new ApiProblem(400,"VALIDATION_FAILED","This zone does not accept delivery slots.");
        if(destinationKind==="pickup_point" && (input.addressId || input.guestAddress))
          throw new ApiProblem(400,"VALIDATION_FAILED","Remote pickup uses the chosen pickup centre, not a delivery address.");
        if(destinationKind==="doorstep" && Boolean(input.addressId)===Boolean(input.guestAddress))
          throw new ApiProblem(400,"VALIDATION_FAILED","Exactly one delivery address source is required.");
        if(destinationKind==="pickup_point"){
          address=null;
        }else if(input.addressId){
          if(principal.kind!=="customer")throw new ApiProblem(403,"FORBIDDEN","Guest checkout cannot use a saved customer address.");
          const saved=await tx.customerAddress.findUnique({where:{id:input.addressId}}); if(!saved)throw new ApiProblem(404,"NOT_FOUND","Delivery address not found."); if(saved.userId!==principal.userId)throw new ApiProblem(403,"FORBIDDEN","Delivery address belongs to another customer.");
          address={label:saved.label,recipientName:saved.recipientName,phone:saved.phone,locality:saved.locality,street:saved.street,landmark:saved.landmark??undefined,ghanaPostGps:saved.ghanaPostGps??undefined};
        }else address=input.guestAddress!;
      }
      if(input.paymentMethod==="electronic") this.paymentPolicy.resolveElectronicMethod();
      else if(electronic.has(input.paymentMethod)) this.paymentPolicy.assertElectronicMethodAvailable(input.paymentMethod as ElectronicPaymentMethod);
      const lines=input.lines.map(line=>{const v=byId.get(line.variantId)!;return {id:randomUUID(),variantId:v.id,productId:v.productId,productName:v.product.name,variantName:v.name,unit:v.unit,quantity:new Prisma.Decimal(line.quantity).toString(),unitPriceMinor:v.priceMinor,lineTotalMinor:roundLineTotalMinor(v.priceMinor,line.quantity)};});
      const subtotalMinor=lines.reduce((n,l)=>n+l.lineTotalMinor,0);
      let deliveryFeeMinor=zone?.feeMinor??0;
      let pickupSnapshot: {
        nodeId:string; name:string; locality:string|null; region:string|null;
        addressLine:string|null; ghanaPostGps:string|null; directions:string|null;
        contact:string|null; feeBasis:"zone_delivery"|"centre_pickup"; feeMinor:number;
      }|null=null;
      if (destinationKind==="pickup_point") {
        // Hold a shared row lock through order price/route/snapshot creation so
        // a simultaneous admin fee change cannot produce inconsistent proof.
        type PickupNode = { id:string; kind:string; active:boolean; customerVisible:boolean;
          publicName:string; locality:string|null; region:string|null; addressLine:string|null;
          ghanaPostGps:string|null; publicDirections:string|null; publicContact:string|null;
          pickupFeeMinor:number|null; };
        const [node]=await tx.$queryRaw<PickupNode[]>`SELECT id,kind,active,"customerVisible","publicName",
          locality,region,"addressLine","ghanaPostGps","publicDirections","publicContact","pickupFeeMinor"
          FROM "LogisticsNode" WHERE id=${input.finalPickupNodeId!} FOR SHARE`;
        if (!node||!node.active||!node.customerVisible||node.kind!=="pickup_point")
          throw new ApiProblem(422,"LOGISTICS_ROUTE_NOT_CONFIGURED","The chosen pickup centre is not available.");
        deliveryFeeMinor=node.pickupFeeMinor??zone!.feeMinor;
        if (input.expectedDeliveryFeeMinor!==deliveryFeeMinor)
          throw new ApiProblem(409,"PICKUP_FEE_CHANGED","Pickup transport price has changed. Refresh your checkout before continuing.",
            {currentFeeMinor:deliveryFeeMinor});
        pickupSnapshot={
          nodeId:node.id,name:node.publicName,locality:node.locality,region:node.region,
          addressLine:node.addressLine,ghanaPostGps:node.ghanaPostGps,
          directions:node.publicDirections,contact:node.publicContact,
          feeBasis:node.pickupFeeMinor===null?"zone_delivery":"centre_pickup",
          feeMinor:deliveryFeeMinor,
        };
      }
      // Prices and fees remain server-owned. Reject changed accepted amounts
      // before creating orders, reservations, payment attempts or replay state.
      if (input.expectedPrice && (input.expectedPrice.subtotalMinor !== subtotalMinor || input.expectedPrice.deliveryFeeMinor !== deliveryFeeMinor))
        throw new ApiProblem(409, "CHECKOUT_PRICE_CHANGED", "Checkout prices changed. Review the updated total before placing your order.",
          { subtotalMinor, deliveryFeeMinor, totalMinor: subtotalMinor + deliveryFeeMinor });
      if(zone&&subtotalMinor<zone.minimumOrderMinor)throw new ApiProblem(422,"RULE_VIOLATION","Delivery minimum order has not been met.",{minimumOrderMinor:zone.minimumOrderMinor,subtotalMinor});
      const orderId=randomUUID(); const reference=`VG-${randomUUID().replaceAll("-","").slice(0,12).toUpperCase()}`; const keyVersion=commerce.verificationActiveKeyVersion; const code=this.verification.codeFor(orderId,keyVersion); const codeHash=this.verification.digestFor(orderId,code,keyVersion); const paymentRequired=electronic.has(input.paymentMethod); const expiryMinutes=paymentRequired?commerce.paymentHoldMinutes:commerce.offlineHoldMinutes; const expiresAt=new Date(Date.now()+expiryMinutes*60000);
      let customerEmail=input.customerEmail?.trim().toLowerCase();
      if(!customerEmail&&principal.kind==="customer"){const owner=await tx.user.findUnique({where:{id:principal.userId},select:{email:true}}); customerEmail=owner?.email?.trim().toLowerCase()??undefined;}
      await tx.order.create({data:{id:orderId,reference,marketCountry:"GH",currency:"GHS",sourceLocationId:commerce.locationId,customerUserId:principal.kind==="customer"?principal.userId:null,guestSessionId:principal.kind==="guest"?principal.guestSessionId:null,customerName:input.customerName.trim(),customerPhone:normalizeGhanaPhone(input.customerPhone),customerEmail,fulfilment:input.fulfilment,zoneId:zone?.id,slotId:input.slotId,paymentMethod:input.paymentMethod,paymentStatus:paymentRequired?"pending":"unpaid",fulfilmentStatus:"awaiting_confirmation",deliveryStatus:"unassigned",subtotalMinor,discountMinor:0,deliveryFeeMinor,totalMinor:subtotalMinor+deliveryFeeMinor,verificationKeyVersion:keyVersion,verificationCodeHash:codeHash,note:input.note?.trim()||null,lines:{create:lines.map(l=>({...l,id:l.id}))}}});
      if(input.emailUpdatesOptIn===true){
        const destination=normalizeOrderEmail(input.customerEmail);
        if(!destination||destination!==customerEmail)throw new ApiProblem(400,"VALIDATION_FAILED","Email preference requires the exact checkout address.");
        await tx.orderEmailConsent.create({data:{orderId,recipientFingerprint:customerDestinationFingerprint(destination),policyVersion:"order-email-v1"}});
      }
      if (input.smsUpdatesOptIn === true) await tx.orderSmsConsent.create({data:{orderId,recipientFingerprint:customerDestinationFingerprint(normalizeGhanaPhone(input.customerPhone)),policyVersion:"order-sms-v1"}});
      if(address)await tx.orderDeliveryAddress.create({data:{orderId,label:address.label?.trim()||"Delivery",recipientName:address.recipientName.trim(),phone:normalizeGhanaPhone(address.phone),locality:address.locality.trim(),street:address.street.trim(),landmark:address.landmark?.trim()||null,ghanaPostGps:address.ghanaPostGps?.trim().toUpperCase()||null}});
      if(this.config.shipmentExecutionEnabled && input.fulfilment==="delivery") await this.shipmentPlanning.planInTransaction(
        tx,orderId,{destinationKind, ...(destinationKind==="pickup_point"?{finalPickupNodeId:input.finalPickupNodeId}:{})},
        {actorId:principal.actorId,requestId:req.requestId});
      try {
      await this.allocation.create(tx,{claimType:"order",claimId:orderId,locationId:commerce.locationId,expiresAt,actorId:principal.actorId,requestId:req.requestId,lines:lines.map(l=>({claimLineId:l.id,variantId:l.variantId,quantity:l.quantity}))});
      } catch (error) {
        if (error instanceof ApiProblem) {
          const problem=error.getResponse() as {code?:string;details?:{conflicts?:{variantId:string;requested:string;available:string}[]}};
          if (problem.code==="OUT_OF_STOCK" && Array.isArray(problem.details?.conflicts)) {
            const conflicts=problem.details.conflicts.map(conflict=>{
              const variant=byId.get(conflict.variantId);
              return {...conflict,productName:variant?.product.name??"Unavailable item",variantName:variant?.name??""};
            });
            // The allocation and order creation share one transaction. Throwing
            // preserves rollback; never create or charge a reduced basket.
            throw new ApiProblem(409,"OUT_OF_STOCK","Stock changed while you were shopping. Review the available quantities and adjust your cart.",{conflicts});
          }
        }
        throw error;
      }
      if(input.slotId)await this.delivery.lockAndBookSlot(tx,{orderId,zoneId:zone!.id,slotId:input.slotId,now:new Date()},{actorId:principal.actorId,requestId:req.requestId});
      if (pickupSnapshot) {
        const slot=input.slotId?await tx.deliverySlot.findUnique({where:{id:input.slotId},select:{startsAt:true,endsAt:true}}):null;
        await tx.orderPickupSnapshot.create({data:{
          orderId,...pickupSnapshot,transportWindowStart:slot?.startsAt??null,transportWindowEnd:slot?.endsAt??null,
        }});
      }
      await tx.orderEvent.create({data:{orderId,actorKind:principal.kind,actorId:principal.actorId,action:"order.created",toStatus:"awaiting_confirmation",note:input.note?.trim()||null,customerSafe:true}});
      await tx.auditEvent.create({data:{actorId:principal.actorId,action:"order.created",entityId:orderId,requestId:req.requestId,details:{reference,fulfilment:input.fulfilment,paymentMethod:input.paymentMethod,variantIds:lines.map(l=>l.variantId)}}});
      await tx.outboxEvent.create({data:{type:"order.created",aggregateId:orderId,payload:{orderId,reference,fulfilment:input.fulfilment,paymentMethod:input.paymentMethod}}});
      await tx.idempotency.create({data:{actorId:principal.actorScope,operation:"checkout.complete",key,requestHash:hash,outcome:{orderId,reference,paymentRequired,verificationKeyVersion:keyVersion}}});
      return {orderId,reference,verificationCode:code,paymentRequired};
    },{timeout:15000});
  }
}
