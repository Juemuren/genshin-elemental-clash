import type { Offer } from "@gec/engine/types";
import type { DecisionInput } from "./intent";
import type { Interaction } from "./model";

type Identity = string | DecisionInput;
export type EndRequest =
  | { kind: "idle" }
  | { kind: "end"; identity: Identity; key: string };
export function endPlay(
  actions: readonly Offer[],
  draft: Interaction["kind"],
  identity: Identity,
  request: EndRequest,
) {
  const finish = actions.find((o) => o.label.kind === "endPlay");
  const free = !!finish && draft !== "playCard" && draft !== "skill";
  const ending =
    free &&
    request.kind === "end" &&
    request.identity === identity &&
    request.key === finish?.key;
  return { finish, free, ending };
}
