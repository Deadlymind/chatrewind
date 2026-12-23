"use client";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { asideOf, earlyOf, readKey, removeKeys, toast } from "@/kit";
import { arrangementKey, chatKey, tellDeleted } from "@/studio/keep";
import { useLocale } from "@/use-locale";

/** Each with the versions of another tab and of an early start, which are put aside next to it. */
const withAsides = (key: string): string[] => [key, asideOf(key), earlyOf(key)];
const chats = withAsides(chatKey);
const orders = withAsides(arrangementKey);
const holds = async (keys: string[]): Promise<boolean> => (await Promise.all(keys.map((key) => readKey(key)))).some((found) => found !== undefined);
/** A chat that came through the share menu of a phone waits here, until a page picks it up. If none did, it would lie there for good. */
const shared = "loadout-shared";
const isWaiting = async (): Promise<boolean> => "caches" in window && (await caches.has(shared)) && (await (await caches.open(shared)).keys()).length > 0;

/** Says what is kept from earlier visits, and throws it away. */
export function ClearWork() {
  useLocale();
  const [kept, setKept] = useState<{ chat: boolean; order: boolean }>();
  const look = () => Promise.all([holds(chats), holds(orders), isWaiting()]).then(([chat, order, waiting]) => setKept({ chat: chat || waiting, order }));
  useEffect(() => {
    // A browser that refuses to store anything has nothing to clear.
    look().catch(() => setKept({ chat: false, order: false }));
  }, []);
  const clear = async () => {
    try {
      await removeKeys([...chats, ...orders]);
      if ("caches" in window) await caches.delete(shared);
      tellDeleted();
      await look();
      toast.success(t("Cleared the saved work"));
    } catch {
      toast.error(t("This browser did not let the page clear its storage."), { description: t("You can delete the data of this site in the settings of the browser.") });
    }
  };
  return (
    <div className="clear-work">
      <p role="status">
        {kept === undefined
          ? t("Looking into the storage of this browser…")
          : kept.chat
            ? t("A chat is kept on this device.")
            : kept.order
              ? t("The order and colours of your posters are kept on this device. No chat is.")
              : t("Nothing is kept on this device.")}
      </p>
      <button type="button" className="key" onClick={clear} disabled={!kept?.chat && !kept?.order}>
        <Trash2 size={19} aria-hidden="true" />
        Clear saved work
      </button>
    </div>
  );
}
