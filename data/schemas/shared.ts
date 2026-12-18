import * as z from "zod";
import { 元素 } from "../domain";
export const named = { 名称: z.string().min(1) };
export const skills = { 技能: z.array(z.string().min(1)) };
export const element = z.enum(元素);
