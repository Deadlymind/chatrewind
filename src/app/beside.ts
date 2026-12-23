import { useEffect } from "react";

/**
 * A chat that nobody asked to keep is only in this tab, and another page would take it away. As
 * long as one is open (`loadoutOpenWork`, set by the workspace), links open beside it.
 */
export function useBeside(): void {
  useEffect(() => {
    const beside = ({ target }: MouseEvent) => {
      if (!window.loadoutOpenWork || !(target instanceof Element)) return;
      const link = target.closest<HTMLAnchorElement>("a[href]:not([href^='#'], [target], [download])");
      if (!link) return;
      link.target = "_blank";
      setTimeout(() => {
        link.removeAttribute("target");
        link.closest<HTMLElement>("[popover]")?.hidePopover();
      });
    };
    document.addEventListener("click", beside, true);
    return () => document.removeEventListener("click", beside, true);
  }, []);
}
