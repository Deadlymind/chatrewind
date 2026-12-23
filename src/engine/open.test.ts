import { describe, expect, test } from "vitest";
import { assemble, openFiles, type OpenOptions, readText, titleOf } from "./open";
import { type Chat, ReadError } from "./types";
import { listZip, makeZip, openPart } from "./zip";

const auto: OpenOptions = { order: "auto" };
function open(text: string, name = "chat.txt", options = auto): Chat {
  const found = readText(name, text, options);
  if ("choices" in found) throw new Error("asked for a chat");
  return assemble([found]);
}
/** The first five columns of every message: when, who, what kind, and what was said. */
const lines = (chat: Chat) => chat.messages.map(({ at, who, kind, text }) => [new Date(at).toISOString().slice(0, 16), chat.people[who], kind, text]);
const problem = (work: () => unknown): ReadError => {
  try {
    work();
  } catch (error) {
    if (error instanceof ReadError) return error;
    throw error;
  }
  throw new Error("nothing went wrong");
};

describe("WhatsApp", () => {
  test("reads Android lines, messages of several lines, and finds that the month comes first", () => {
    const chat = open("12/30/24, 11:05 PM - A: hello\nworld\n12/31/24, 1:03 AM - B: hello 👩‍💻\n1/1/25, 9:05 AM - A: hi", "WhatsApp Chat with Hiking Club.txt");
    expect(lines(chat)).toEqual([
      ["2024-12-30T23:05", "A", "text", "hello\nworld"],
      ["2024-12-31T01:03", "B", "text", "hello 👩‍💻"],
      ["2025-01-01T09:05", "A", "text", "hi"],
    ]);
    expect([chat.title, chat.source, chat.order, chat.sure]).toEqual(["Hiking Club", "whatsapp", "mdy", true]);
  });

  test("reads iPhone lines and leaves out what the app itself wrote", () => {
    const chat = open("[23.09.2025, 02:15:12] Jo: hello\n[24.09.2025, 12:10:00] Jo left\n[25.09.2025, 12:03:00] Sal: ok", "_chat.txt");
    expect(lines(chat)).toEqual([
      ["2025-09-23T02:15", "Jo", "text", "hello"],
      ["2025-09-25T12:03", "Sal", "text", "ok"],
    ]);
    expect([chat.notices, chat.title]).toEqual([1, ""]);
  });

  test("skips days and hours that do not exist", () => {
    const chat = open(["35/1/25, 12:03 - X: invalid", "29/2/25, 12:03 - X: invalid", "28/10/25, 13:00 am - X: invalid", "10/28/25, 09:00 - Ada: hello"].join("\r"));
    expect([chat.skipped, chat.order, chat.messages.length]).toEqual([3, "mdy", 1]);
  });

  test("reads Arabic digits and the signs for morning and evening", () => {
    const chat = open("٣١/١٢/٢٠٢٤، ١١:٠٠ م - علي: سلام\n[2025-1-1, 12:00 a.m.] Sam: hello");
    expect(lines(chat)).toEqual([
      ["2024-12-31T23:00", "علي", "text", "سلام"],
      ["2025-01-01T00:00", "Sam", "text", "hello"],
    ]);
  });

  test.each([
    ["Indonesian", "13/03/25 09.10 - Sari: pagi", "2025-03-13T09:10", "Sari"],
    ["Danish", "13.03.2025 kl. 09.10 - Mie: godmorgen", "2025-03-13T09:10", "Mie"],
    ["Vietnamese", "14:07, 13/3/25 - Bình: ơi", "2025-03-13T14:07", "Bình"],
    ["Korean", "2025. 3. 13. 오후 9:05 - 지은: 응", "2025-03-13T21:05", "지은"],
    ["Chinese", "2025/3/13 下午9:05 - 小红: 早", "2025-03-13T21:05", "小红"],
    ["Hindi", "१३/०३/२५, ९:०५ pm - सीता: हाँ", "2025-03-13T21:05", "सीता"],
    ["French", "13/03/2025 à 09:10 - Luc: salut", "2025-03-13T09:10", "Luc"],
    ["Spanish", "13/3/25, 9:05 p. m. - Luis: hola", "2025-03-13T21:05", "Luis"],
    ["Greek", "13/3/25, 9:05 μ.μ. - Νίκος: γεια", "2025-03-13T21:05", "Νίκος"],
    ["Persian", "۱۳/۳/۲۰۲۵، ۹:۰۵ ب.ظ. - سارا: سلام", "2025-03-13T21:05", "سارا"],
    ["Bulgarian", "13.03.25 г., 21:05 ч. - Иво: здрасти", "2025-03-13T21:05", "Иво"],
    ["Marathi", "13/3/25, 9:05 म.उ. - आशा: हो", "2025-03-13T21:05", "आशा"],
    ["Tamil", "13/3/25, பிற்பகல் 9:05 - மாலா: ஆம்", "2025-03-13T21:05", "மாலா"],
    ["Czech", "13.03.25, 9:05 odp. - Eva: ahoj", "2025-03-13T21:05", "Eva"],
    ["Albanian", "13.3.25, 9:05 MD - Mira: po", "2025-03-13T21:05", "Mira"],
    ["Swedish", "2025-03-13 9:05 em - Elsa: hej", "2025-03-13T21:05", "Elsa"],
    ["Uzbek", "13/03/25, 9:05 TK - Aziz: ha", "2025-03-13T21:05", "Aziz"],
    ["Canadian", "[2025-03-13 21 h 05 min 09 s] Luc: allô", "2025-03-13T21:05", "Luc"],
    ["Burmese", "၁၃-၃-၂၅ ၂၁:၀၅ - မေ: ဟုတ်", "2025-03-13T21:05", "မေ"],
    ["Korean, with a short year,", "25. 3. 13. 오후 9:05 - 지은: 응", "2025-03-13T21:05", "지은"],
    ["American, with a clock of 24 hours,", "3/13/25, 21:05 PM - Ada: yes", "2025-03-13T21:05", "Ada"],
  ])("reads the way %s phones write a time", (_, line, at, name) => {
    expect(lines(open(line))[0].slice(0, 2)).toEqual([at, name]);
  });

  test("finds the year when it comes first and is short", () => {
    // Seven days in a row. Read as days, 25/3/13 would be the 25th of March 2013, and the next line a year later.
    const lined = ["25/3/28", "25/3/29", "25/3/30", "25/3/31", "25/4/1", "25/4/2", "25/4/3"].map((date) => `${date}, 21:05 - Ane: kaixo`).join("\n");
    const chat = open(lined);
    expect([chat.order, lines(chat)[0][0], lines(chat)[6][0]]).toEqual(["ymd", "2025-03-28T21:05", "2025-04-03T21:05"]);
    // The same signs, and a chat that goes on for years on the same day of the month: there the day comes first.
    expect(open(["25/3/13", "25/4/13", "26/4/13", "27/4/13"].map((date) => `${date}, 21:05 - Ann: hello`).join("\n")).order).toBe("dmy");
  });

  test("somebody can say that the year comes first", () => {
    expect(lines(open("10/11/12, 09:00 - Ann: hello", "a.txt", { order: "ymd" }))[0][0]).toBe("2010-11-12T09:00");
  });

  test("a file that was put together out of two kinds of dates", () => {
    const chat = open("13/02/2025, 14:05 - Ada: one\n14/02/2025, 14:06 - Ben: two\n[3/2/25, 2:07:11 PM] Ada: three\n[3/13/25, 2:08:11 PM] Ben: four");
    expect([lines(chat).map(([at]) => at), chat.skipped]).toEqual([["2025-02-13T14:05", "2025-02-14T14:06", "2025-03-02T14:07", "2025-03-13T14:08"], 0]);
  });

  test("a file that begins with the newest message is turned round, also within one minute", () => {
    const chat = open("12/03/2025, 14:06 - Ben: third\n12/03/2025, 14:05 - Ada: second\n12/03/2025, 14:05 - Ben: first");
    expect(chat.messages.map(({ text }) => text)).toEqual(["first", "second", "third"]);
  });

  test("a name that begins like the word for the afternoon stays a name", () => {
    expect(lines(open("13/03/25 09:05 MD Rahman: hello\n14/03/25 09:05 Sa: yes")).map(([at, name]) => [at, name])).toEqual([
      ["2025-03-13T09:05", "MD Rahman"],
      ["2025-03-14T09:05", "Sa"],
    ]);
  });

  test("a sentence with brackets is no attachment, and the end of an edited message is no text", () => {
    const chat = open(
      ["See you at 7.30 (or a bit later)", "Look at booking.com (cheap)", "Plan for Rome.pdf (Datei angehängt)", "IMG-20250313-WA0001.jpg (Datei angehängt)\nThe view", "geldim <Bu mesaj düzenlendi>", "a <b> and <strong>", "null"]
        .map((text, minute) => `13/3/25, 9:0${minute} - Luis: ${text}`)
        .join("\n"),
    );
    expect(chat.messages.map(({ kind, text }) => [kind, text])).toEqual([
      ["text", "See you at 7.30 (or a bit later)"],
      ["text", "Look at booking.com (cheap)"],
      ["file", ""],
      ["photo", "The view"],
      ["text", "geldim"],
      ["text", "a <b> and <strong>"],
      ["media", ""],
    ]);
  });

  test("a poll is its question and its answers", () => {
    const chat = open("13/3/25, 9:05 - Luis: POLL:\nWhere to?\nOPTION: Rome (3 votes)\nOPTION: Paris: the north (1 vote)");
    expect([chat.messages[0].kind, chat.messages[0].text]).toEqual(["poll", "Where to?\nRome\nParis: the north"]);
  });

  test("a notice with a colon is nobody, a long name is somebody", () => {
    const chat = open(
      ["Maria: one", "Maria: two", 'Maria changed the group name from "Trip: Rome" to "Trip: Paris"', "Maria Fernanda González de la Torre: hello", "Maria turned on the approval of new members: ask an admin"]
        .map((rest, minute) => `13/3/25, 9:0${minute} - ${rest}`)
        .join("\n"),
    );
    expect([chat.people, chat.notices]).toEqual([["Maria", "Maria Fernanda González de la Torre"], 2]);
  });

  test("tells attachments from words", () => {
    const chat = open("13/3/25, 9:05 - Luis: IMG-20250313-WA0001.jpg (file attached)\n13/3/25, 9:06 - Luis: <Media omitted>\n[13.03.25, 14:06:01] Uwe: \u200eBild weggelassen\n13/3/25, 15:00 - Luis: This message was deleted");
    expect(chat.messages.map(({ kind, text }) => [kind, text])).toEqual([
      ["photo", ""],
      ["media", ""],
      ["photo", ""],
      ["deleted", ""],
    ]);
  });

  test("does as it is told when somebody says which number is the month", () => {
    const text = "1/2/25, 09:00 - A: one\n1/3/25, 09:00 - A: two";
    expect(open(text).sure).toBe(false);
    expect(lines(open(text, "a.txt", { order: "mdy" }))[0][0]).toBe("2025-01-02T09:00");
    expect(lines(open(text, "a.txt", { order: "dmy" }))[0][0]).toBe("2025-02-01T09:00");
  });
});

