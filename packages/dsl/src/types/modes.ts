type 选角 =
  | { 固定角色: string }
  | {
      牌池: "所有角色" | "非机关角色" | "机关" | "原神" | "神明或愚人";
      候选数?: number;
      选取数: number;
      适用?: string;
      共享候选?: true;
      同势力?: true;
    };

type 击杀奖惩 = {
  击杀者?: string;
  阵亡者?: string;
  阵营关系?: "同阵营" | "敌对阵营";
  结果: { 摸牌: number | "阵亡前的阵营人数" } | "弃置手牌和装备";
};

type 自由选角 = Extract<选角, { 牌池: string }> & { 选取数: 1 };

type 开局配置 =
  | {
      阵营: { 划分: { 按关卡: true } };
      开始: { 方式: "关卡"; 初始手牌: "关卡"; 选角: readonly [] };
    }
  | {
      阵营: { 划分: 常规划分 };
      开始: { 初始手牌: number | readonly number[] } & (
        | { 方式?: "房间"; 选角: readonly 选角[] }
        | {
            方式: "自由选角";
            初始手牌: readonly [number, number];
            选角: readonly [自由选角, 自由选角];
            默认对手: string;
          }
      );
    };

export type 模式定义 = 开局配置 & {
  交互?: { 允许管理牌堆?: boolean; 显示座次?: boolean; 隐藏响应?: boolean };
  名称: string;
  目标: { 默认: string; 按阵营?: Readonly<Record<string, string>> };
  阵营: {
    座位身份?: readonly string[];
    人数: readonly [number, number];
    控制分配?: Readonly<Record<number, readonly (readonly number[])[]>>;
  };
  开始: 开始配置;
  进行?: {
    轮替?: { 起始轮: number; 交替阵营: readonly [string, string] };
    阵亡补牌?: { 阵营: string; 按阵亡次序: readonly number[] };
    击杀奖惩?: readonly 击杀奖惩[];
    阵亡公开身份?: true;
    首次亮将摸牌?: number;
    准备阶段亮将?: readonly ("主将" | "副将" | "双将" | "不亮将")[];
    无阵营击杀?: "无奖惩";
  };
  结束: {
    投降起始轮: number;
    敌对阵营全部阵亡即胜利: true;
    无法摸牌时: "平局";
    可议和?: true;
    关键角色落败?: { 角色: string; 单挑对手: string; 其余情况胜方: string };
  };
  特殊玩法?: {
    双将: {
      初始暗置: true;
      体力与行动上限: "平均后向下取整";
      技能: "合并主将与副将";
      未亮将时?: "无势力且无性别";
      性别取自?: "已亮出的主将优先";
      技能发动时?: "亮出该武将";
      锁定技?: { 暗置时: "可跳过"; 亮出后: "必须发动" };
      亮置后可再次暗置?: false;
      亮出双将后半点积分: {
        体力: "生命积分";
        行动: "行动积分";
      };
    };
  };
};

type 常规划分 =
  | { 座次: readonly string[] }
  | {
      身份表: Readonly<Record<number, Readonly<Record<string, number>>>>;
      同阵营: readonly (readonly string[])[];
    }
  | { 同势力为同阵营: true; 超过总人数比例成为野心家: number };

type 开始配置 = {
  一号位: string;
  势力数?: number;
  禁用势力的候选?: "弃置并重摸";
  预先选定?: readonly ("座位" | "阵营" | "本局势力")[];
  身份分配?: "随机";
  初始公开身份?: readonly string[];
  体力上限加成?: { 角色: string; 增加: number; 最少人数?: number };
};
export function 定义模式<const T extends 模式定义>(定义: T): T {
  return 定义;
}

export interface 已分配座位 {
  character: string;
  local: boolean;
  role?: string;
  deputy?: string;
}

export interface 初始局面 {
  座位: readonly { 体力?: number; 手牌?: readonly string[] }[];
  牌堆顶?: readonly string[];
}

export interface 模式开局 {
  训练手牌数?: readonly [number, number];
  关卡?: string;
  初始局面?: 初始局面;
  座位: readonly 已分配座位[];
  玩家人数?: number;
  亮将顺序?: readonly number[];
}
