import type { Metadata } from "next";
import {getPublicBusinessIdentity} from "@/services/server-data";
import {BusinessIdentityProvider} from "@/features/business/business-identity";
import { StaffLoginForm } from "@/features/staff/staff-login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff sign in",
  description: "Secure sign in to your merchant back office.",
};

export default async function StaffLoginPage() {
  const identity=await getPublicBusinessIdentity();
  return <BusinessIdentityProvider identity={identity}><StaffLoginForm demoEnabled={process.env.UAT_DEMO_LOGIN === "1"&&process.env.ICOMMERCEPLUX_TENANT_HOSTNAME===undefined} /></BusinessIdentityProvider>;
}
