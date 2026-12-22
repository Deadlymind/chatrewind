"use client";
import { useRouter } from "next/navigation";
import { accepted } from "@/engine/open";
import { leaveFiles } from "@/handover";
import { t } from "@/i18n";
import { useIntake } from "@/kit";
import { useLetters } from "@/posters/useLetters";
import type { Sample } from "@/sample-days";
import { useSample } from "@/sample-hook";
import { Hero } from "./Hero";
import { Masks } from "./Masks";
import { Shelf } from "./Shelf";
import { YearRing } from "./YearRing";

export function Home({ english }: { english: Sample }) {
  const router = useRouter();
  const { sample, language, desk } = useSample(english);
  const letters = useLetters();
  const intake = useIntake({
    accept: accepted,
    multiple: true,
    dropText: t("Drop the chat to rewind it"),
    onFiles: (files) => {
      leaveFiles(files);
      router.push("/editor/");
    },
  });
  const { figures } = sample;
  return (
    <>
      {intake.field}
      <Hero figures={figures} letters={letters} pick={intake.pick} />
      <Masks figures={figures} letters={letters} />
      <YearRing key={figures === english.figures ? "en" : language} figures={figures} reader={desk} />
      <Shelf pick={intake.pick} />
    </>
  );
}
