import { redirect } from "next/navigation";
import { BookingRequestForm } from "@/components/forms/booking-request-form";
import { EmptyState } from "@/components/data/empty-state";
import { formatCents } from "@/lib/money";
import { nextOpenDates, type ServiceAreaInput } from "@/lib/scheduling";
import { todayInBusinessZone } from "@/lib/booking-request";
import { getActor } from "@/server/auth/guards";
import { getCatalog } from "@/server/services/catalog";
import { prisma } from "@/server/db/prisma";

export const metadata = { title: "Book a shoot" };

export default async function BookPage() {
  const actor = await getActor();
  if (!actor) redirect("/portal/login");
  const catalog = await getCatalog();
  const packages = catalog.packages.filter((pkg) => pkg.active);
  const addOns = catalog.services.filter((service) => service.isAddOn && service.active);
  const intro = packages[0];
  const [rules, blackouts] = await Promise.all([prisma.availabilityRule.findMany(), prisma.blackoutDate.findMany()]);
  const openDates = nextOpenDates({
    now: new Date(),
    rules,
    blackouts: blackouts.map((blackout) => ({ date: blackout.date.toISOString().slice(0, 10) })),
  });
  const areas: ServiceAreaInput[] = catalog.areas.map((area) => ({
    name: area.name,
    zipCodes: area.zipCodes,
    travelFeeCents: area.travelFeeCents,
    active: area.active,
  }));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Book a shoot</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {intro
            ? `The ${intro.name} package is ${formatCents(intro.priceCents)}. `
            : "Choose a package when one is available. "}
          Drone and video add-ons are quoted after the request. Travel fee follows the ZIP code service area.
        </p>
      </div>
      {packages.length === 0 ? (
        <EmptyState title="No packages are available" body="Amalfi will reopen booking when a package is active." />
      ) : (
        <BookingRequestForm
          packages={packages.map((pkg) => ({ id: pkg.id, name: pkg.name, priceCents: pkg.priceCents, maxSqft: pkg.maxSqft }))}
          addOns={addOns.map((service) => ({
            id: service.id,
            name: service.name,
            pricingMode: service.pricingMode,
            priceCents: service.priceCents,
          }))}
          areas={areas}
          minDate={todayInBusinessZone()}
          openDates={openDates}
        />
      )}
    </div>
  );
}
