import Link from "next/link";
import { redirect } from "next/navigation";
import { ShootForm } from "@/components/shoots/shoot-form";
import { can } from "@/lib/permissions";
import { getActor } from "@/server/auth/guards";
import { shootFormOptions } from "@/server/services/shoots";
import { prisma } from "@/server/db/prisma";

export const metadata = { title: "New shoot" };

export default async function NewShootPage({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string; leadId?: string }>;
}) {
  const actor = await getActor();
  if (!actor) redirect("/admin/login");
  if (!can(actor, "orders.write")) redirect("/admin/bookings");
  const query = await searchParams;
  const options = await shootFormOptions(actor);
  const listing = query.propertyId
    ? await prisma.property.findFirst({
        where: { id: query.propertyId, archivedAt: null },
        select: {
          id: true,
          leadId: true,
          addressLine1: true,
          city: true,
          zip: true,
          propertyType: true,
        },
      })
    : null;
  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      <div>
        <Link href={listing ? `/admin/listings/${listing.id}` : "/admin/bookings"} className="text-sm text-gold">
          {listing ? "Listing" : "Shoots"}
        </Link>
        <h1 className="mt-2 text-[2rem] font-semibold leading-none tracking-tight">New shoot</h1>
        <p className="mt-3 text-muted-foreground">
          {listing
            ? "This books another shoot on the existing listing. Earlier orders, galleries, and invoices stay in place. Nothing is emailed."
            : "One save books the realtor, the listing, the time, and a draft quote. Nothing is emailed."}
        </p>
      </div>
      <ShootForm
        realtors={options.realtors}
        packages={options.packages}
        addOns={options.addOns}
        defaultStart={options.defaultStart}
        listing={listing}
        defaultLeadId={listing?.leadId ?? query.leadId ?? ""}
      />
    </div>
  );
}
