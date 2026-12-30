import type { Input } from "../inputs";
import type { Numeric } from "../numeric";

export type SlotKind = Input["kind"] | "number";
export function expressionChecks(
  symbols: ReadonlyMap<string, SlotKind>,
  skill: boolean,
  otherPhase: boolean,
  fail: (message: string) => void,
) {
  function requireSymbol(
    id: string,
    type: "character" | "card" | "cards" | "number",
  ) {
    const binding = symbols.get(id);
    if (
      type === "number"
        ? binding !== "pay" && binding !== "spend" && binding !== "number"
        : binding !== type
    )
      fail(`绑定 ${id} 不属于 ${type}`);
  }
  function numeric(n: Numeric): void {
    switch (n.kind) {
      case "phaseAP":
        if (!otherPhase) fail("缺少阶段角色");
        return;
      case "lostHp":
      case "zoneCount":
        if (!skill) fail("该查询需要技能程序");
        if (n.kind === "zoneCount" && n.owner === "阶段角色" && !otherPhase)
          fail("当前时机没有阶段角色");
        return;
      case "length":
        requireSymbol(n.cards.name, "cards");
        return;
      case "living":
      case "literal":
      case "hp":
      case "ap":
      case "playDamage":
      case "available":
        return;
      case "variable":
        requireSymbol(n.name, "number");
        return;
      case "floorDivide":
      case "subtract":
      case "minimum":
      case "add":
      case "multiply":
        if (
          n.kind === "floorDivide" &&
          (n.right.kind !== "literal" || !n.right.value)
        )
          fail("整除的除数必须为正整数常量");
        numeric(n.left);
        numeric(n.right);
        return;
      default:
        n satisfies never;
    }
  }
  return { requireSymbol, numeric };
}
