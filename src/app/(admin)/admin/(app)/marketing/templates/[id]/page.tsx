import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TemplateForm } from "@/components/forms/template-form";
import { SetCrumb } from "@/components/shell/crumbs";
import { getActor } from "@/server/auth/guards";
import { getTemplate } from "@/server/services/campaigns";

export const metadata = { title: "Edit template" };

export default async function TemplateEditPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const { id } = await params;
  const template = await getTemplate(actor, id);
  if (!template) notFound();
  return (
    <div className="space-y-6">
      <SetCrumb id={template.id} label={template.key} />
      <Link className="text-sm text-primary" href="/admin/marketing/templates">
        Templates
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Edit template</h1>
      <TemplateForm template={{ key: template.key, subject: template.subject, body: template.bodyMjml }} />
    </div>
  );
}
