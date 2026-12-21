import { expect, it } from "vitest";
import { parse, stats } from "./recap";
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
