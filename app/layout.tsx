import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { APP_NAME, REVEAL_LABEL, siteUrl } from "@/lib/config";
import "./globals.css";
import { NavLink } from "@/components/nav-link";

const serif = localFont({
  src: [{ path: "./fonts/instrument-serif-latin-400-normal.woff2", weight: "400" }],
  variable: "--font-instrument",
  adjustFontFallback: false,
});
// Accented letters outside basic Latin. Browsers fetch it only when needed.
const serifExt = localFont({
  src: [{ path: "./fonts/instrument-serif-latin-ext-400-normal.woff2", weight: "400" }],
  variable: "--font-instrument-ext",
  adjustFontFallback: false,
  preload: false,
});

const description = `Post one 2027 goal. Strangers vote on whether you'll actually do it. On ${REVEAL_LABEL}, everyone finds out who was right.`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${APP_NAME}: will you actually do it?`, template: `%s | ${APP_NAME}` },
  description,
  openGraph: { siteName: APP_NAME, type: "website", title: APP_NAME, description },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#FAF8F4" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${serifExt.variable} ${GeistSans.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 pt-3 sm:px-8 sm:pt-6 lg:max-w-6xl lg:px-12 lg:pt-8">
          <NavLink href="/" className="inline-flex min-h-11 items-center font-serif text-2xl lg:text-3xl">
            {APP_NAME}
          </NavLink>
          <nav className="flex gap-4 text-sm sm:gap-5 lg:gap-8 lg:text-base">
            <NavLink href="/goals" className="inline-flex min-h-11 items-center hover:underline">
              Goals
            </NavLink>
            <NavLink href="/reveal" className="inline-flex min-h-11 items-center hover:underline">
              Reveal
            </NavLink>
            <NavLink href="/leaderboard" className="inline-flex min-h-11 items-center hover:underline">
              Leaderboard
            </NavLink>
          </nav>
        </header>
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pb-16 pt-8 sm:px-8 sm:pt-14 lg:max-w-6xl lg:px-12 lg:pb-24">
          {children}
        </main>
      </body>
    </html>
  );
}
