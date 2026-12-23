// The geometry of two reels that share one tape. The tape is as thick on the spool as it is
// long, so the area of a full reel is shared between both: that is why the full one turns
// slowly and the empty one fast.

export const bare = 38;
export const full = 150;

/** The outer edge of a reel that holds this part of the whole tape (0 to 1). */
export const radiusOf = (part: number): number => Math.sqrt(bare ** 2 + (full ** 2 - bare ** 2) * Math.min(1, Math.max(0, part)));

/** How far a reel has turned, in degrees, after it took up this part of a tape that long. */
export function turnOf(part: number, length: number): number {
  // Each turn takes up as much tape as the edge is round: angle = 2 (R - r) / thickness.
  const thickness = (full ** 2 - bare ** 2) / length;
  return ((2 * (radiusOf(part) - bare)) / thickness) * (180 / Math.PI);
}
