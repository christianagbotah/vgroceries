import { notFound } from "next/navigation";
import { AdminDemoPage } from "@/features/staff/admin-demo-page";

export const dynamic = "force-dynamic";

/** Keep operational simulation tools out of every non-UAT deployment. */
export default function AdminDemoRoute() {
  if (process.env.UAT_DEMO_LOGIN !== "1") notFound();
  return <AdminDemoPage />;
}
