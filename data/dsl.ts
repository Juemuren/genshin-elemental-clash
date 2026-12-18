import type { ElementName, PhaseName, 点数, 花色 } from "./domain";
import type { CardRequirement } from "./language/cards";
import { type CardTemplate, cardSchema } from "./schemas/cards";
import { type CharacterTemplate, characterSchema } from "./schemas/characters";
import { type PointTemplate, pointSchema } from "./schemas/points";
import { type ReactionTemplate, reactionSchema } from "./schemas/reactions";
import {
  type SkillTemplate,
  skillSchema,
  type 持续技能模板,
  type 行动技能模板,
} from "./schemas/skills";
import { type StatusTemplate, statusSchema } from "./schemas/statuses";

export * from "./domain";
export type {
  CardTemplate,
  CharacterTemplate,
  PointTemplate,
  ReactionTemplate,
  SkillTemplate,
  StatusTemplate,
};

export type 规则事件 =
  | {
      种类:
        | "计算费用"
        | "计算距离"
        | "计算攻击范围"
        | "计算额外目标距离"
        | "计算额外目标数";
      卡牌?: {
        名称: string;
        子类型?: CardTemplate["子类型"];
        是攻击牌: boolean;
      };
      目标?: string;
      从?: string;
      角色?: string;
    }
  | {
      种类:
        | "检查用牌"
        | "检查装备"
        | "检查卡牌目标"
        | "检查跳过阶段"
        | "检查手牌响应";
      阶段?: PhaseName;
      响应牌?: string;
      卡牌?: {
        名称: string;
        子类型?: CardTemplate["子类型"];
        是攻击牌: boolean;
      };
    };

export type Event =
  | 规则事件
  | { 种类: "计算伤害"; 角色: string; 来源?: string; 点数: number }
  | { 种类: "计算持牌上限"; 角色: string }
  | { 种类: "确定神之眼属性"; 角色: string; 生命点数: number }
  | { 种类: "确定伤害元素"; 角色: string; 目标: string; 元素?: ElementName }
  | { 种类: "失去积分"; 角色: string; 名称: string; 数量: number }
  | { 种类: "回复生命点数后"; 角色: string; 点数: number }
  | {
      种类: "计算增加伤害" | "计算每点伤害消耗护盾";
      角色: string;
      是攻击牌: boolean;
    }
  | { 种类: "选择行动" }
  | { 种类: "请求打出手牌"; 角色: string; 来源: string }
  | {
      种类: "伤害结算前";
      角色: string;
      来源?: string;
      点数: number;
      元素?: ElementName;
    }
  | { 种类: "附着元素前"; 角色: string; 元素: ElementName }
  | { 种类: "附着元素后"; 角色: string; 元素: ElementName }
  | { 种类: "发生元素反应后"; 角色: string; 反应: string }
  | { 种类: "指定攻击牌目标后"; 来源: string; 目标: string; 卡牌: string }
  | {
      种类: "伤害结算后";
      角色: string;
      来源?: string;
      点数: number;
      卡牌?: string;
      是攻击牌: boolean;
    }
  | { 种类: "判定结果生效前"; 角色: string; 判定牌: string }
  | { 种类: "进入阶段"; 角色: string; 阶段: PhaseName }
  | { 种类: "结束阶段"; 角色: string; 阶段: PhaseName }
  | {
      种类: "使用手牌后";
      角色: string;
      卡牌: string;
      上一张牌?: string;
      响应来源?: string;
      名称?: string;
    }
  | { 种类: "装备后" | "失去装备"; 角色: string; 卡牌: string }
  | { 种类: "牌移动后"; 角色: string; 区域: Zone; 名称?: string; 牌: string[] }
  | { 种类: "进入状态"; 角色: string; 状态: string }
  | { 种类: "判定结果生效后"; 角色: string; 判定牌: string }
  | { 种类: "成为攻击牌目标后"; 角色: string; 来源?: string }
  | { 种类: "成为锦囊牌目标后"; 来源: string; 卡牌: string; 目标: string[] }
  | { 种类: "受到有来源伤害后"; 角色: string; 来源: string };

export type RuleRestriction =
  | { 角色: string; 操作: "成为目标"; 子类型: CardTemplate["子类型"] }
  | { 角色: string; 操作: "使用手牌" | "打出手牌"; 牌名: string }
  | { 角色: string; 操作: "发动普通技" | "造成伤害"; 对象?: string };
export type EndPhaseEffect =
  | { 角色: string; 摸取牌: number }
  | { 角色: string; 增加生命点数: number }
  | { 角色: string; 增加护盾点数: number };

