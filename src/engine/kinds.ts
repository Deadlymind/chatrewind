// Recognises attachments, calls and deleted messages, which every phone words in its own language.
import { bare } from "./stamp";
import type { Entry, Kind } from "./types";

const byEnding: [RegExp, Kind][] = [
  [/\.webp$/i, "sticker"],
  [/\.(?:jpe?g|png|heic|heif|avif|bmp)$/i, "photo"],
  [/\.(?:mp4|mov|3gp|mkv|webm|avi)$/i, "video"],
  [/\.(?:opus|ogg|m4a|mp3|aac|amr|wav)$/i, "voice"],
  [/\.gif$/i, "gif"],
  [/\.vcf$/i, "contact"],
  [/\.\w{1,5}$/, "file"],
];
/** The names WhatsApp gives its files: 00000012-PHOTO-2025-03-12.jpg, GIF-20250312-WA0003.mp4 */
const byName: [RegExp, Kind][] = [
  [/(?:^|-)(?:STK|STICKER)-/, "sticker"],
  [/(?:^|-)GIF-/, "gif"],
  [/(?:^|-)(?:PTT|AUD|AUDIO)-/, "voice"],
  [/(?:^|-)(?:IMG|PHOTO)-/, "photo"],
  [/(?:^|-)(?:VID|VIDEO)-/, "video"],
];
const kindOfFile = (name: string): Kind => byName.find(([pattern]) => pattern.test(name))?.[1] ?? byEnding.find(([pattern]) => pattern.test(name))?.[1] ?? "file";

/** Words for "image omitted" and the like, in the languages of this app. */
const byWord: [RegExp, Kind][] = [
  [/sticker|autocollant|стикер|наклейк|наліпк|ステッカー|스티커|贴图|貼圖|ملصق|اسٹیکر|स्टिकर|স্টিকার|çıkartma|naklejk|nhãn dán|figurinha|adesivo|pegatina|stiker/i, "sticker"],
  [/\bgif\b/i, "gif"],
  [/video|vídeo|vidéo|wideo|видео|відео|動画|ビデオ|동영상|비디오|视频|影片|فيديو|ویڈیو|वीडियो|ভিডিও/i, "video"],
  [/\baudio|áudio|\bses\b|sprach|voice|vocal|dźwięk|suara|âm thanh|аудио|аудіо|音声|オーディオ|오디오|음성|音频|语音|صوت|آڈیو|ऑडियो|অডিও/i, "voice"],
  [/contact card|contacto|kontakt|contatto|contato|контакт|連絡先|연락처|联系人|جهة اتصال/i, "contact"],
  [/image|photo|foto|imagen|imagem|immagine|afbeelding|\bbild|görüntü|resim|gambar|hình ảnh|zdjęci|obraz|изображени|зображенн|画像|写真|이미지|사진|图片|照片|圖片|صورة|تصویر|छवि|फ़ोटो|फोटो|ছবি/i, "photo"],
  [/document|dokument|documento|dokumen|belge|tài liệu|документ|ドキュメント|文書|書類|문서|文档|文件|مستند|دستاویز|दस्तावेज़|ডকুমেন্ট/i, "file"],
];

const deleted =
  /^(?:this message was deleted|you deleted this message|this message was deleted by admin.*|(?:se )?eliminó este mensaje|se eliminó este mensaje|eliminaste este mensaje|ce message a été supprimé|vous avez supprimé ce message|diese nachricht wurde gelöscht|du hast diese nachricht gelöscht|questo messaggio è stato eliminato|hai eliminato questo messaggio|mensagem apagada|você apagou esta mensagem|dit bericht is verwijderd|je hebt dit bericht verwijderd|bu mesaj silindi|bu mesajı sildiniz|ta wiadomość została usunięta|usunięto tę wiadomość|(?:это|данное) сообщение удалено|вы удалили это сообщение|це повідомлення видалено|pesan ini dihapus|anda menghapus pesan ini|tin nhắn này đã bị xóa|このメッセージは削除されました|삭제된 메시지입니다|(?:这条|此)消息已删除|您删除了这条消息|تم حذف هذه الرسالة|یہ پیغام حذف کر دیا گیا(?: تھا)?|यह (?:मैसेज|संदेश) (?:मिटाया|हटा दिया) गया(?: था)?|এই মেসেজটি মুছে ফেলা হয়েছে)[.。।]?$/i;
