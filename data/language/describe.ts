import type { Program } from "./ast";

// 只生成能完整覆盖语义的句子，未知条件不能静默略过。
export function 标准描述(program: Program): string | undefined {
  const { 类型, 时机, 限制, 发动, 效果 } = program;
  if (
    类型 !== "普通技" ||
    时机 !== "出牌阶段" ||
    program.条件 ||
    program.响应 ||
    program.修正 ||
    效果.kind !== "move" ||
    效果.target.kind !== "variable"
  )
    return;
  const [price, target, card] = 发动;
  if (
    发动.length !== 3 ||
    price.input.kind !== "pay" ||
    target.input.kind !== "character" ||
    card.input.kind !== "card" ||
    target.name !== 效果.target.name ||
    card.name !== 效果.card.name ||
    target.input.自己手牌至少 !== undefined ||
    target.input.目标手牌至少 !== undefined
  )
    return;
  const timing = 限制
    ? "每阶段" in 限制
      ? `${时机}限 ${限制.每阶段} 次`
      : `${时机}每回合限 ${限制.每回合} 次`
    : 时机;
  const cost =
    price.input.cost === "全部" ? "全部 AP" : `${price.input.cost} 点 AP`;
  const who = {
    others: "其它角色",
    living: "存活角色",
    attackRange: "攻击范围内的其它角色",
  }[target.input.pool];
  const { zones, suit } = card.input;
  const zone = zones.includes("手牌区")
    ? zones.includes("装备区")
      ? "牌"
      : "手牌"
    : "装备区的牌";
  return `${timing}，你可以消耗 ${cost} 将 1 张${suit ?? ""}${zone}${效果.face}朝上置于 1 名${who}的角色牌上，称为【${效果.pile}】。`;
}
