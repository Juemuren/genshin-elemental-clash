import * as z from "zod";
import { 元素 } from "../domain";
import type { Context, EffectContext, Target } from "../dsl";

export const callback = <T extends (...args: never[]) => unknown>() =>
  z.custom<T>((value) => typeof value === "function");
export const named = { 名称: z.string().min(1) };
export const skills = { 技能: z.array(z.string().min(1)) };
export const element = z.enum(元素);
export const action = {
  描述: z.string(),
  触发: callback<(context: Context) => boolean>(),
  效果: callback<(context: EffectContext) => void | Promise<void>>(),
};
export const target = { 目标: callback<(context: Context) => Target>() };
