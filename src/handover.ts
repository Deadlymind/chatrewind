// Files that were opened on the home page and are read in the workspace. They pass through the
// memory of this tab and are never written anywhere.
let waiting: File[] | undefined;
export const leaveFiles = (files: File[]): void => {
  waiting = files;
};
export function takeFiles(): File[] | undefined {
  const files = waiting;
  waiting = undefined;
  return files;
}
