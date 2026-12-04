import test from "node:test";
import assert from "node:assert/strict";
import { AccessGuard } from "../src/identity/access.guard";
import { ApiProblem } from "../src/http/errors";
import { hasPermission, type PermissionName } from "../src/identity/permissions";

const roles = ["admin", "inventory_manager", "cashier", "customer", "rider"] as const;
const permissions = [
  "inventory.read",
  "inventory.receive",
  "inventory.adjust.request",
  "inventory.adjust.approve",
  "catalog.category.create",
  "catalog.product.create",
  "catalog.media.read",
  "catalog.media.generate",
  "catalog.media.upload",
  "catalog.media.approve",
  "catalog.media.publish",
] as const satisfies readonly PermissionName[];
const inventoryManagerPermissions = new Set<PermissionName>([
  "inventory.read",
  "inventory.receive",
  "inventory.adjust.request",
  "catalog.media.read",
  "catalog.media.generate",
  "catalog.media.upload",
]);

test("persisted-role permission matrix is explicit and deny-by-default", () => {
  for (const role of roles) {
    for (const permission of permissions) {
      const expected = role === "admin"
        ? true
        : role === "inventory_manager"
          ? inventoryManagerPermissions.has(permission)
          : false;
      assert.equal(hasPermission(role, permission), expected, `${role}:${permission}`);
    }
  }
  for (const unknownRole of ["owner_admin", "operations_manager", "finance_reviewer", "picker_packer", "dispatcher", "", "ADMIN"]) {
    for (const permission of permissions)
      assert.equal(hasPermission(unknownRole, permission), false, `${unknownRole}:${permission}`);
  }
});

test("AccessGuard authenticates before enforcing handler permission metadata", async () => {
  const actor = { id: "staff-1", role: "cashier", locationIds: ["branch-a"] };
  const req = {} as Record<string, unknown>;
  let authenticated = false;
  const guard = new AccessGuard(
    { authenticate: async () => { authenticated = true; return { actor }; } } as never,
    { getAllAndOverride: () => "inventory.adjust.approve" } as never,
  );
  const context = {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as never;
  await assert.rejects(guard.canActivate(context), (error: unknown) =>
    error instanceof ApiProblem && error.getStatus() === 403 && (error.getResponse() as { code?: string }).code === "FORBIDDEN");
  assert.equal(authenticated, true);
  assert.deepEqual(req.actor, actor);
});

test("AccessGuard allows only the role granted the requested permission", async () => {
  for (const role of roles) {
    const guard = new AccessGuard(
      { authenticate: async () => ({ actor: { id: `actor-${role}`, role, locationIds: [] } }) } as never,
      { getAllAndOverride: () => "inventory.read" } as never,
    );
    const context = {
      switchToHttp: () => ({ getRequest: () => ({}) }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as never;
    if (role === "admin" || role === "inventory_manager")
      assert.equal(await guard.canActivate(context), true, role);
    else
      await assert.rejects(guard.canActivate(context), (error: unknown) =>
        error instanceof ApiProblem && error.getStatus() === 403, role);
  }
});
