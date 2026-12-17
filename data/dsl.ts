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
import type { PointName } from "./templates/points";
import type { StatusName } from "./templates/statuses";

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

type EventKind = Event["种类"];
type NumericEventKind = Extract<EventKind, `计算${string}`>;
type PermissionEventKind = Extract<EventKind, `检查${string}`>;

export type RuleRestriction =
  | { 角色: string; 操作: "成为目标"; 子类型: CardTemplate["子类型"] }
  | { 角色: string; 操作: "使用手牌" | "打出手牌"; 牌名: string }
  | { 角色: string; 操作: "发动普通技" | "造成伤害"; 对象?: string };
export type EndPhaseEffect =
  | { 角色: string; 摸取牌: number }
  | { 角色: string; 增加生命点数: number }
  | { 角色: string; 增加护盾点数: number };

type TurnResponse = {
  本回合禁止?: readonly RuleRestriction[];
  本回合结束阶段?: readonly EndPhaseEffect[];
  免费用牌?: { 角色: string; 张数: number };
  攻击范围增加?: { 角色: string; 数量: number };
};

type EventResponse<K extends EventKind> = K extends NumericEventKind
  ? { 增减: number } | { 设为: number }
  : K extends PermissionEventKind
    ? { 禁止: true }
    : K extends "附着元素前"
      ? { 取消: true }
      : K extends "伤害结算前"
        ?
            | { 取消: true }
            | { 增减: number }
            | Promise<{ 取消: true } | { 增减: number } | undefined>
        : K extends "判定结果生效前"
          ? { 替代: string } | { 重判: true }
          : K extends "指定攻击牌目标后"
            ?
                | {
                    伤害增加?: number;
                    元素?: ElementName;
                    禁止响应?: readonly string[];
                  }
                | Promise<
                    | {
                        伤害增加?: number;
                        元素?: ElementName;
                        禁止响应?: readonly string[];
                      }
                    | undefined
                  >
            : K extends "伤害结算后" | "进入阶段" | "选择行动"
              ?
                  | TurnResponse
                  | void
                  | Promise<void>
                  | Promise<TurnResponse | undefined>
              : K extends "确定神之眼属性" | "确定伤害元素"
                ? { 元素: ElementName }
                : void | Promise<void>;

type EventHandler<K extends EventKind> = (
  context: (K extends
    | NumericEventKind
    | PermissionEventKind
    | "附着元素前"
    | "确定神之眼属性"
    | "确定伤害元素"
    ? Context
    : EffectContext) & { 事件: Event & { 种类: K } },
  发动结果: ActivationResult,
) => EventResponse<K> | undefined;

export type EventEffects = {
  [K in EventKind]?:
    | EventHandler<K>
    | {
        执行: EventHandler<K>;
        范围: "全场";
      }
    | { 执行: EventHandler<K>; 自动: true };
};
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
  目标?: Target | ((行动点数: number) => Target);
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
type Amount = (who: string, amount: number) => Promise<void>;
export type PointChange = {
  角色: string;
  属性: "HP" | "AP" | "SP" | "HP上限" | "AP上限";
} & ({ 增减: number } | { 设为: number });
type Each = (target: string) => void | Promise<void>;
export interface DamageRequest {
  来源?: string;
  目标: string;
  元素?: ElementName;
  点数: number;
}
export type DamageResult = { 濒死: boolean };
interface CardDestination {
  区域: Zone;
  持有者?: string;
  名称?: string;
  位置?: "顶" | "底";
  朝向?: "正面" | "背面";
}
interface CardMove {
  来源: Scope | readonly string[];
  去向: CardDestination;
}
export interface DistributionRequest {
  来源: QueryScope | { 牌堆顶: number } | { 已展示: readonly string[] };
  去向: readonly (CardDestination & { 数量?: Quantity })[];
  // 同组牌完整进入同一槽，每槽至多一组。
  分组?: "颜色" | "花色";
  可放弃?: boolean;
}
export interface EffectContext extends Context {
  目标: readonly string[];
  分配牌: (条件: DistributionRequest) => Promise<void>;
  选择分配: (
    条件: Omit<DistributionRequest, "去向"> & {
      去向: readonly (
        | DistributionRequest["去向"][number]
        | { 区域: "手牌区"; 待选: "其它角色"; 数量?: Quantity }
      )[];
    },
  ) => Promise<string[][] | undefined>;
  结算角色阵亡: (who: string) => void;
  支付代价: (...payments: Payment[]) => Promise<void>;
  选择目标: (条件: Target) => Promise<readonly string[] | undefined>;
  造成伤害: {
    (伤害: DamageRequest & { 记录结果: true }): Promise<DamageResult>;
    (
      伤害: Omit<DamageRequest, "目标"> & { 目标: string | readonly string[] },
    ): Promise<undefined>;
  };
  修改点数: (修改: PointChange) => Promise<void>;
  附着元素: (who: string, element: ElementName) => Promise<void>;
  褪去元素: (who: string, element: ElementName) => Promise<void>;
  进入状态: (who: string, status: StatusName) => Promise<void>;
  脱离状态: (who: string, status: string) => Promise<void>;
  修改积分: (角色: string, 名称: PointName, 增减: number) => Promise<void>;
  摸取牌: Amount;
  请求打出: (
    角色: string,
    要求: NonNullable<CardRequirement["每张"]>,
  ) => Promise<boolean>;
  选取牌: (request: {
    选择者: string;
    范围: Scope | { 牌堆顶: number } | { 已展示: readonly string[] };
    数量: number;
    可放弃?: boolean;
    要求?: CardRequirement;
  }) => Promise<string[]>;
  选择一项: (选项: readonly string[], 选择者?: string) => Promise<number>;
  弃置牌: (cards: readonly string[] | Scope) => Promise<number>;
  展示牌: (来源: string | { 牌堆顶: number }) => string[];
  移动牌: (...移动: CardMove[]) => Promise<void>;
  进行判定: (who: string) => Promise<string>;
  进行拼点: (
    initiator: string,
    opponent: string,
  ) => Promise<"赢" | "输" | "平">;
  跳过阶段: (
    who: string,
    phases: PhaseName | readonly PhaseName[],
  ) => Promise<void>;
  修改距离: (request: {
    从: string;
    到: string;
    距离: number;
    期限: "本回合";
  }) => Promise<void>;
  减少此次伤害: (amount: number) => Promise<void>;
  移除目标: (角色: string, 卡牌?: string) => Promise<void>;
}

