import type { TFunction } from "i18next";
import { message, rich, text } from "../../src/shared/i18n/translator";

declare const t: TFunction;
// @ts-expect-error 座位号必须传数值。
text(t, "setup.initialHand.seat.label", { seat: "2" });
// @ts-expect-error 无参操作不接受插值。
text(t, "match.resume.action", { seat: 2 });
// @ts-expect-error 纯文本渲染会丢失强调标记。
text(t, "match.drawPile.label", { count: 12 });
// @ts-expect-error 牌堆数量需要强调插槽。
rich(t, "match.drawPile.label", { count: 12 }, {});
// @ts-expect-error 附着记录必须提供元素名称。
message("match.element.attached.event", { character: "琴" });
declare const key: "match.resume.action" | "unknown.action";
// @ts-expect-error 动态键的每个候选项都必须存在。
text(t, key);
