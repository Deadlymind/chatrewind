// Takes a message apart into words, emoji and links.

/** Keycaps, flags, and pictures with their skin tones and joined families. */
const emojiPattern = /[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0F\uFE0E]?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*/gu;
const wordPattern = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu;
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

/** The signs for copyright and trade marks are pictures only when a letter for pictures follows them. */
export const emojiOf = (text: string): string[] => (/[^\u0000-\u00ff]|\u20e3/.test(text) ? (text.match(emojiPattern) ?? []).filter((mark) => mark.length <= 64 && !/^[©®™]$/.test(mark)) : []);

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

/** Whether a word can stand for a month: long enough, no number, no laughter such as "hahaha". */
export function telling(word: string): boolean {
  if (/\p{N}/u.test(word) || word.length > 31) return false;
  if (unspaced.test(word)) return word.length > 1;
  return word.length > 2 && !/^(?:a*(?:ha)+h?|(?:he)+h?|(?:hi)+h?|(?:ja)+j?|(?:je)+|(?:ha)+|lo+l|lmao|rofl|mdr|k{3,}|w{3,}|[ха]{3,}|[хе]{3,}|(.)\1+)$/.test(word);
}

/** Small letters without accents, for searching. */
export const fold = (text: string): string => (/^[\u0000-\u007f]*$/.test(text) ? text.toLowerCase() : text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
