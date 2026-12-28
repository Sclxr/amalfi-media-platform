import Link from "next/link";
import { InviteRegister } from "@/components/forms/invite-register";
import { portalNext } from "@/lib/invite";
import { PortalAuthShell } from "@/components/shell/portal-auth-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string; invite?: string }> }) {
  const params = await searchParams;
  const next = params.next ? portalNext(params.next, "/portal") : "/portal";
  const invite = params.invite?.trim() || undefined;
  return (
    <PortalAuthShell>
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-[1.75rem] leading-tight">Create a client account</CardTitle>
          <p className="text-base text-muted-foreground">
            Client accounts open from an invite. Sign in with the email code after Amalfi sends the link.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {invite ? (
            <InviteRegister next={next} invite={invite} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Ask Amalfi Media for an invite, or{" "}
              <Link className="text-primary" href={`/portal/login?next=${encodeURIComponent(next)}`}>
                sign in
              </Link>{" "}
              if you already have a portal account.
            </p>
          )}
        </CardContent>
      </Card>
    </PortalAuthShell>
  );
}
