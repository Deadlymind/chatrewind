"use client";
import type { Sample } from "@/sample-days";

export function Studio({ english }: { english: Sample }) {
  return <h1>{english.contents.title}</h1>;
}
