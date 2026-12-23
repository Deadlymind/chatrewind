import { full, radiusOf } from "./winding";

/** A wound reel: the pack, a ring in the colour of every poster that is wound into it, and the hub. */
export function Reel({ side, part, rings }: { side: "left" | "right"; part: number; rings: readonly { at: number; colour: string }[] }) {
  return (
    <svg className={`reel ${side}`} viewBox={`${-full} ${-full} ${2 * full} ${2 * full}`} aria-hidden="true">
      <circle data-pack="" r={radiusOf(part)} className="reel-pack" />
      {rings.map(({ at, colour }) => (
        <circle key={at} data-ring={at} r={radiusOf(at)} fill="none" stroke={colour} strokeWidth="3.5" opacity={at <= part ? 1 : 0} />
      ))}
      <g data-hub="">
        <circle r="37" className="reel-hub" />
        <circle r="22" className="reel-hole" />
        {[0, 60, 120, 180, 240, 300].map((turn) => (
          <rect key={turn} x="-3.6" y="-24" width="7.2" height="9.5" className="reel-hub" transform={`rotate(${turn})`} />
        ))}
      </g>
    </svg>
  );
}
