import type { Metadata, Viewport } from "next";
import { Dela_Gothic_One, SUSE } from "next/font/google";
import type { ReactNode } from "react";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { Shell } from "./chrome";
import { LanguageRuntime } from "./language";
import { share, site } from "./site";
import "./globals.css";
import "./chrome.css";

const display = Dela_Gothic_One({ weight: "400", subsets: ["latin"], variable: "--font-dela", display: "swap" });
const text = SUSE({ subsets: ["latin", "latin-ext"], variable: "--font-suse", display: "swap" });

const title = "ChatRewind: wind back a year of a chat";
export const metadata: Metadata = {
  metadataBase: new URL(site.address),
  title,
  description: site.description,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { ...share, images: [...share.images], title, description: site.description, url: site.address },
  twitter: { card: "summary_large_image", title, description: site.description, images: ["/social/en.png"] },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf1fa" },
    { media: "(prefers-color-scheme: dark)", color: "#151937" },
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
