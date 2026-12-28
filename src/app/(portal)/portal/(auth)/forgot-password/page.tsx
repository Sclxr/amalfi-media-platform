import { ForgotPasswordForm } from "@/components/forms/auth-forms";
import { PortalAuthShell } from "@/components/shell/portal-auth-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Forgot password" };

export default function PortalForgotPage() {
  return (
    <PortalAuthShell testId="portal-forgot-password">
      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-[1.75rem] leading-tight">Reset your password</CardTitle>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm loginHref="/portal/login" />
        </CardContent>
      </Card>
    </PortalAuthShell>
  );
}
