import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/guards";

export const metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const params = await searchParams;
  redirect(params.view === "archived" ? "/admin/listings?view=archived" : "/admin/listings?queue=open");
}
