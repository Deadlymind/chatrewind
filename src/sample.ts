// The chat that is open when nobody has opened one: a hiking club and its year of planning a
// single hike. It is written as a phone would export it and then read by the same code as any
// other file, so every figure about it is measured, not made up. Always the same: no dice
// that fall differently on the next visit.
import { DAY, HOUR, MINUTE, weekdayOf } from "@/engine/clock";
import { t } from "@/i18n";

const year = 2025;
const newYear = Date.UTC(year, 0, 1) / DAY;
const date = (month: number, day: number): number => Date.UTC(year, month - 1, day) / DAY;

const lostDay = date(9, 13);
const photoDay = date(10, 5);
const lastBefore = date(6, 3) * DAY + 18 * HOUR + 42 * MINUTE + 8000;
const firstAfter = date(6, 26) * DAY + 19 * HOUR + 5 * MINUTE + 51_000;

/** mulberry32: small, quick, and the same on every device. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Member = { name: string; share: number; starts: number; first: number; minutes: number; emoji: number; photo: number };
export const clubName = (): string => t("One hike this year");
const club = (): Member[] => [
  { name: t("Maya"), share: 21, starts: 44, first: 12, minutes: 5, emoji: 0.08, photo: 0.03 },
  { name: t("Theo"), share: 25, starts: 14, first: 58, minutes: 1.4, emoji: 0.05, photo: 0.02 },
  { name: t("Ines"), share: 18, starts: 18, first: 14, minutes: 6, emoji: 0.12, photo: 0.24 },
  { name: t("Sami"), share: 16, starts: 10, first: 12, minutes: 4, emoji: 0.62, photo: 0.04 },
  { name: t("Aya"), share: 12, starts: 9, first: 3, minutes: 9, emoji: 0.1, photo: 0.05 },
  { name: t("Olaf"), share: 6, starts: 5, first: 1, minutes: 34, emoji: 0.02, photo: 0.02 },
];
const [maya, theo, ines, sami, aya, olaf] = [0, 1, 2, 3, 4, 5];

const chatter = (): string[] => [
  t("Good morning"),
  t("Count me in"),
  t("What time again?"),
  t("Same here"),
  t("No idea"),
  t("Sounds good"),
  t("I'm busy that day"),
  t("Coffee first"),
  t("Can someone decide, please?"),
  t("Who else is coming?"),
  t("I was going to say that"),
  t("Not again"),
];

/** What each month was about, and the sign that went with it. */
const topics = (): { lines: string[]; mark: string }[] => [
  { mark: "🥾", lines: [t("This year we go on one hike"), t("One hike. A proper one."), t("Does a walk to the shop count as a hike?"), t("I told my mother about the hike. No way back now.")] },
  { mark: "🗳️", lines: [t("New poll: which date suits you?"), t("The poll says nobody can"), t("I voted twice in the poll, sorry"), t("We need a poll about the poll")] },
  { mark: "🥾", lines: [t("I bought boots"), t("My boots are older than this group"), t("The boots cost more than the train"), t("Are boots compulsory?")] },
  { mark: "🌧️", lines: [t("Rain again"), t("The forecast says rain until further notice"), t("There is no bad rain, only bad jackets"), t("Not in this rain")] },
  { mark: "🥪", lines: [t("Who makes the sandwiches?"), t("Forty sandwiches should be enough"), t("I know one kind of sandwiches: cheese"), t("Sandwiches are a matter of trust")] },
  { mark: "🗺️", lines: [t("Who has the map?"), t("I thought you had the map"), t("The map is from 1987"), t("We don't need a map, we have Olaf")] },
  { mark: "🥵", lines: [t("Nobody walks in this heat"), t("The heat starts at six in the morning"), t("My chocolate has given up in the heat")] },
  { mark: "🌊", lines: [t("The lake does not count as a hike"), t("Back at the lake again"), t("We walked around the lake. Twice.")] },
  { mark: "🌳", lines: [t("The tree was not on the map"), t("I dreamt of the tree"), t("Nobody mentions the tree")] },
  { mark: "📸", lines: [t("The photos are here"), t("I blinked in all the photos"), t("Nobody looks lost in the photos"), t("Please delete the photos of my socks")] },
  { mark: "🩹", lines: [t("How is the blister?"), t("The blister has a name now"), t("The doctor laughed at the blister")] },
  { mark: "🎂", lines: [t("Who ate the cake?"), t("The cake was for after the hike"), t("There is still cake")] },
];

