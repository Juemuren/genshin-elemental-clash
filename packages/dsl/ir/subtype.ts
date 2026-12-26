import * as z from "zod";
export const subtype = z.union([
  z.enum(["攻击牌", "防御牌", "恢复牌"]),
  z.enum(["即时锦囊牌", "延时锦囊牌"]),
  z.literal("武器牌"),
  z.enum(["防具牌", "翅膀牌", "宝物牌"]),
]);