describe("other apps", () => {
  test("Telegram: one chat, formatted text, stickers, notices", () => {
    const chat = open(
      JSON.stringify({
        name: "Hikers",
        type: "private_group",
        messages: [
          { id: 1, type: "service", date: "2025-03-12T14:00:00", actor: "Ada", actor_id: "user1", action: "create_group" },
          { id: 2, type: "message", date: "2025-03-12T14:05:00", from: "Ada", from_id: "user1", text: ["hello ", { type: "bold", text: "you" }] },
          { id: 3, type: "message", date: "2025-03-12T14:06:00", from: "Bob", from_id: "user2", media_type: "sticker", file: "x.webp", text: "" },
        ],
      }),
      "result.json",
    );
    expect([chat.title, chat.source, chat.notices]).toEqual(["Hikers", "telegram", 1]);
    expect(lines(chat)).toEqual([
      ["2025-03-12T14:05", "Ada", "text", "hello you"],
      ["2025-03-12T14:06", "Bob", "sticker", ""],
    ]);
  });

  test("Telegram: a whole account asks which chat is meant", () => {
    const message = { id: 2, type: "message", date: "2025-03-12T14:05:00", from: "Ada", from_id: "user1", text: "x" };
    const account = JSON.stringify({
      chats: {
        list: [
          { name: "Hikers", type: "private_group", messages: [message] },
          { name: "Bakers", type: "private_group", messages: [message, { ...message, id: 3, text: "y" }] },
        ],
      },
    });
    expect(readText("result.json", account, auto)).toEqual({
      choices: [
        { title: "Hikers", count: 1 },
        { title: "Bakers", count: 2 },
      ],
    });
    expect(open(account, "result.json", { order: "auto", pick: 1 }).title).toBe("Bakers");
  });

  test("Telegram: two people with the same name are two", () => {
    const from = (id: number, name: string) => ({ id, type: "message", date: `2025-03-12T14:0${id}:00`, from: name, from_id: `user${id % 3}`, text: "x" });
    const chat = open(JSON.stringify({ name: "Hikers", type: "private_group", messages: [from(0, "Ada"), from(1, "Ada"), from(2, "Bob"), from(3, "Ada"), from(4, "Ada"), from(6, "Ada")] }), "result.json");
    expect(chat.messages.map(({ who }) => chat.people[who])).toEqual(["Ada", "Ada (2)", "Bob", "Ada", "Ada (2)", "Ada"]);
  });

  test("Messenger: mends the broken letters of the export", () => {
    const chat = open(JSON.stringify({ participants: [{ name: "ZoÃ©" }], title: "Les ZoÃ©s", messages: [{ sender_name: "ZoÃ©", timestamp_ms: 1_741_788_300_000, content: "Ã§a va" }] }), "message_1.json");
    expect([chat.title, chat.source, chat.people[0], chat.messages[0].text]).toEqual(["Les Zoés", "meta", "Zoé", "ça va"]);
  });

  test("LINE: takes the day from the line above", () => {
    const chat = open('[LINE] Chat history with Mia\nSaved on: 2025/03/12 14:05\n\n2025/03/12(Wed)\n14:05\tMia\thello\n14:06\tYou\t"two\nlines"\n14:07\tMia\t[Sticker]\n2025.03.13 Thursday\n09:10\tYou\tmorning', "[LINE] Chat history with Mia.txt");
    expect([chat.source, chat.title]).toEqual(["line", "Mia"]);
    expect(lines(chat)).toEqual([
      ["2025-03-12T14:05", "Mia", "text", "hello"],
      ["2025-03-12T14:06", "You", "text", "two\nlines"],
      ["2025-03-12T14:07", "Mia", "sticker", ""],
      ["2025-03-13T09:10", "You", "text", "morning"],
    ]);
  });

  test("LINE: day lines and times as phones in other languages write them", () => {
    const chinese = open("[LINE] 與Mia的聊天記錄\n儲存日期：2019/10/21 09:30\n\n2019/10/21（一）\n上午09:05\tMia\t早\n下午02:05\tMia\t☎ 通話時間 1:23", "[LINE] 與Mia的聊天記錄.txt");
    expect([chinese.title, chinese.source]).toEqual(["Mia", "line"]);
    expect(lines(chinese)).toEqual([
      ["2019-10-21T09:05", "Mia", "text", "早"],
      ["2019-10-21T14:05", "Mia", "call", ""],
    ]);
    const english = open("[LINE] Chat history in Trip\nSaved on: 08/20/2020 12:00\n\nThu, 08/13/2020\n02:05 PM\tMia\tone\ttwo\nFri, 08/14/2020\n12:10 AM\tYou\tthree\n12:11 AM\tYou unsent a message.");
    expect([english.title, english.order, english.sure, english.notices]).toEqual(["Trip", "mdy", true, 1]);
    expect(lines(english)).toEqual([
      ["2020-08-13T14:05", "Mia", "text", "one\ttwo"],
      ["2020-08-14T00:10", "You", "text", "three"],
    ]);
  });

  test("KakaoTalk: the date on every line, as a phone writes it, and in English", () => {
    const chat = open("산악회 님과 카카오톡 대화\n저장한 날짜 : 2025년 3월 14일 오후 2:05\n\n\n2025년 3월 12일 수요일\n2025년 3월 12일 오후 2:05, 민수 : 안녕\n2025년 3월 12일 오후 2:06, 민수 : 사진 2장\n2025년 3월 13일 목요일\n2025년 3월 13일 오전 9:05, 민수 : 좋은 아침");
    expect([chat.title, chat.source, chat.people]).toEqual(["산악회", "kakao", ["민수"]]);
    expect(lines(chat)).toEqual([
      ["2025-03-12T14:05", "민수", "text", "안녕"],
      ["2025-03-12T14:06", "민수", "photo", ""],
      ["2025-03-13T09:05", "민수", "text", "좋은 아침"],
    ]);
    const english = open("KakaoTalk Chats with Hikers\nDate Saved : 2025-03-14 14:05:00\n\n--------------- Wednesday, March 12, 2025 ---------------\n[Ada] [2:05 PM] hello");
    expect([english.title, lines(english)[0]]).toEqual(["Hikers", ["2025-03-12T14:05", "Ada", "text", "hello"]]);
  });

  test("KakaoTalk: who came and who left is no message and no part of one", () => {
    const computer = open("여행 님과 카카오톡 대화\n저장한 날짜 : 2025-03-20 10:00:00\n\n--------------- 2025년 3월 12일 수요일 ---------------\n[지우] [오후 2:05] 안녕하세요\n[민준] [오후 2:06] 사진\n민준님이 나갔습니다.\n--------------- 2025년 3월 13일 목요일 ---------------\n[지우] [오전 12:07] 밤", "talk.txt");
    expect(lines(computer).map(([at, name, kind, text]) => [at, name, kind, text])).toEqual([
      ["2025-03-12T14:05", "지우", "text", "안녕하세요"],
      ["2025-03-12T14:06", "민준", "photo", ""],
      ["2025-03-13T00:07", "지우", "text", "밤"],
    ]);
    expect([computer.title, computer.notices]).toEqual(["여행", 1]);
    // The phone writes the number of members behind the name of a group.
    expect(open("여행 5 카카오톡 대화\n저장한 날짜 : 2025년 3월 20일 오전 10:00\n\n\n2025년 3월 12일 오후 2:05\n2025년 3월 12일 오후 2:05, 지우 : 안녕", "KakaoTalkChats.txt").title).toBe("여행");
  });

  test("KakaoTalk: reads the day from its separator", () => {
    const chat = open("산악회 님과 카카오톡 대화\n저장한 날짜 : 2025-03-12 14:05:00\n\n--------------- 2025년 3월 12일 수요일 ---------------\n[민수] [오후 2:05] 안녕\n--------------- 2025년 3월 13일 목요일 ---------------\n[민수] [오전 9:05] 좋은 아침", "kakao.txt");
    expect(chat.source).toBe("kakao");
    expect(lines(chat).map(([at]) => at)).toEqual(["2025-03-12T14:05", "2025-03-13T09:05"]);
  });

  test("Signal: reads blocks with a heading for each message", () => {
    const chat = open("From: Ada (+49 151 000)\nType: incoming\nSent: Wed, 12 Mar 2025 14:05:00 +0100\nReceived: Wed, 12 Mar 2025 14:05:01 +0100\n\nhello\nworld\n\nFrom: You\nSent: Wed, 12 Mar 2025 15:05:00 +0100\nAttachment: a.jpg (image/jpeg, 12 bytes)\n", "signal.txt");
    expect(chat.source).toBe("signal");
    expect(chat.messages.map(({ text, kind }) => [text, kind])).toEqual([
      ["hello\nworld", "text"],
      ["", "photo"],
    ]);
  });
});

