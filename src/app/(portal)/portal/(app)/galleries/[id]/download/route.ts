import { redirect } from "next/navigation";
import { getActor } from "@/server/auth/guards";
import { writeAudit } from "@/server/audit";
import { mediaDownloadResponse } from "@/server/services/gallery-download";
import { clientGallery, downloadDecisionFor } from "@/server/services/galleries";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor?.clientId) return new Response("Sign in required.", { status: 401 });
  const { id } = await context.params;
  const assetId = new URL(request.url).searchParams.get("assetId")?.trim() ?? "";
  if (!assetId) redirect(`/portal/galleries/${id}/zip`);
  const gallery = await clientGallery(actor.clientId, id);
  if (!gallery) return new Response("Not found.", { status: 404 });
  const decision = downloadDecisionFor(gallery);
  if (!decision.allowed) return new Response("Payment required before download.", { status: 402 });
  const asset = gallery.assets.find((item) => item.id === assetId && item.kind === "PHOTO");
  if (!asset) return new Response("Not found.", { status: 404 });
  await writeAudit({
    actorId: actor.id,
    action: "gallery.download",
    entityType: "MediaAsset",
    entityId: asset.id,
    after: { galleryId: gallery.id, fileName: asset.fileName, reason: decision.reason },
  });
  return mediaDownloadResponse({
    key: asset.storageKey,
    contentType: asset.mimeType || "application/octet-stream",
    fileName: asset.fileName,
  });
}
