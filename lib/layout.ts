import { cookies } from "next/headers";
import type { Layout } from "./types";

/** Same shape as the theme cookie: the layout paints on every navigation without a DB read. */
export const LAYOUT_COOKIE = "twofold_layout";

export const isLayout = (value: string | undefined): value is Layout =>
  value === "list" || value === "grid";

export async function rememberLayout(layout: Layout): Promise<void> {
  (await cookies()).set(LAYOUT_COOKIE, layout, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
  });
}
