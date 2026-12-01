import { Module } from "@nestjs/common";
import { DeliveryConfigController } from "./delivery-config.controller";
import { DeliveryConfigService } from "./delivery-config.service";
import { DeliverySlotAdminService } from "./delivery-slot-admin.service";
@Module({ controllers: [DeliveryConfigController], providers: [DeliveryConfigService,DeliverySlotAdminService], exports: [DeliveryConfigService] })
export class DeliveryConfigModule {}
