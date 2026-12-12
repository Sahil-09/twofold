"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser, invalidateUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { rememberLayout } from "@/lib/layout";
import { rememberTheme } from "@/lib/theme";
import type { Layout, PushSubDoc, Theme, UserDoc } from "@/lib/types";

export async function saveSettings(formData: FormData): Promise<void> {
  const user = await requireUser();
  const displayName = String(formData.get("displayName") ?? "").trim().slice(0, 60);
  const theme = String(formData.get("theme") ?? "system") as Theme;
  if (!displayName) return;

  const chosen = ["light", "dark", "system"].includes(theme) ? theme : "system";
  await db()
    .collection<UserDoc>("users")
    .updateOne({ _id: user.id }, { $set: { displayName, theme: chosen } });
  await invalidateUser(user.id);
  await rememberTheme(chosen);
  revalidatePath("/");
  revalidatePath("/settings");
}

export async function setTheme(theme: Theme): Promise<void> {
  const user = await requireUser();
  if (!["light", "dark", "system"].includes(theme)) return;
  await db().collection<UserDoc>("users").updateOne({ _id: user.id }, { $set: { theme } });
  await invalidateUser(user.id);
  await rememberTheme(theme);
  revalidatePath("/");
  revalidatePath("/settings");
}

export async function setLayout(layout: Layout): Promise<void> {
  const user = await requireUser();
  if (!["list", "grid"].includes(layout)) return;
  await db().collection<UserDoc>("users").updateOne({ _id: user.id }, { $set: { layout } });
  await invalidateUser(user.id);
  await rememberLayout(layout);
  revalidatePath("/");
  revalidatePath("/settings");
}

/** The three user preferences that used to be chips or one-off actions. */
const SETTINGS = {
  surpriseMode: "surpriseMode",
  autoParse: "autoParse",
  partnerUpdates: "notifyPartnerUpdates",
} as const satisfies Record<string, keyof UserDoc>;

export type SettingKey = keyof typeof SETTINGS;

const SettingInput = z.object({
  key: z.enum(["surpriseMode", "autoParse", "partnerUpdates"]),
  enabled: z.boolean(),
});

/** Every toggle writes the same field shape; the key list is the allowlist. */
export async function setSetting(key: unknown, enabled: unknown): Promise<void> {
  const user = await requireUser();
  const parsed = SettingInput.safeParse({ key, enabled });
  if (!parsed.success) return;

  await db()
    .collection<UserDoc>("users")
    .updateOne(
      { _id: user.id },
      { $set: { [SETTINGS[parsed.data.key]]: parsed.data.enabled } },
    );
  await invalidateUser(user.id);
  revalidatePath("/");
  revalidatePath("/settings");
}

/** Called when the partner's list is actually opened, which clears the nav dot. */
export async function markPartnerSeenAction(): Promise<void> {
  const user = await requireUser();
  await db()
    .collection<UserDoc>("users")
    .updateOne({ _id: user.id }, { $set: { partnerSeenAt: new Date() } });
  await invalidateUser(user.id);
  // No revalidate: the dot is recomputed on the next navigation, and a refresh here re-fired the
  // caller on every render.
}

const SubscriptionInput = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(200) }),
});

export async function subscribeAction(input: unknown): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const parsed = SubscriptionInput.safeParse(input);
  if (!parsed.success) return { ok: false };

  await db()
    .collection<PushSubDoc>("pushSubs")
    .updateOne(
      { userId: user.id, endpoint: parsed.data.endpoint },
      {
        $set: { keys: parsed.data.keys },
        $setOnInsert: { _id: randomUUID(), userId: user.id, createdAt: new Date() },
      },
      { upsert: true },
    );
  return { ok: true };
}

export async function unsubscribeAction(endpoint: string): Promise<void> {
  const user = await requireUser();
  await db()
    .collection<PushSubDoc>("pushSubs")
    .updateMany({ userId: user.id, endpoint, deletedAt: { $exists: false } }, { $set: { deletedAt: new Date() } });
  revalidatePath("/settings");
}