export interface Context {
  自己: string;
  当前卡牌?: string;
  当前技能?: string;
  当前角色: string;
  当前阶段?: { 名称: PhaseName; 标识: string };
  当前回合?: number;
  当前轮?: number;
  事件: Event;
  查询牌: {
    (范围: Scope): readonly string[];
    (范围: QueryScope, 选项: { 仅计数: true }): number;
  };
  检查打出权限: (who: string) => boolean;
  存活角色: readonly string[];
  查询距离: (from: string, to: string) => number;
  检查攻击范围: (from: string, to: string) => boolean;
  查询技能发动次数: (
    who: string,
    skill: string,
    period?: { 阶段: string } | { 回合: number } | { 轮: number },
  ) => number;
  查询技能发动选牌: (
    角色: string,
    技能: string,
    回合: number,
  ) => readonly string[];
  查询出牌阶段伤害: (角色: string) => number;
  获取卡牌信息: (id: string) => CardInfo;
  获取角色信息: (id: string) => {
    名称: string;
    生命点数: number;
    存活: boolean;
    生命点数上限: number;
    行动点数: number;
    行动点数上限: number;
    护盾点数: number;
    附着元素?: ElementName;
    状态: string[];
    积分: Record<string, number>;
    神之眼属性: ElementName;
  };
}
type CardInfo = {
  名称: string;
  放置者?: string;
  子类型?: CardTemplate["子类型"];
  类型?: CardTemplate["类型"];
  花色: (typeof 花色)[number];
  点数: (typeof 点数)[number];
  颜色: "红色" | "黑色";
};

export type { CardRequirement } from "./language/cards";

export interface CardConversion {
  方式: "使用" | "打出";
  当作: string;
  数量: number;
  区域列表?: readonly ("手牌区" | "装备区")[];
  要求?: CardRequirement;
}
export type Quantity = number | { 最少: number; 最多: number };
export interface Target {
  候选: readonly string[];
  数量: Quantity;
}
export type Zone =
  | "手牌区"
  | "装备区"
  | "判定区"
  | "角色牌上方"
  | "牌堆"
  | "弃牌堆";
export interface Scope {
  持有者: string;
  区域列表: readonly Zone[];
  名称?: string;
}
export type QueryScope = Scope | { 区域列表: readonly ("牌堆" | "弃牌堆")[] };
export interface Activation {
  目标?: Target | { 候选: readonly string[]; 数量: "支付行动点" };
  牌?: {
    区域列表: readonly Zone[];
    名称?: string;
    持有者?: string;
    数量: number | { 最少: number; 最多: number };
    要求?: CardRequirement;
    去向?: "弃牌堆";
  };
  行动点数?: number | { 最少: number; 最多: number };
  备选?: readonly Omit<Activation, "备选">[];
}
export interface ActivationResult {
  牌: readonly string[];
  行动点数: number;
  目标: readonly string[];
}
export type Payment =
  | { 种类: "弃置牌"; 牌: readonly string[] }
  | { 种类: "减少行动点数"; 角色: string; 点数: number };
interface CardDestination {
  区域: Zone;
  持有者?: string;
  名称?: string;
  位置?: "顶" | "底";
  朝向?: "正面" | "背面";
}
export interface CardMove {
  来源: Scope | readonly string[];
  去向: CardDestination;
}
export function 定义手牌<const T extends CardTemplate>(value: T) {
  return cardSchema.parse(value) as CardTemplate &
    Pick<T, "名称" | "类型" | "子类型">;
}
export function 定义角色<const T extends CharacterTemplate>(value: T) {
  return characterSchema.parse(value) as CharacterTemplate &
    Pick<T, "名称" | "势力" | "子势力">;
}
export function 定义技能(value: 行动技能模板): 行动技能模板;
export function 定义技能(value: 持续技能模板): 持续技能模板;
export function 定义技能(value: SkillTemplate): SkillTemplate {
  return skillSchema.parse(value);
}

export function 定义状态<const N extends string>(
  value: StatusTemplate & { 名称: N },
) {
  return { ...statusSchema.parse(value), 名称: value.名称 };
}
export function 定义元素反应<const N extends string>(
  value: ReactionTemplate & { 名称: N },
) {
  return { ...reactionSchema.parse(value), 名称: value.名称 };
}
export function 定义积分<const N extends string>(
  value: PointTemplate & { 名称: N },
) {
  return { ...pointSchema.parse(value), 名称: value.名称 };
}
export const 花色点数对 = (
  suits: readonly (typeof 花色)[number][],
  ranks: readonly (typeof 点数)[number][],
) => suits.flatMap((花色) => ranks.map((点数) => ({ 花色, 点数 })));
export const 本阶段发动次数 = (context: Context) =>
  context.当前阶段 && context.当前技能
    ? context.查询技能发动次数(context.自己, context.当前技能, {
        阶段: context.当前阶段.标识,
      })
    : 0;
export const 本回合发动次数 = (context: Context) =>
  context.当前回合 && context.当前技能
    ? context.查询技能发动次数(context.自己, context.当前技能, {
        回合: context.当前回合,
      })
    : 0;
