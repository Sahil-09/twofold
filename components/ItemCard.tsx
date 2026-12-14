import Link from "next/link";
import { boughtAction, claimAction, givenAction, unboughtAction } from "@/app/actions/claims";
import { hostOf, money, shortDate } from "@/lib/format";
import type { ItemView } from "@/lib/items";
import { priorityIcon, priorityLabel } from "@/lib/priority";
import type { Priority } from "@/lib/types";
import { CommentThread } from "./CommentThread";
import { Icon, MaskIcon } from "./icons";
import { PurchaseActions } from "./PurchaseActions";
import { Thumb } from "./Thumb";

/** Chip colours per priority; the filled variants are used on the compact own-list card. */
const TONE: Record<Priority, { filled: string; text: string }> = {
  dream: { filled: "bg-secondary-fixed text-on-secondary-fixed", text: "text-secondary" },
  worth: { filled: "bg-primary-fixed text-on-primary-fixed", text: "text-primary" },
  toppick: { filled: "bg-tertiary-fixed text-on-tertiary-fixed", text: "text-tertiary" },
  nice: { filled: "bg-surface-container text-on-surface-variant", text: "text-on-surface-variant" },
  everyday: {
    filled: "bg-tertiary-fixed text-on-tertiary-fixed",
    text: "text-tertiary",
  },
};

