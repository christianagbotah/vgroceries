import { Module } from "@nestjs/common";
import { DeliveryConfigController } from "./delivery-config.controller";
import { DeliveryConfigService } from "./delivery-config.service";
import { DeliverySlotAdminService } from "./delivery-slot-admin.service";
import {AdminDeliveryScheduleController} from "./admin-delivery-schedule.controller";
@Module({ controllers: [DeliveryConfigController,AdminDeliveryScheduleController], providers: [DeliveryConfigService,DeliverySlotAdminService], exports: [DeliveryConfigService] })
export class DeliveryConfigModule {}
