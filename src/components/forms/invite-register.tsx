"use client";

import { PortalOtpForm } from "@/components/forms/portal-otp-form";

export function InviteRegister({ next, invite }: { next: string; invite: string }) {
  return <PortalOtpForm next={next} invite={invite} />;
}
