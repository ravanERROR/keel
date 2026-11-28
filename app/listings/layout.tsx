import { DeskShell } from "@/components/desk-shell";
import { requireUser } from "@/lib/auth";

export default async function ListingsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <DeskShell name={user.name} role={user.role}>
      {children}
    </DeskShell>
  );
}
