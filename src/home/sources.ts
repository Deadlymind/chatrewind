import type { SchemeName } from "@/posters/palette";

/** The apps a chat can come from, with the way to its file. */
export const sources: { name: string; files: string; colour: SchemeName; steps: string[]; note?: string }[] = [
  {
    name: "WhatsApp",
    files: ".zip .txt",
    colour: "mint",
    steps: ["Open the chat. On an iPhone tap its name at the top; on Android open the menu and then “More”.", "Choose “Export chat”, then “Without media”.", "Send the file to yourself or save it, and open it here."],
    note: "WhatsApp leaves out the beginning of very long chats. Open an older export together with the new one and they are joined.",
  },
  {
    name: "Telegram",
    files: ".json",
    colour: "sky",
    steps: ["Open the chat in Telegram on a computer.", "Open the menu at the top right and choose “Export chat history”.", "Take the format “Machine-readable JSON”. Photos are not needed.", "Open the file result.json here."],
  },
  {
    name: "Messenger, Instagram",
    files: ".json .zip",
    colour: "tomato",
    steps: ["Ask for a copy of your information in the settings of your account, in the format JSON.", "In the archive, open the folder “messages”, then “inbox”, then the folder of the chat.", "Open all files called message_1.json, message_2.json and so on together."],
  },
  { name: "LINE", files: ".txt", colour: "butter", steps: ["Open the chat, then its menu, then the settings of the chat.", "Choose “Export chat history” and save the text file.", "Open it here."] },
  { name: "KakaoTalk", files: ".txt .csv", colour: "navy", steps: ["Open the chat, then its menu, then the settings of the chat.", "Choose “Export chat” with text only, or save the conversation as text on a computer.", "Open the file here."] },
  { name: "Signal", files: ".txt .json", colour: "white", steps: ["Signal has no export of its own.", "A tool such as sigtop writes the messages of Signal on a computer as text or JSON. Such a file opens here."] },
  {
    name: "Anything else",
    files: ".csv .tsv .json .txt",
    colour: "sky",
    steps: ["A table needs a time, a name and a text in each row. The columns are guessed, and you can correct the guess.", "In a text file each message has to begin with its date and time."],
  },
];
