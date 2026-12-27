"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { archiveRecordAction, bulkArchiveAction, deleteRecordAction, previewRemovalAction, restoreRecordAction } from "@/app/(admin)/admin/(app)/removal/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogClose, Modal } from "@/components/ui/dialog";

export function RecordMenu({
  kind,
  id,
  name,
  archived,
  canArchive,
  canPermanent,
  deletable,
  returnTo,
  label,
  extra,
  appearance = "text",
}: {
  kind: string;
  id: string;
  name: string;
  archived: boolean;
  canArchive: boolean;
  canPermanent: boolean;
  deletable: boolean;
  returnTo: string;
  label?: string;
  extra?: (close: () => void) => ReactNode;
  appearance?: "text" | "icon" | "responsive";
}) {
  const [open, setOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [blocked, setBlocked] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const archive = archived ? restoreRecordAction : archiveRecordAction;

  async function openDelete() {
    setOpen(false);
    const preview = await previewRemovalAction(kind, id);
    if ("error" in preview && preview.error) {
      setBlocked(preview.error);
      setLines([]);
    } else if ("decision" in preview) {
      setBlocked(preview.decision.reason);
      setLines(preview.decision.lines);
    }
    setDeleteOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    }
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  if (!canArchive && !canPermanent && !extra) return null;
  function close() {
    setOpen(false);
  }
  const menuLabel = label ?? `Actions for ${name}`;
  function iconButton(size: string) {
    return (
      <button
        type="button"
        className={`grid ${size} shrink-0 place-items-center rounded-full border border-border bg-card text-foreground shadow-sm`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={menuLabel}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreHorizontal className="size-5" aria-hidden />
      </button>
    );
  }
  const textButton = (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={menuId}
      aria-label={menuLabel}
      onClick={() => setOpen((value) => !value)}
    >
      Actions
    </Button>
  );
  return (
    <div className="relative" ref={rootRef}>
      {appearance === "icon" ? iconButton("size-10") : null}
      {appearance === "text" ? textButton : null}
      {appearance === "responsive" ? (
        <>
          <span className="sm:hidden">{iconButton("size-12")}</span>
          <span className="hidden sm:inline-flex">{textButton}</span>
        </>
      ) : null}
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={menuLabel}
          className="absolute right-0 z-40 mt-1 w-56 rounded-xl border border-border bg-card p-1 text-sm shadow-lg"
          onMouseDown={(event) => event.stopPropagation()}
        >
          {extra ? extra(close) : null}
          {canArchive ? (
            archived ? (
              <form action={archive}>
                <input type="hidden" name="kind" value={kind} />
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <button type="submit" role="menuitem" className="flex min-h-12 w-full items-center rounded-xl px-3 text-left hover:bg-accent">
                  Restore
                </button>
              </form>
            ) : (
              <button
                type="button"
                role="menuitem"
                className="flex min-h-12 w-full items-center rounded-xl px-3 text-left hover:bg-accent"
                onClick={() => {
                  setOpen(false);
                  setArchiveOpen(true);
                }}
              >
                Archive
              </button>
            )
          ) : null}
          {canPermanent && deletable ? (
            <button type="button" role="menuitem" className="flex min-h-12 w-full items-center rounded-xl px-3 text-left text-destructive hover:bg-accent" onClick={() => void openDelete()}>
              Delete permanently
            </button>
          ) : null}
        </div>
      ) : null}
      <Modal title={`Archive ${name}`} description="The record stays on file and can be restored from Archived." open={archiveOpen} onOpenChange={setArchiveOpen}>
        <form action={archiveRecordAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <Button type="submit">Archive</Button>
          <DialogClose className="inline-flex h-12 items-center rounded-xl border border-border bg-surface px-4 text-sm font-medium">
            Cancel
          </DialogClose>
        </form>
      </Modal>
      <Modal title={`Delete ${name}`} description="This cannot be undone." open={deleteOpen} onOpenChange={setDeleteOpen}>
        {blocked ? <p className="text-sm">{blocked}</p> : null}
        {lines.length > 0 ? (
          <ul className="mb-3 list-disc pl-5 text-sm text-muted-foreground">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
        {blocked ? null : (
          <form action={deleteRecordAction} className="grid gap-3">
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <input type="hidden" name="expected" value="DELETE" />
            <label className="text-sm">
              Type DELETE to confirm
              <Input name="confirm" aria-label="Type DELETE to confirm" className="mt-1" autoComplete="off" />
            </label>
            <Button type="submit" variant="destructive">
              Delete permanently
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function BulkBar({ kind, returnTo, canArchive }: { kind: string; returnTo: string; canArchive: boolean }) {
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  if (!canArchive) return null;
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => {
          const selected = [...document.querySelectorAll<HTMLInputElement>(`input[data-bulk="${kind}"]:checked`)].map((box) => box.value);
          setIds(selected);
          setOpen(true);
        }}
      >
        Archive selected
      </Button>
      <Modal title="Archive selected records" description="Selected records stay on file and can be restored from Archived." open={open} onOpenChange={setOpen}>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => {
              const data = new FormData();
              data.set("kind", kind);
              data.set("returnTo", returnTo);
              for (const id of ids) data.append("recordId", id);
              setOpen(false);
              startTransition(() => {
                void bulkArchiveAction(data);
              });
            }}
          >
            Archive
          </Button>
          <DialogClose className="inline-flex h-12 items-center rounded-xl border border-border bg-surface px-4 text-sm font-medium">
            Cancel
          </DialogClose>
        </div>
      </Modal>
    </>
  );
}
