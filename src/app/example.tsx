"use client";

import { Sparkles } from "lucide-react";
import { rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { exchanged, formats } from "../tool/presentation";
import { product } from "./product";

// The English screenshot contains baked-in type. Recreate its sample chart
// from the same hourly totals without parsing a chat on the landing pages.
const hours = [
  119, 109, 116, 120, 102, 107, 116, 109, 113, 116, 107, 110,
  118, 110, 118, 119, 103, 107, 544, 526, 536, 538, 520, 109,
];
const total = hours.reduce((sum, count) => sum + count, 0);
const peak = hours.indexOf(Math.max(...hours));

export function Example() {
  const lang = useLocale();
  if (lang === "en") return (
    <img
      src="/example.jpg"
      alt={product.headline}
      width="1024"
      height="620"
      fetchPriority="high"
    />
  );

  const { fmt, date, hourLabel, messages } = formats(lang);
  const right = rtl();
  const x = right ? 926 : 52;
  const peakLabel = t("Peak hour") + " " + hourLabel(peak) + " · " + messages(hours[peak]);
  return (
    <svg
      className="chat-example"
      viewBox="0 0 978 575"
      role="img"
      aria-label={t(product.headline)}
      direction={right ? "rtl" : "ltr"}
      fill="#fff"
    >
      <title>{t(product.headline)}</title>
      <defs>
        <radialGradient id="sample-background" cx="95%" cy="0%" r="95%">
          <stop stopColor="#453459" />
          <stop offset="1" stopColor="#1b1929" />
        </radialGradient>
      </defs>
      <rect width="978" height="575" rx="28" fill="url(#sample-background)" />
      <Sparkles x={right ? 902 : 52} y={52} size={24} color="#d8d1ea" />
      <text x={right ? 892 : 86} y="70" fill="#d8d1ea" fontSize="18">
        {date(Date.UTC(2025, 0, 1))} — {date(Date.UTC(2025, 10, 6))}
      </text>
      <text x={x} y="216" fontWeight="700" fontSize="126" fill="#bff16c">
        {fmt(total)}
      </text>
      <text x={x} y="273" fontWeight="700" fontSize="29">{exchanged(total)}</text>
      <g direction="ltr">
        {hours.map((n, hour) => {
          const height = 3 + (n / hours[peak]) * 120;
          return (
            <rect
              key={hourLabel(hour)}
              x={52 + hour * 36.9}
              y={439 - height}
              width="25"
              height={height}
              rx="6"
              fill={hour === peak ? "#bff16c" : "#9080b3"}
            />
          );
        })}
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} x={52 + h * 36.9} y="466" fontSize="15" fill="#cec8df">
            {hourLabel(h)}
          </text>
        ))}
      </g>
      <text x={x} y="520" fontSize="22">{peakLabel}</text>
    </svg>
  );
}
