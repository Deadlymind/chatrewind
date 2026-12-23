// Takes a message apart into words, emoji and links.

/** Keycaps, flags (those of England, Scotland and Wales are written with letters behind a black flag), and pictures with their skin tones and joined families. */
const emojiPattern = /[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F}|\p{Extended_Pictographic}(?!\uFE0E)\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*/gu;
/** One word goes on after an apostrophe, after the signs that join or part letters in Persian and Hindi, and in a number: 10:30, 3,594, 24.12. */
const wordPattern = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:(?:['’\u200c\u200d]|(?<=\p{N})[.,:/](?=\p{N}))[\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu;
const linkPattern = /(?:https?:\/\/|www\.)[^\s<>"]+/gi;
const mailPattern = /(?:^|\s)\S{1,128}@[^\s@]{1,255}\.\S+/g;
/** Languages that write without spaces: Chinese, Japanese, Thai, Lao, Burmese, Khmer. */
const unspaced = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/;

let segmenter: Intl.Segmenter | undefined;
const pieces = (text: string): string[] => {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: "word" });
  return [...segmenter.segment(text)].flatMap((piece) => (piece.isWordLike ? piece.segment : []));
};

export const withoutLinks = (text: string): string => text.replace(linkPattern, " ").replace(mailPattern, " ").replace(/(^|\s)@\d{6,}/g, " ");

/** The words of a text as they were written, but with straight apostrophes. */
export function wordsOf(text: string): string[] {
  const plain = text.replaceAll("’", "'");
  if (unspaced.test(plain) && typeof Intl.Segmenter === "function") return pieces(plain);
  return plain.match(wordPattern)?.filter((word) => !word.includes("\u20e3")) ?? [];
}

/** Some phones leave out the sign that says "as a picture": with it in its places, ❤ and ❤️ are one and the same. */
const pictured = (mark: string): string =>
  mark
    .replaceAll("\uFE0F", "")
    .replace(/^[#*0-9](?=\u20E3)/, "$&\uFE0F")
    .replace(/(?!\p{Emoji_Presentation})\p{Extended_Pictographic}(?!\p{Emoji_Modifier})/gu, "$&\uFE0F");

/** The signs for copyright and trade marks are pictures only when a letter for pictures follows them. */
export const emojiOf = (text: string): string[] => (/[^\u0000-\u00ff]|\u20e3/.test(text) ? (text.match(emojiPattern) ?? []).filter((mark) => mark.length <= 64 && !/^[©®™]$/.test(mark)).map(pictured) : []);

/** The sites that a text links to, without "www.". */
export function sitesOf(text: string): string[] {
  if (!/https?:|www\./i.test(text)) return [];
  return (text.match(linkPattern) ?? []).flatMap((link) => {
    try {
      return new URL(/^www/i.test(link) ? `https://${link}` : link).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
      return [];
    }
  });
}

/** "l'arbre" and "arbre" are one word: in French and Italian an article that has lost its vowel grows together with the next word. */
export const withoutArticle = (word: string): string => word.replace(/^(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu|un|dell|all|nell|sull|dall|quell|quest|bell)'(?=\p{L}{2})/iu, "");

/** Whether a word can stand for a month: long enough, no number, no laughter such as "hahaha". */
export function telling(word: string): boolean {
  if (/\p{N}/u.test(word) || word.length > 31) return false;
  // Two signs are a whole word in Chinese, Japanese and Korean, and in Vietnamese as well: 나무 is a tree, hồ a lake.
  if (unspaced.test(word) || /[\uac00-\ud7af]/.test(word) || (/^\p{L}{2}$/u.test(word) && /[\u1ea0-\u1ef9]/.test(word))) return word.length > 1;
  return word.length > 2 && !/^(?:a*(?:ha)+h?|(?:he)+h?|(?:hi)+h?|(?:ja)+j?|(?:je)+|(?:ha)+|lo+l|lmao|rofl|mdr|k{3,}|w{3,}|[ха]{3,}|[хе]{3,}|(.)\1+)$/.test(word);
}

/** Letters that no table takes apart, and the curly apostrophe that phones write for a straight one. */
const plainLetters: Record<string, string> = { "’": "'", "‘": "'", ß: "ss", ı: "i", ł: "l", đ: "d", ø: "o", æ: "ae", œ: "oe" };
/**
 * Small letters without accents, for searching. Only the accents of Latin, Greek, Cyrillic, Hebrew and
 * Arabic are left out: in Hindi, Bengali or Japanese the signs around a letter make it another one.
 */
export const fold = (text: string): string =>
  /^[\u0000-\u007f]*$/.test(text)
    ? text.toLowerCase()
    : text
        .normalize("NFD")
        .replace(/[\u0300-\u036f\u0591-\u05c7\u064b-\u065f\u0670]/g, "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/[’‘ßıłđøæœ]/g, (letter) => plainLetters[letter]);
