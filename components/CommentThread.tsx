"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { addCommentAction } from "@/app/actions/comments";
import { useRouter } from "next/navigation";
import { relativeTime } from "@/lib/format";
import type { CommentView } from "@/lib/view";
import { Icon } from "./icons";

/** Icon-only toggle for the card's action row; the notes panel opens beneath the card. */
export function CommentThread({
  itemId,
  comments,
  mine,
  partnerName,
  panelHostId,
}: {
  itemId: string;
  comments?: CommentView[];
  mine: boolean;
  partnerName?: string;
  /** Portals the panel out of a narrow row so it can span the whole card. */
  panelHostId?: string;
}) {
  const count = comments?.length ?? 0;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (panelHostId) setHost(document.getElementById(panelHostId));
  }, [panelHostId]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) router.refresh();
  }

  const panel = (
    <div className="notes-panel basis-full flex w-full min-w-0 flex-col gap-3 rounded-2xl bg-surface-low px-3 py-3">
      {comments?.map((comment) => (
        <div key={comment.id} className="text-label-sm">
          <span className="font-semibold text-primary">
            {comment.byOwner === mine ? "You" : partnerName ?? "Them"}
          </span>{" "}
          <span className="text-outline">{relativeTime(comment.createdAt)}</span>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-on-surface-variant">
            {comment.body}
          </p>
        </div>
      ))}

      <form action={addCommentAction.bind(null, itemId)} className="flex flex-col gap-2">
        <textarea
          name="body"
          required
          maxLength={1000}
          rows={2}
          placeholder="Say something sweet…"
          aria-label="Add a note"
          className="field w-full resize-none"
        />
        <button type="submit" className="btn-primary h-9 self-end px-5 text-label-sm">
          Post note
        </button>
      </form>
    </div>
  );

  return (
    <>
      <button
        type="button"
        aria-label={count ? `${count} ${count === 1 ? "note" : "notes"}` : "Add a note"}
        aria-expanded={open}
        onClick={toggle}
        className="note-toggle relative grid h-8 w-8 place-items-center rounded-full bg-surface-low text-outline transition-colors hover:text-primary"
      >
        <Icon name="chat" className="h-4 w-4" />
        {count ? (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-0.5 text-[10px] font-bold leading-none text-on-primary">
            {count}
          </span>
        ) : null}
      </button>

      {open ? panelHostId && host ? createPortal(panel, host) : panel : null}
    </>
  );
}
