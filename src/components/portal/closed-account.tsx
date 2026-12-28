"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function PortalClosedAccount({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  const router = useRouter();
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function signOut() {
    setSignOutError(null);
    const result = await authClient.signOut();
    if (result.error) {
      setSignOutError(result.error.message ?? "Could not sign out. Try again.");
      return;
    }
    router.push("/portal/login");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6" data-testid="portal-closed-account">
      <p className="text-sm font-medium text-primary">Client portal</p>
      <h1 className="mt-2 text-3xl font-semibold">{title}</h1>
      <p className="mt-3 text-muted-foreground">{body}</p>
      {signOutError ? (
        <p className="mt-4 text-sm text-destructive" role="alert">
          {signOutError}
        </p>
      ) : null}
      <Button className="mt-6 w-fit" onClick={() => void signOut()}>
        Sign out
      </Button>
    </main>
  );
}