/** The first minutes of the hour in which the club was lost, word for word. */
export const lostHour = (): [who: number, text: string][] => [
  [maya, t("Where are you all?")],
  [theo, t("At the big tree")],
  [aya, t("Which tree?")],
  [ines, t("Every tree here is big")],
  [sami, `${t("My phone has 4 % left")} 😂`],
  [olaf, t("Stay where you are")],
  [maya, t("I am where I am")],
  [theo, t("Shout something")],
  [ines, t("I can hear Olaf")],
  [olaf, t("That was not me")],
  [aya, t("I am at a tree too")],
  [theo, t("It's not the same tree")],
];

type Line = { at: number; who: number; text: string };

function write(): Line[] {
  const roll = dice(1309);
  const members = club();
  const plain = chatter();
  const months = topics();
  const lost = lostHour();
  const links = ["https://trains.example/sunday", "https://weather.example/weekend", "https://hikes.example/easy", "https://trains.example/refund"];
  const lines: Line[] = [];
  const one = <T>(list: readonly T[]): T => list[Math.floor(roll() * list.length)];
  const pick = (weight: (member: Member) => number, not = -1): number => {
    const weights = members.map((member, index) => (index === not ? 0 : weight(member)));
    let left = roll() * weights.reduce((sum, value) => sum + value, 0);
    return Math.max(
      0,
      weights.findIndex((value) => {
        left -= value;
        return left < 0;
      }),
    );
  };
  const wait = (mean: number) => Math.max(4000, -Math.log(1 - roll()) * mean * MINUTE);

  const say = (at: number, who: number, topic = 0.36) => {
    const month = months[new Date(at).getUTCMonth()];
    const member = members[who];
    const luck = roll();
    let text: string;
    if (luck < member.photo) text = `\u200e<attached: PHOTO-${stampOf(at).replace(/\D+/g, "-")}.jpg>`;
    else if (luck > 0.985) text = `\u200e<attached: STICKER-${stampOf(at).replace(/\D+/g, "-")}.webp>`;
    else if (luck > 0.972) text = `\u200e<attached: AUDIO-${stampOf(at).replace(/\D+/g, "-")}.opus>`;
    else if (luck > 0.965) text = `\u200e<attached: VIDEO-${stampOf(at).replace(/\D+/g, "-")}.mp4>`;
    else if (luck > 0.95) text = one(links);
    else {
      const about = roll() < topic;
      text = about ? one(month.lines) : one(plain);
      if (roll() < 0.12) text = about ? `${one(plain)}. ${text}` : one(["😂", "👍", "😂😂"]);
      else if (roll() < member.emoji) text += ` ${roll() < 0.55 ? one(["😂", "😂", "😂😂", "😅"]) : month.mark}`;
    }
    lines.push({ at, who, text });
  };

  /** One exchange: somebody begins, somebody is quick to answer, then it goes back and forth. */
  const talk = (start: number, count: number, opens: boolean, pace = 1) => {
    let at = start;
    let who = pick((member) => (opens ? member.starts : member.share));
    say(at, who);
    for (let said = 1; said < count; said += 1) {
      const next = said === 1 ? pick((member) => member.first, who) : roll() < 0.2 ? who : pick((member) => member.share, who);
      at += next === who ? 9000 + roll() * 40_000 : wait(members[next].minutes * pace);
      who = next;
      say(at, who);
    }
  };

  const busy = [9, 6.5, 9.5, 5.5, 10, 13, 7, 9.5, 17, 12, 4.5, 8];
  // Monday to Sunday: the club wakes up on Sunday evening and regrets it on Monday.
  const weekly = [0.75, 0.6, 0.65, 0.8, 0.95, 1.1, 2.1];
  const evening = [18, 19, 19, 20, 20, 20, 21, 21, 22];
  const daytime = [7, 8, 8, 9, 10, 12, 12, 13, 13, 16, 17];
  for (let day = newYear; day < newYear + 365; day += 1) {
    if (day * DAY > lastBefore - DAY && day * DAY < firstAfter) continue;
    const month = new Date(day * DAY).getUTCMonth();
    const running = day >= date(8, 21) && day <= date(10, 8);
    const weekday = weekdayOf(day);
    const count = Math.round(busy[month] * weekly[weekday] * (0.45 + roll() * 1.15));
    if (!running && (count < 2 || roll() < 0.17)) continue;
    if (day === photoDay || day === lostDay) continue;
    const morning = roll() < 0.42;
    const later = Math.max(3, morning ? Math.round(count * 0.6) : count);
    if (morning) talk(day * DAY + one(daytime) * HOUR + roll() * 50 * MINUTE, Math.max(2, count - later), true);
    talk(day * DAY + (weekday === 6 ? 20 : one(evening)) * HOUR + roll() * 45 * MINUTE, later, !morning);
    if (roll() < 0.2) {
      const at = (day + 1) * DAY + (0.15 + roll() * roll() * 4.6) * HOUR;
      for (let said = 0, more = 1 + Math.floor(roll() * 4); said < more; said += 1) lines.push({ at: at + said * 70_000 * (1 + roll()), who: aya, text: roll() < 0.4 ? t("Can't sleep") : one(months[month].lines) });
      if (roll() < 0.3) say(at + 9 * MINUTE, sami);
    }
  }

  // The hike. For an hour nobody finds anybody, although all of them can see a tree.
  const noon = lostDay * DAY + 8 * HOUR;
  talk(noon, 14, true, 0.6);
  let at = lostDay * DAY + 14 * HOUR + 2 * MINUTE + 11_000;
  for (const [who, text] of lost) {
    lines.push({ at, who, text });
    at += 6000 + roll() * 21_000;
  }
  const end = lostDay * DAY + 15 * HOUR - 40_000;
  let burst = 4;
  while (at < end) {
    const [who, text] = roll() < 0.62 ? one(lost) : [pick((member) => member.share), one([t("I can see the café"), t("Walk towards the café"), one(plain)])];
    lines.push({ at, who, text });
    // Quiet for a moment, then all at once.
    if (burst-- > 0) at += 3000 + roll() * 7000;
    else {
      at += 45_000 + roll() * 95_000;
      if (roll() < 0.55) burst = 5 + Math.floor(roll() * 8);
    }
  }
  talk(lostDay * DAY + 18 * HOUR + 20 * MINUTE, 18, false, 0.8);

  // Three weeks later the photos arrive, and everybody has something to say about them.
  for (const [hour, count] of [[9, 22], [10.8, 26], [13, 31], [15.2, 24], [17, 30], [19.3, 44], [21, 37]] as const) talk(photoDay * DAY + hour * HOUR, count, hour === 9, 0.42);

  // Three smaller occasions: the evening of the polls, a night without sleep, and a joke about sandwiches.
  talk(date(2, 9) * DAY + 20 * HOUR + 2 * MINUTE, 46, false, 0.16);
  for (let at = date(3, 22) * DAY + 21 * MINUTE; at < date(3, 22) * DAY + 4.6 * HOUR; at += (2 + roll() * 9) * MINUTE) {
    const who = roll() < 0.58 ? aya : one([sami, maya, ines]);
    lines.push({ at, who, text: one([t("Can't sleep"), t("Is anybody awake?"), ...months[2].lines]) });
  }
  talk(date(5, 11) * DAY + 12 * HOUR + 20 * MINUTE, 34, false, 0.3);
  for (const line of lines) if (Math.floor(line.at / DAY) === date(5, 11) && !line.text.includes("😂") && !line.text.startsWith("\u200e") && roll() < 0.7) line.text += " 😂";

  lines.push({ at: newYear * DAY + 7 * MINUTE + 12_000, who: aya, text: `${t("Happy new year")} 🎆` });
  lines.push({ at: newYear * DAY + 9 * MINUTE + 3000, who: maya, text: t("This year we go on one hike") });
  lines.push({ at: lastBefore - 65_000, who: ines, text: t("I thought you had the map") });
  lines.push({ at: lastBefore, who: theo, text: t("Who has the map?") });
  lines.push({ at: firstAfter, who: olaf, text: t("So, did anyone find the map?") });
  lines.push({ at: (newYear + 364) * DAY + 23 * HOUR + 48 * MINUTE, who: maya, text: t("Next year we do two hikes") });
  const over = (newYear + 365) * DAY;
  return lines.filter((line) => line.at < over).sort((a, b) => a.at - b.at);
}

const two = (value: number): string => String(value).padStart(2, "0");
function stampOf(at: number): string {
  const when = new Date(at);
  return `${two(when.getUTCDate())}/${two(when.getUTCMonth() + 1)}/${when.getUTCFullYear()}, ${two(when.getUTCHours())}:${two(when.getUTCMinutes())}:${two(when.getUTCSeconds())}`;
}

/** The whole year as the text file that an iPhone would export. */
export function sampleText(): string {
  const names = club().map((member) => member.name);
  const notice = `[${stampOf(newYear * DAY)}] ${clubName()}: \u200eMessages and calls are end-to-end encrypted.`;
  return [notice, ...write().map(({ at, who, text }) => `${text.startsWith("\u200e") ? "\u200e" : ""}[${stampOf(at)}] ${names[who]}: ${text}`)].join("\n");
}
