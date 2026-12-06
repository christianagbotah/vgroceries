import {getPublicBusinessIdentity} from "@/services/server-data";
import {BusinessIdentityProvider} from "@/features/business/business-identity";

import { AdminShell } from "@/components/layout/admin-shell";
import { StaffRoleProvider } from "@/features/staff/role-context";
import { AdminAuthGate } from "@/features/staff/admin-auth-gate";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const identity=await getPublicBusinessIdentity();
  return (
    <BusinessIdentityProvider identity={identity}>
    <AdminAuthGate>
      <StaffRoleProvider>
        <AdminShell>{children}</AdminShell>
      </StaffRoleProvider>
    </AdminAuthGate>
    </BusinessIdentityProvider>
  );
}
