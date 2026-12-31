import { AuditLogsConsole } from "@/components/admin/AuditLogsConsole";
import { RestaurantAuditPdfPanel } from "@/components/admin/RestaurantAuditPdfPanel";

export const dynamic = "force-dynamic";

export default function AdminAuditLogsPage() {
  return (
    <div>
      <RestaurantAuditPdfPanel />
      <AuditLogsConsole />
    </div>
  );
}
