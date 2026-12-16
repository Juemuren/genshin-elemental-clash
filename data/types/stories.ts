import type { ElementName } from "../domain";

export interface 关卡座位 {
  控制: "玩家" | "无为人机" | "基础人机";
  HP: number;
  AP: number;
  SP: number;
  手牌: readonly string[];
  装备区: readonly string[];
  判定区: readonly string[];
  角色: string;
  元素附着?: ElementName;
}
export interface 关卡定义 {
  编号: string;
  名称: string;
  种子: number;
  座位: readonly [关卡座位 & { 控制: "玩家" }, ...关卡座位[]];
  牌堆顶?: readonly string[];
  通关条件: readonly [
    { 类型: "击败敌方" },
    ...{ 类型: "触发元素反应"; 反应: string; 次数: number }[],
  ];
  轮数上限: number;
}

export function 定义关卡(关卡: 关卡定义) {
  if (
    !关卡.座位.some((s) => s.控制 !== "玩家") ||
    关卡.座位.some(
      (s) =>
        !Array.isArray(s.手牌) ||
        !Array.isArray(s.装备区) ||
        !Array.isArray(s.判定区),
    ) ||
    !/^[1-9]\d*-[1-9]\d*$/.test(关卡.编号) ||
    关卡.种子 >>> 0 !== 关卡.种子 ||
    !Number.isSafeInteger(关卡.轮数上限) ||
    关卡.轮数上限 < 1 ||
    关卡.通关条件.some(
      (c) =>
        c.类型 === "触发元素反应" &&
        (!Number.isSafeInteger(c.次数) || c.次数 < 1),
    )
  )
    throw new Error(`关卡参数无效：${关卡.编号}`);
  return 关卡;
}
