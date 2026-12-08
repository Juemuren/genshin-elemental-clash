import type { ElementName, PhaseName, 点数, 花色 } from "./domain";
import { type CardTemplate, cardSchema } from "./schemas/cards";
import { type CharacterTemplate, characterSchema } from "./schemas/characters";
import {
  type SkillTemplate,
  skillSchema,
  type 持续技能模板,
  type 行动技能模板,
} from "./schemas/skills";

export * from "./domain";
export type { CardTemplate, CharacterTemplate, SkillTemplate };

export type 规则事件 =
  | {
      种类: "计算费用" | "计算距离" | "计算攻击范围" | "计算额外目标距离";
      卡牌?: {
        名称: string;
        子类型?: CardTemplate["子类型"];
        是攻击牌: boolean;
      };
      目标?: string;
    }
  | {
      种类: "检查用牌" | "检查装备" | "检查卡牌目标";
      卡牌?: {
        名称: string;
        子类型?: CardTemplate["子类型"];
        是攻击牌: boolean;
      };
    };

export type Event =
  | 规则事件
  | { 种类: "选择行动" }
  | { 种类: "伤害结算前"; 角色: string; 点数: number; 元素?: ElementName }
  | { 种类: "附着元素前"; 角色: string; 元素: ElementName }
  | { 种类: "判定结果生效前"; 角色: string; 判定牌: string }
  | { 种类: "进入阶段"; 角色: string; 阶段: PhaseName }
  | { 种类: "使用手牌后"; 角色: string; 卡牌: string; 上一张牌?: string }
  | { 种类: "进入状态"; 角色: string; 状态: string }
  | { 种类: "判定结果生效后"; 角色: string; 判定牌: string }
  | { 种类: "成为攻击牌目标后"; 角色: string; 来源?: string }
  | { 种类: "受到有来源伤害后"; 角色: string; 来源: string };
export interface Context {
  自己: string;
  当前卡牌?: string;
  当前技能?: string;
  当前角色: string;
  当前阶段?: { 名称: PhaseName; 标识: string };
  当前回合?: number;
  当前轮?: number;
  事件: Event;
  查询牌数: (
    范围: Scope | { 区域列表: readonly ("牌堆" | "弃牌堆")[] },
  ) => number;
  查询牌: (范围: Scope) => readonly string[];
  检查打出权限: (who: string) => boolean;
  存活角色: readonly string[];
  检查存活状态: (id: string) => boolean;
  查询距离: (from: string, to: string) => number;
  检查攻击范围: (from: string, to: string) => boolean;
  查询技能发动次数: (
    who: string,
    skill: string,
    period: { 阶段: string } | { 回合: number } | { 轮: number },
  ) => number;
  获取卡牌信息: (id: string) => {
    花色: (typeof 花色)[number];
    点数: (typeof 点数)[number];
    颜色: "红色" | "黑色";
  };
  获取角色信息: (id: string) => {
    名称: string;
    生命点数: number;
    生命点数上限: number;
    行动点数: number;
    神之眼属性: ElementName;
  };
}
export interface Target {
  候选: readonly string[];
  至少: number;
  至多: number;
}
export type Zone =
  | "手牌区"
  | "装备区"
  | "判定区"
  | "角色上方"
  | "牌堆"
  | "弃牌堆";
export interface Scope {
  持有者: string;
  区域列表: readonly Zone[];
  名称?: string;
}
export interface Activation {
  牌?: {
    区域列表: readonly Zone[];
    数量: number;
    要求?: "同花色";
    花色?: (typeof 花色)[number];
    去向?: "弃牌堆";
  };
  行动点数?: number | { 最少: number; 最多: number };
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
type Each = (target: string) => void | Promise<void>;
export interface EffectContext extends Context {
  修改数值: (修正: number | { 设为: number }) => void;
  禁止操作: () => void;
  整理牌堆: (张数: number) => Promise<void>;
  抵消伤害: () => void;
  取消附着: () => void;
  修改判定结果: (card: string) => void;
  亮出牌堆顶: () => string | undefined;
  结算角色阵亡: (who: string) => void;
  交换装备: (first: string, second: string) => number;
  支付代价: (...payments: Payment[]) => Promise<void>;
  遍历目标: {
    (callback: Each): Promise<void>;
    (condition: Target, callback: Each): Promise<void>;
  };
  造成伤害: (hit: {
    来源?: string;
    目标: string;
    元素?: ElementName;
    点数: number;
  }) => Promise<void>;
  增加生命点数: Amount;
  减少生命点数: Amount;
  增加行动点数: Amount;
  减少行动点数: Amount;
  增加护盾点数: Amount;
  减少护盾点数: Amount;
  附着元素: (who: string, element: ElementName) => Promise<void>;
  褪去元素: (who: string, element: ElementName) => Promise<void>;
  进入状态: (who: string, status: string) => Promise<void>;
  脱离状态: (who: string, status: string) => Promise<void>;
  摸取牌: Amount;
  选取牌: (request: {
    选择者: string;
    范围: Scope | { 牌堆顶: number };
    数量: number;
    可放弃?: boolean;
    要求?: "同花色";
  }) => Promise<string[]>;
  弃置牌: (cards: readonly string[] | Scope) => Promise<number>;
  展示牌: (card: string) => Promise<void>;
  移动牌: (
    card: string | readonly string[],
    destination: {
      区域: Zone;
      持有者?: string;
      名称?: string;
      位置?: "顶" | "底";
    },
  ) => Promise<void>;
  进行判定: (who: string) => Promise<string>;
  进行拼点: (
    initiator: string,
    opponent: string,
  ) => Promise<"赢" | "输" | "平">;
  跳过阶段: (who: string, phase: PhaseName) => Promise<void>;
  修改距离: (request: {
    从: string;
    到: string;
    距离: number;
    期限: "本回合";
  }) => Promise<void>;
  减少此次伤害: (amount: number) => Promise<void>;
  取消自身目标: () => Promise<void>;
}
export const 自己为目标 = ({ 自己 }: Context): Target => ({
  候选: [自己],
  至少: 1,
  至多: 1,
});
export const 无目标 = (): Target => ({ 候选: [], 至少: 0, 至多: 0 });
export const 攻击范围内的其它角色 = (context: Context): Target => ({
  候选: context.存活角色.filter(
    (who) => who !== context.自己 && context.检查攻击范围(context.自己, who),
  ),
  至少: 1,
  至多: 1,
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

export const 定义手牌 = (value: CardTemplate) => cardSchema.parse(value);
export const 定义角色 = (value: CharacterTemplate) =>
  characterSchema.parse(value);
export function 定义技能(value: 行动技能模板): 行动技能模板;
export function 定义技能(value: 持续技能模板): 持续技能模板;
export function 定义技能(value: SkillTemplate): SkillTemplate {
  return skillSchema.parse(value);
}
