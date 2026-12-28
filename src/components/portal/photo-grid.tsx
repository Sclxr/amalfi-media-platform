"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PortalPhotoGrid({
  photos,
}: {
  photos: { id: string; fileName: string; src: string; downloadHref?: string }[];
}) {
  const [open, setOpen] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const photo = open === null ? null : photos[open];

  function step(delta: number) {
    setOpen((current) => (current === null ? 0 : (current + delta + photos.length) % photos.length));
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={cn("overflow-hidden rounded-2xl border border-border text-left", photos.length === 1 && "col-span-2 sm:col-span-3")}
            aria-label={item.fileName}
            onClick={() => setOpen(index)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.src} alt={item.fileName} className="aspect-[4/3] w-full object-cover" />
          </button>
        ))}
      </div>
      <Dialog.Root open={photo !== null} onOpenChange={(next) => { if (!next) setOpen(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80" />
          {photo ? (
            <Dialog.Content
              className="fixed inset-0 z-50 overflow-y-auto p-4"
              aria-describedby={undefined}
              onTouchStart={(event) => {
                touchStartX.current = event.changedTouches[0]?.clientX ?? null;
              }}
              onTouchEnd={(event) => {
                const start = touchStartX.current;
                const end = event.changedTouches[0]?.clientX;
                touchStartX.current = null;
                if (start === null || end === undefined) return;
                const delta = end - start;
                if (Math.abs(delta) < 40) return;
                step(delta < 0 ? 1 : -1);
              }}
            >
              <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col items-center justify-center gap-4 py-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt={photo.fileName}
                  data-testid="lightbox-image"
                  className="max-h-[85vh] max-w-full rounded-xl object-contain"
                />
                <Dialog.Title className="max-w-full break-words text-center text-sm text-white">{photo.fileName}</Dialog.Title>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button type="button" variant="secondary" onClick={() => step(-1)}>
                    Previous
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => step(1)}>
                    Next
                  </Button>
                  {photo.downloadHref ? (
                    <a
                      className="inline-flex h-12 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
                      href={photo.downloadHref}
                    >
                      Download
                    </a>
                  ) : null}
                  <Dialog.Close asChild>
                    <Button type="button" variant="secondary">
                      Close
                    </Button>
                  </Dialog.Close>
                </div>
              </div>
            </Dialog.Content>
          ) : null}
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