describe("tables", () => {
  const rows = 'Date,Time,From,Message\n12/03/2025,14:05,Ada,"hello, world"\n13/03/2025,09:05,Bob,hi there you\n13/03/2025,09:06,Ada,"and ""so"" on it goes"';
  test("finds the columns by their heading and by what stands in them", () => {
    const chat = open(rows, "table.csv");
    expect(chat.columns?.roles).toEqual(["date", "time", "name", "text"]);
    expect(lines(chat)[2]).toEqual(["2025-03-13T09:06", "Ada", "text", 'and "so" on it goes']);
    const plain = open("wann;wer;was\n2025-03-12T14:05:00;Ada;hallo zusammen, wie geht es\n2025-03-13T14:05:00;Bob;gut danke\n2025-03-14T14:05:00;Ada;schön das zu hören", "semi.csv");
    expect(plain.columns?.roles).toEqual(["date", "name", "text"]);
  });

  test("lets somebody say which column is which", () => {
    const chat = open(rows, "table.csv", { order: "auto", columns: ["date", "none", "text", "name"] });
    expect(chat.messages[0].text).toBe("Ada");
    expect(new Date(chat.messages[0].at).toISOString()).toBe("2025-03-12T00:00:00.000Z");
  });

  test("reads the dates of Google Chat, and what WhatsApp writes for attachments", () => {
    const record = (date: string, name: string, text: string) => ({ creator: { name, user_type: "Human" }, created_date: date, text });
    const chat = open(JSON.stringify({ messages: [record("Tuesday, December 31, 2024 at 11:59:07 PM UTC", "Ada", "happy new year soon"), record("Wednesday, January 1, 2025 at 12:00:01 AM UTC", "Bob", "and there it is"), record("Wednesday, January 1, 2025 at 12:01:00 AM UTC", "Ada", "<Media omitted>")] }), "messages.json");
    expect(lines(chat)).toEqual([
      ["2024-12-31T23:59", "Ada", "text", "happy new year soon"],
      ["2025-01-01T00:00", "Bob", "text", "and there it is"],
      ["2025-01-01T00:01", "Ada", "media", ""],
    ]);
  });

  test("shows its columns when they are not clear", () => {
    const found = problem(() => open("a,b,c\n1,2,3\n4,5,6\n7,8,9", "numbers.csv"));
    expect(found.columns?.sample).toHaveLength(4);
    expect(problem(() => open(rows, "table.csv", { order: "auto", columns: ["none", "none", "date", "text"] })).columns?.roles).toEqual(["none", "none", "date", "text"]);
  });

  test("reads a list of records", () => {
    const chat = open(JSON.stringify({ meta: 1, items: [{ sent_at: 1_741_788_300, author: { name: "Ada" }, body: "hello there" }, { sent_at: 1_741_788_360, author: { name: "Bob" }, body: "general" }, { sent_at: 1_741_788_390, author: { name: "Ada" }, body: "nice" }] }), "records.json");
    expect([chat.messages.length, chat.people]).toEqual([3, ["Ada", "Bob"]]);
  });
});

