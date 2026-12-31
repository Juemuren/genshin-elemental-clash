import type { TFunction } from "i18next";
import type { LogLine } from "../../src/game/messages/event-formats";
import type messages from "../../src/game/messages/locales/zh-CN/messages.json";
import type { messageKeys } from "../../src/game/messages/message-keys";
import { message, renderLine } from "../../src/shared/i18n/translator";

declare const t: TFunction;
const draw: LogLine = message("messages.events.drew", {
  character: "琴",
  count: 2,
});
renderLine(t, draw);
// @ts-expect-error 摸牌数量必须为数值。
message("messages.events.drew", { character: "琴", count: "2" });
// @ts-expect-error 无参事件不接受额外参数。
message("messages.events.started", { count: 1 });
// @ts-expect-error 不能将操作提示作为事件记录。
export const prompt: LogLine = message("messages.prompts.chooseSkillTarget", {
  skill: "黎明",
});
// @ts-expect-error 延迟渲染时仍需匹配事件的参数。
renderLine(t, { key: "messages.events.drew", values: { character: "琴" } });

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
