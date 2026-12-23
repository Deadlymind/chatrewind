// What may be said of a chat while its names are covered, and whose nickname is whose.
import { holdsName } from "@/engine/names";
import type { Contents } from "@/engine/protocol";

/**
 * The name of a chat, unless it gives somebody away. A chat between two people is called after the
 * other one, on some phones by a name that stands nowhere in the messages.
 */
export const shownTitle = ({ title, people }: Pick<Contents, "title" | "people">, names: boolean): string => (names || (people.length > 2 && !holdsName(title, people)) ? title : "");

/**
 * People are numbered by how much they wrote, and a chat that is read in another way may count a
 * few messages more. A nickname stays with its person and not with the number.
 */
export function renumber(nicknames: Readonly<Record<number, string>>, before: readonly string[], after: readonly string[]): Record<number, string> {
  const moved = Object.entries(nicknames).flatMap(([id, nickname]): [number, string][] => {
    const next = after.indexOf(before[Number(id)]);
    return next < 0 ? [] : [[next, nickname]];
  });
  const same = moved.length === Object.keys(nicknames).length && moved.every(([id, nickname]) => nicknames[id] === nickname);
  return same ? nicknames : Object.fromEntries(moved);
}
