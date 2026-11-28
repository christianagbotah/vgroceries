import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Database } from "../database/database";
import { ApiProblem } from "../http/errors";
import type { ManageCashierRequest } from "@variety/contracts";

const managedRoles = ["admin", "inventory_manager", "cashier", "rider"] as const;
const employeeSelection = {
  id: true, name: true, email: true, phone: true, role: true,
  active: true, createdAt: true, locations: { select: { locationId: true } },
  staffInvitation: { select: { acceptedAt: true, revokedAt: true, expiresAt: true } },
} satisfies Prisma.UserSelect;

type StaffRecord = Prisma.UserGetPayload<{ select: typeof employeeSelection }>;
function invitationStatus(user: StaffRecord) {
  const invitation = user.staffInvitation;
  if (!invitation) return "not_applicable";
  if (invitation.acceptedAt) return "accepted";
  if (invitation.revokedAt) return "revoked";
  if (invitation.expiresAt.getTime() <= Date.now()) return "expired";
  return "pending";
}
function project(user: StaffRecord) {
  return {
    id: user.id, name: user.name, email: user.email, phone: user.phone,
    role: user.role, active: user.active, createdAt: user.createdAt.toISOString(),
    locationIds: user.locations.map(x => x.locationId).sort(),
    invitationStatus: invitationStatus(user),
    invitationExpiresAt: user.staffInvitation?.expiresAt.toISOString() ?? null,
  };
}

export function canManageLocationAction(role: string, action: ManageCashierRequest["action"]): boolean {
  return role === "cashier" || (role === "inventory_manager" && action === "assign_locations");
}

@Injectable()
export class StaffManagementService {
  constructor(private readonly db: Database) {}

  async list() {
    const [staff, locations] = await Promise.all([
      this.db.user.findMany({
        where: { role: { in: [...managedRoles] } },
        select: employeeSelection, orderBy: [{ name: "asc" }, { id: "asc" }], take: 501,
      }),
      this.db.location.findMany({
        select: { id: true, name: true, active: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: 500,
      }),
    ]);
    return {
      staff: staff.slice(0, 500).map(project),
      locations,
      capped: staff.length > 500,
    };
  }

  private async assertActiveLocations(
    tx: Prisma.TransactionClient,
    ids: string[],
  ) {
    const matches = await tx.location.count({
      where: { id: { in: ids }, active: true },
    });
    if (matches !== ids.length)
      throw new ApiProblem(400, "INVALID_LOCATION", "Select only existing, active branches.");
  }

  async manage(adminId: string, requestId: string, staffId: string, body: ManageCashierRequest) {
    if (staffId === adminId)
      throw new ApiProblem(403, "FORBIDDEN", "You cannot manage your own administrator account here.");
    // Location reassignment is allowed for existing cashiers and inventory
    // managers. Activation remains cashier-specific; no role escalation.
    const current = await this.db.user.findUnique({
      where: { id: staffId }, select: { id: true, role: true, active: true },
    });
    if (!current || !canManageLocationAction(current.role, body.action))
      throw new ApiProblem(404, "NOT_FOUND", "Eligible staff account not found.");

    return this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "StaffInvitation" WHERE "userId"=${staffId} FOR UPDATE`;
      // Lock the row to serialize competing activation, branch and password
      // changes. Re-check the target role while locked.
      const records = await tx.$queryRaw<Array<{ role: string; active: boolean }>>`
        SELECT role::text AS role, active FROM "User"
        WHERE id=${staffId} FOR UPDATE
      `;
      const lockedRole = records[0]?.role;
      if (!lockedRole || !canManageLocationAction(lockedRole, body.action))
        throw new ApiProblem(404, "NOT_FOUND", "Eligible staff account not found.");

      if (body.action === "set_active" && body.active) {
        const invitation = await tx.staffInvitation.findUnique({
          where: { userId: staffId },
          select: { acceptedAt: true },
        });
        if (invitation && !invitation.acceptedAt)
          throw new ApiProblem(409, "INVITATION_PENDING",
            "This cashier must redeem the one-time invitation before activation or password changes.");
      }
      if (body.action === "assign_locations") {
        const invitation=await tx.staffInvitation.findUnique({where:{userId:staffId},select:{acceptedAt:true}});
        if(invitation&&!invitation.acceptedAt){
          const direct=await tx.directStaffHire.findUnique({where:{userId:staffId},select:{locationId:true}});
          const candidate=await tx.recruitmentApplication.findUnique({where:{hiredUserId:staffId},include:{vacancy:true}});
          if(direct||candidate)throw new ApiProblem(409,"RECRUITMENT_INVITATION","Pending recruitment invitations retain their approved branch.");
        }
        await this.assertActiveLocations(tx, body.locationIds);
        await tx.userLocation.deleteMany({ where: { userId: staffId } });
        await tx.userLocation.createMany({
          data: body.locationIds.map(locationId => ({ userId: staffId, locationId })),
        });
      } else if (body.action === "set_active") {
        if (!body.active) {
          const pending = await tx.staffInvitation.findUnique({
            where: { userId: staffId }, select: { acceptedAt: true },
          });
          if (pending && !pending.acceptedAt)
            await tx.staffInvitation.update({
              where: { userId: staffId }, data: { revokedAt: new Date() },
            });
        }
        if (body.active) {
          const grants = await tx.userLocation.count({
            where: { userId: staffId, location: { active: true } },
          });
          if (grants === 0)
            throw new ApiProblem(409, "NO_ACTIVE_BRANCH", "Assign an active branch before reactivating a cashier.");
        }
        await tx.user.update({ where: { id: staffId }, data: { active: body.active } });
      }

      // All credential/authorization changes revoke prior bearer and cookie
      // sessions. A fresh sign-in must load current branch grants.
      await tx.session.updateMany({
        where: { userId: staffId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditEvent.create({
        data: {
          actorId: adminId, action: "staff." + lockedRole + "_" + body.action,
          entityId: staffId, requestId,
          details: body.action === "assign_locations"
            ? { locationIds: body.locationIds }
            : { active: body.active },
        },
      });
      const updated = await tx.user.findUniqueOrThrow({
        where: { id: staffId }, select: employeeSelection,
      });
      return project(updated);
    });
  }
}
