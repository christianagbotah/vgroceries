import {Module} from "@nestjs/common";
import {AdminSuppliersController} from "./admin-suppliers.controller";
import {AdminSuppliersService} from "./admin-suppliers.service";
import {AdminPurchasesController} from "./admin-purchases.controller";
import {AdminPurchasesService} from "./admin-purchases.service";
@Module({controllers:[AdminSuppliersController,AdminPurchasesController],providers:[AdminSuppliersService,AdminPurchasesService]})
export class AdminSuppliersModule {}
