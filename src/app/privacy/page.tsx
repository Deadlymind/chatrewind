import { DesignNote } from "@/design/DesignSwitch";
import { ClearWork } from "@/text/ClearWork";
import { pageMetadata } from "../site";
import "../text.css";

export const metadata = pageMetadata("/privacy/", "Privacy", "ChatRewind reads your chat on your device and sends it nowhere. What this browser keeps, for how long, and how to clear it.");
export default function Page() {
  return (
    <article className="text-page">
      <header className="text-head">
        <h1>Your chat goes nowhere</h1>
        <p>ChatRewind is a page that reads a file. The file is not sent anywhere, because there is nowhere to send it to. You can check that: go to “Rewind a chat”, wait a few seconds, turn off your connection, and then open your file.</p>
      </header>
      <dl className="answers">
        <div>
          <dt>The chat</dt>
          <dd>It is held in the memory of this tab and forgotten when you close it. Only if you choose “Keep this chat on this device” does the file stay in the storage of this browser, until you take it out, clear it here or keep another one. A chat that you send here from the share menu of a phone waits in the same storage until it has been opened.</dd>
        </div>
        <div>
          <dt>The posters</dt>
          <dd>Their order, colours and format stay in the storage of this browser, without anything from the chat. The pictures go where your downloads go. Names and words are on them only if you uncovered them.</dd>
        </div>
        <div>
          <dt>Language and theme</dt>
          <dd>Both stay in the storage of this browser.</dd>
        </div>
        <div>
          <dt>The page itself</dt>
          <dd>
            <p>A copy is kept on this device so that it opens without a connection. The server that delivers it sees what every web server sees: an internet address, a time and the name of the page. There are no counters and no advertising.</p>
            <DesignNote />
          </dd>
        </div>
        <div>
          <dt>Clearing it</dt>
          <dd>
            <ClearWork />
          </dd>
        </div>
      </dl>
    </article>
  );
}
