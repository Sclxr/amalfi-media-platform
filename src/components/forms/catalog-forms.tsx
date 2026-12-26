"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionState } from "@/app/(admin)/admin/(app)/crm/actions";

export function PackageEditor({
  action,
  item,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  item: { id: string; name: string; description: string | null; priceCents: number; durationMin: number; maxSqft: number | null; active: boolean };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3 border-t border-border py-4 md:grid-cols-6">
      <input type="hidden" name="id" value={item.id} />
      <Input name="name" defaultValue={item.name} aria-label="Package name" />
      <Input name="description" defaultValue={item.description ?? ""} aria-label="Description" />
      <Input name="price" defaultValue={(item.priceCents / 100).toFixed(2)} aria-label="Price in dollars" />
      <Input name="durationMin" type="number" defaultValue={item.durationMin} aria-label="Duration minutes" />
      <Input name="maxSqft" defaultValue={item.maxSqft ?? ""} aria-label="Max square feet" placeholder="sqft" />
      <div className="flex items-center gap-2">
        <select name="active" defaultValue={String(item.active)} className="h-12 rounded-xl border border-border bg-card px-3 text-base" aria-label="Active">
          <option value="true">Active</option>
          <option value="false">Hidden</option>
        </select>
        <Button type="submit" size="sm" disabled={pending}>
          Save
        </Button>
      </div>
      {state.error ? <p className="text-sm text-destructive md:col-span-6">{state.error}</p> : null}
    </form>
  );
}

export function ServiceEditor({
  action,
  item,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  item: { id: string; name: string; pricingMode: "FIXED" | "QUOTE"; priceCents: number | null; active: boolean };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3 border-t border-border py-4 md:grid-cols-5">
      <input type="hidden" name="id" value={item.id} />
      <Input name="name" defaultValue={item.name} aria-label="Add-on name" />
      <select name="pricingMode" defaultValue={item.pricingMode} className="h-12 rounded-xl border border-border bg-card px-3 text-base" aria-label="Pricing mode">
        <option value="QUOTE">Quote</option>
        <option value="FIXED">Fixed</option>
      </select>
      <Input name="price" defaultValue={item.priceCents === null ? "" : (item.priceCents / 100).toFixed(2)} aria-label="Price" placeholder="Price if fixed" />
      <select name="active" defaultValue={String(item.active)} className="h-12 rounded-xl border border-border bg-card px-3 text-base" aria-label="Active">
        <option value="true">Active</option>
        <option value="false">Hidden</option>
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        Save
      </Button>
      {state.error ? <p className="text-sm text-destructive md:col-span-5">{state.error}</p> : null}
    </form>
  );
}

export function AreaEditor({
  action,
  item,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  item: { id: string; name: string; zipCodes: string[]; travelFeeCents: number; active: boolean };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3 border-t border-border py-4 md:grid-cols-5">
      <input type="hidden" name="id" value={item.id} />
      <Input name="name" defaultValue={item.name} aria-label="Zone name" />
      <Input name="zipCodes" defaultValue={item.zipCodes.join(", ")} aria-label="ZIP codes" />
      <Input name="travelFee" defaultValue={(item.travelFeeCents / 100).toFixed(2)} aria-label="Travel fee" />
      <select name="active" defaultValue={String(item.active)} className="h-12 rounded-xl border border-border bg-card px-3 text-base" aria-label="Active">
        <option value="true">Active</option>
        <option value="false">Hidden</option>
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        Save
      </Button>
      {state.error ? <p className="text-sm text-destructive md:col-span-5">{state.error}</p> : null}
    </form>
  );
}

export function PackageCreateForm({
  action,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3 border-t border-border py-4 md:grid-cols-6">
      <Input name="name" aria-label="New package name" placeholder="Package name" required />
      <Input name="description" aria-label="New package description" placeholder="Description" />
      <Input name="price" aria-label="New package price" placeholder="120.00" required />
      <Input name="durationMin" type="number" defaultValue={60} aria-label="New package duration minutes" />
      <Input name="maxSqft" aria-label="New package max square feet" placeholder="sqft" />
      <div className="flex items-center gap-2">
        <select name="active" defaultValue="true" className="h-12 rounded-xl border border-border bg-card px-3 text-base" aria-label="New package active">
          <option value="true">Active</option>
          <option value="false">Hidden</option>
        </select>
        <Button type="submit" size="sm" disabled={pending}>
          Create package
        </Button>
      </div>
      {state.error ? <p className="text-sm text-destructive md:col-span-6">{state.error}</p> : null}
    </form>
  );
}

export function ServiceCreateForm({
  action,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3 border-t border-border py-4 md:grid-cols-5">
      <Input name="name" aria-label="New add-on name" placeholder="Add-on name" required />
      <select name="pricingMode" defaultValue="QUOTE" className="h-12 rounded-xl border border-border bg-card px-3 text-base" aria-label="New add-on pricing mode">
        <option value="QUOTE">Quote</option>
        <option value="FIXED">Fixed</option>
      </select>
      <Input name="price" aria-label="New add-on price" placeholder="Price if fixed" />
      <select name="active" defaultValue="true" className="h-12 rounded-xl border border-border bg-card px-3 text-base" aria-label="New add-on active">
        <option value="true">Active</option>
        <option value="false">Hidden</option>
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        Create add-on
      </Button>
      {state.error ? <p className="text-sm text-destructive md:col-span-5">{state.error}</p> : null}
    </form>
  );
}

export function AreaCreateForm({
  action,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3 border-t border-border py-4 md:grid-cols-5">
      <Input name="name" aria-label="New zone name" placeholder="Zone name" required />
      <Input name="zipCodes" aria-label="New zone ZIP codes" placeholder="32801, 32803" />
      <Input name="travelFee" aria-label="New zone travel fee" placeholder="0.00" required />
      <select name="active" defaultValue="true" className="h-12 rounded-xl border border-border bg-card px-3 text-base" aria-label="New zone active">
        <option value="true">Active</option>
        <option value="false">Hidden</option>
      </select>
      <Button type="submit" size="sm" disabled={pending}>
        Create travel zone
      </Button>
      {state.error ? <p className="text-sm text-destructive md:col-span-5">{state.error}</p> : null}
    </form>
  );
}
