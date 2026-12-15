import * as z from "zod";

export const statusSchema = z.object({
  名称: z.string().min(3).endsWith("状态"),
  描述: z.string().min(1),
});

export type StatusTemplate = z.infer<typeof statusSchema>;
