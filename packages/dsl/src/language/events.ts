import type { Step } from "./ast";

import type { 已弃单牌, 角色 } from "./references";

export function 进行判定(target: 角色) {
  function compare(
    yes: Step,
    no: Step,
    ref?: { field: "花色" | "颜色"; card: 已弃单牌 },
  ): Step {
    return (s) => ({
      kind: "judge",
      target: target.build(s),
      test: ref ? { field: ref.field, card: ref.card.build(s) } : "黑色",
      yes: yes(s),
      no: no(s),
    });
  }
  return {
    按颜色: ({ 黑色, 红色 }: { 黑色: Step; 红色: Step }) => compare(黑色, 红色),
    比较: (
      card: 已弃单牌,
      field: "花色" | "颜色",
      { 相同, 不同 }: { 相同: Step; 不同: Step },
    ) => compare(相同, 不同, { field, card }),
  };
}
export function 若为自己(actor: 角色, yes: Step, no: Step): Step {
  return (s) => ({
    kind: "ifSelf",
    actor: actor.build(s),
    yes: yes(s),
    no: no(s),
  });
}
