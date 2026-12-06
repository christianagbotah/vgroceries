import type {Metadata} from "next";
import type {PublicBusinessIdentity} from "@/services/contracts";

/** Use operator-configured deployment identity, never an untrusted Host header. */
export function configuredMerchantOrigin(hostname:string|undefined):string|null{
 if(hostname===undefined)return null;
 if(!/^[a-z][a-z0-9-]{1,21}[a-z0-9]-commerce\.lightworldtech\.com$/.test(hostname)||hostname.includes("--"))
  throw new Error("Invalid configured iCommercePlux merchant hostname");
 return "https://"+hostname;
}
export function merchantMetadata(identity:PublicBusinessIdentity,origin:string|null,legacy:Metadata):Metadata{
 if(!origin&&identity.businessName==="Variety Groceries"){
  return identity.logoDataUrl?{...legacy,icons:{icon:"/merchant-icon",shortcut:"/merchant-icon",apple:"/merchant-icon"}}:legacy;
 }
 const name=identity.businessName,description="Shop and manage orders with "+name+".",icon="/merchant-icon";
 return {
  ...(origin?{metadataBase:new URL(origin)}:{}),
  title:{default:name,template:"%s · "+name},
  description,applicationName:name,
  icons:{icon,shortcut:icon,apple:icon},
  openGraph:{title:name,description,siteName:name,type:"website",...(origin?{url:origin+"/"}:{})},
  twitter:{card:"summary",title:name,description},
  // A dedicated merchant cannot be indexed before commissioning.
  ...(origin?{robots:{index:false,follow:false}}:{}),
 };
}
