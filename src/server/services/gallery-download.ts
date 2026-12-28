import "server-only";
import { Readable } from "node:stream";
import { getEnv } from "@/server/env";
import { deleteMediaFile, listMediaKeys, openMediaStream, statMediaFile } from "@/server/storage/filesystem";

const ZIP_TTL_MS = 60 * 60 * 1000;

function contentDisposition(fileName: string) {
  const safe = fileName.replace(/["\\\r\n]/g, "_");
  return `attachment; filename="${safe}"`;
}

export async function sweepTempZips(now = Date.now()) {
  const env = getEnv();
  if (!env.MEDIA_ROOT) return 0;
  const keys = await listMediaKeys(env.MEDIA_ROOT, "tmp/zips");
  let removed = 0;
  for (const key of keys) {
    if (!key.endsWith(".zip")) continue;
    try {
      const info = await statMediaFile(env.MEDIA_ROOT, key);
      if (now - info.mtimeMs >= ZIP_TTL_MS) {
        await deleteMediaFile(env.MEDIA_ROOT, key);
        removed += 1;
      }
    } catch {
      // A concurrent download may already have removed the file.
    }
  }
  return removed;
}

export async function mediaDownloadResponse(input: {
  key: string;
  contentType: string;
  fileName: string;
  cleanup?: boolean;
}) {
  const env = getEnv();
  if (!env.MEDIA_ROOT) throw new Error("MEDIA_ROOT is not configured.");
  const headers = new Headers({
    "Content-Type": input.contentType,
    "Content-Disposition": contentDisposition(input.fileName),
    "X-Accel-Redirect": `/internal-media/${input.key}`,
  });
  if (env.mediaXAccel) {
    return new Response(null, { headers });
  }
  const info = await statMediaFile(env.MEDIA_ROOT, input.key);
  headers.set("Content-Length", String(info.size));
  const stream = openMediaStream(env.MEDIA_ROOT, input.key);
  if (input.cleanup) {
    const root = env.MEDIA_ROOT;
    const key = input.key;
    stream.on("close", () => {
      void deleteMediaFile(root, key);
    });
  }
  return new Response(Readable.toWeb(stream) as ReadableStream, { headers });
}
