"use client";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { asideOf, readKey, removeKeys, toast } from "@/kit";
import { arrangementKey, chatKey } from "@/studio/keep";
import { useLocale } from "@/use-locale";

/** Each with the version of another tab, which is put aside next to it. */
const chats = [chatKey, asideOf(chatKey)];
const orders = [arrangementKey, asideOf(arrangementKey)];
const holds = async (keys: string[]): Promise<boolean> => (await Promise.all(keys.map((key) => readKey(key)))).some((found) => found !== undefined);

/** Says what is kept from earlier visits, and throws it away. */
export function ClearWork() {
  useLocale();
  const [kept, setKept] = useState<{ chat: boolean; order: boolean }>();
  const look = () => Promise.all([holds(chats), holds(orders)]).then(([chat, order]) => setKept({ chat, order }));
  useEffect(() => {
    // A browser that refuses to store anything has nothing to clear.
    look().catch(() => setKept({ chat: false, order: false }));
  }, []);
  const clear = async () => {
    try {
      await removeKeys([...chats, ...orders]);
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
