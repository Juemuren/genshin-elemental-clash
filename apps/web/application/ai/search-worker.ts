import {
  createDuelBot,
  type DecisionRequest,
  type DuelDecision,
} from "@gec/controllers";
import { fighterAt } from "@gec/engine/types";
import type { SearchProfile } from "../settings";
import { duelRules } from "./duel-search";

export interface SearchJob {
  request: DecisionRequest;
  profile: SearchProfile;
  deadline: number;
}
let bot: ReturnType<typeof createDuelBot> | undefined;
let deadline = 0;
let decision: DuelDecision | undefined;
self.onmessage = async ({ data }: MessageEvent<SearchJob>) => {
  try {
    const { request, profile } = data;
    deadline = data.deadline;
    const { fighters } = request.state;
    bot ??= createDuelBot(
      duelRules([
        fighterAt(fighters, 0).fighter.character,
        fighterAt(fighters, 1).fighter.character,
      ]),
      {
        ...profile,
        expired: () => performance.timeOrigin + performance.now() >= deadline,
      },
      (d) => {
        decision = d;
      },
    );
    const action = await bot(request);
    self.postMessage({ action, decision });
  } catch (error) {
    console.warn("MCTS 搜索失败", error);
    self.postMessage({ failed: true });
  }
};
