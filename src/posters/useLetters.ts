"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useLocale } from "@/use-locale";
import { askRealLetters, lettersVersion } from "./print";

/** Changes whenever posters have to be laid out again: another language, or a font that came in late. */
export function useLetters(): string {
  const language = useLocale();
  useEffect(() => {
    // The fonts depend on the language of the page, which is set just before this runs.
    if (language) askRealLetters();
  }, [language]);
  const version = useSyncExternalStore(lettersVersion.watch, lettersVersion.now, () => 0);
  return `${language} ${version}`;
}
