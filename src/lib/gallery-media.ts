const PHOTO_EXT = /\.(jpe?g|png|gif|webp|heic|heif|avif)$/i;

/** Gallery uploads are photo-only. Video and documents are not accepted. */
export function isGalleryPhoto(input: { mimeType?: string | null; fileName?: string | null }): boolean {
  const mime = (input.mimeType ?? "").toLowerCase();
  if (mime.startsWith("video/") || mime === "application/pdf" || mime.startsWith("application/")) return false;
  if (mime.startsWith("image/")) return true;
  return PHOTO_EXT.test(input.fileName ?? "");
}

export const GALLERY_PHOTO_ONLY_COPY =
  "Gallery uploads are photos only. Video and document files are not available yet.";