export function 角色的牌区(持有者: string, ...区域列表: Zone[]): Scope {
  return { 持有者, 区域列表 };
}

export const 增加生命点数 = (角色: string, 点数: number): PointChange => ({
  角色,
  属性: "HP",
  增减: 点数,
});
export const 减少生命点数 = (角色: string, 点数: number): PointChange => ({
  角色,
  属性: "HP",
  增减: -点数,
});
export const 增加行动点数 = (角色: string, 点数: number): PointChange => ({
  角色,
  属性: "AP",
  增减: 点数,
});
export const 减少行动点数 = (角色: string, 点数: number): PointChange => ({
  角色,
  属性: "AP",
  增减: -点数,
});
export const 增加护盾点数 = (角色: string, 点数: number): PointChange => ({
  角色,
  属性: "SP",
  增减: 点数,
});
export const 减少护盾点数 = (角色: string, 点数: number): PointChange => ({
  角色,
  属性: "SP",
  增减: -点数,
});

export function 角色牌上方(持有者: string, 名称: string): Scope {
  return { 持有者, 区域列表: ["角色牌上方"], 名称 };
}

export function 自己放置的牌(上下文: Context, 角色: string, 名称: string) {
  return 上下文
    .查询牌(角色牌上方(角色, 名称))
    .filter((牌) => 上下文.获取卡牌信息(牌).放置者 === 上下文.自己);
}

export async function 遍历目标(角色列表: readonly string[], 回调: Each) {
  for (const 角色 of 角色列表) await 回调(角色);
}
export const 以自己为目标 = ({ 自己 }: Context): Target => ({
  候选: [自己],
  数量: 1,
});
export const 任意一名角色 = ({ 存活角色 }: Context): Target => ({
  候选: 存活角色,
  数量: 1,
});
export const 其它角色 = ({ 自己, 存活角色 }: Context): Target => ({
  候选: 存活角色.filter((角色) => 角色 !== 自己),
  数量: 1,
});
export const 距离为一的其它角色 = (上下文: Context): Target => ({
  ...其它角色(上下文),
  候选: 其它角色(上下文).候选.filter(
    (角色) => 上下文.查询距离(上下文.自己, 角色) === 1,
  ),
});
export const 攻击范围内的其它角色 = (context: Context): Target => ({
  候选: context.存活角色.filter(
    (who) => who !== context.自己 && context.检查攻击范围(context.自己, who),
  ),
  数量: 1,
});

export const 花色点数对 = (
  suits: readonly (typeof 花色)[number][],
  ranks: readonly (typeof 点数)[number][],
) => suits.flatMap((花色) => ranks.map((点数) => ({ 花色, 点数 })));
export const 可主动出牌 = (context: Context) =>
  context.事件.种类 === "选择行动" &&
  context.自己 === context.当前角色 &&
  context.当前阶段?.名称 === "出牌阶段";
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

// 保留名称和分类的字面量，供图鉴在编译时检查条目归属。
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
