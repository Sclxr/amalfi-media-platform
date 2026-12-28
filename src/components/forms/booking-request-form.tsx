"use client";

import { useActionState, useMemo, useState } from "react";
import { requestBookingAction, type BookingState } from "@/app/(admin)/admin/(app)/orders/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PROPERTY_TYPE_LABELS, PROPERTY_TYPES } from "@/lib/listing";
import { formatCents } from "@/lib/money";
import { travelFeeForZip, type ServiceAreaInput } from "@/lib/scheduling";

export function BookingRequestForm({
  packages,
  addOns,
  areas,
  minDate,
  openDates,
}: {
  packages: { id: string; name: string; priceCents: number; maxSqft: number | null }[];
  addOns: { id: string; name: string; pricingMode: string; priceCents: number | null }[];
  areas: ServiceAreaInput[];
  minDate: string;
  openDates: string[];
}) {
  const [state, action, pending] = useActionState(requestBookingAction, {} satisfies BookingState);
  const [zip, setZip] = useState("");
  const [packageId, setPackageId] = useState(packages[0]?.id ?? "");
  const travel = useMemo(() => (zip.trim().length === 5 ? travelFeeForZip(zip, areas) : null), [areas, zip]);
  const selected = packages.find((pkg) => pkg.id === packageId) ?? packages[0];
  return (
    <form action={action} className="grid gap-4">
      <div className="space-y-2">
        <Label htmlFor="addressLine1">Property address</Label>
        <Input id="addressLine1" name="addressLine1" required />
        {state.fieldErrors?.addressLine1 ? <p className="text-sm text-destructive">{state.fieldErrors.addressLine1}</p> : null}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="city">City</Label>
          <Input id="city" name="city" required defaultValue="Orlando" />
          {state.fieldErrors?.city ? <p className="text-sm text-destructive">{state.fieldErrors.city}</p> : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="zip">ZIP</Label>
          <Input
            id="zip"
            name="zip"
            required
            placeholder="32801"
            inputMode="numeric"
            value={zip}
            onChange={(event) => setZip(event.target.value)}
            onBlur={() => setZip((current) => current.trim())}
          />
          {travel ? (
            <p className="text-sm text-muted-foreground" data-testid="travel-preview">
              {travel.matched
                ? `${travel.areaName}: travel ${formatCents(travel.travelFeeCents)}`
                : "That ZIP is outside the service area."}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Travel fee follows the ZIP code service area.</p>
          )}
          {state.fieldErrors?.zip ? <p className="text-sm text-destructive">{state.fieldErrors.zip}</p> : null}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="propertyType">Property type</Label>
        <select
          id="propertyType"
          name="propertyType"
          className="h-12 w-full rounded-xl border border-border bg-card px-3 text-base"
          defaultValue="SINGLE_FAMILY"
        >
          {PROPERTY_TYPES.map((type) => (
            <option key={type} value={type}>
              {PROPERTY_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="packageId">Package</Label>
        <select
          id="packageId"
          name="packageId"
          className="h-12 w-full rounded-xl border border-border bg-card px-3 text-base"
          required
          value={packageId}
          onChange={(event) => setPackageId(event.target.value)}
        >
          {packages.map((pkg) => (
            <option key={pkg.id} value={pkg.id}>
              {pkg.name} · {formatCents(pkg.priceCents)}
            </option>
          ))}
        </select>
        {selected?.maxSqft ? <p className="text-sm text-muted-foreground">This package covers up to {selected.maxSqft.toLocaleString()} sq ft.</p> : null}
      </div>
      <fieldset className="space-y-2 text-sm">
        <legend className="font-medium">Add-ons</legend>
        {addOns.map((addOn) => (
          <label key={addOn.id} className="flex items-center gap-2">
            <input type="checkbox" name="addOnIds" value={addOn.id} />
            {addOn.name}
            {addOn.pricingMode === "QUOTE"
              ? " · quote"
              : addOn.priceCents !== null
                ? ` · ${formatCents(addOn.priceCents)}`
                : ""}
          </label>
        ))}
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor="preferredDate">Preferred date</Label>
        <Input id="preferredDate" name="preferredDate" type="date" required min={minDate} />
        {openDates.length > 0 ? (
          <p className="text-sm text-muted-foreground">Open dates include {openDates.join(", ")}.</p>
        ) : null}
        {state.fieldErrors?.preferredDate ? <p className="text-sm text-destructive">{state.fieldErrors.preferredDate}</p> : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="instructions">Notes</Label>
        <Textarea id="instructions" name="instructions" />
      </div>
      {state.error ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        Request booking
      </Button>
    </form>
  );
}
