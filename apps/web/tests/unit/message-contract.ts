import type { LogLine } from "../../src/ui/i18n/event-formats";
import type messages from "../../src/ui/i18n/locales/zh-CN/messages.json";
import type { messageKeys } from "../../src/ui/i18n/message-keys";

type Templates = typeof messages;
type ResourceKey = {
  [Group in keyof Templates]: `messages.${Group}.${keyof Templates[Group] & string}`;
}[keyof Templates];
type RegisteredKey =
  | LogLine["key"]
  | (typeof messageKeys)[keyof typeof messageKeys];

type RequireAbsent<T extends never> = T;
export type MessageContract = [
  RequireAbsent<Exclude<ResourceKey, RegisteredKey>>,
  RequireAbsent<Exclude<RegisteredKey, ResourceKey>>,
];
