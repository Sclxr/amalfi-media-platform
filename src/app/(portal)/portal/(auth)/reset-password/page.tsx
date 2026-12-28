import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/forms/auth-forms";
import { PortalAuthShell } from "@/components/shell/portal-auth-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "New password" };

export default function PortalResetPage() {
  return (
    <PortalAuthShell testId="portal-reset-password">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-[1.75rem] leading-tight">Choose a new password</CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense>
            <ResetPasswordForm loginHref="/portal/login" />
          </Suspense>
        </CardContent>
      </Card>
    </PortalAuthShell>
  );
}
