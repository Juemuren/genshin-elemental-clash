import * as z from "zod";

export const pointSchema = z.object({
  名称: z.string().min(3).endsWith("积分"),
  描述: z.string().min(1),
});

export type PointTemplate = z.infer<typeof pointSchema>;
