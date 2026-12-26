import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/forms/auth-forms";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Choose a new password" };

export default function AdminResetPage() {
  return (
    <main className="relative grid min-h-screen place-items-center bg-surface px-4 py-12">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Choose a new password</CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense>
            <ResetPasswordForm loginHref="/admin/login" />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
