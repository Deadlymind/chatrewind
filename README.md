![A poster of the busiest hour rises out of a cassette tape that holds a year of a group chat](.github/screenshot.jpg)

# ChatRewind

Wind back a year of a chat and stop at the good parts: the busiest hour, the longest silence, who always answers first, the word of the month. Each one becomes a poster you can save.

**[Open ChatRewind](https://chatrewind.deadlymind.com)**. It runs in the browser, costs nothing and needs no account. Without a chat of your own you can play with the year of a made-up hiking club that manages exactly one hike.

## What it does

- **A tape to wind.** Every day of the chat is a bar on it. Drag it, throw it, tap it, use the arrow keys or let it play. Where something happened, a poster comes up.
- **Fourteen posters**: the whole tape, the busiest hour, the loudest day, the longest silence, days in a row, who starts talking, who answers first, who writes most, the usual hour of the week, messages after midnight, emoji, words of the month, photos and links, and two parts compared.
- **All figures behind them**, each with its definition: reply times as medians, conversations that begin after eight hours of silence, messages in the clock hour.
- **Two parts compared**: halves, two years, or before and after a day you choose.
- **A running order.** Leave posters out, drag them into another order, change their colours, choose story (9:16), portrait (4:5) or square. Undo and redo work for all of it.
- **Saving**: one poster as PNG, all as ZIP, the figures as CSV, or play them in full screen.
- **The chat itself** to read and search, with every hit marked on the tape.

### Files it reads

| App | File |
| --- | --- |
| WhatsApp | `.txt` or `.zip` from Android and iPhone, in the date formats and digits of many languages |
| Telegram | `result.json`, one chat or a whole account |
| Messenger, Instagram | `message_1.json` and its followers, or the ZIP with them |
| LINE, KakaoTalk, Signal | exported text |
| Anything else | text with a date on each line, CSV, TSV and JSON with a guess at the columns that you can correct |

Whether 1/2 is in January or February is found out from the order of the messages, and so is a year that comes first. When it cannot be known the page says so and offers the other way. Two exports of the same chat are joined, also one from an iPhone and one from an Android phone: every message counts once.

## Privacy

The file is read by a worker in your browser and is never sent anywhere: there is no server behind the page, no account and no tracking. The one cookie there is remembers the design if you change it. Names and words are covered on the posters until you uncover them, and a line above the save key says what can be read on the finished drawings. A chat is forgotten when the tab is closed, unless you ask for it to be kept on the device. The privacy page clears it.

## How it is built

Next.js as a static export, React and TypeScript. No chart library and no picture library.

- `src/engine` reads and measures. It is plain TypeScript without a browser and runs in a worker: [`open.ts`](src/engine/open.ts) finds out what a file is, [`findings.ts`](src/engine/findings.ts) counts in one pass, [`search.ts`](src/engine/search.ts) finds messages, [`zip.ts`](src/engine/zip.ts) reads one file out of an archive of gigabytes without unpacking the rest.
- `src/posters` turns figures into lists of shapes. The page shows such a list as SVG and the export paints it on a canvas, so the saved picture is the one on the screen.
- `src/deck` is the tape: [`winder.ts`](src/deck/winder.ts) holds one position and one clock for dragging, throwing, winding and playing.
- `src/home` and `src/studio` are the front page and the workspace, `src/kit` is shared with the other Loadout apps.

## Development

Node.js 26 and npm 12.

```sh
npm ci
npm run dev      # http://localhost:3000
npm run check    # lint, types, unit tests, build
npm run e2e      # browser tests against the built site in out/
```

A push to `main` runs the checks and publishes the static site. Every other branch gets the checks, the browser tests and pictures of all pages.

ChatRewind is one of the free [Loadout](https://deadlymind.com/en/loadout) tools.
