export type Theme = "light" | "dark" | "system";

/** How the wish cards are laid out. Absent on the user doc means a single list column. */
export type Layout = "list" | "grid";

/** Most wanted first; the string values are the form's values, the order is in lib/priority.ts. */
export type Priority = "everyday" | "toppick" | "nice" | "worth" | "dream";

export type UserDoc = {
  _id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  theme: Theme;
  /** Absent means list. */
  layout?: Layout;
  /** Absent means on: only an explicit `false` mutes partner activity. */
  notifyPartnerUpdates?: boolean;
  /** Absent means on. Off lets the owner see claims on their own list. */
  surpriseMode?: boolean;
  /** Absent means on. Off hides the paste-a-link bar. */
  autoParse?: boolean;
  /** Watermark for the "new on their list" dot. */
  partnerSeenAt?: Date;
  createdAt: Date;
};

export type SessionDoc = {
  _id: string; // sha256 of the cookie token, so the DB never holds a usable token
  userId: string;
  expiresAt: Date;
  deletedAt?: Date;
};

export type ItemDoc = {
  _id: string;
  ownerId: string;
  url?: string;
  title: string;
  imageUrl?: string;
  price?: { amount: number; currency: string; capturedAt: Date };
  note?: string;
  priority: Priority;
  quantity: number;
  occasion?: { label: string; date?: string };
  targetPrice?: number;
  /** Hidden from the partner and never announced. */
  secret?: boolean;
  alertedAt?: Date;
  archivedAt?: Date;
  /** Soft-delete marker. Never remove documents; filter this out on read. */
  deletedAt?: Date;
  status: "wanted" | "archived";
  createdAt: Date;
  updatedAt: Date;
};

export type ClaimDoc = {
  _id: string;
  itemId: string;
  claimantId: string;
  claimedAt: Date;
  boughtAt?: Date;
  archivedAt?: Date;
  deletedAt?: Date;
};

export type CommentDoc = {
  _id: string;
  itemId: string;
  authorId: string;
  body: string;
  createdAt: Date;
  deletedAt?: Date;
};

/** Written only for owner-side edits and comments; a claim never produces one. */
export type ActivityDoc = {
  _id: string;
  recipientId: string;
  actorId: string;
  /** Absent on legacy rows: the actor owned the item then, so callers fall back to actorId. */
  ownerId?: string;
  kind: "added" | "updated" | "archived" | "commented";
  itemId: string;
  title: string;
  at: Date;
  readAt?: Date;
  deletedAt?: Date;
};

export type PushSubDoc = {
  _id: string;
  userId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: Date;
  deletedAt?: Date;
};

export type PriceCheckDoc = {
  _id: string;
  itemId: string;
  checkedAt: Date;
  price?: number;
  ok: boolean;
  error?: string;
  deletedAt?: Date;
};
