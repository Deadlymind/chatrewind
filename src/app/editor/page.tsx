import { englishSample } from "@/sample-figures";
import { Studio } from "@/studio/Studio";
import { pageMetadata } from "../site";

export const metadata = pageMetadata("/editor/", "Rewind a chat", "Open a chat export from WhatsApp, Telegram or another app and turn its year into posters: busiest hour, longest silence, reply times, word of the month. It is read on your device.");
export default function Page() {
  return <Studio english={englishSample()} />;
}
