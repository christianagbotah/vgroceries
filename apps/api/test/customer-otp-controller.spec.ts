import "reflect-metadata";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ApiProblem } from "../src/http/errors";
import { CustomerOtpController } from "../src/notifications/customer-otp.controller";

const keys = [
  "CUSTOMER_OTP_ENABLED", "CUSTOMER_OTP_HMAC_KEY", "CUSTOMER_MESSAGE_ENCRYPTION_KEY",
  "HUBTEL_SMS_ENDPOINT", "HUBTEL_SMS_CLIENT_ID", "HUBTEL_SMS_CLIENT_SECRET", "HUBTEL_SMS_SENDER_ID",
] as const;
const previous = new Map<string, string | undefined>();
for (const key of keys) previous.set(key, process.env[key]);
function enableDeliveryConfig() {
  process.env.CUSTOMER_OTP_ENABLED = "true";
  process.env.CUSTOMER_OTP_HMAC_KEY = "11".repeat(32);
  process.env.CUSTOMER_MESSAGE_ENCRYPTION_KEY = "22".repeat(32);
  process.env.HUBTEL_SMS_ENDPOINT = "https://sms.invalid.test/send";
  process.env.HUBTEL_SMS_CLIENT_ID = "synthetic-client";
  process.env.HUBTEL_SMS_CLIENT_SECRET = "synthetic-secret";
  process.env.HUBTEL_SMS_SENDER_ID = "Variety";
}
afterEach(() => {
  for (const [key, value] of previous) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
const request = { requestId: "otp-controller-test", ip: "198.51.100.10", socket: { remoteAddress: "127.0.0.1" } } as never;

function controllerWithDb(db: unknown) {
  return new CustomerOtpController(db as never, {
    authenticate: async () => ({ actor: { id: "11111111-1111-4111-8111-111111111111", role: "customer" } }),
  } as never);
}

test("OTP issuance maps destination cooldown to 429", async () => {
  enableDeliveryConfig();
  const recent = [{ createdAt: new Date(Date.now() - 1000) }];
  const db = {
    user: { findUnique: async () => ({ phone: "+233241234567" }) },
    $transaction: async (callback: (tx: unknown) => unknown) => callback({
      $queryRaw: async () => [{ locked: 1 }],
      customerOtpChallenge: { findMany: async () => recent, create: async () => { throw new Error("must not create"); } },
    }),
  };
  await assert.rejects(controllerWithDb(db).request(request), (error: unknown) => {
    assert.ok(error instanceof ApiProblem);
    assert.equal(error.getStatus(), 429);
    return true;
  });
});

test("OTP issuance maps database/advisory-lock outage to 503, not a false rate-limit response", async () => {
  enableDeliveryConfig();
  const db = {
    user: { findUnique: async () => ({ phone: "+233241234567" }) },
    $transaction: async () => { throw new Error("synthetic database unavailable"); },
  };
  await assert.rejects(controllerWithDb(db).request(request), (error: unknown) => {
    assert.ok(error instanceof ApiProblem);
    assert.equal(error.getStatus(), 503);
    assert.equal(error.message, "Phone verification is temporarily unavailable.");
    return true;
  });
});
