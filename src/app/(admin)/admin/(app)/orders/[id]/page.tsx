import { notFound, redirect } from "next/navigation";
import { getActor } from "@/server/auth/guards";
import { listingPathForOrder } from "@/server/services/orders";

export const metadata = { title: "Order" };

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  const { id } = await params;
  const href = await listingPathForOrder(actor, id);
  if (!href) notFound();
  redirect(href);
}
