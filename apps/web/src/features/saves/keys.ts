export const prefix = "clash:records:";
export const isolated = "clash:unreadable:";

export function isSaveKey(key: string) {
  return key.startsWith(prefix) || key.startsWith(isolated);
}
