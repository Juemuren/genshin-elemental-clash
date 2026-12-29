import {
  createSearchBot,
  type DecisionRequest,
  type SearchDecision,
} from "@gec/controllers";

import type { SearchProfile } from "../settings";
import { searchRules } from "./search-rules";

export interface SearchJob {
  request: DecisionRequest;
  profile: SearchProfile;
  deadline: number;
}
let bot: ReturnType<typeof createSearchBot> | undefined;
let deadline = 0;
let decision: SearchDecision | undefined;
self.onmessage = async ({ data }: MessageEvent<SearchJob>) => {
  try {
    const { request, profile } = data;
    deadline = data.deadline;
    bot ??= createSearchBot(
      searchRules,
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