const call = /^(?:missed )?(?:voice|video|group) call\b|^(?:llamada|appel|anruf|sprachanruf|videoanruf|chiamata|chamada|arama|звонок|пропущенный|通話|通话|부재중)/i;
const edited = /\s*<(?:this message was edited|se editó este mensaje\.?|diese nachricht wurde bearbeitet\.?|ce message a été modifié|questo messaggio è stato modificato|mensagem editada|dit bericht is bewerkt)>$/i;
/** iPhones put their own sign, U+200E, in front of everything that no person typed. */
const sign = "\u200e";
const editedMarked = /(?<=\S)\s*\u200e<[^<>:\d]{5,60}>$/;
/** The same without the sign, in whatever language: several words, or letters beyond ASCII, in brackets at the very end. */
const editedAnywhere = /(?<=\S)\s+<(?=[^<>]*[\s\u0080-\uffff])[^<>:\d\n]{5,60}>$/;
/** iPhone: <attached: 00000012-PHOTO-….jpg>. Android: IMG-20250312-WA0001.jpg (file attached) */
const attachedInBrackets = /<[^<>:]{3,30}:\s?([^<>]+\.\w{1,5})>/;
const attachedInWords = /^([^\n()]{1,200}\.\w{1,5}) \([^()\n]{3,40}\)(?:\n|$)/;
/** "See you at 7.30 (or later)" looks the same, but no file is called like that. */
const fileEnding = /\.(?:jpe?g|png|heic|heif|avif|bmp|gif|webp|mp4|mov|3gp|mkv|webm|avi|opus|ogg|m4a|mp3|aac|amr|wav|vcf|pdf|docx?|xlsx?|pptx?|txt|csv|zip|rar|7z|apk|ics|epub|pages|numbers|key|od[tsp]|rtf|json|html?|gpx|kml|svg)$/i;
const omittedInBrackets = /^<[^<>\n]{3,60}>$/;
const omittedInWords = /^(?:image|video|audio|sticker|gif|document|contact card) omitted$/i;
const missed = /^missed (?:voice|video|group) call$/i;
/** For as long as somebody shows the way there is no address yet. */
const live = /^live location shared$/i;
const place = /^(?:location|ubicación|standort|position|posizione|localização|konum|местоположение|位置情報|位置|위치)[^\n]{0,4}https?:\/\/(?:maps\.google|www\.google|goo\.gl|maps\.app)/i;
const poll = /^(?:poll|encuesta|sondage|umfrage|sondaggio|enquete|anket|опрос|опитування|アンケート|投票|투표)\s?[:：]/i;
/** "OPTION: Rome (3 votes)" */
const pollAnswer = /^[^:：\n]{2,24}[:：]\s?(.+) \(\d[^()\n]{0,24}\)$/gm;
const wordFor = (text: string): Kind | undefined => byWord.find(([pattern]) => pattern.test(text))?.[1];

/**
 * The kind of a message and the words that are left of it, from the text with the phone's own
 * signs still in it. A notice of the app, such as "Ada changed the group icon", is undefined.
 */
export function sort(raw: string): Pick<Entry, "kind" | "text" | "edited"> | undefined {
  const sent = raw.replace(editedMarked, "").trimEnd();
  const plain = bare(sent).replace(edited, "").replace(editedAnywhere, "").trim();
  const found = sorted(raw, plain);
  // Two exports of one chat are joined later on: there it counts that the words may differ.
  return found && plain.length < bare(raw).trim().length ? { ...found, edited: true } : found;
}

function sorted(raw: string, plain: string): { kind: Kind; text: string } | undefined {
  const inWords = attachedInWords.exec(plain);
  const file = attachedInBrackets.exec(plain) ?? (inWords && (raw.startsWith(sign) || fileEnding.test(inWords[1])) ? inWords : null);
  if (file) return { kind: kindOfFile(file[1].trim()), text: plain.replace(file[0], "").trim() };
  if (plain.length > 200) return { kind: "text", text: plain };
  // Android writes "null" where it has no words for what was sent.
  if (omittedInBrackets.test(plain) || plain === "null") return { kind: wordFor(plain) ?? "media", text: "" };
  if (omittedInWords.test(plain)) return { kind: wordFor(plain) ?? "media", text: "" };
  if (deleted.test(plain)) return { kind: "deleted", text: "" };
  if (place.test(plain) || live.test(plain)) return { kind: "place", text: "" };
  if (poll.test(plain)) return { kind: "poll", text: plain.replace(/^[^:：]*[:：]/, "").replace(pollAnswer, "$1").trim() };
  if (missed.test(plain)) return { kind: "call", text: "" };
  const last = raw.lastIndexOf(sign);
  if (last < 0) return { kind: "text", text: plain };
  // "report.pdf • 3 pages document omitted": the words of the phone come last.
  const own = bare(raw.slice(last)).trim();
  const kind = own.length <= 40 && !/[:"“«]/.test(own) ? wordFor(own) : undefined;
  if (raw.startsWith(sign)) {
    if (call.test(plain)) return { kind: "call", text: "" };
    return kind ? { kind, text: "" } : undefined;
  }
  return kind && raw.trimEnd().endsWith(own) ? { kind, text: "" } : { kind: "text", text: plain };
}
