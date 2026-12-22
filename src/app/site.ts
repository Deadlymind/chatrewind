import type { Metadata } from "next";

export const site = {
  id: "chatrewind",
  name: "ChatRewind",
  address: "https://chatrewind.deadlymind.com",
  source: "https://github.com/Deadlymind/chatrewind",
  description: "Open an exported WhatsApp or Telegram chat and wind back its year: the busiest hour, the longest silence, who answers first. Save the good parts as posters. Nothing is uploaded.",
} as const;

/** The pages in the header, the menu and the command palette. */
export const pages = [
  { href: "/editor/", title: "Rewind a chat" },
  { href: "/guide/", title: "How it works" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
] as const;

const picture = { url: "/social/en.png", width: 1200, height: 630, alt: "ChatRewind" };
export const share = { siteName: site.name, type: "website", images: [picture] } as const;

export function pageMetadata(path: string, title: string, description: string): Metadata {
  const full = `${title} · ${site.name}`;
  return {
    title: full,
    description,
    alternates: { canonical: path },
    openGraph: { ...share, images: [picture], title: full, description, url: path },
    twitter: { card: "summary_large_image", title: full, description, images: ["/social/en.png"] },
  };
}
