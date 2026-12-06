import {test} from "node:test";
import assert from "node:assert/strict";
import {readInstallationBinding,assertInstallationDatabase} from "../src/installation-binding";
const tenantId="12345678-1234-4234-8234-123456789abc",slug="adom-shop",hostname=slug+"-commerce.lightworldtech.com";
const database="icommerceplux_adom_shop",runtimeRole=database+"_app";
const env={ICOMMERCEPLUX_TENANT_ID:tenantId,ICOMMERCEPLUX_TENANT_SLUG:slug,ICOMMERCEPLUX_TENANT_HOSTNAME:hostname,
 DATABASE_URL:"postgresql://"+runtimeRole+":synthetic@127.0.0.1:5432/"+database};
const origins=["https://"+hostname];
test("dedicated tenant configuration refuses shared database, role, origins, insecure cookies and media",()=>{
 assert.equal(readInstallationBinding({},["http://localhost:3000"],3000),null);
 assert.deepEqual(readInstallationBinding(env,origins,21001),{tenantId,slug,hostname,database,runtimeRole});
 for(const change of [{ICOMMERCEPLUX_TENANT_ID:"wrong"},{ICOMMERCEPLUX_TENANT_SLUG:"../other"},{ICOMMERCEPLUX_TENANT_HOSTNAME:"portal.varietygroceries.com"},
 {DATABASE_URL:"postgresql://postgres:synthetic@localhost/varietygroceries"},{DATABASE_URL:env.DATABASE_URL+"?options=-c%20role=postgres"},
 {API_INSECURE_COOKIES:"true"},{API_HOST:"0.0.0.0"},{PRODUCT_MEDIA_STORAGE:"filesystem",PRODUCT_MEDIA_PUBLIC_BASE_URL:"https://"+hostname+"/media/products/",PRODUCT_MEDIA_FILESYSTEM_ROOT:"/home/lightworld/data/varietygroceries/product-media"},
 {PRODUCT_MEDIA_STORAGE:"s3",PRODUCT_MEDIA_PUBLIC_BASE_URL:"https://"+hostname+"/media/products/",PRODUCT_MEDIA_S3_BUCKET:"shared-bucket"}])
  assert.throws(()=>readInstallationBinding({...env,...change},origins,21001));
 assert.throws(()=>readInstallationBinding(env,["https://other-commerce.lightworldtech.com"],21001));
 assert.throws(()=>readInstallationBinding(env,origins,3049));
});
test("actual database identity evidence must match tenant UUID and unprivileged runtime role",()=>{
 const binding=readInstallationBinding(env,origins,21001)!;
 const row={database,role:runtimeRole,sessionRole:runtimeRole,privileged:false,tenantId,slug,hostname};
 assert.doesNotThrow(()=>assertInstallationDatabase(binding,[row]));
 for(const changed of [{database:"other"},{role:"postgres"},{sessionRole:"postgres"},{privileged:true},{tenantId:null},{hostname:"other-commerce.lightworldtech.com"}])
  assert.throws(()=>assertInstallationDatabase(binding,[{...row,...changed}]));
 assert.throws(()=>assertInstallationDatabase(binding,[]));
});
