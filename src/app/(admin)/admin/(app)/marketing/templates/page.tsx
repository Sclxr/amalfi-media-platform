import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/data/empty-state";
import { TemplateForm } from "@/components/forms/template-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getActor } from "@/server/auth/guards";
import { listTemplates } from "@/server/services/campaigns";

export const metadata = { title: "Templates" };

export default async function TemplatesPage() {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const templates = await listTemplates(actor);
  return (
    <div className="space-y-6">
      <Link className="text-sm text-primary" href="/admin/marketing">
        Marketing
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Templates</h1>
      <Card>
        <CardHeader>
          <CardTitle>Saved</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {templates.length === 0 ? (
            <EmptyState title="No templates yet" body="Save a subject and body so campaigns can reuse the same copy." />
          ) : null}
          {templates.map((template) => (
            <p key={template.id}>
              <Link className="font-medium text-primary" href={`/admin/marketing/templates/${template.id}`}>
                {template.key}
              </Link>{" "}
              · {template.subject}
            </p>
          ))}
        </CardContent>
      </Card>
      <TemplateForm />
    </div>
  );
}
