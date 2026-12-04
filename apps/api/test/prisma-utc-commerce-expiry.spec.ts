import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { Database } from "../src/database/database";
import { readConfig } from "../src/config";
import { LogisticsRouteRuleService } from "../src/logistics/logistics-route-rule.service";
import { ShipmentPlanningService } from "../src/logistics/shipment-planning.service";
import { routeServices, publishedPickupWorkflow } from "./logistics-route-fixtures";

const digest = () => randomBytes(32).toString("hex");
const unique = () => randomUUID();

test("UTC Prisma deadlines hold for guest checkout, POS stock holds and inventory reservations", async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || new URL(databaseUrl).pathname !== "/variety_foundation_test")
    throw Error("UTC commerce deadline test requires the disposable foundation PostgreSQL database");

  const db = new Database(readConfig({
    DATABASE_URL: databaseUrl,
    WEB_ORIGINS: "http://localhost:3000",
    API_STOCK_LOCATION_ID: "loc_accra",
  }));
  const rollback = new Error("ROLLBACK_SYNTHETIC_UTC_COMMERCE_FIXTURES");

  try {
    await db.$connect();
    try {
      await db.$transaction(async tx => {
        const rows = await tx.$queryRawUnsafe<Array<{ timezone: string }>>(
          "SELECT current_setting('TimeZone') AS timezone",
        );
        assert.equal(rows[0]?.timezone, "UTC");

        const location = await tx.location.create({
          data: { id: "utc-test-" + unique(), name: "Synthetic UTC test location" },
        });
        const admin = await tx.user.create({
          data: {
            name: "Synthetic UTC test administrator", role: "admin", active: true,
            email: "utc-test-" + unique() + "@example.test", phone: "",
            passwordHash: "unusable-fixture-only",
          },
        });
        const category = await tx.category.create({
          data: { slug: "utc-test-" + unique(), name: "Synthetic UTC test category" },
        });
        const product = await tx.product.create({
          data: {
            slug: "utc-test-" + unique(), name: "Synthetic UTC test product",
            categoryId: category.id, tags: [],
          },
        });
        const variant = await tx.variant.create({
          data: {
            sku: "UTC-TEST-" + unique(), productId: product.id,
            name: "Synthetic unit", unit: "piece", priceMinor: 125,
          },
        });
        const position = await tx.stockPosition.create({
          data: { variantId: variant.id, locationId: location.id },
        });
        const lot = await tx.stockLot.create({
          data: {
            positionId: position.id, lotNumber: "UTC-TEST-" + unique(),
            quantity: "5.000",
          },
        });

        const guest = await tx.guestCheckoutSession.create({
          data: {
            tokenHash: digest(), csrfHash: digest(),
            expiresAt: new Date(Date.now() - 60_000),
          },
        });
        const reservation = await tx.reservation.create({
          data: {
            positionId: position.id, lotId: lot.id, claimType: "order",
            claimId: unique(), claimLineId: unique(),
            quantity: "1.000", expiresAt: new Date(Date.now() + 5 * 60_000),
          },
        });
        const till = await tx.cashierTillSession.create({
          data: {
            locationId: location.id, openedByUserId: admin.id,
            tillCode: "UTC_TEST_COUNTER", openingFloatMinor: 0,
          },
        });
        const hold = await tx.posStockHold.create({
          data: {
            locationId: location.id, tillSessionId: till.id,
            createdByUserId: admin.id, status: "held",
            subtotalMinor: 125, expiresAt: new Date(Date.now() + 2 * 60_000),
          },
        });

        // PostgreSQL's current wall clock (clock_timestamp, not a transaction-
        // frozen now()) must agree with intended JS deadlines.
        // A Prisma read-back alone can conceal a five-hour timestamp skew.
        const sql = [
          "SELECT",
          '(SELECT EXTRACT(EPOCH FROM ("expiresAt"-clock_timestamp()))::float8 FROM "GuestCheckoutSession" WHERE id=$1) AS guest_seconds,',
          '(SELECT EXTRACT(EPOCH FROM ("expiresAt"-clock_timestamp()))::float8 FROM "Reservation" WHERE id=$2) AS reservation_seconds,',
          '(SELECT EXTRACT(EPOCH FROM ("expiresAt"-clock_timestamp()))::float8 FROM "PosStockHold" WHERE id=$3) AS hold_seconds',
        ].join(" ");
        const timing = await tx.$queryRawUnsafe<Array<{
          guest_seconds: number;
          reservation_seconds: number;
          hold_seconds: number;
        }>>(sql, guest.id, reservation.id, hold.id);
        assert.equal(timing.length, 1);
        assert.ok(timing[0].guest_seconds >= -90 && timing[0].guest_seconds < 0,
          "Already-expired guest session must remain expired in SQL: " + timing[0].guest_seconds);
        assert.ok(timing[0].reservation_seconds > 0 && timing[0].reservation_seconds <= 300,
          "Inventory reservation must expire in <=5 minutes: " + timing[0].reservation_seconds);
        assert.ok(timing[0].hold_seconds > 0 && timing[0].hold_seconds <= 120,
          "POS stock hold must expire in <=2 minutes: " + timing[0].hold_seconds);

        assert.equal(await tx.guestCheckoutSession.count({
          where: { id: guest.id, expiresAt: { gt: new Date() } },
        }), 0);
        assert.equal(await tx.reservation.count({
          where: { id: reservation.id, state: "active", expiresAt: { gt: new Date() } },
        }), 1);
        assert.equal(await tx.posStockHold.count({
          where: { id: hold.id, status: "held", expiresAt: { gt: new Date() } },
        }), 1);

        // Always roll back: absolutely no synthetic stock, checkout, sale,
        // cashier or account rows survive even a successful test run.
        throw rollback;
      }, { timeout: 15_000 });
      assert.fail("Synthetic commerce fixtures must always be rolled back");
    } catch (error) {
      if (error !== rollback) throw error;
    }
  } finally {
    await db.$disconnect();
  }
});