export function ItemCard({
  item,
  mine,
  partnerName,
  settled,
}: {
  item: ItemView;
  mine: boolean;
  partnerName?: string;
  settled?: boolean;
}) {
  const host = hostOf(item.url);
  const tone = TONE[item.priority] ?? TONE.nice;
  const hitTarget =
    item.price !== undefined &&
    item.targetPrice !== undefined &&
    item.price.amount <= item.targetPrice;
  const added = shortDate(item.createdAt);

  const store = host ? (
    <span className="layout-store-full text-label-sm font-medium text-outline">{host}</span>
  ) : null;

  const storeLink = host ? (
    item.url ? (
      <a
        href={item.url}
        target="_blank"
        rel="noreferrer noopener"
        className="layout-store-full text-label-sm font-medium tracking-wide text-outline"
      >
        {host}
      </a>
    ) : (
      store
    )
  ) : null;

  // The wide list shows the shop next to the priority chip; a narrow grid card shows it under the title.
  const compactStore = host ? (
    <span className="layout-store inline-flex min-w-0 items-center gap-1 text-label-sm text-outline">
      <Icon name="globe" className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{host}</span>
    </span>
  ) : null;

  if (mine) {
    return (
      <article
        id={`item-${item.id}`}
        className="wish-card group card flex scroll-mt-20 flex-col gap-[var(--card-gap)] rounded-3xl p-[var(--card-pad)] transition duration-300 hover:shadow-float active:scale-[0.995]"
      >
        <div className="item-meta flex items-center justify-between gap-3">
          <span className={`chip ${tone.filled}`}>
            <Icon name={priorityIcon(item.priority)} className="h-3.5 w-3.5" />
            {priorityLabel(item.priority)}
            {item.occasion?.label ? ` · ${item.occasion.label}` : ""}
          </span>
          {storeLink}
        </div>

        <div className="item-top flex items-center gap-4">
          <div className="relative h-[var(--thumb-h)] w-[var(--thumb-w)] shrink-0 overflow-hidden rounded-2xl bg-surface-low shadow-sm">
            <Link href={`/item/${item.id}`} className="block h-[var(--thumb-h)] w-[var(--thumb-w)]">
              <Thumb
                src={item.imageUrl}
                alt={item.title}
                className="h-[var(--thumb-h)] w-[var(--thumb-w)] transition-transform duration-500 group-hover:scale-105"
              />
            </Link>
            {host ? (
              <span className="shop-pill absolute bottom-2 left-2 inline-flex max-w-[80%] items-center gap-1 rounded-lg bg-surface-lowest/90 px-2 py-1 text-label-sm font-medium text-on-surface shadow-sm backdrop-blur-sm">
                <Icon name="globe" className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate">{host}</span>
              </span>
            ) : null}
            {item.claim?.bought ? (
              <span className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-surface-lowest/90 text-primary backdrop-blur-sm">
                <Icon name="check" className="h-3 w-3" />
              </span>
            ) : null}
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="item-title line-clamp-2 text-title-md font-bold leading-snug">{item.title}</h2>
            {item.note ? (
              <div className="item-note grid-note mt-1 rounded-2xl bg-surface-low p-3">
                <p className="text-label-sm italic text-on-surface-variant">“{item.note}”</p>
              </div>
            ) : null}
            <div className="item-price-row mt-1 flex items-baseline gap-2">
              {item.price ? (
                <span
                  className={`item-price text-headline-sm font-bold ${
                    item.claim ? "text-primary" : "text-on-surface"
                  }`}
                >
                  {money(item.price.amount, item.price.currency)}
                </span>
              ) : null}
              {item.quantity > 1 ? (
                <span className="text-label-sm text-outline">×{item.quantity}</span>
              ) : null}
              {hitTarget ? (
                <span className="text-label-sm text-outline">at your target</span>
              ) : null}
            </div>
            <div className="layout-secondary mt-2 flex items-center gap-1.5 text-on-surface-variant">
              <span className="text-label-sm">
                Added {added}
                {item.occasion?.label ? ` for ${item.occasion.label}` : ""}
              </span>
            </div>
          </div>
        </div>

        {item.note ? (
          <div className="layout-secondary rounded-2xl bg-surface-low p-3">
            <p className="text-label-sm italic text-on-surface-variant">“{item.note}”</p>
          </div>
        ) : null}

        {item.claim ? (
          <div className="animate-pop flex items-center gap-2 rounded-2xl bg-primary-fixed/40 px-3 py-2">
            <Icon
              name={item.claim.bought ? "checkCircle" : "gift"}
              className="h-4 w-4 shrink-0 text-primary"
            />
            <span className="text-label-sm font-semibold text-on-primary-fixed">
              {partnerName ?? "Your partner"} {item.claim.bought ? "bought" : "reserved"} this ·{" "}
              {shortDate(item.claim.boughtAt ?? item.claim.claimedAt)}
            </span>
          </div>
        ) : null}

        <div className="item-footer flex flex-wrap items-center justify-between gap-y-2 pt-1">
          <div className="footer-status flex min-w-0 items-center gap-2">
            <span className="chip bg-surface-low text-on-surface-variant">
              {item.archivedAt ? (
                <>
                  <Icon name="checkCircle" className="h-3.5 w-3.5 text-primary" />
                  <span className="text-primary">Received on {shortDate(item.archivedAt)}</span>
                </>
              ) : hitTarget ? (
                <>
                  <Icon name="checkCircle" className="h-3.5 w-3.5 text-primary" />
                </>
              ) : item.occasion?.label ? (
                <>
                  <Icon name="gift" className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <Icon name="hourglass" className="h-3.5 w-3.5" />
                </>
              )}
            </span>
            {item.secret ? (
              <span className="chip bg-primary-fixed text-on-primary-fixed" title="Only you can see this">
                <Icon name="lock" className="h-3 w-3" />
              </span>
            ) : null}
          </div>

          <Link
            href={`/item/${item.id}`}
            aria-label="Edit wish"
            className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-surface-low text-outline transition-colors hover:text-primary"
          >
            <Icon name="pencil" className="h-4 w-4" />
          </Link>
          {item.url ? (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={`Open on ${host}`}
              className="grid h-8 w-8 place-items-center rounded-full bg-surface-low text-outline transition-colors hover:text-primary"
            >
              <Icon name="external" className="h-4 w-4" />
            </a>
          ) : null}
          <CommentThread
            itemId={item.id}
            comments={item.comments}
            mine
            partnerName={partnerName}
          />
        </div>
      </article>
    );
  }

  return (
    <article
      id={`item-${item.id}`}
      className="wish-card group card flex scroll-mt-20 flex-col gap-[var(--card-gap-tight)] rounded-3xl p-[var(--card-pad)] transition duration-300 hover:shadow-float active:scale-[0.995]"
    >
      <div className="relative h-[var(--card-hero)] w-full overflow-hidden rounded-2xl bg-surface-low">
        <a href={item.url} target="_blank" rel="noreferrer noopener" className="block h-full w-full">
          <Thumb src={item.imageUrl} alt={item.title} className="h-[var(--card-hero)] w-full" />
        </a>

        <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-surface-lowest/90 px-2.5 py-1 shadow-sm backdrop-blur-md">
          <Icon
            name={priorityIcon(item.priority)}
            className={`h-3.5 w-3.5 ${tone.text}`}
          />
          <span className={`text-label-sm font-semibold ${tone.text}`}>
            {priorityLabel(item.priority)}
            {item.occasion?.label ? ` · ${item.occasion.label}` : ""}
          </span>
        </span>

        {host ? (
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer noopener"
            className="chip layout-store-full absolute right-3 top-3 bg-surface-lowest/90 text-on-surface-variant shadow-sm backdrop-blur-md"
          >
            {host}
          </a>
        ) : null}
      </div>

      <div className="item-title-row flex items-start justify-between gap-2 pt-1">
        <span className="min-w-0">
          <span className="item-title block truncate text-title-md font-semibold">{item.title}</span>
          {compactStore}
          <span className="layout-secondary mt-0.5 block truncate text-label-sm text-outline">
            Added {added}
            {item.occasion?.label ? ` for ${item.occasion.label}` : ""}
            {hitTarget ? " · at your target" : ""}
          </span>
        </span>
        <span className="item-price-row flex shrink-0 items-baseline gap-2">
          {item.price ? (
            <span className="item-price text-title-md font-bold text-primary">
              {money(item.price.amount, item.price.currency)}
            </span>
          ) : null}
          {item.quantity > 1 ? (
            <span className="text-label-sm text-outline">×{item.quantity}</span>
          ) : null}
          <span className="grid-note-control ml-auto">
            <CommentThread
              itemId={item.id}
              comments={item.comments}
              mine={false}
              partnerName={partnerName}
              panelHostId={`notes-${item.id}`}
            />
          </span>
        </span>
      </div>

      {item.note ? (
        <div className="layout-secondary rounded-2xl bg-surface-low p-3">
          <p className="text-label-sm italic text-on-surface-variant">
            “{item.note}” — {partnerName ?? "them"}
          </p>
        </div>
      ) : null}

      {item.claim?.bought ? (
        <>
          <div className="animate-pop flex items-start gap-2.5 rounded-2xl bg-primary-fixed/40 p-3">
            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-on-primary">
              <Icon name="check" className="h-3 w-3" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-label-md font-bold leading-tight text-on-primary-fixed">
                {settled ? `Given to ${partnerName ?? "them"}` : `Purchased by you on ${shortDate(item.claim.boughtAt ?? item.claim.claimedAt)}`}
              </p>
              <p className="mt-0.5 text-label-sm text-on-primary-fixed-variant">
                {settled ? `Gift delivered and archived · ${shortDate(item.archivedAt)}` : `Hidden from ${partnerName ?? "them"}. Packaged & ready to surprise! 🎉`}
              </p>
            </div>
            <Icon name="receipt" className="h-4 w-4 shrink-0 text-primary" />
          </div>

          {!settled ? (
            <div className="grid grid-cols-2 gap-2">
              <form action={givenAction}>
                <input type="hidden" name="itemId" value={item.id} />
                <button
                  type="submit"
                  aria-label="Given — archive it"
                  className="btn-primary h-11 w-full text-label-md"
                >
                  <MaskIcon name="archive" className="h-4 w-4" />
                  Given
                </button>
              </form>

              <form action={unboughtAction}>
                <input type="hidden" name="itemId" value={item.id} />
                <button
                  type="submit"
                  aria-label="Undo — not purchased"
                  className="btn-ghost h-11 w-full text-label-md"
                >
                  <MaskIcon name="undo" className="h-4 w-4" />
                  Undo
                </button>
              </form>
            </div>
          ) : null}
        </>
      ) : item.claim ? (
        <>
          <div className="animate-pop rounded-2xl bg-surface-low p-3">
            <p className="text-label-md font-semibold text-on-surface">{settled ? "Given and archived" : "Reserved by you"}</p>
            <p className="text-label-sm text-on-surface-variant">
              {settled ? (item.archivedAt ? `Gift delivered · ${shortDate(item.archivedAt)}` : "Gift delivered. This wish is fulfilled.") : `Hidden from ${partnerName ?? "them"}. Release it if plans change.`}
            </p>
          </div>

          {!settled ? <PurchaseActions itemId={item.id} /> : null}
        </>
      ) : (
        <form action={claimAction}>
          <input type="hidden" name="itemId" value={item.id} />
          <button type="submit" className="btn-primary w-full">
            <Icon name="gift" className="h-4 w-4" />
            I Plan to Buy
          </button>
        </form>
      )}

      <div className="list-note item-footer flex flex-wrap items-center justify-end gap-y-2 pt-1">
        <CommentThread
          itemId={item.id}
          comments={item.comments}
          mine={false}
          partnerName={partnerName}
        />
      </div>

      <div id={`notes-${item.id}`} className="notes-host" />
    </article>
  );
}
