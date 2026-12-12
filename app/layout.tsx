import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import { cookies } from "next/headers";
import { isLayout, LAYOUT_COOKIE } from "@/lib/layout";
import { isTheme, THEME_COOKIE } from "@/lib/theme";
import { Splash } from "@/components/Splash";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Twofold",
  description: "Two wishlists, one place.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
  appleWebApp: { capable: true, title: "Twofold", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcf9f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0b080b" },
  ],
};

const themeScript = `(function(){try{var t=document.documentElement.dataset.theme;var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Cookie only: a database read here used to hold back every navigation's first paint.
  const jar = await cookies();
  const remembered = jar.get(THEME_COOKIE)?.value;
  const theme = isTheme(remembered) ? remembered : "system";
  const rememberedLayout = jar.get(LAYOUT_COOKIE)?.value;
  const layout = isLayout(rememberedLayout) ? rememberedLayout : "list";

  return (
    <html lang="en" data-theme={theme} data-layout={layout} suppressHydrationWarning>
      <head>
        <Script id="theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
      </head>
      <body className={`${jakarta.variable} font-sans`}>
        <Splash />
        {children}
      </body>
    </html>
  );
}
