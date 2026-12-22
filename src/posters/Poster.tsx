import { memo } from "react";
import type { Scene } from "./sheet";

/** A poster on the screen. The same list of shapes is drawn into the file by print.ts. */
export const Poster = memo(function Poster({ scene, label, className = "" }: { scene: Scene; label: string; className?: string }) {
  return (
    <svg className={`poster ${className}`} viewBox={`0 0 ${scene.width} ${scene.height}`} role="img" aria-label={label} direction={scene.rtl ? "rtl" : "ltr"} style={{ background: scene.ground }}>
      <rect width={scene.width} height={scene.height} fill={scene.ground} />
      {scene.shapes.map((shape, index) => {
        const key = index;
        if (shape.s === "rect") return <rect key={key} x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={shape.fill} />;
        if (shape.s === "disc") return <circle key={key} cx={shape.x} cy={shape.y} r={shape.r} fill={shape.fill} />;
        if (shape.s === "path") return <path key={key} d={shape.d} fill={shape.fill ?? "none"} stroke={shape.stroke} strokeWidth={shape.line} />;
        return (
          <text key={key} className={`p-${shape.face}`} x={shape.x} y={shape.y} fontSize={shape.size} fontWeight={shape.face === "text" ? shape.weight : undefined} fill={shape.fill} textAnchor={shape.anchor} transform={shape.turn ? `rotate(${shape.turn} ${shape.x} ${shape.y})` : undefined}>
            {shape.text}
          </text>
        );
      })}
    </svg>
  );
});
