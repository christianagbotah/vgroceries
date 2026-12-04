import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { Database } from "../src/database/database";
import { readConfig } from "../src/config";

test("PrismaPg stores session and invitation deadlines in UTC regardless of database default timezone", async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || new URL(databaseUrl).pathname !== "/variety_foundation_test")
    throw new Error("UTC deadline test must only access the disposable foundation test DB");
  const db = new Database(readConfig({
    DATABASE_URL: databaseUrl,
    WEB_ORIGINS: "http://localhost:3000",
    API_STOCK_LOCATION_ID: "loc_accra",
  }));
  const userIds: string[] = [];
  try {
    await db.$connect();
    const tz = await db.$queryRawUnsafe<Array<{ timezone: string }>>(
      "SELECT current_setting('TimeZone') AS timezone",
    );
    assert.equal(tz[0].timezone, "UTC",
      "Every PrismaPg pooled connection must have a UTC database session");

    const customerId = randomUUID();
    const cashierId = randomUUID();
    userIds.push(customerId, cashierId);
    await db.user.createMany({
      data: [
        {
          id: customerId, name: "UTC test customer", role: "customer",
          email: randomUUID() + "@example.test", phone: "", active: true,
          passwordHash: "unusable-test-fixture",
        },
        {
          id: cashierId, name: "UTC test cashier", role: "cashier",
          email: randomUUID() + "@example.test", phone: "", active: false,
          passwordHash: "unusable-test-fixture",
        },
      ],
    });

    const past = await db.session.create({
      data: {
        userId: customerId, channel: "web",
        tokenHash: randomBytes(32).toString("hex"),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const future = await db.session.create({
      data: {
        userId: customerId, channel: "native",
        accessHash: randomBytes(32).toString("hex"),
        currentRefreshHash: randomBytes(32).toString("hex"),
        expiresAt: new Date(Date.now() + 15 * 60_000),
        accessExpiresAt: new Date(Date.now() + 5 * 60_000),
      },
    });
    const invitation = await db.staffInvitation.create({
      data: {
        userId: cashierId,
        createdByUserId: cashierId,
        tokenHash: randomBytes(32).toString("hex"),
        expiresAt: new Date(Date.now() + 48 * 60 * 60_000),
      },
    });

    const sql = [
      "SELECT",
      '(SELECT EXTRACT(EPOCH FROM ("expiresAt"-now()))::float8',
      ' FROM "Session" WHERE id=$1) AS past_seconds,',
      '(SELECT EXTRACT(EPOCH FROM ("expiresAt"-now()))::float8',
      ' FROM "Session" WHERE id=$2) AS future_seconds,',
      '(SELECT EXTRACT(EPOCH FROM ("accessExpiresAt"-now()))::float8',
      ' FROM "Session" WHERE id=$2) AS access_seconds,',
      '(SELECT EXTRACT(EPOCH FROM ("expiresAt"-now()))::float8',
      ' FROM "StaffInvitation" WHERE id=$3) AS invitation_seconds',
    ].join(" ");
    const rows = await db.$queryRawUnsafe<Array<{
      past_seconds: number;
      future_seconds: number;
      access_seconds: number;
      invitation_seconds: number;
    }>>(sql, past.id, future.id, invitation.id);
    assert.ok(rows[0].past_seconds >= -90 && rows[0].past_seconds < 0,
      "Past session must be expired in SQL: " + rows[0].past_seconds);
    assert.ok(rows[0].future_seconds > 0 && rows[0].future_seconds <= 900,
      "Future session should have ~15m: " + rows[0].future_seconds);
    assert.ok(rows[0].access_seconds > 0 && rows[0].access_seconds <= 300,
      "Native access should have ~5m: " + rows[0].access_seconds);
    assert.ok(rows[0].invitation_seconds > 47.99 * 3600 &&
      rows[0].invitation_seconds <= 48 * 3600,
      "Invitation should have 48h: " + rows[0].invitation_seconds);
    assert.equal(await db.session.count({
      where: { id: past.id, expiresAt: { gt: new Date() } },
    }), 0, "Prisma expiry predicate must reject an expired session");
    assert.equal(await db.session.count({
      where: { id: future.id, expiresAt: { gt: new Date() } },
    }), 1);
  } finally {
    if (userIds.length) {
      await db.session.deleteMany({ where: { userId: { in: userIds } } });
      await db.staffInvitation.deleteMany({ where: { userId: { in: userIds } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await db.$disconnect();
  }
});

test("UTC password reset and OTP deadlines preserve exact instants across DST boundaries", async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || new URL(databaseUrl).pathname !== "/variety_foundation_test")
    throw new Error("UTC recovery deadline test requires the disposable foundation test DB");
  const db = new Database(readConfig({
    DATABASE_URL: databaseUrl,
    WEB_ORIGINS: "http://localhost:3000",
    API_STOCK_LOCATION_ID: "loc_accra",
  }));
  const rollback = new Error("ROLLBACK_SYNTHETIC_UTC_RECOVERY_FIXTURES");
  const digest = () => randomBytes(32).toString("hex");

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
        const user = await tx.user.create({
          data: {
            name: "Synthetic UTC recovery test",
            role: "customer", active: true, phone: "",
            email: randomUUID() + "@example.test",
            passwordHash: "unusable-test-fixture",
          },
        });
        // Absolute instants on opposite sides of the North American spring
        // transition and the repeated local clock hour in autumn.
        const deadlines = [
          new Date(now - 60_000),
          new Date(now + 300_000),
          new Date("2026-03-08T06:59:59.123Z"),
          new Date("2026-03-08T07:00:00.456Z"),
          new Date("2026-11-01T05:30:00.789Z"),
          new Date("2026-11-01T06:30:00.789Z"),
        ];
        for (const expiresAt of deadlines) {
          const reset = await tx.passwordResetToken.create({
            data: { userId: user.id, tokenHash: digest(), expiresAt },
          });
          const otp = await tx.customerOtpChallenge.create({
            data: {
              userId: user.id, purpose: "phone_verification",
              recipientFingerprint: digest(), recipientEncrypted: "synthetic-fixture-only",
              codeDigest: digest(), expiresAt,
            },
          });
          // Order-email proof uses the same security-sensitive model but a
          // distinct purpose and writer. Cover it explicitly as well.
          const emailOtp = await tx.customerOtpChallenge.create({
            data: {
              userId: user.id, purpose: "order_email_verification",
              recipientFingerprint: digest(), recipientEncrypted: "synthetic-fixture-only",
              codeDigest: digest(), expiresAt,
            },
          });
          const rows = await tx.$queryRaw<Array<{
            reset_ms: number; otp_ms: number; email_otp_ms: number;
            reset_after_boundary: boolean; otp_after_boundary: boolean;
            email_otp_after_boundary: boolean;
          }>>`
            SELECT
              (EXTRACT(EPOCH FROM r."expiresAt") * 1000)::float8 AS reset_ms,
              (EXTRACT(EPOCH FROM o."expiresAt") * 1000)::float8 AS otp_ms,
              (EXTRACT(EPOCH FROM e."expiresAt") * 1000)::float8 AS email_otp_ms,
              r."expiresAt" > ${expiresAt}::timestamptz AS reset_after_boundary,
              o."expiresAt" > ${expiresAt}::timestamptz AS otp_after_boundary,
              e."expiresAt" > ${expiresAt}::timestamptz AS email_otp_after_boundary
            FROM "PasswordResetToken" r, "CustomerOtpChallenge" o, "CustomerOtpChallenge" e
            WHERE r.id = ${reset.id} AND o.id = ${otp.id} AND e.id = ${emailOtp.id}
          `;
          assert.equal(rows.length, 1);
          assert.equal(rows[0].reset_ms, expiresAt.getTime());
          assert.equal(rows[0].otp_ms, expiresAt.getTime());
          assert.equal(rows[0].email_otp_ms, expiresAt.getTime());
          assert.equal(rows[0].reset_after_boundary, false);
          assert.equal(rows[0].otp_after_boundary, false);
          assert.equal(rows[0].email_otp_after_boundary, false);
          for (const delta of [-1, 0, 1]) {
            const boundary = new Date(expiresAt.getTime() + delta);
            const eligible = delta < 0 ? 1 : 0;
            assert.equal(await tx.passwordResetToken.count({
              where: { id: reset.id, consumedAt: null, expiresAt: { gt: boundary } },
            }), eligible);
            assert.equal(await tx.customerOtpChallenge.count({
              where: { id: otp.id, status: "pending", expiresAt: { gt: boundary } },
            }), eligible);
            assert.equal(await tx.customerOtpChallenge.count({
              where: { id: emailOtp.id, status: "pending", expiresAt: { gt: boundary } },
            }), eligible);
          }
          const roundTripReset = await tx.passwordResetToken.findUniqueOrThrow({
            where: { id: reset.id },
          });
          const roundTripOtp = await tx.customerOtpChallenge.findUniqueOrThrow({
            where: { id: otp.id },
          });
          const roundTripEmailOtp = await tx.customerOtpChallenge.findUniqueOrThrow({
            where: { id: emailOtp.id },
          });
          assert.equal(roundTripReset.expiresAt.toISOString(), expiresAt.toISOString());
          assert.equal(roundTripOtp.expiresAt.toISOString(), expiresAt.toISOString());
          assert.equal(roundTripEmailOtp.expiresAt.toISOString(), expiresAt.toISOString());
        }
        throw rollback;
      }, { timeout: 20_000 });
      assert.fail("Synthetic recovery fixtures must always be rolled back");
    } catch (error) {
      if (error !== rollback) throw error;
    }
  } finally {
    await db.$disconnect();
  }
});
