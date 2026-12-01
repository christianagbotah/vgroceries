import {z} from "zod";

const id=z.string().trim().min(1).max(128);
const utcMinute=z.iso.datetime().refine(v=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(?:\.000)?Z$/.test(v),"Use a Ghana UTC minute");
const capacity=z.number().int().min(1).max(1000);
const evidence={note:z.string().trim().min(8).max(500).refine(v=>!/[\u0000-\u001f\u007f]/.test(v)),confirmedCapacity:z.literal(true)};
export const deliverySlotScheduleCommandSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("schedule"),zoneId:id,startsAt:utcMinute,endsAt:utcMinute,capacity,...evidence}),
 z.strictObject({action:z.literal("retire"),zoneId:id,slotId:id,expectedCapacity:capacity,...evidence}),
]);
export type DeliverySlotScheduleCommand=z.infer<typeof deliverySlotScheduleCommandSchema>;
export const deliverySlotScheduleRowSchema=z.strictObject({id,zoneId:id,startsAt:z.iso.datetime(),endsAt:z.iso.datetime(),capacity:z.number().int().nonnegative(),active:z.boolean(),activeBookings:z.number().int().nonnegative()});
export const deliverySlotScheduleWorkspaceSchema=z.strictObject({zoneId:id,zoneName:id,zoneActive:z.boolean(),slotPolicy:z.enum(["required","optional","none"]),serviceHours:z.string(),slotsPerDay:z.number().int().nonnegative(),commandsEnabled:z.boolean(),page:z.number().int().min(1).max(1000),rows:z.array(deliverySlotScheduleRowSchema).max(50),nextPage:z.boolean(),limitReached:z.boolean()});
export type DeliverySlotScheduleWorkspace=z.infer<typeof deliverySlotScheduleWorkspaceSchema>;
export const deliverySlotScheduleOutcomeSchema=z.strictObject({slotId:id,zoneId:id,action:z.enum(["schedule","retire"]),capacity,active:z.boolean()});
export type DeliverySlotScheduleOutcome=z.infer<typeof deliverySlotScheduleOutcomeSchema>;
