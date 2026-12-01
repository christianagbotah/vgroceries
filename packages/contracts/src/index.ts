/**
 * Shared API contracts — public barrel.
 *
 * Everything a client (web today, React Native tomorrow) or the production
 * backend needs to speak the Variety Groceries service contract:
 *   - response/view types per business area,
 *   - canonical error codes + pagination + idempotency primitives,
 *   - zod request validation schemas (single source, reused server-side).
 *
 * FRAMEWORK-FREE ZONE: no Next.js / React / Prisma / mock-store imports.
 * Only pure types (src/types/domain.ts) and zod are allowed.
 */

export * from "./common";
export * from "./catalog";
export * from "./categories";
export * from "./catalog-media";
export * from "./checkout";
export * from "./payments";
export * from "./refunds";
export * from "./fulfilment";
export * from "./account";
export * from "./notifications";
export * from "./returns";
export * from "./inventory";
export * from "./pos";
export * from "./cashier-tills";
export * from "./cashier-workspace";
export * from "./pos-customers";
export * from "./staff-management";
export * from "./password-recovery";
export * from "./inventory-adjustments";
export * from "./pos-quote";
export * from "./pos-holds";
export * from "./pos-cash-sales";
export * from "./pos-till-reconciliation";
export * from "./dispatch";
export * from "./logistics";
export * from "./rider";
export * from "./ai";
export * from "./staff";
export * from "./cms";
export * from "./validation";

export * from "./identity";
export * from "./foundation";

export * from "./endpoints";
export * from "./pickup-appointments";
export * from "./pickup-attendance";
export * from "./physical-returns";

export * from "./customer-return-claims";
export * from "./business-contact";

export * from "./business-identity";

export * from "./order-notes";

export * from "./branch-market-draft";
export * from "./market-payment-eligibility";

export * from "./branch-merchant-draft";

export * from "./market-money";

export * from "./recruitment";

export * from "./procurement";

export * from './transfer-financial-reconciliation';
export type {InternalTransferRow} from './internal-transfers';

export * from "./transfer-journal";
export {internalTransferListSchema} from "./internal-transfers";

export * from "./transfer-custody";

export * from "./transfer-journal-report";

export * from "./transfer-event-journal";

export * from "./transfer-custody-journal";

export * from "./delivery-slot-schedule";

export * from "./catalogue-launch-review";

export * from "./product-media-alt-text";

export * from "./operational-evidence";
