import * as z from "zod";

export const reactionSchema = z.object({
  名称: z.string().min(3).endsWith("反应"),
  描述: z.string().min(1),
});

export type ReactionTemplate = z.infer<typeof reactionSchema>;
