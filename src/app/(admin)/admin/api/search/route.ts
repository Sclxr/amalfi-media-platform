import { NextResponse } from "next/server";
import { getActor } from "@/server/auth/guards";
import { searchRecords } from "@/server/services/search";

export async function GET(request: Request) {
  const actor = await getActor();
  if (!actor || (actor.role !== "ADMIN" && actor.role !== "STAFF")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";
  const results = await searchRecords(actor, q);
  return NextResponse.json({ results });
}