describe("files", () => {
  const chat = "[23.09.2025, 02:15:12] Jo: hello\n[25.09.2025, 12:03:00] Sal: ok";
  const file = (name: string, ...parts: BlobPart[]) => new File(parts, name);

  test("finds the chat inside a ZIP and calls it by the name of the ZIP", async () => {
    const zip = await makeZip([
      { name: "photo.jpg", blob: new Blob([new Uint8Array(5000)]) },
      { name: "_chat.txt", blob: new Blob([chat]) },
    ]);
    const opened = await openFiles([file("WhatsApp Chat - Club.zip", zip)], auto);
    expect("chat" in opened && [opened.chat.title, opened.chat.messages.length]).toEqual(["Club", 2]);
  });

  test("reads UTF-16", async () => {
    const bytes = Uint16Array.from([...`\ufeff${chat}`].map((letter) => letter.charCodeAt(0)));
    const opened = await openFiles([file("a.txt", bytes)], auto);
    expect("chat" in opened && opened.chat.people).toEqual(["Jo", "Sal"]);
  });

  test("counts once what stands in two exports of the same chat", async () => {
    const opened = await openFiles([file("a.txt", chat), file("b.txt", `${chat}\n[26.09.2025, 12:03:00] Sal: more`)], auto);
    expect("chat" in opened && opened.chat.messages.length).toBe(3);
    // Somebody sent the same twice within a minute: that stands twice in each of the files.
    const twice = await openFiles([file("a.txt", `${chat}\n[25.09.2025, 12:03:00] Sal: ok`), file("b.txt", `${chat}\n[25.09.2025, 12:03:00] Sal: ok`)], auto);
    expect("chat" in twice && twice.chat.messages.length).toBe(3);
  });

  const joined = async (...texts: string[]) => {
    const opened = await openFiles(texts.map((text, index) => file(`${index}.txt`, text)), auto);
    if (!("chat" in opened)) throw new Error("asked for a chat");
    return opened.chat;
  };
  test("an iPhone and an Android phone export the same chat: every message counts once", async () => {
    const iphone = "[12/03/2025, 14:05:41] Ada: hello\n[12/03/2025, 14:05:58] Ada: hello\n‎[12/03/2025, 14:06:02] Ben: ‎image omitted\n[13/03/2025, 23:59:59] Ben: good night";
    const android = "12/03/2025, 14:05 - Ada: hello\n12/03/2025, 14:05 - Ada: hello\n12/03/2025, 14:06 - Ben: IMG-20250312-WA0001.jpg (file attached)\nour tent\n14/03/2025, 00:00 - Ben: good night\n14/03/2025, 09:30 - Ada: later";
    // The seconds come from the iPhone, the line below the photo from the other phone, and midnight parts the same message in two.
    const whole = [
      ["14:05:41", "Ada", "text", "hello"],
      ["14:05:58", "Ada", "text", "hello"],
      ["14:06:02", "Ben", "photo", "our tent"],
      ["23:59:59", "Ben", "text", "good night"],
      ["09:30:00", "Ada", "text", "later"],
    ];
    for (const texts of [[iphone, android], [android, iphone]]) {
      const { messages, people } = await joined(...texts);
      expect(messages.map(({ at, who, kind, text }) => [new Date(at).toISOString().slice(11, 19), people[who], kind, text])).toEqual(whole);
    }
  });

  test("a message that was changed or deleted between two exports counts once, as it was last", async () => {
    const early = "12/03/2025, 14:05 - Ada: see you\n12/03/2025, 14:06 - Ben: fine\n12/03/2025, 14:07 - Ada: at nine";
    const late = "12/03/2025, 14:05 - Ada: This message was deleted\n12/03/2025, 14:06 - Ben: fine\n12/03/2025, 14:07 - Ada: at ten <This message was edited>\n13/03/2025, 14:07 - Ben: until then";
    for (const texts of [[early, late], [late, early]]) expect((await joined(...texts)).messages.map(({ kind, text }) => [kind, text])).toEqual([["deleted", ""], ["text", "fine"], ["text", "at ten"], ["text", "until then"]]);
  });

  test("says what is wrong", async () => {
    expect(problem(() => open("text only")).text).toMatch(/No messages with a date/);
    expect(problem(() => open('{"a": 1}', "a.json")).text).toMatch(/JSON/);
    await expect(openFiles([file("a.txt")], auto)).rejects.toThrow(/empty/);
    await expect(openFiles([file("a.zip", "PK\u0003\u0004 broken")], auto)).rejects.toThrow(/damaged/);
    await expect(openFiles([file("a.zip", await makeZip([{ name: "a.jpg", blob: new Blob(["x"]) }]))], auto)).rejects.toThrow(/no chat text/);
    const silent = JSON.stringify({ name: "Hikers", messages: [{ id: 1, type: "service", date: "2025-03-12T14:00:00", actor_id: "user1", action: "create_group" }] });
    await expect(openFiles([file("result.json", silent)], auto)).rejects.toThrow(/Nobody has written/);
  });

  test("a chat that begins with a bracket is no JSON, and records may stand one on each line", () => {
    expect(open(chat).messages).toHaveLength(2);
    expect(open('{"sent_at": 1741788300, "from": "Ada", "body": "hello there"}\n{"sent_at": 1741788360, "from": "Bob", "body": "oh hi you"}\n{"sent_at": 1741788390, "from": "Ada", "body": "nice to see"}', "log.jsonl").people).toEqual(["Ada", "Bob"]);
  });

  test("writes a ZIP that can be read again", async () => {
    const zip = await makeZip([{ name: "01 Größte Stille.png", blob: new Blob([Uint8Array.of(1, 2, 3)]) }]);
    const parts = await listZip(zip);
    expect(parts?.map(({ name, size }) => [name, size])).toEqual([["01 Größte Stille.png", 3]]);
    expect([...new Uint8Array(await openPart(zip, (parts ?? [])[0]))]).toEqual([1, 2, 3]);
  });

  test("takes the name of the chat from the name of the file", () => {
    expect(["WhatsApp Chat with Ada.txt", "Chat de WhatsApp con Ada.zip", "WhatsApp-Chat mit Ada.zip", "_chat.txt", "result.json", "Holiday.txt"].map(titleOf)).toEqual(["Ada", "Ada", "Ada", "", "", "Holiday"]);
  });
});
