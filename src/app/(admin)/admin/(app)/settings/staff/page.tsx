import { forbidden, redirect } from "next/navigation";
import { setStaffPermissionAction, updateStaffRoleAction } from "@/app/(admin)/admin/(app)/settings/actions";
import { NoticeBanner } from "@/components/data/notice-banner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { controlClass } from "@/components/ui/control";
import { can, PERMISSIONS } from "@/lib/permissions";
import { getActor } from "@/server/auth/guards";
import { listStaff } from "@/server/services/staff";

export const metadata = { title: "Staff" };

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  if (!can(actor, "users.manage")) forbidden();
  const query = await searchParams;
  const staff = await listStaff(actor);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Staff</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Admin and staff accounts, their roles, and permission overrides.</p>
      </div>
      {query.notice ? <NoticeBanner>{query.notice}</NoticeBanner> : null}
      {staff.map((user) => (
        <Card key={user.id}>
          <CardHeader>
            <CardTitle>
              {user.name} · {user.role.toLowerCase()}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-muted-foreground">{user.email}</p>
            <form action={updateStaffRoleAction} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="userId" value={user.id} />
              <label className="text-sm">
                Role
                <select name="role" defaultValue={user.role} aria-label={`Role for ${user.name}`} className={`mt-1 block ${controlClass}`}>
                  <option value="ADMIN">Admin</option>
                  <option value="STAFF">Staff</option>
                </select>
              </label>
              <Button type="submit" variant="secondary" size="sm">
                Save role
              </Button>
            </form>
            <div className="space-y-2">
              <p className="font-medium">Permissions</p>
              {PERMISSIONS.map((permission) => {
                const override = user.overrides.find((item) => item.key === permission.key);
                const fromRole = user.rolePermissions.includes(permission.key);
                const effective = override ? override.granted : fromRole;
                return (
                  <form key={permission.key} action={setStaffPermissionAction} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2">
                    <div>
                      <p>{permission.key}</p>
                      <p className="text-muted-foreground">
                        {permission.description} · {effective ? "allowed" : "blocked"}
                        {override ? " · override" : " · from role"}
                      </p>
                    </div>
                    <input type="hidden" name="userId" value={user.id} />
                    <input type="hidden" name="permissionKey" value={permission.key} />
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" name="granted" value="grant" variant="secondary" size="sm">
                        Grant
                      </Button>
                      <Button type="submit" name="granted" value="deny" variant="secondary" size="sm">
                        Deny
                      </Button>
                      <Button type="submit" name="granted" value="role" variant="secondary" size="sm">
                        Use role
                      </Button>
                    </div>
                  </form>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
