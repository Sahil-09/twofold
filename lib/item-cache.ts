import { db } from "./db";
import { redis } from "./redis";
import type { ClaimDoc, CommentDoc, ItemDoc } from "./types";

const ITEM_CACHE_TTL = 30;
const NOT_DELETED = { deletedAt: { $exists: false } };

const revive = (value: unknown): unknown => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return new Date(value);
  if (Array.isArray(value)) return value.map(revive);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) out[key] = revive(val);
    return out;
  }
  return value;
};

// v2: the payload now carries comments too, so a cache hit needs no Mongo round trip at all.
const rawKey = (ownerId: string) => `twofold:listraw:v2:${ownerId}`;

export type OwnerListRaw = { items: ItemDoc[]; claims: ClaimDoc[]; comments: CommentDoc[] };

export async function getOwnerListRaw(ownerId: string): Promise<OwnerListRaw> {
  const client = redis();
  if (client) {
    try {
      const raw = await client.get(rawKey(ownerId));
      if (raw) return revive(JSON.parse(raw)) as OwnerListRaw;
    } catch {
      // Fall through to Mongo.
    }
  }

  const items = await db()
    .collection<ItemDoc>("items")
    .find({ ownerId, status: "wanted", ...NOT_DELETED })
    .toArray();
  // Claims and comments both key off the item ids, so they run together instead of in sequence.
  const itemIds = items.map((i) => i._id);
  const [claims, comments] = items.length
    ? await Promise.all([
        db()
          .collection<ClaimDoc>("claims")
          .find({ itemId: { $in: itemIds }, ...NOT_DELETED })
          .toArray(),
        db()
          .collection<CommentDoc>("comments")
          .find({ itemId: { $in: itemIds }, ...NOT_DELETED })
          .sort({ createdAt: 1 })
          .toArray(),
      ])
    : [[], []];

  const payload: OwnerListRaw = { items, claims, comments };
  if (client) {
    try {
      await client.set(rawKey(ownerId), JSON.stringify(payload), "EX", ITEM_CACHE_TTL);
    } catch {
      // Best-effort cache.
    }
  }
  return payload;
}

export async function invalidateOwnerList(ownerId: string): Promise<void> {
  const client = redis();
  if (!client) return;
  try {
    await client.del(rawKey(ownerId));
  } catch {
    // TTL covers lapses.
  }
}
