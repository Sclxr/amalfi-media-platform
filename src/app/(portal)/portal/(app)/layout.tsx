import { redirect } from "next/navigation";
import { PortalClosedAccount } from "@/components/portal/closed-account";
import { PortalShell } from "@/components/shell/portal-shell";
import { getActor } from "@/server/auth/guards";

export const dynamic = "force-dynamic";

export default async function PortalAppLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/portal/login");
  if (actor.role !== "CLIENT") redirect("/admin");
  if (actor.clientArchived) {
    return (
      <PortalClosedAccount
        title="This account is closed"
        body="This client portal is closed. Contact Amalfi Media if you need it restored."
      />
    );
  }
  if (!actor.clientId) {
    return (
      <PortalClosedAccount
        title="Finish setting up your portal"
        body="This sign-in is not linked to a client yet. Open the invite from Amalfi Media, or contact Amalfi if you need help."
      />
    );
  }
  return (
    <PortalShell name={actor.name} email={actor.email}>
      {children}
    </PortalShell>
  );
}