test("UTC provider and internal transfer reservation deadlines preserve SQL instants and null semantics", async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || new URL(databaseUrl).pathname !== "/variety_foundation_test")
    throw Error("UTC provider and transfer deadline test requires the disposable foundation PostgreSQL database");
  const db = new Database(readConfig({
    DATABASE_URL: databaseUrl,
    WEB_ORIGINS: "http://localhost:3000",
    API_STOCK_LOCATION_ID: "loc_accra",
  }));
  const rollback = new Error("ROLLBACK_SYNTHETIC_PROVIDER_TRANSFER_DEADLINES");
  try {
    await db.$connect();
    try {
      await db.$transaction(async tx => {
        const clock = await tx.$queryRaw<Array<{ timezone: string; epoch_ms: number }>>`
          SELECT current_setting('TimeZone') AS timezone,
            (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::float8 AS epoch_ms
        `;
        assert.equal(clock[0].timezone, "UTC");
        const now = Math.floor(clock[0].epoch_ms);
        const customer = await tx.user.create({
          data: { name: "Synthetic UTC customer", role: "customer", active: true,
            email: unique() + "@example.test", passwordHash: "unusable-fixture-only" },
        });
        const source = await tx.location.create({ data: { id: unique(), name: "Synthetic UTC source" } });
        const destination = await tx.location.create({ data: { id: unique(), name: "Synthetic UTC destination" } });
        const createOrder = () => tx.order.create({
          data: {
            reference: "UTC-" + unique(), customerUserId: customer.id,
            customerName: "Synthetic UTC customer", customerPhone: "+233000000000",
            fulfilment: "collection", paymentMethod: "mobile_money", paymentStatus: "pending",
            fulfilmentStatus: "awaiting_confirmation", deliveryStatus: "unassigned",
            subtotalMinor: 125, totalMinor: 125, verificationKeyVersion: 1, verificationCodeHash: digest(),
          },
        });
        const order = await createOrder();
        const unspecified = await tx.paymentAttempt.create({
          data: { orderId: order.id, provider: "fake", method: "mobile_money",
            amountMinor: 125, merchantReference: unique() },
        });
        const requested = await tx.internalTransferRequest.create({
          data: { destinationId: destination.id, requestedBy: customer.id,
            requestKey: unique(), requestHash: digest(), note: "Synthetic request" },
        });
        assert.equal(unspecified.providerExpiresAt, null);
        assert.equal(requested.reservationExpiresAt, null);
        assert.equal(await tx.paymentAttempt.count({ where: { id: unspecified.id, providerExpiresAt: { lte: new Date(now) } } }), 0);
        assert.equal(await tx.internalTransferRequest.count({ where: { id: requested.id, reservationExpiresAt: { lte: new Date(now) } } }), 0);

        for (const deadline of [
          new Date(now - 60_000), new Date(now + 300_000),
          new Date("2026-03-08T06:59:59.123Z"), new Date("2026-03-08T07:00:00.456Z"),
          new Date("2026-11-01T05:30:00.789Z"), new Date("2026-11-01T06:30:00.789Z"),
        ]) {
          const paymentOrder = await createOrder();
          const payment = await tx.paymentAttempt.create({
            data: { orderId: paymentOrder.id, provider: "fake", method: "mobile_money",
              amountMinor: 125, merchantReference: unique(), providerExpiresAt: deadline },
          });
          const reservedAt = new Date(deadline.getTime() - 600_000);
          const transfer = await tx.internalTransferRequest.create({
            data: { destinationId: destination.id, sourceId: source.id,
              requestedBy: customer.id, requestKey: unique(), requestHash: digest(), note: "Synthetic request",
              status: "reserved", version: 3, decidedBy: customer.id,
              decidedAt: reservedAt, decisionNote: "Synthetic decision",
              reservedBy: customer.id, reservedAt, reservationExpiresAt: deadline,
              createdAt: reservedAt },
          });
          const rows = await tx.$queryRaw<Array<{ payment_ms: number; transfer_ms: number }>>`
            SELECT (EXTRACT(EPOCH FROM p."providerExpiresAt") * 1000)::float8 AS payment_ms,
              (EXTRACT(EPOCH FROM t."reservationExpiresAt") * 1000)::float8 AS transfer_ms
            FROM "PaymentAttempt" p, "InternalTransferRequest" t
            WHERE p.id = ${payment.id} AND t.id = ${transfer.id}
          `;
          assert.equal(rows.length, 1);
          assert.equal(rows[0].payment_ms, deadline.getTime());
          assert.equal(rows[0].transfer_ms, deadline.getTime());
          assert.equal(payment.providerExpiresAt?.toISOString(), deadline.toISOString());
          assert.equal(transfer.reservationExpiresAt?.toISOString(), deadline.toISOString());
          for (const delta of [-1, 0, 1]) {
            const at = new Date(deadline.getTime() + delta);
            const elapsed = delta >= 0 ? 1 : 0;
            assert.equal(await tx.paymentAttempt.count({ where: { id: payment.id, providerExpiresAt: { lte: at } } }), elapsed);
            assert.equal(await tx.internalTransferRequest.count({ where: { id: transfer.id, reservationExpiresAt: { lte: at } } }), elapsed);
          }
        }
        throw rollback;
      }, { timeout: 20_000 });
      assert.fail("Synthetic provider and transfer fixtures must always be rolled back");
    } catch (error) {
      if (error !== rollback) throw error;
    }
  } finally {
    await db.$disconnect();
  }
});


