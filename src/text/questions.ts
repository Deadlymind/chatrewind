/** Questions and answers. They are also given to search engines as they stand here. */
export const questions: [question: string, answer: string][] = [
  ["Is my chat uploaded?", "No. This page reads the file on your device. There is no server that could receive it, and the page keeps working when you turn your connection off."],
  ["Can I keep participants anonymous?", "Names are covered until you uncover them. On the posters people are called Member 1, Member 2 and so on, or you write a nickname for each of them."],
  ["Can messages be read on the posters?", "No. Messages never appear on a poster. Single words do, as the word of the month, and only after you uncover the words."],
  ["Which apps does it work with?", "It reads what WhatsApp, Telegram, Messenger, Instagram, LINE and KakaoTalk export, and any text or table in which each message has a date, a name and a text. It knows the files of WhatsApp best. In a table you can correct which column is which."],
  ["Days and months are mixed up. What can I do?", "Press “About this chat” next to the title and choose another order. The file is read again from the beginning."],
  ["Why is the beginning of my chat missing?", "WhatsApp leaves out the oldest messages of very long chats. If you have an earlier export, open both files together: they are joined, and nothing is counted twice."],
  ["Does it work with only two people?", "Yes. With two people you see who usually answers sooner, instead of who is the first to answer."],
  ["How large may a chat be?", "200,000 messages are about 10 MB of text and take a few seconds. The limit is 300 MB. A chat of that size is better opened on a computer than on a phone. A ZIP may be larger, because the photos and videos in it are not opened."],
  ["Can I save all posters at once?", "Yes. “Save all as ZIP” puts them into one file, in the order you gave them and in the format you chose: story, portrait or square."],
  ["What does this browser remember?", "Your language, the light or dark theme, the design if you change it, and the order and colours of the posters. The chat is forgotten when you close the tab, unless you ask for it to be kept."],
];
