import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { Database } from "../src/database/database";
import { readConfig } from "../src/config";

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
