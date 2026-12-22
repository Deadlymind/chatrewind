"use client";
import { type ReactNode, useId, useRef } from "react";

/** A key that opens a small sheet beside it. The sheet closes by itself: that is what a popover does. */
export function Menu({ label, name, className = "key", children }: { label: ReactNode; name?: string; className?: string; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  // Below the key when there is room, above it when there is not, and never outside the window. The
  // sheet is measured before it is shown: afterwards it would have been in the wrong corner for a moment.
  const place = () => {
    const box = button.current?.getBoundingClientRect();
    const element = sheet.current;
    if (!box || !element) return;
    element.style.display = "block";
    const { offsetWidth: width, offsetHeight: height } = element;
    element.style.display = "";
    const below = box.bottom + 8 + height <= window.innerHeight;
    const side = getComputedStyle(element).direction === "rtl" ? box.left : box.right - width;
    element.style.top = `${Math.max(8, below ? box.bottom + 8 : box.top - 8 - height)}px`;
    element.style.left = `${Math.min(Math.max(8, side), window.innerWidth - width - 8)}px`;
  };
  return (
    <>
      <button ref={button} type="button" className={className} popoverTarget={id} aria-label={name}>
        {label}
      </button>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only listens to what is inside */}
      <div
        ref={sheet}
        id={id}
        popover="auto"
        className="menu"
        onBeforeToggle={(event) => (event.newState === "open" ? place() : undefined)}
        // Arrows move between the choices in here and not between the posters behind.
        onKeyDown={(event) => event.key.startsWith("Arrow") && event.stopPropagation()}
        onClick={(event) => {
          // Something was chosen and is being done. A key that opens another sheet keeps this one open.
          const chosen = event.target instanceof Element ? event.target.closest("button") : null;
          if (chosen && !chosen.popoverTargetElement) sheet.current?.hidePopover();
        }}
      >
        {children}
      </div>
    </>
  );
}
