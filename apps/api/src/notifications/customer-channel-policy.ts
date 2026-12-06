import {legacyMessageBrand,messageHeaderName,messageSmsName,type MessageBrand} from "./message-brand";
/** Provider-independent customer messaging policy. No network calls are made here. */
export type CustomerChannel = "sms" | "email" | "whatsapp";
export type CustomerMessageEvent = "order.created" | "payment.succeeded" | "payment.pending" | "payment.failed" | "payment.expired" | "payment.requires_review" |
  "fulfilment.confirmed" | "fulfilment.picking_started" | "fulfilment.packed" | "fulfilment.handed_over" | "delivery.out_for_delivery" |
  "delivery.delivered" | "delivery.failed" | "order.cancelled" | "refund.succeeded";

export interface CustomerChannelPreferences {
  smsEnabled: boolean;
  emailEnabled: boolean;
  whatsappOptedIn: boolean;
}

export function channelsForCustomer(
  contact: { phone?: string | null; email?: string | null },
  preferences: CustomerChannelPreferences,
): CustomerChannel[] {
  const channels: CustomerChannel[] = [];
  if (contact.phone?.trim() && preferences.smsEnabled) channels.push("sms");
  if (contact.email?.trim() && preferences.emailEnabled) channels.push("email");
  // WhatsApp requires explicit, recorded customer opt-in; a phone number is not consent.
  if (contact.phone?.trim() && preferences.whatsappOptedIn) channels.push("whatsapp");
  return channels;
}

/** Stable deduplication identifier for an event/channel/recipient delivery. */
export function customerDeliveryKey(eventId: string, channel: CustomerChannel, recipientId: string): string {
  // Colon-separated keys must reject delimiter injection to remain collision-free.
  // Preserve the existing key format for valid persisted delivery identities.
  if (![eventId, recipientId].every(value => typeof value === "string" && value.trim() === value && value.length > 0 && !value.includes(":") && !/[\u0000-\u001f\u007f]/.test(value))) {
    throw new Error("Invalid delivery identity.");
  }
  return `${eventId}:${channel}:${recipientId}`;
}

/** Keep the SMS body GSM-friendly; the cedi symbol can break some gateways. */
export function customerMessage(
  event: CustomerMessageEvent,
  reference: string,
  amountMinor?: number,
  fulfilmentStatus?: string,
  brand:MessageBrand=legacyMessageBrand,
): { subject: string; body: string } {
  if (!/^VG-[A-Z0-9]{8,32}$/.test(reference)) throw new Error("Invalid order reference.");
  const amount = amountMinor === undefined ? "" :
    (Number.isSafeInteger(amountMinor) && amountMinor >= 0
      ? ` GHS ${(amountMinor / 100).toFixed(2)}.`
      : (() => { throw new Error("Invalid amount."); })());
  const tracking = ` Track: ${brand.origin}/track?reference=${reference}`;
  const header=messageHeaderName(brand),name=messageSmsName(brand);
  switch (event) {
    case "order.created": return { subject: `${header} - Order received`, body: `${name}: We received order ${reference}.${tracking}` };
    case "payment.succeeded": return { subject: `${header} - Payment confirmed`, body: `${name}: Payment confirmed for ${reference}.${amount}${tracking}` };
    case "payment.pending": return { subject: `${header} - Payment pending`, body: `${name}: Payment for ${reference} is awaiting confirmation. If already debited, do not pay again.${tracking}` };
    case "payment.failed": return { subject: `${header} - Payment unsuccessful`, body: `${name}: Payment for ${reference} was unsuccessful. Check your existing order. If debited, contact support before retrying.${tracking}` };
    case "payment.expired": return { subject: `${header} - Payment expired`, body: `${name}: Payment request for ${reference} expired. Check your existing order before retrying. If debited, contact support.${tracking}` };
    case "payment.requires_review": return { subject: `${header} - Payment under review`, body: `${name}: Payment for ${reference} is under review. Do not pay again until the issue is resolved.${tracking}` };
    case "fulfilment.confirmed": return { subject: `${header} - Order confirmed`, body: `${name}: Order ${reference} was confirmed for preparation.${tracking}` };
    case "fulfilment.picking_started": return fulfilmentStatus && fulfilmentStatus !== "picking"
      ? { subject: `${header} - Preparation started`, body: `${name}: Preparation started for order ${reference}. Check tracking for the latest status.${tracking}` }
      : { subject: `${header} - Preparing your order`, body: `${name}: We are preparing order ${reference}.${tracking}` };
    case "fulfilment.packed": return fulfilmentStatus === "ready_for_collection"
      ? { subject: `${header} - Ready for collection`, body: `${name}: Order ${reference} is ready for collection.${tracking}` }
      : { subject: `${header} - Order packed`, body: `${name}: Order ${reference} was packed.${tracking}` };
    case "fulfilment.handed_over": return { subject: `${header} - Order collected`, body: `${name}: Order ${reference} has been collected. Thank you for shopping with us.${tracking}` };
    case "delivery.out_for_delivery": return { subject: `${header} - Out for delivery`, body: `${name}: Order ${reference} is out for delivery.${tracking}` };
    case "delivery.delivered": return { subject: `${header} - Delivered`, body: `${name}: Order ${reference} has been delivered.${tracking}` };
    case "delivery.failed": return { subject: `${header} - Delivery update`, body: `${name}: We could not complete delivery for ${reference}. Check your order for updates or contact support.${tracking}` };
    case "order.cancelled": return { subject: `${header} - Order cancelled`, body: `${name}: Order ${reference} was cancelled. Check tracking for updates.${tracking}` };
    case "refund.succeeded": return { subject: `${header} - Refund confirmed`, body: `${name}: Refund confirmed for order ${reference}.${amount}${tracking}` };
  }
}
