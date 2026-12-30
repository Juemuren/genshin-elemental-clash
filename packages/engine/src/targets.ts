import type { Context, Target } from "@gec/dsl";
import type { CardTiming, TargetSelection } from "@gec/dsl/language/targets";

export function canAct(timing: CardTiming, c: Context) {
  const event = c.事件;
  if (timing === "自己的出牌阶段")
    return (
      event.种类 === "选择行动" &&
      c.当前角色 === c.自己 &&
      c.当前阶段?.名称 === "出牌阶段"
    );
  if (timing === "成为锦囊牌目标后") return event.种类 === timing;
  if ("进入状态" in timing)
    return (
      event.种类 === "进入状态" &&
      event.状态 === timing.进入状态 &&
      (timing.角色 === "任意角色" || event.角色 === c.自己)
    );
  return (
    "角色" in event &&
    event.角色 === c.自己 &&
    timing.自己.some((kind) => kind === event.种类)
  );
}

function pool(range: TargetSelection["范围"], c: Context): readonly string[] {
  switch (range) {
    case "自己":
      return [c.自己];
    case "存活角色":
      return c.存活角色;
    case "其它角色":
      return c.存活角色.filter((id) => id !== c.自己);
    case "伤害来源":
      return c.事件.种类 === "受到有来源伤害后" ? [c.事件.来源] : [];
    case "锦囊目标":
      return c.事件.种类 === "成为锦囊牌目标后" ? c.事件.目标 : [];
    default:
      return range satisfies never;
  }
}
export function selectTargets(spec: TargetSelection, c: Context): Target {
  const hand = (who: string) =>
    c.查询牌({ 持有者: who, 区域列表: ["手牌区"] }, { 仅计数: true });
  const 候选 =
    spec.自己手牌至少 && hand(c.自己) < spec.自己手牌至少
      ? []
      : pool(spec.范围, c).filter((id) => {
          switch (spec.距离) {
            case "攻击范围内":
              if (!c.检查攻击范围(c.自己, id)) return false;
              break;
            case "自己或距离为一":
              if (id !== c.自己 && c.查询距离(c.自己, id) !== 1) return false;
              break;
            case 1:
              if (c.查询距离(c.自己, id) !== 1) return false;
              break;
            case undefined:
              break;
            default:
              spec.距离 satisfies never;
          }
          return !spec.目标手牌至少 || hand(id) >= spec.目标手牌至少;
        });
  const targetCount = () => {
    switch (spec.数量) {
      case "全部":
        return 候选.length;
      case "至少一名":
        return { 最少: 1, 最多: 候选.length };
      case 1:
        return spec.数量;
      default:
        return spec.数量 satisfies never;
    }
  };
  return {
    候选,
    数量: targetCount(),
  };
}
