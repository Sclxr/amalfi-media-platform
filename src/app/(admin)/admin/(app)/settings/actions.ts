"use server";

import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/guards";
import { setStaffPermission, updateStaffRole } from "@/server/services/staff";

async function actorOrLogin() {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  return actor;
}

export async function updateStaffRoleAction(formData: FormData) {
  const actor = await actorOrLogin();
  const result = await updateStaffRole(actor, String(formData.get("userId") ?? ""), String(formData.get("role") ?? ""));
  const notice = "error" in result && result.error ? result.error : "Role saved.";
  redirect(`/admin/settings/staff?notice=${encodeURIComponent(notice)}`);
}

export async function setStaffPermissionAction(formData: FormData) {
  const actor = await actorOrLogin();
  const raw = String(formData.get("granted") ?? "");
  const granted = raw === "grant" ? true : raw === "deny" ? false : null;
  const result = await setStaffPermission(
    actor,
    String(formData.get("userId") ?? ""),
    String(formData.get("permissionKey") ?? ""),
    granted,
  );
  const notice = "error" in result && result.error ? result.error : "Permission saved.";
  redirect(`/admin/settings/staff?notice=${encodeURIComponent(notice)}`);
}
