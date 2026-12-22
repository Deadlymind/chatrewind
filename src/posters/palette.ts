// Six solid colours. Every poster stands on one of them and takes its other colours from the same six.
export const paint = {
  tomato: "#E8412B",
  sky: "#8CCBFF",
  butter: "#FFDF85",
  navy: "#151937",
  mint: "#9FE3C1",
  white: "#FFFFFF",
} as const;

export type SchemeName = keyof typeof paint;
export const schemeNames = Object.keys(paint) as SchemeName[];

export type Scheme = {
  ground: string;
  /** Headings and large words. */
  text: string;
  /** Sentences: dark enough to be read small. */
  note: string;
  /** The figure, always large. */
  figure: string;
  /** The main shape. */
  loud: string;
  /** The second shape. */
  calm: string;
  /** The one thing to notice. */
  spot: string;
  /** The tape along the lower edge and the bars on it. */
  tape: string;
  bars: string;
};

const night = "#0B0E24";
export const schemes: Record<SchemeName, Scheme> = {
  tomato: { ground: paint.tomato, text: paint.white, note: night, figure: paint.white, loud: paint.butter, calm: paint.navy, spot: paint.white, tape: paint.navy, bars: paint.white },
  sky: { ground: paint.sky, text: paint.navy, note: paint.navy, figure: paint.navy, loud: paint.tomato, calm: paint.navy, spot: paint.white, tape: paint.navy, bars: paint.white },
  butter: { ground: paint.butter, text: paint.navy, note: paint.navy, figure: paint.tomato, loud: paint.tomato, calm: paint.navy, spot: paint.sky, tape: paint.navy, bars: paint.white },
  navy: { ground: paint.navy, text: paint.white, note: paint.white, figure: paint.butter, loud: paint.butter, calm: paint.sky, spot: paint.tomato, tape: paint.butter, bars: paint.navy },
  mint: { ground: paint.mint, text: paint.navy, note: paint.navy, figure: paint.navy, loud: paint.navy, calm: paint.tomato, spot: paint.white, tape: paint.navy, bars: paint.white },
  white: { ground: paint.white, text: paint.navy, note: paint.navy, figure: paint.tomato, loud: paint.tomato, calm: paint.navy, spot: paint.sky, tape: paint.navy, bars: paint.white },
};

/** One colour for each of the people who wrote most, none of them the ground they stand on. */
export const peopleColours = (ground: string): string[] => [paint.tomato, paint.sky, paint.butter, paint.mint, paint.white, paint.navy].filter((colour) => colour !== ground);
export const inkOn = (colour: string): string => (colour === paint.navy ? paint.white : colour === paint.tomato ? paint.white : paint.navy);
