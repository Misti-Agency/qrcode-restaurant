import { requireSuperAdminPage } from "@/lib/auth/guards";
import { AdminEnterpriseShell } from "@/components/admin/AdminEnterpriseShell";

export const dynamic = "force-dynamic";

export default async function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireSuperAdminPage();
  return (
    <AdminEnterpriseShell adminName={auth.fullName} adminEmail={auth.email}>
      {children}
    </AdminEnterpriseShell>
  );
}
