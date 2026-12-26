"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  createListingOrderAction,
  deleteListingPhotosAction,
  moveListingPhotosAction,
  prepareListingGalleryAction,
  publishListingGalleryAction,
  reorderListingPhotosAction,
  replaceListingPhotoAction,
  saveListingPhotoAction,
  setListingCoverAction,
  updateGalleryDetailsAction,
} from "@/app/(admin)/admin/(app)/listings/actions";
import { RecordMenu } from "@/components/removal/record-menu";
import { AskConfirm } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GALLERY_PHOTO_ONLY_COPY } from "@/lib/gallery-media";
import { movePhotoOrder } from "@/lib/listing";
import { putSignedPhoto } from "@/lib/upload-photo";
import { cn } from "@/lib/utils";

export type ManagedPhoto = { id: string; fileName: string; src: string; cover: boolean };

export type ManagedGallery = {
  id: string;
  title: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  requirePaid: boolean;
  photos: ManagedPhoto[];
};

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT");
}

export function GalleryManager({
  propertyId,
  orderId,
  cancelled,
  galleries,
  canWrite,
  canDeleteGallery = false,
}: {
  propertyId: string;
  orderId: string | null;
  cancelled: boolean;
  galleries: ManagedGallery[];
  canWrite: boolean;
  canDeleteGallery?: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef(galleries[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [rows, setRows] = useState<{ name: string; state: string }[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    if (!openId) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);
  const incoming = galleries.map((gallery) => gallery.photos.map((photo) => photo.id).join(",")).join("|");
  const [orders, setOrders] = useState<Record<string, string[]>>(() => photoOrder(galleries));
  const [tracked, setTracked] = useState(incoming);
  if (tracked !== incoming) {
    setTracked(incoming);
    setOrders(photoOrder(galleries));
  }

  const photos = galleries.flatMap((gallery) => gallery.photos.map((photo) => ({ ...photo, galleryId: gallery.id })));
  const open = photos.find((photo) => photo.id === openId) ?? null;
  const openGallery = galleries.find((gallery) => gallery.id === open?.galleryId) ?? null;

  async function uploadFiles(files: File[]) {
    if (!orderId) return;
    setPending(true);
    setError(null);
    setRows(files.map((file) => ({ name: file.name, state: "Waiting" })));
    let galleryId = galleryRef.current;
    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index]!;
        setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, state: "Uploading" } : row)));
        if (!galleryId) {
          const prepared = await prepareListingGalleryAction(propertyId, { orderId });
          if (prepared.error || !prepared.id) {
            setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, state: "Failed" } : row)));
            setError(prepared.error ?? "Could not prepare the gallery.");
            break;
          }
          galleryId = prepared.id;
          galleryRef.current = galleryId;
        }
        const stored = await putSignedPhoto(file);
        if (stored.error || !stored.photo) {
          setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, state: "Failed" } : row)));
          setError(stored.error ?? "The photo was not stored. Try again.");
          break;
        }
        const saved = await saveListingPhotoAction(galleryId, stored.photo);
        if (saved.error) {
          setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, state: "Failed" } : row)));
          setError(saved.error);
          break;
        }
        setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, state: "Saved" } : row)));
      }
      router.refresh();
    } catch (caught) {
      if (isNextRedirect(caught)) throw caught;
      setError("The photo could not be saved. Try again.");
    } finally {
      setPending(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function applyOrder(galleryId: string, next: string[]) {
    setOrders((current) => ({ ...current, [galleryId]: next }));
    startTransition(() => {
      void reorderListingPhotosAction(propertyId, galleryId, next);
    });
  }

  async function replaceOpen(file: File) {
    if (!open) return;
    setPending(true);
    setError(null);
    try {
      const stored = await putSignedPhoto(file);
      if (stored.error || !stored.photo) {
        setError(stored.error ?? "The photo was not stored. Try again.");
        return;
      }
      const saved = await replaceListingPhotoAction(propertyId, open.id, stored.photo);
      if (saved.error) {
        setError(saved.error);
        return;
      }
      router.refresh();
    } catch (caught) {
      if (isNextRedirect(caught)) throw caught;
      setError("The photo could not be replaced. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (!orderId && !cancelled) {
    return (
      <div className="rounded-md border border-dashed border-border px-4 py-10 text-center">
        <p className="text-sm text-muted-foreground">No shoot yet. Photos stay with a media-only order so jobs do not mix. {GALLERY_PHOTO_ONLY_COPY}</p>
        {canWrite ? (
          <div className="mt-4">
            <AskConfirm
              title="Create a media-only order"
              body="This listing has no order. Create a media-only order for these photos? It will not enter shoot scheduling."
              confirmLabel="Create media-only order"
              onConfirm={() => createListingOrderAction(propertyId)}
              trigger={<Button type="button">Create a media-only order for these photos</Button>}
            />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {cancelled ? <p className="text-sm text-muted-foreground">This shoot was cancelled. Choose another shoot to add photos.</p> : null}
      {canWrite && !cancelled ? (
        <div id="upload" className="min-w-0 space-y-3 rounded-2xl border border-border p-4">
          <p className="text-sm text-muted-foreground">{GALLERY_PHOTO_ONLY_COPY}</p>
          <label className="relative flex min-h-12 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground">
            Choose photos
            <input ref={inputRef} id="gallery-file" type="file" accept="image/*" multiple aria-label="Gallery file" className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
          {rows.length > 0 ? (
            <ul className="space-y-1 text-sm" aria-live="polite">
              {rows.map((row) => (
                <li key={row.name}>
                  {row.name} · {row.state}
                </li>
              ))}
            </ul>
          ) : null}
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <Button
            type="button"
            disabled={pending}
            onClick={() => {
              const files = [...(inputRef.current?.files ?? [])];
              if (files.length === 0) {
                setError("Choose a photo to upload.");
                return;
              }
              void uploadFiles(files);
            }}
          >
            {pending ? "Uploading" : "Upload photos"}
          </Button>
        </div>
      ) : null}
      {galleries.length === 0 ? <p className="text-sm text-muted-foreground">No photos for this shoot yet.</p> : null}
      {galleries.map((gallery) => {
        const ids = orders[gallery.id] ?? gallery.photos.map((photo) => photo.id);
        const ordered = ids.map((id) => gallery.photos.find((photo) => photo.id === id)).filter((photo): photo is ManagedPhoto => Boolean(photo));
        const otherGalleries = galleries.filter((item) => item.id !== gallery.id);
        return (
          <section key={gallery.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">{gallery.title}</h3>
                <p className="text-sm text-muted-foreground">
                  {gallery.status === "PUBLISHED" ? "Published for the client." : gallery.status === "ARCHIVED" ? "Archived" : "Draft"}
                  {gallery.requirePaid ? " · Payment required before download" : " · Downloads are open"}
                </p>
              </div>
              {canWrite ? (
                <div className="flex flex-wrap gap-2">
                  <form action={publishListingGalleryAction}>
                    <input type="hidden" name="propertyId" value={propertyId} />
                    <input type="hidden" name="galleryId" value={gallery.id} />
                    <input type="hidden" name="mode" value={gallery.status === "PUBLISHED" ? "unpublish" : "publish"} />
                    <Button type="submit" variant="secondary" size="sm">
                      {gallery.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                    </Button>
                  </form>
                  {canDeleteGallery ? (
                    <RecordMenu
                      kind="gallery"
                      id={gallery.id}
                      name={gallery.title}
                      archived={false}
                      canArchive={false}
                      canPermanent
                      deletable
                      returnTo={`/admin/listings/${propertyId}?tab=gallery`}
                    />
                  ) : null}
                  {gallery.status !== "ARCHIVED" ? (
                    <AskConfirm
                      title="Archive gallery"
                      body="Archive this gallery? It stays on the shoot and is hidden from the client."
                      confirmLabel="Archive"
                      onConfirm={() => {
                        const data = new FormData();
                        data.set("propertyId", propertyId);
                        data.set("galleryId", gallery.id);
                        data.set("mode", "archive");
                        return publishListingGalleryAction(data);
                      }}
                      trigger={<Button type="button" variant="secondary" size="sm">Archive</Button>}
                    />
                  ) : null}
                  <details className="text-sm">
                    <summary className="cursor-pointer text-primary">Gallery details</summary>
                    <form action={updateGalleryDetailsAction.bind(null, propertyId)} className="mt-3 grid gap-3 rounded-md border border-border p-3">
                      <input type="hidden" name="galleryId" value={gallery.id} />
                      <div className="space-y-2">
                        <Label htmlFor={`title-${gallery.id}`}>Title</Label>
                        <Input id={`title-${gallery.id}`} name="title" defaultValue={gallery.title} />
                      </div>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" name="requirePaid" defaultChecked={gallery.requirePaid} />
                        Require payment before download
                      </label>
                      <Button type="submit" variant="secondary" size="sm">
                        Save gallery
                      </Button>
                    </form>
                  </details>
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-3 text-sm">
              <a className="text-primary" href={`/admin/listings/${propertyId}/preview/${gallery.id}`}>
                Preview as client
              </a>
              {canWrite && selected.length > 0 ? (
                <>
                  <AskConfirm
                    title="Delete photos"
                    body={`Delete ${selected.length} selected photo${selected.length === 1 ? "" : "s"}? This cannot be undone.`}
                    confirmLabel="Delete"
                    destructive
                    onConfirm={() => deleteListingPhotosAction(propertyId, selected)}
                    trigger={<Button type="button" variant="destructive" size="sm">Delete selected</Button>}
                  />
                  {otherGalleries.length > 0 ? (
                    <label className="flex items-center gap-2">
                      Move to
                      <select
                        aria-label="Move selected photos"
                        className="h-8 rounded-sm border border-border bg-background px-2"
                        defaultValue=""
                        onChange={(event) => {
                          const target = event.target.value;
                          if (!target) return;
                          startTransition(() => {
                            void moveListingPhotosAction(propertyId, selected, target);
                          });
                        }}
                      >
                        <option value="">Choose a gallery</option>
                        {otherGalleries.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </>
              ) : null}
            </div>
            {ordered.length === 0 ? <p className="text-sm text-muted-foreground">No photos for this shoot yet.</p> : null}
            <PhotoGrid
              photos={ordered}
              ids={ids}
              canWrite={canWrite}
              selected={selected}
              onSelect={(photoId, checked) => {
                setSelected((current) => (checked ? [...current, photoId] : current.filter((id) => id !== photoId)));
              }}
              onOpen={setOpenId}
              onReorder={(next) => applyOrder(gallery.id, next)}
            />
          </section>
        );
      })}
      {open && openGallery ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Photo">
          <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col items-center justify-center gap-4 py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.src} alt={open.fileName} className="max-h-[50vh] max-w-full rounded-xl object-contain" />
            <p className="text-sm text-white">{open.fileName}{open.cover ? " · Listing cover" : ""}</p>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" variant="secondary" onClick={() => setOpenId(stepId(openGallery.photos, open.id, -1))}>
                Previous
              </Button>
              <Button type="button" variant="secondary" onClick={() => setOpenId(stepId(openGallery.photos, open.id, 1))}>
                Next
              </Button>
              {canWrite ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    startTransition(() => {
                      void setListingCoverAction(propertyId, open.id);
                    });
                  }}
                >
                  Set as cover
                </Button>
              ) : null}
              <a className="inline-flex h-12 items-center rounded-xl border border-border bg-surface px-4 text-sm font-medium" href={open.src} download={open.fileName}>
                Download
              </a>
              {canWrite ? (
                <label className="inline-flex h-12 cursor-pointer items-center rounded-xl border border-border bg-surface px-4 text-sm font-medium">
                  Replace
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    aria-label={`Replace ${open.fileName}`}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void replaceOpen(file);
                    }}
                  />
                </label>
              ) : null}
              {canWrite ? (
                <AskConfirm
                  title="Delete this photo"
                  body={`Delete ${open.fileName}? This cannot be undone.`}
                  confirmLabel="Delete"
                  destructive
                  onConfirm={() => deleteListingPhotosAction(propertyId, [open.id])}
                  trigger={<Button type="button" variant="destructive">Delete</Button>}
                />
              ) : null}
              <Button type="button" variant="secondary" onClick={() => setOpenId(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const PRESS_DELAY_MS = 200;

function PhotoGrid({
  photos,
  ids,
  canWrite,
  selected,
  onSelect,
  onOpen,
  onReorder,
}: {
  photos: ManagedPhoto[];
  ids: string[];
  canWrite: boolean;
  selected: string[];
  onSelect: (photoId: string, checked: boolean) => void;
  onOpen: (photoId: string) => void;
  onReorder: (next: string[]) => void;
}) {
  const dragged = useRef(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: PRESS_DELAY_MS, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(event: DragEndEvent) {
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : "";
    if (overId && activeId !== overId) onReorder(movePhotoOrder(ids, activeId, overId));
    setTimeout(() => {
      dragged.current = false;
    }, 0);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDragCancel={() => {
        dragged.current = false;
      }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" data-testid="listing-photos">
          {photos.map((photo) => (
            <SortablePhoto
              key={photo.id}
              photo={photo}
              canWrite={canWrite}
              selected={selected.includes(photo.id)}
              dragged={dragged}
              onSelect={onSelect}
              onOpen={onOpen}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function SortablePhoto({
  photo,
  canWrite,
  selected,
  dragged,
  onSelect,
  onOpen,
}: {
  photo: ManagedPhoto;
  canWrite: boolean;
  selected: boolean;
  dragged: { current: boolean };
  onSelect: (photoId: string, checked: boolean) => void;
  onOpen: (photoId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: photo.id,
    disabled: !canWrite,
  });
  return (
    <figure
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("space-y-2 rounded-2xl border border-border p-2", selected && "ring-2 ring-gold", isDragging && "z-10 opacity-70")}
    >
      <button
        type="button"
        className="block w-full"
        aria-label={photo.fileName}
        onClick={() => {
          if (dragged.current) return;
          onOpen(photo.id);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.src} alt={photo.fileName} draggable={false} className="pointer-events-none aspect-[4/3] w-full rounded-xl object-cover" />
      </button>
      {canWrite ? (
        <button
          type="button"
          className="flex h-12 w-full cursor-grab items-center justify-center rounded-xl border border-border text-sm active:cursor-grabbing"
          aria-label={`Reorder ${photo.fileName}`}
          {...attributes}
          {...listeners}
        >
          Drag to reorder
        </button>
      ) : null}
      <div className="flex items-center justify-between gap-2 text-xs">
        {canWrite ? (
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              aria-label={`Select ${photo.fileName}`}
              checked={selected}
              onChange={(event) => onSelect(photo.id, event.target.checked)}
            />
            Select
          </label>
        ) : (
          <span />
        )}
        {photo.cover ? <span className="text-muted-foreground">Cover</span> : null}
      </div>
    </figure>
  );
}

function photoOrder(galleries: ManagedGallery[]) {
  return Object.fromEntries(galleries.map((gallery) => [gallery.id, gallery.photos.map((photo) => photo.id)]));
}

function stepId(photos: ManagedPhoto[], id: string, delta: number) {
  const index = photos.findIndex((photo) => photo.id === id);
  if (index < 0 || photos.length === 0) return id;
  return photos[(index + delta + photos.length) % photos.length]!.id;
}
