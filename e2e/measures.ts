// What is measured on a page as it stands. Each function runs in the browser and answers with a
// list of faults or with a few figures.

/** Parts of the header that stand in a second row, stick out, or lie on top of each other. */
export function headerFaults(): string[] {
  const top = document.querySelector<HTMLElement>("header");
  if (!top) return ["no header"];
  const wide = document.documentElement.clientWidth;
  const bar = top.getBoundingClientRect();
  const parts = [...top.querySelectorAll<HTMLElement>("a, button, select")]
    .filter((part) => !part.closest("[popover]") && part.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions))
    .map((part) => ({ name: (part.getAttribute("aria-label") ?? part.innerText).trim().slice(0, 24), box: part.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 2 && box.height > 2)
    .sort((a, b) => a.box.left - b.box.left);
  return parts.flatMap(({ name, box }, index) => {
    const faults: string[] = [];
    if (box.left < -0.5 || box.right > wide + 0.5) faults.push(`“${name}” is cut off: ${Math.round(box.left)} to ${Math.round(box.right)} of ${wide}`);
    if (Math.abs(box.top + box.bottom - bar.top - bar.bottom) > 16) faults.push(`“${name}” stands in another row`);
    const next = parts[index + 1];
    if (next && next.box.left < box.right - 1 && next.box.top < box.bottom && next.box.bottom > box.top) faults.push(`“${next.name}” lies over “${name}”`);
    return faults;
  });
}

/** Names of months, or of days, on the tape: those that a reel hides in part, those that are gone although no reel is near, and how many can be read. */
export function namesOnTape(): { cut: string[]; gone: string[]; seen: number } {
  const reels = [...document.querySelectorAll<SVGElement>(".window .reel [data-pack]")].map((reel) => reel.getBoundingClientRect()).map((box) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2, reach: box.width / 2 }));
  const [cut, gone]: string[][] = [[], []];
  let seen = 0;
  for (const name of document.querySelectorAll<SVGTextElement>(".strip > .strip-month")) {
    const box = name.getBoundingClientRect();
    if (box.right < 0 || box.left > innerWidth) continue;
    // The letters themselves, without the room above and below them.
    const [upper, lower] = [box.top + box.height * 0.25, box.bottom - box.height * 0.25];
    const hidden = reels.map(({ x, y, reach }) => {
      const half = Math.sqrt(Math.max(0, reach ** 2 - Math.max(0, upper - y, y - lower) ** 2));
      return half && Math.min(box.right, x + half) - Math.max(box.left, x - half);
    });
    const shown = Number(getComputedStyle(name).opacity) > 0.05;
    const said = `${name.textContent}: ${hidden.map(Math.round).join(" and ")} of ${Math.round(box.width)}`;
    if (shown && hidden.some((part) => part > 1 && part < box.width - 1)) cut.push(said);
    // The width of a letter beside a reel is its due.
    if (!shown && hidden.every((part) => part < -16) && box.left > 0 && box.right < innerWidth) gone.push(said);
    if (shown && hidden.every((part) => part < 1)) seen += 1;
  }
  return { cut, gone, seen };
}

/** The height of the poster on show and the room above it that nothing uses, as parts of the window. */
export function posterRoom(): { poster: number; idle: number } {
  const [stage, paper] = [document.querySelector(".stage"), document.querySelector(".rise:not(.other):not([aria-hidden]) svg.poster")].map((part) => part?.getBoundingClientRect());
  if (!stage || !paper) return { poster: 0, idle: 1 };
  // Whatever stands above the poster and over its breadth: keys, words, the header.
  const above = [...document.querySelectorAll<HTMLElement>("main button, main h1, main p, main input, header")]
    .filter((part) => part.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions) && !part.closest(".stage, [popover]"))
    .map((part) => part.getBoundingClientRect())
    .filter((box) => box.width > 2 && box.right > paper.left && box.left < paper.right && box.top < paper.top);
  const lowest = Math.max(0, ...above.map((box) => Math.min(box.bottom, paper.top)));
  return { poster: paper.height / innerHeight, idle: (paper.top - lowest) / innerHeight };
}
