import { Module } from "@nestjs/common";
import { StaffManagementController } from "./staff-management.controller";
import { StaffManagementService } from "./staff-management.service";
import { CashierInvitationsController } from "./cashier-invitations.controller";
import { CashierInvitationsService } from "./cashier-invitations.service";

import {CareersController,RecruitmentController} from "./recruitment.controller";
import {RecruitmentService} from "./recruitment.service";

@Module({
  controllers: [StaffManagementController, CashierInvitationsController,CareersController,RecruitmentController],
  providers: [StaffManagementService, CashierInvitationsService,RecruitmentService],
})
export class StaffManagementModule {}
