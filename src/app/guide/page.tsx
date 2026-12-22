import { englishSample } from "@/sample-figures";
import { Guide } from "@/text/Guide";
import { pageMetadata } from "../site";
import "../text.css";

export const metadata = pageMetadata("/guide/", "How it works", "What every poster counts and how: the busiest hour, the longest silence, who answers first, the word of the month. And how to get a chat out of WhatsApp, Telegram and other apps.");
export default function Page() {
  return <Guide english={englishSample()} />;
}
