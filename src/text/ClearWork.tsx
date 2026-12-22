"use client";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { readKey, removeKey, toast } from "@/kit";
import { arrangementKey, chatKey } from "@/studio/keep";
import { useLocale } from "@/use-locale";

/** Says what is kept from earlier visits, and throws it away. */
export function ClearWork() {
  useLocale();
  const [kept, setKept] = useState<{ chat: boolean; order: boolean }>();
  const look = () => Promise.all([readKey(chatKey), readKey(arrangementKey)]).then(([chat, order]) => setKept({ chat: chat !== undefined, order: order !== undefined }));
  useEffect(() => {
    // A browser that refuses to store anything has nothing to clear.
    look().catch(() => setKept({ chat: false, order: false }));
  }, []);
  const clear = async () => {
    try {
      await Promise.all([removeKey(chatKey), removeKey(arrangementKey)]);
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
