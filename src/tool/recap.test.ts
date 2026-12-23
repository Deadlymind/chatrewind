import { expect, it } from "vitest";
import { parse, stats, summarize } from "./recap";
it("understands Android exports and multiline messages", () => {
  const s = parse(
    "12/30/24, 11:05 PM - A: hello\nworld\n12/31/24, 1:03 AM - B: hello 👩‍💻\n1/1/25, 9:05 AM - A: hi",
  );
  expect(s.order).toBe("mdy");
  expect(s.messages[0].text).toBe("hello\nworld");
  const totals = stats(s.messages);
  expect(totals.night).toBe(1);
  expect(totals.streak).toBe(3);
  expect(totals.ranked[0].starts).toBe(2);
  expect(totals.emojiCount).toBe(1);
});
it("handles iOS bracketed messages and ignores system notifications", () => {
  const s = parse(
    "[23.09.2025, 02:15:12] Jo: hello\n[24.09.2025, 12:10:00] Jo left\n[25.09.2025, 12:03:00] Sal: ok",
  );
  expect(s.messages).toHaveLength(2);
  expect(stats(s.messages).streak).toBe(1);
});
it("rejects undated messages", () =>
  expect(() => parse("text only")).toThrow());
it("ignores impossible dates and hours when inferring order", () => {
  const parsed = parse([
    "35/1/25, 12:03 - X: invalid",
    "29/2/25, 12:03 - X: invalid",
    "28/10/25, 13:00 pm - X: invalid",
    "10/28/25, 09:00 - Ada: hello",
  ].join("\r"));
  expect(parsed.order).toBe("mdy");
  expect(parsed.skipped).toBe(3);
  expect(parsed.messages).toHaveLength(1);
});

it("accepts single-digit ISO dates and Arabic timestamps across the year boundary", () => {
  const data = parse("٣١/١٢/٢٠٢٤، ١١:٠٠ م - علي: سلام\n[2025-1-1, 12:00 a.m.] Sam: hello");
  expect(data.messages.map(m => m.date)).toEqual([
    Date.UTC(2024,11,31,23), Date.UTC(2025,0,1),
  ]);
  expect(stats(data.messages).streak).toBe(2);
});

it("counts combining marks, keycaps, flags and compound emoji as units", () => {
  const data = stats(parse("2025-1-1 10:00 - Ada: हिन्दी বাংলা 1️⃣ 🇮🇳 👨🏾‍💻").messages);
  expect(data.wordCount).toBe(2);
  expect(data.emojiCount).toBe(3);
});

it("excludes names, addresses, links, one-off terms and media notices from frequent words", () => {
  const data = stats(parse([
    "1/1/25 12:00 - Ada Lovelace: Ada ada lovelace lovelace free free unique",
    "1/1/25 12:01 - Bob: hello@example.com hello@example.com <Media omitted>",
    "1/1/25 12:02 - Bob: https://secret.org www.secret.org <Media omitted>",
  ].join("\n")).messages);
  expect(data.words).toEqual([["free", 2]]);
});

it("retains member numbers when a different sender leads in a filtered year", () => {
  const {byYear, all} = summarize([
    "2024-12-31 10:00 - Alice: hi",
    "2024-12-31 10:01 - Alice: hi",
    "2025-01-01 10:02 - Bob: Alice Alice",
  ].join("\n"));
  expect(all.ranked[1]).toMatchObject({name:"Bob", id:2});
  expect(byYear.get("2025")?.ranked[0]).toMatchObject({name:"Bob", id:2});
  expect(byYear.get("2025")?.words).toEqual([]);
  expect(byYear.get("2024")?.total).toBe(2);
});
