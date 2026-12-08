import test from "node:test";
import assert from "node:assert/strict";
import { Reflector } from "@nestjs/core";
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


// Exercise actual Nest metadata resolution rather than duplicating it in a stub.
function guardedRequest(role: string, handlerPermission?: PermissionName, classPermission?: PermissionName) {
  const handler = () => undefined;
  class Controller {}
  if (handlerPermission !== undefined) Reflect.defineMetadata("permission", handlerPermission, handler);
  if (classPermission !== undefined) Reflect.defineMetadata("permission", classPermission, Controller);
  const actor = { id: "authenticated-staff", role, locationIds: ["branch-a"] };
  const req: Record<string, unknown> = {
    actor: { id: "forged-admin", role: "admin", locationIds: ["branch-b"] },
    sessionId: "forged-session",
  };
  const guard = new AccessGuard({
    authenticate: async () => ({ actor, sessionId: "verified-session", channel: "native" }),
  } as never, new Reflector());
  const context = {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler,
    getClass: () => Controller,
  } as never;
  return { guard, context, req, actor };
}

function forbidden(error: unknown) {
  return error instanceof ApiProblem && error.getStatus() === 403 &&
    (error.getResponse() as { code?: string }).code === "FORBIDDEN";
}

test("real AccessGuard enforces every declared permission against every persisted role", async () => {
  for (const role of roles) {
    for (const permission of permissions) {
      const expected = role === "admin" ||
        (role === "inventory_manager" && inventoryManagerPermissions.has(permission));
      const { guard, context, req, actor } = guardedRequest(role, permission);
      if (expected) {
        assert.equal(await guard.canActivate(context), true, `${role}:${permission}`);
      } else {
        await assert.rejects(guard.canActivate(context), forbidden, `${role}:${permission}`);
      }
      assert.deepEqual(req.actor, actor, "request actor must come from authentication");
      assert.equal(req.sessionId, "verified-session");
    }
  }
});

test("handler metadata takes precedence over controller metadata in both directions", async () => {
  const allowed = guardedRequest("inventory_manager", "inventory.read", "inventory.adjust.approve");
  assert.equal(await allowed.guard.canActivate(allowed.context), true);
  const denied = guardedRequest("inventory_manager", "inventory.adjust.approve", "inventory.read");
  await assert.rejects(denied.guard.canActivate(denied.context), forbidden);
  const inherited = guardedRequest("inventory_manager", undefined, "inventory.adjust.approve");
  await assert.rejects(inherited.guard.canActivate(inherited.context), forbidden);
});

test("unknown roles and unrecognized runtime permission metadata fail closed", async () => {
  for (const role of ["owner_admin", "ADMIN", "dispatcher", ""]) {
    const subject = guardedRequest(role, "inventory.read");
    await assert.rejects(subject.guard.canActivate(subject.context), forbidden);
  }
  for (const role of roles) {
    const subject = guardedRequest(role, "inventory.unknown" as PermissionName);
    await assert.rejects(subject.guard.canActivate(subject.context), forbidden);
  }
});

test("authentication failure prevents permission resolution even with forged admin request fields", async () => {
  for (const status of [401, 403] as const) {
    const error = new ApiProblem(status, status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN", "Rejected session.");
    let metadataReads = 0;
    const req = { actor: { id: "forged", role: "admin" } };
    const guard = new AccessGuard({
      authenticate: async () => { throw error; },
    } as never, {
      getAllAndOverride: () => { metadataReads += 1; return "inventory.read"; },
    } as never);
    const context = {
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as never;
    await assert.rejects(guard.canActivate(context), (received: unknown) => received === error);
    assert.equal(metadataReads, 0);
  }
});

test("authentication-only routes still require a verified identity", async () => {
  const { guard, context, req, actor } = guardedRequest("customer");
  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(req.actor, actor);
  assert.equal(req.sessionId, "verified-session");
});
