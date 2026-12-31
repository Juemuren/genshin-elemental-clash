import type { LogLine } from "../../src/game/messages/event-formats";
import type messages from "../../src/game/messages/locales/zh-CN/messages.json";
import type { messageKeys } from "../../src/game/messages/message-keys";

type Templates = typeof messages;
type ResourceKey = {
  [Group in keyof Templates]: `messages.${Group}.${keyof Templates[Group] & string}`;
}[keyof Templates];
type RegisteredKey =
  | Extract<LogLine["key"], `messages.${string}`>
  | (typeof messageKeys)[keyof typeof messageKeys];

type RequireAbsent<T extends never> = T;
export type MessageContract = [
  RequireAbsent<Exclude<ResourceKey, RegisteredKey>>,
  RequireAbsent<Exclude<RegisteredKey, ResourceKey>>,
];
