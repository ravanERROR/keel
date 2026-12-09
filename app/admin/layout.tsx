import { AdminShell } from "@/components/admin-shell";
import { requireSuperAdmin } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin();
  return <AdminShell name={user.name}>{children}</AdminShell>;
}