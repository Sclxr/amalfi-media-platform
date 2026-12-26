"use client";

import { revokeKeyAction } from "@/app/(admin)/admin/(app)/marketing/actions";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function RevokeKeyButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmDialog
      title={`Revoke ${name}`}
      body="This key stops working immediately. Issue a new key if the bot still needs access."
      confirmLabel="Revoke"
      destructive
      action={revokeKeyAction}
      hidden={{ id }}
      trigger={
        <Button type="button" variant="secondary" size="sm">
          Revoke
        </Button>
      }
    />
  );
}
