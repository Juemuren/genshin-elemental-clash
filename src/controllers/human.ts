import { isLegal } from "../engine/core";
import { type Action, actionSchema } from "../engine/types";
import type { Controller } from "./types";

export const human: Controller<(input: unknown) => Action | undefined> =
  ({ offers }) =>
  (input) => {
    const parsed = actionSchema.safeParse(input);
    return parsed.success && isLegal(offers, parsed.data)
      ? parsed.data
      : undefined;
  };
