import type { SkillRule } from "../../engine/rules";
import { dilucSkills, finishDawn } from "./diluc";
import { jeanSkills } from "./jean";
import { cloudJudgment, keqingSkills } from "./keqing";
import {
  finishMirror,
  finishOracle,
  finishStargaze,
  monaSkills,
  revealStargaze,
} from "./mona";
import { finishIce, iceJudgment, qiqiSkills } from "./qiqi";

export const skillCatalog = {
  ...dilucSkills,
  ...jeanSkills,
  ...keqingSkills,
  ...monaSkills,
  ...qiqiSkills,
  courtesy: {},
  jade: {},
  restrain: {
    forbidCards: true,
  },
  disarm: {},
} satisfies Record<string, SkillRule>;

const effects = [
  finishDawn,
  finishMirror,
  finishOracle,
  finishStargaze,
  revealStargaze,
  cloudJudgment,
  finishIce,
  iceJudgment,
];
export const skillEffects = Object.fromEntries(
  effects.map((effect) => [effect.id, effect]),
);
