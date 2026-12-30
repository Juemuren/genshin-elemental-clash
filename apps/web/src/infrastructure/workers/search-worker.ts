import {
  createSearchBot,
  type DecisionMetrics,
  type SearchDecision,
} from "@gec/ai";
import { sampleMatch } from "@gec/content/mode-simulation";
import type { DecisionRequest } from "@gec/controllers";
import type { SearchProfile } from "../../application/settings";

export interface SearchJob {
  request: DecisionRequest;
  profile: SearchProfile;
  deadline: number;
}
let bot: ReturnType<typeof createSearchBot> | undefined;
let deadline = 0;
let decision: SearchDecision | undefined;
let metrics: DecisionMetrics | undefined;
self.onmessage = async ({ data }: MessageEvent<SearchJob>) => {
  try {
    const { request, profile } = data;
    deadline = data.deadline;
    bot ??= createSearchBot(
      sampleMatch,
      {
        ...profile,
        expired: () => performance.timeOrigin + performance.now() >= deadline,
      },
      (d) => {
        decision = d;
      },
      (row) => {
        metrics = row;
      },
    );
    const action = await bot(request);
    self.postMessage({ action, decision, metrics });
  } catch (error) {
    console.warn("MCTS 搜索失败", error);
    self.postMessage({ failed: true });
  }
};
