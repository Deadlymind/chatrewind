"use client";
import { Menu, Moon, Sun } from "lucide-react";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import type { ReactNode } from "react";
import { DesignSwitch } from "@/design/DesignSwitch";
import { Kit, LoadoutButton } from "@/kit";
import { useBeside } from "./beside";
import { LanguageMenu } from "./language";
import { pages, site } from "./site";

function Header({ route }: { route: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const links = pages.map(({ href, title }) => (
    <a key={href} href={href} aria-current={route === href ? "page" : undefined}>
      {title}
    </a>
  ));
  return (
    <header className="top">
      <a className="top-name" href="/" translate="no" aria-current={route === "/" ? "page" : undefined}>
        <img src="/kit/icons/chatrewind.svg" alt="" width={34} height={34} />
        {site.name}
      </a>
      <nav className="top-pages" aria-label="Pages">
        {links}
      </nav>
      <div className="top-actions">
        <DesignSwitch here="new" />
        <LanguageMenu />
        <button type="button" className="top-button top-theme" aria-label="Toggle theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          <Sun size={20} aria-hidden="true" />
          <Moon size={20} aria-hidden="true" />
        </button>
        <button type="button" className="top-button top-more" aria-label="Menu" popoverTarget="menu">
          <Menu size={22} aria-hidden="true" />
        </button>
        <LoadoutButton />
      </div>
      <nav id="menu" popover="auto" className="top-menu" aria-label="Menu">
        <a href="/" aria-current={route === "/" ? "page" : undefined}>
          Home
        </a>
        {links}
        <DesignSwitch here="new" row className="top-design" />
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="foot">
      <p>Your chat stays on this device.</p>
      <nav aria-label="More">
        <a href="/privacy/">Privacy</a>
        <a href="/faq/">FAQ</a>
        <a href={site.source}>Source on GitHub</a>
        <a href="https://deadlymind.com/en/loadout" translate="no">
          Loadout
        </a>
      </nav>
    </footer>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  useBeside();
  const route = usePathname().replace(/\/?$/, "/");
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header route={route} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <Footer />
      <Kit app={site.id} pages={pages} />
    </ThemeProvider>
  );
}
