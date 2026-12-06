/** Dedicated iCommercePlux installation contract. No request-driven DB routing. */
const reserved=new Set("www api admin demo billing support mail auth login app apps status portal assets static cdn plans localhost root postgres system test staging origin saas ci dist lightworld isusupro".split(" "));
export type InstallationBinding={tenantId:string;slug:string;hostname:string;database:string;runtimeRole:string};
export function readInstallationBinding(env:NodeJS.ProcessEnv,webOrigins:string[],port:number):InstallationBinding|null{
 const keys=["ICOMMERCEPLUX_TENANT_ID","ICOMMERCEPLUX_TENANT_SLUG","ICOMMERCEPLUX_TENANT_HOSTNAME"] as const;
 const supplied=keys.some(k=>env[k]!==undefined);
 if(!supplied)return null; // Existing Variety Groceries installation is unchanged.
 const [tenantId,slug,hostname]=keys.map(k=>env[k]??"");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(tenantId)||
    !/^[a-z][a-z0-9-]{1,21}[a-z0-9]$/.test(slug)||slug.includes("--")||reserved.has(slug)||
    hostname!==slug+"-commerce.lightworldtech.com")
  throw new Error("Invalid iCommercePlux installation identity");
 const code=slug.replaceAll("-","_"),database="icommerceplux_"+code,runtimeRole=database+"_app";
 // URL parser removes encoded path and username ambiguity: only exact canonical names accepted.
 const url=new URL(env.DATABASE_URL!);
 if(!["postgres:","postgresql:"].includes(url.protocol)||url.pathname!=="/"+database||
    url.username!==runtimeRole||!url.password||url.hash||url.searchParams.has("options")||
    url.searchParams.has("schema")||url.searchParams.has("user")||url.searchParams.has("dbname"))
  throw new Error("iCommercePlux database identity mismatch");
 if(webOrigins.length!==1||webOrigins[0]!=="https://"+hostname||
    env.API_INSECURE_COOKIES==="true"||(env.API_HOST??"127.0.0.1")!=="127.0.0.1"||
    !Number.isInteger(port)||port<20000||port>29999)
  throw new Error("iCommercePlux origin, cookie or dedicated listener mismatch");
 if(env.PRODUCT_MEDIA_STORAGE){
  if(env.PRODUCT_MEDIA_PUBLIC_BASE_URL!=="https://"+hostname+"/media/products/")
   throw new Error("iCommercePlux public media origin mismatch");
  if(env.PRODUCT_MEDIA_STORAGE==="filesystem"&&env.PRODUCT_MEDIA_FILESYSTEM_ROOT!=="/var/lib/icommerceplux-instances/"+code+"/product-media")
   throw new Error("iCommercePlux private media root mismatch");
  if(env.PRODUCT_MEDIA_STORAGE==="s3"&&env.PRODUCT_MEDIA_S3_BUCKET!=="icommerceplux-"+tenantId)
   throw new Error("iCommercePlux media bucket mismatch");
 }
 return {tenantId,slug,hostname,database,runtimeRole};
}
export type InstallationDatabaseEvidence={database:string;role:string;sessionRole:string;privileged:boolean;tenantId:string|null;slug:string|null;hostname:string|null};
export function assertInstallationDatabase(binding:InstallationBinding,rows:InstallationDatabaseEvidence[]){
 if(rows.length!==1)throw new Error("iCommercePlux database binding evidence unavailable");
 const row=rows[0];
 if(row.database!==binding.database||row.role!==binding.runtimeRole||row.sessionRole!==binding.runtimeRole||
    row.privileged!==false||row.tenantId!==binding.tenantId||row.slug!==binding.slug||row.hostname!==binding.hostname)
  throw new Error("iCommercePlux database binding mismatch");
}
