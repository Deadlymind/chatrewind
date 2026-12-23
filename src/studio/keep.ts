import { readKey } from "@/kit";

/** Where the order, colours and format of the posters are kept. Nothing from a chat is in there. */
export const arrangementKey = "arrangement";
/** Where a chat is kept, if somebody asked for it. */
export const chatKey = "chat";

/** Other tabs hear of it through an entry in localStorage that is gone again at once. */
const signal = "loadout.deleted";
/** The chat may be open in another tab as well, and that one would write it back with its next change. */
export function tellDeleted(): void {
  try {
    localStorage.setItem(signal, chatKey);
    localStorage.removeItem(signal);
  } catch {
    // The other tab looks for itself as soon as somebody comes back to it.
  }
}

/** Calls `gone` when the chat is no longer on this device: another tab has said so, or somebody comes back to this one. */
export function watchChat(gone: () => void): () => void {
  let over = false;
  const look = () => {
    readKey(chatKey).then(
      (found) => {
        if (over || found !== undefined) return;
        over = true;
        gone();
      },
      () => undefined,
    );
  };
  const hear = ({ key, newValue }: StorageEvent) => {
    if (key === signal && newValue) look();
  };
  window.addEventListener("storage", hear);
  window.addEventListener("pageshow", look);
  window.addEventListener("focus", look);
  return () => {
    over = true;
    window.removeEventListener("storage", hear);
    window.removeEventListener("pageshow", look);
    window.removeEventListener("focus", look);
  };
}