test("UTC Prisma preserves delivery and pickup windows across DST transitions", async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || new URL(databaseUrl).pathname !== "/variety_foundation_test")
    throw Error("UTC pickup-window test requires the disposable foundation PostgreSQL database");
  const db = new Database(readConfig({
    DATABASE_URL: databaseUrl,
    WEB_ORIGINS: "http://localhost:3000",
    API_STOCK_LOCATION_ID: "loc_accra",
  }));
  const rollback = new Error("ROLLBACK_SYNTHETIC_UTC_PICKUP_WINDOWS");

  try {
    await db.$connect();
    // Build a genuine published pickup route before the rollback-only order
    // transaction. The booking trigger requires a planned shipment whose
    // frozen route terminates at the same customer pickup centre.
    const logistics = routeServices(db);
    const routes = new LogisticsRouteRuleService(db);
    const planner = new ShipmentPlanningService(db, readConfig({
      DATABASE_URL: databaseUrl,
      WEB_ORIGINS: "http://localhost:3000",
      API_STOCK_LOCATION_ID: "loc_accra",
      COMMERCE_LOCATION_ID: "loc_accra",
      LOGISTICS_SHIPMENT_EXECUTION_ENABLED: "true",
    }), routes);
    const zone = await db.deliveryZone.create({ data: {
      id: unique(), name: "Synthetic UTC pickup zone", areas: ["Accra"],
      feeMinor: 0, minimumOrderMinor: 0, serviceHours: "08:00-20:00",
      cutoff: "17:00", slotsPerDay: 24,
    } });
    const source = await logistics.nodes.create("admin-commerce", unique(), {
      code: "UTC-PICKUP-SOURCE-" + unique().slice(0, 8),
      name: "Synthetic UTC fulfilment source", publicName: "Synthetic UTC fulfilment source",
      kind: "fulfilment_center", inventoryLocationId: "loc_accra", active: true,
    }, unique());
    const node = await logistics.nodes.create("admin-commerce", unique(), {
      code: "UTC-PICKUP-CENTRE-" + unique().slice(0, 8),
      name: "Synthetic pickup centre", publicName: "Synthetic pickup centre",
      kind: "pickup_point", customerVisible: true, active: true,
    }, unique());
    const workflow = await publishedPickupWorkflow(logistics.workflows, unique());
    const lane = await logistics.lanes.create("admin-commerce", unique(), {
      originNodeId: source.id, destinationNodeId: node.id, mode: "internal_transfer",
      typicalMinutes: 30, serviceDays: [1, 2, 3, 4, 5, 6, 7], priority: 0, active: true,
    }, unique());
    const rule = await routes.create("admin-commerce", unique(), {
      name: "Synthetic UTC pickup route " + unique(),
      originNodeId: source.id, deliveryZoneId: zone.id, fulfilment: "delivery",
      destinationKind: "pickup_point", finalPickupNodeId: node.id,
      workflowVersionId: workflow.id, priority: 10,
      stops: [
        { position: 1, nodeId: source.id, terminalRole: "transit" },
        { position: 2, nodeId: node.id, terminalRole: "customer_pickup" },
      ],
      legs: [{ position: 1, laneId: lane.id }],
    }, unique());
    await routes.activate("admin-commerce", rule.id, unique(), { expectedVersion: rule.version }, unique());

    try {
      await db.$transaction(async tx => {
        const clock = await tx.$queryRaw<Array<{ timezone: string }>>`
          SELECT current_setting('TimeZone') AS timezone
        `;
        assert.equal(clock[0].timezone, "UTC");

        const customer = await tx.user.create({
          data: { name: "Synthetic UTC pickup customer", role: "customer", active: true,
            email: unique() + "@example.test", phone: "+233" + unique().replaceAll("-", "").slice(0, 9), passwordHash: "unusable-fixture-only" },
        });
        const admin = await tx.user.create({
          data: { name: "Synthetic UTC pickup administrator", role: "admin", active: true,
            email: unique() + "@example.test", phone: "+233" + unique().replaceAll("-", "").slice(0, 9), passwordHash: "unusable-fixture-only" },
        });
        // Toronto's spring-forward gap: one real hour spans 01:30 to 03:30 local.
        const deliveryStart = new Date("2026-03-08T06:30:00.789Z");
        const deliveryEnd = new Date("2026-03-08T07:30:00.789Z");
        const slot = await tx.deliverySlot.create({
          data: { id: unique(), zoneId: zone.id, startsAt: deliveryStart, endsAt: deliveryEnd, capacity: 2 },
        });
        const deliveryOrder = await tx.order.create({
          data: { reference: "UTC-DELIVERY-" + unique(), customerUserId: customer.id,
            customerName: "Synthetic UTC customer", customerPhone: "+233000000000",
            fulfilment: "delivery", zoneId: zone.id, slotId: slot.id,
            paymentMethod: "cash_on_delivery", paymentStatus: "unpaid",
            fulfilmentStatus: "dispatched", deliveryStatus: "unassigned",
            subtotalMinor: 125, totalMinor: 125, verificationKeyVersion: 1, verificationCodeHash: digest() },
        });
        await tx.deliverySlotBooking.create({ data: { orderId: deliveryOrder.id, slotId: slot.id } });

        const pickupOrder = await tx.order.create({
          data: { reference: "UTC-PICKUP-" + unique(), customerUserId: customer.id,
            customerName: "Synthetic UTC customer", customerPhone: "+233000000000",
            fulfilment: "delivery", zoneId: zone.id, paymentMethod: "mobile_money", paymentStatus: "pending",
            fulfilmentStatus: "confirmed", deliveryStatus: "unassigned", deliveryFeeMinor: 0,
            subtotalMinor: 125, totalMinor: 125, verificationKeyVersion: 1, verificationCodeHash: digest() },
        });
        // Toronto's repeated autumn hour: these distinct UTC instants both map
        // to 01:30 locally and must remain exactly one hour apart in storage.
        const pickupStart = new Date("2026-11-01T05:30:00.789Z");
        const pickupEnd = new Date("2026-11-01T06:30:00.789Z");
        const bookedAt = new Date("2026-11-01T04:45:00.789Z");
        const observedAt = new Date("2026-11-01T06:45:00.789Z");
        // Plan through the production shipment resolver first. This freezes
        // the published route and terminal pickup node; direct snapshot-only
        // fixtures are rejected by the database's booked-shipment guard.
        await planner.planInTransaction(tx, pickupOrder.id, {
          destinationKind: "pickup_point",
          finalPickupNodeId: node.id,
        }, { actorId: admin.id, requestId: unique() });
        // The order-time centre snapshot is authoritative provenance for a
        // customer pickup. Persist it before booking.
        await tx.orderPickupSnapshot.create({
          data: { orderId: pickupOrder.id, nodeId: node.id, name: node.publicName,
            feeBasis: "centre_pickup", feeMinor: 0,
            transportWindowStart: pickupStart, transportWindowEnd: pickupEnd },
        });
        await tx.pickupAppointment.create({
          data: { orderId: pickupOrder.id, nodeId: node.id, startsAt: pickupStart,
            endsAt: pickupEnd, status: "booked", bookedAt },
        });
        await tx.pickupAttendanceRecord.create({
          data: { orderId: pickupOrder.id, nodeId: node.id, appointmentBookedAt: bookedAt,
            startsAt: pickupStart, endsAt: pickupEnd, kind: "missed_window",
            reason: "Synthetic UTC regression fixture", observedAt,
            recordedById: admin.id, requestId: unique() },
        });

        const persisted = await tx.$queryRaw<Array<{
          delivery_start_ms: number; delivery_end_ms: number;
          pickup_start_ms: number; pickup_end_ms: number; booked_ms: number;
          snapshot_start_ms: number; snapshot_end_ms: number;
          attendance_booked_ms: number; attendance_start_ms: number;
          attendance_end_ms: number; observed_ms: number;
        }>>`
          SELECT
            (EXTRACT(EPOCH FROM d."startsAt") * 1000)::float8 AS delivery_start_ms,
            (EXTRACT(EPOCH FROM d."endsAt") * 1000)::float8 AS delivery_end_ms,
            (EXTRACT(EPOCH FROM p."startsAt") * 1000)::float8 AS pickup_start_ms,
            (EXTRACT(EPOCH FROM p."endsAt") * 1000)::float8 AS pickup_end_ms,
            (EXTRACT(EPOCH FROM p."bookedAt") * 1000)::float8 AS booked_ms,
            (EXTRACT(EPOCH FROM s."transportWindowStart") * 1000)::float8 AS snapshot_start_ms,
            (EXTRACT(EPOCH FROM s."transportWindowEnd") * 1000)::float8 AS snapshot_end_ms,
            (EXTRACT(EPOCH FROM a."appointmentBookedAt") * 1000)::float8 AS attendance_booked_ms,
            (EXTRACT(EPOCH FROM a."startsAt") * 1000)::float8 AS attendance_start_ms,
            (EXTRACT(EPOCH FROM a."endsAt") * 1000)::float8 AS attendance_end_ms,
            (EXTRACT(EPOCH FROM a."observedAt") * 1000)::float8 AS observed_ms
          FROM "DeliverySlot" d
          JOIN "PickupAppointment" p ON p."orderId" = ${pickupOrder.id}
          JOIN "OrderPickupSnapshot" s ON s."orderId" = p."orderId"
          JOIN "PickupAttendanceRecord" a ON a."orderId" = p."orderId"
          WHERE d.id = ${slot.id}
        `;
        assert.equal(persisted.length, 1);
        assert.equal(persisted[0].delivery_start_ms, deliveryStart.getTime());
        assert.equal(persisted[0].delivery_end_ms, deliveryEnd.getTime());
        assert.equal(persisted[0].pickup_start_ms, pickupStart.getTime());
        assert.equal(persisted[0].pickup_end_ms, pickupEnd.getTime());
        assert.equal(persisted[0].booked_ms, bookedAt.getTime());
        assert.equal(persisted[0].snapshot_start_ms, pickupStart.getTime());
        assert.equal(persisted[0].snapshot_end_ms, pickupEnd.getTime());
        assert.equal(persisted[0].attendance_booked_ms, bookedAt.getTime());
        assert.equal(persisted[0].attendance_start_ms, pickupStart.getTime());
        assert.equal(persisted[0].attendance_end_ms, pickupEnd.getTime());
        assert.equal(persisted[0].observed_ms, observedAt.getTime());
        assert.equal(pickupEnd.getTime() - pickupStart.getTime(), 60 * 60_000);

        assert.equal(await tx.deliverySlot.count({
          where: { id: slot.id, startsAt: { lte: deliveryStart }, endsAt: { gt: deliveryStart } },
        }), 1, "Delivery slot must include its exact start instant");
        assert.equal(await tx.deliverySlot.count({
          where: { id: slot.id, endsAt: { gt: deliveryEnd } },
        }), 0, "Delivery slot must exclude its exact end instant");
        assert.equal(await tx.pickupAppointment.count({
          where: { orderId: pickupOrder.id, startsAt: { lte: pickupStart }, endsAt: { gt: pickupStart } },
        }), 1, "Pickup appointment must include its exact start instant");
        assert.equal(await tx.pickupAppointment.count({
          where: { orderId: pickupOrder.id, endsAt: { gt: pickupEnd } },
        }), 0, "Pickup appointment must exclude its exact end instant");
        const roundTrip = await tx.pickupAppointment.findUniqueOrThrow({ where: { orderId: pickupOrder.id } });
        assert.equal(roundTrip.startsAt.toISOString(), pickupStart.toISOString());
        assert.equal(roundTrip.endsAt.toISOString(), pickupEnd.toISOString());
        throw rollback;
      }, { timeout: 20_000 });
      assert.fail("Synthetic pickup-window fixtures must always be rolled back");
    } catch (error) {
      if (error !== rollback) throw error;
    }
  } finally {
    await db.$disconnect();
  }
});

