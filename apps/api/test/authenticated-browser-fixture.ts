/**
 * GitHub-hosted disposable browser fixture only. Never run on a deployment host.
 * No real payment, messaging or AI provider is configured.
 */
import { createHmac } from "node:crypto";
import { createApplication } from "../src/bootstrap";
import { readConfig } from "../src/config";
import { Database } from "../src/database/database";
import { seedCommerceFixtures } from "./commerce-fixtures";
import { FakePaymentProvider } from "./fake-payment-provider";

const fixtureDb = "postgresql://postgres:postgres@127.0.0.1:5432/variety_foundation_test";
async function main() {
  if (process.env.GITHUB_ACTIONS !== "true" || process.env.VG_BROWSER_FIXTURE !== "1" ||
      process.env.DATABASE_URL !== fixtureDb)
    throw new Error("Refusing to seed anything except the disposable GitHub Actions fixture database.");
  const fake = new FakePaymentProvider();
  fake.verifyHandler = async ({rawBody,headers}) => {
    if (headers["x-fake-signature"] !== createHmac("sha256","synthetic-browser-fixture-only").update(rawBody).digest("hex"))
      return { verification:"invalid" };
    let data: {attemptId?:string;eventId?:string};
    try { data=JSON.parse(rawBody.toString("utf8")); } catch { return { verification:"invalid" }; }
    if (!data || typeof data.attemptId !== "string" || typeof data.eventId !== "string") return { verification:"invalid" };
    const index=fake.initiateCalls.findIndex(row=>row.attemptId===data.attemptId);
    if(index<0) return {verification:"invalid"};
    const initiated=fake.initiateCalls[index]!;
    return { verification:"verified",providerEventId:data.eventId, observation:{
      providerId:"fake",merchantReference:initiated.merchantReference,providerReference:"fake-ref-"+(index+1),
      state:"succeeded",amountMinor:initiated.amountMinor,currency:initiated.currency,providerEventId:data.eventId,
    }};
  };
  const config=readConfig({
    DATABASE_URL:fixtureDb,WEB_ORIGINS:"http://127.0.0.1:3000",API_STOCK_LOCATION_ID:"loc_accra",
    API_INSECURE_COOKIES:"true",COMMERCE_LOCATION_ID:"loc_accra",CHECKOUT_PAYMENT_HOLD_MINUTES:"15",
    CHECKOUT_OFFLINE_HOLD_MINUTES:"1440",GUEST_CHECKOUT_TTL_MINUTES:"1440",
    ORDER_VERIFICATION_ACTIVE_VERSION:"1",ORDER_VERIFICATION_KEYS:JSON.stringify({1:"11".repeat(32)}),
    PAYMENT_PROVIDER_ID:"fake",PAYMENT_ENABLED_METHODS:"mobile_money",PAYMENT_CONFIRMED_HOLD_MINUTES:"1440",
    PAYMENT_PROVIDER_TIMEOUT_MS:"5000",PAYMENT_RECONCILE_AFTER_SECONDS:"120",PAYMENT_HOSTED_DOMAINS:"pay.example.test",
  });
  const app=await createApplication(config,[fake]);
  const db=app.get(Database);
  await seedCommerceFixtures(db);
  await db.product.update({where:{id:"product-rice"},data:{image:"/products/imported-long-grain-rice.svg"}});
  await db.product.update({where:{id:"product-salt"},data:{image:"/products/fine-gari.svg"}});
  await app.listen(3049,"127.0.0.1");
}
main().catch(()=>{console.error("Isolated browser fixture startup failed.");process.exitCode=1;});
