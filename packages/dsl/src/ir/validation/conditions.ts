import type { Predicate } from "../conditions";
import type { Numeric } from "../numeric";
import type { Program } from "../skills";
export function checkCondition(
  node: Predicate,
  timing: Program["时机"],
  damaged: boolean,
  numeric: (n: Numeric) => void,
  fail: (message: string) => void,
) {
  function conditionScope(node: Predicate, previous: boolean): void {
    switch (node.kind) {
      case "equal":
      case "atLeast":
        numeric(node.left);
        numeric(node.right);
        break;
      case "cardName":
        if (timing !== "攻击牌指定目标后" && timing !== "出牌阶段使用手牌后")
          fail("当前时机没有用牌事件");
        break;
      case "exists":
        if (timing !== "出牌阶段使用手牌后") fail("当前时机没有用牌事件");
        conditionScope(node.body, true);
        break;
      case "equipped":
        if (!damaged) fail("当前时机没有伤害目标");
        break;
      case "movedCount":
        if (timing !== "获得手牌后" && timing !== "摸牌阶段外获得牌后")
          fail("需要移牌事件");
        break;
      case "noAura":
        break;
      case "all":
      case "any":
        for (const child of node.terms) conditionScope(child, previous);
        break;
      case "same":
        if (timing !== "出牌阶段使用手牌后") fail("当前时机没有用牌事件");
        if (
          !previous &&
          (node.left === "previous" || node.right === "previous")
        )
          fail("上一张牌尚未收窄");
        break;
      default:
        node satisfies never;
    }
  }
  conditionScope(node, false);
}