test("database-owned login and tracking throttle windows use the PostgreSQL transaction clock", async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || new URL(databaseUrl).pathname !== "/variety_foundation_test")
    throw Error("UTC database-owned window test requires the disposable foundation PostgreSQL database");
  const db = new Database(readConfig({
    DATABASE_URL: databaseUrl,
    WEB_ORIGINS: "http://localhost:3000",
    API_STOCK_LOCATION_ID: "loc_accra",
  }));
  const rollback = new Error("ROLLBACK_SYNTHETIC_DATABASE_OWNED_WINDOWS");
  try {
    await db.$connect();
    try {
      await db.$transaction(async tx => {
        const clock = await tx.$queryRaw<Array<{ timezone: string }>>`
          SELECT current_setting('TimeZone') AS timezone
        `;
        assert.equal(clock[0].timezone, "UTC");
        const actorId = unique(), operation = "utc-window-regression", key = unique();
        const loginKey = "utc-login-" + unique(), trackingKey = digest();
        const idempotency = await tx.idempotency.create({
          data: { actorId, operation, key, requestHash: digest(), outcome: { ok: true } },
        });
        // These rate-limit windows are intentionally database-owned: their
        // writers use SQL now(), not a JavaScript Date binding.
        await tx.$executeRaw`INSERT INTO "LoginThrottle" ("key", "windowStart", attempts) VALUES (${loginKey}, now(), 1)`;
        await tx.$executeRaw`INSERT INTO "TrackingThrottle" ("key", "windowStart", attempts) VALUES (${trackingKey}, now(), 1)`;
        const rows = await tx.$queryRaw<Array<{
          login_delta_ms: number; tracking_delta_ms: number;
        }>>`
          SELECT
            (EXTRACT(EPOCH FROM (l."windowStart" - transaction_timestamp())) * 1000)::float8 AS login_delta_ms,
            (EXTRACT(EPOCH FROM (t."windowStart" - transaction_timestamp())) * 1000)::float8 AS tracking_delta_ms
          FROM "LoginThrottle" l
          JOIN "TrackingThrottle" t ON t."key" = ${trackingKey}
          WHERE l."key" = ${loginKey}
        `;
        assert.equal(rows.length, 1);
        assert.ok(idempotency.createdAt instanceof Date,
          "Idempotency record must retain a valid persisted creation timestamp");
        assert.ok(Math.abs(rows[0].login_delta_ms) < 1,
          "Login throttle window must be anchored to PostgreSQL now() within timestamptz(3) precision");
        assert.ok(Math.abs(rows[0].tracking_delta_ms) < 1,
          "Tracking throttle window must be anchored to PostgreSQL now() within timestamptz(3) precision");
        throw rollback;
      }, { timeout: 10_000 });
      assert.fail("Synthetic database-owned windows must always be rolled back");
    } catch (error) {
      if (error !== rollback) throw error;
    }
  } finally {
    await db.$disconnect();
  }
});
