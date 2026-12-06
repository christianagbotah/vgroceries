import {readConfig} from "../src/config";
import {initializeNewMerchant} from "../src/initialize-new-merchant";
async function main(){
 const env=process.env;
 // Explicit operator invocation only. Supply via a private environment file,
 // never via command arguments or repository files.
 if(env.ICOMMERCEPLUX_INITIALIZE!=="1"||!env.ICOMMERCEPLUX_CONFIRM_TENANT_ID)throw Error("Initialization not authorized");
 const result=await initializeNewMerchant(readConfig(),{
  profile:{businessName:env.MERCHANT_NAME,supportPhone:env.MERCHANT_PHONE??"",supportEmail:env.MERCHANT_EMAIL??"",address:env.MERCHANT_ADDRESS??"",registrationNumber:env.MERCHANT_REGISTRATION??"",operatingHours:env.MERCHANT_HOURS??"",receiptFooter:env.MERCHANT_RECEIPT_FOOTER??""},
  owner:{name:env.OWNER_NAME,email:env.OWNER_EMAIL,password:env.OWNER_PASSWORD},
  locationName:env.MERCHANT_LOCATION_NAME??"Main location",
 },env.ICOMMERCEPLUX_CONFIRM_TENANT_ID);
 console.log(JSON.stringify(result));
}
main().catch(()=>{console.error("New merchant initialization refused or failed; no activation performed. Verify dedicated identity, empty schema, untouched defaults and private input.");process.exitCode=1;});
