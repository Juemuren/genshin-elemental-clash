import {
  attack,
  characterId,
  duelFighters,
  placeInPile,
  queueSkillTriggers,
  takeCards,
} from "@gec/engine/testing";
import { fighterAt, type GameEvent, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { card, skill } from "../../../fixtures/templates";
import {
  createEngine,
  delayed,
  responseCards,
  rules,
  sampleCard,
  takeCard,
} from "./fixture";

const counter = skill("反击");
const maple = skill("枫刃");
const plum = skill("血梅");
const detonate = skill("引爆");

test.each([plum, detonate, maple, counter])(
  "多时机响应与拼点逐步读档后维持牌数及伤害 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          cards: { ...rules.cards, ...responseCards },
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [3, 3],
            initialize(game) {
              const self = characterId(game, 0),
                other = characterId(game, 1);
              let pile = "烟";
              switch (n) {
                case "血梅":
                  pile = "梅";
                  break;
                case "枫刃":
                  pile = "枫";
                  break;
              }
              for (const card of takeCards(game, 2))
                placeInPile(game, 1, pile, { ...card, placedBy: 0 });
              if (n === "血梅" || (n === "引爆" && ok))
                queueSkillTriggers(
                  game,
                  {
                    种类: "进入阶段",
                    阶段: n === "血梅" ? "开始阶段" : "结束阶段",
                    角色: other,
                  },
                  [0],
                );
              if (n === "枫刃") {
                const card = takeCard(game);
                attack(game, { source: 1, target: 0, card, amount: 1 });
              }
              if (n === "反击" || (n === "引爆" && !ok))
                queueSkillTriggers(
                  game,
                  {
                    种类: "使用手牌后",
                    角色: n === "反击" ? self : other,
                    卡牌:
                      fighterAt(game.state.fighters, 0).hand[0]?.instanceId ??
                      "1",
                    名称: "格挡",
                    响应来源: other,
                  },
                  [0],
                );
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      let state: import("@gec/engine/types").State = start.state;
      for (let i = 0; state.decision && i < 6; i++) {
        const { seat, options } = state.decision;
        const opt =
          (ok ? undefined : options.find((o) => o.id === "pass")) ?? options[0];
        const action = {
          kind: "answer",
          option: opt.id,
          cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
        };
        const result = await engine.dispatch(state, action, seat);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            seat,
          ),
        ).toEqual(result);
        state = result.state;
      }
      expect(state.decision).toBeUndefined();
      const [self, other] = duelFighters(state);
      if (n === "血梅") {
        expect(other.hp).toBe(ok ? 4 : 2);
        expect(other.hand).toHaveLength(ok ? 1 : 5);
      } else if (n === "引爆")
        expect([self.hp, other.hp]).toEqual(ok ? [3, 4] : [4, 3]);
      else if (n === "枫刃") {
        expect(self.hp).toBe(ok ? 2 : 3);
        expect(self.hand).toHaveLength(ok ? 4 : 3);
      } else
        expect([self.hand.length, other.hand.length]).toEqual(
          ok ? [2, 2] : [3, 3],
        );
    }
  },
);

const stargaze = skill("观星");
const undead = skill("僵尸");
const strategy = skill("智谋");

test.each([stargaze, strategy, undead])(
  "牌堆分配、放弃和重复点数的结果可恢复 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const branch of n === "智谋"
      ? ["同色", "给两张", "给一张"]
      : ["接受", "拒绝"]) {
      const ok = branch !== "给一张" && branch !== "拒绝";
      const events: GameEvent[] = [];
      const engine = createEngine(
        {
          ...rules,
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            suit: branch === "同色" || i % 3 === 0 ? "heart" : "club",
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [0, 0],
            initialize(game) {
              game.state.deck.sort((a, b) => a.id - b.id);
              if (branch === "给两张") fighterAt(game.state.fighters, 0).hp--;
              if (n === "僵尸") {
                fighterAt(game.state.fighters, 0).hp = 0;
                if (!ok) placeInPile(game, 0, "尸", takeCard(game));
                queueSkillTriggers(
                  game,
                  {
                    种类: "进入状态",
                    角色: characterId(game, 0),
                    状态: "濒死状态",
                  },
                  [0],
                );
              }
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      let state: import("@gec/engine/types").State = start.state;
      async function submit(action: unknown, seat = 0) {
        const result = await engine.dispatch(state, action, seat);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            seat,
          ),
        ).toEqual(result);
        events.push(...result.events);
        state = result.state;
      }

      if (n === "智谋")
        await submit({ kind: "skill", skill: n, count: 2, cards: [] });
      for (let i = 0; state.decision && i < 6; i++) {
        let index = 0;
        if (n === "观星" && !ok && i === 1) index = -1;
        else if (n === "智谋" && !ok && i === 0) index = 1;
        const opt = state.decision.options.at(index);
        if (!opt) throw new Error("缺少候选");
        await submit(
          {
            kind: "answer",
            option: opt.id,
            cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
          },
          state.decision.seat,
        );
      }
      expect(state.decision).toBeUndefined();
      if (n === "智谋") {
        const split = ok ? [1, 2] : [2, 1];
        expect(state.fighters.map((f) => f.hand.length)).toEqual(
          branch === "同色" ? [3, 0] : split,
        );
        const header = events.find((e) => e.message.kind === "skillActivated");
        expect(header).toBeDefined();
        const results = events
          .filter((e) => e.activationId === header?.id)
          .map((e) => e.message);
        expect(results.map((e) => e.kind)).toEqual([
          "showCards",
          "skillCardsGained",
          ...(branch === "同色" ? [] : ["skillCardsGained"]),
          ...(branch === "给两张" ? ["healed"] : []),
        ]);
        expect(
          results.flatMap((e) =>
            e.kind === "skillCardsGained"
              ? [[e.opponent.seat, e.count, e.materials]]
              : [],
          ),
        ).toEqual(
          state.fighters.flatMap((f, i) =>
            f.hand.length ? [[i, f.hand.length, f.hand]] : [],
          ),
        );
        expect(state.phase).toBe("play");
      } else if (n === "观星")
        expect(requireAt(state.deck, 0, "测试牌堆").id).toBe(ok ? 3 : 1);
      else expect(fighterAt(state.fighters, 0).dead).toBe(!ok);
    }
  },
);

const dice = skill("络命");
const vortex = skill("旋流");
const whale = skill("游鲸");

test.each([whale, vortex, dice])(
  "多人打出、弃牌及逐次选项可恢复 $名称",
  async (skill) => {
    const n = skill.名称;
    const dodge = card("闪避");
    for (const branch of n === "游鲸"
      ? ["响应", "弃牌", "放弃"]
      : ["响应", "放弃"]) {
      const ok = branch === "响应";
      const engine = createEngine(
        {
          ...rules,
          cards: { ...rules.cards, [dodge.名称]: { template: dodge } },
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
            c: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            kind: n === "游鲸" && ok ? dodge.名称 : delayed.名称,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [4, 5, 5],
            initialize(game) {
              if (n === "络命") {
                for (const c of takeCards(game, 2))
                  placeInPile(game, 0, "骰", c);
                if (ok) fighterAt(game.state.fighters, 1).aura = "hydro";
              }
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b", "c"], 12);
      let state: import("@gec/engine/types").State = start.state;
      const responders: number[] = [];
      async function submit(action: unknown, seat = 0) {
        const result = await engine.dispatch(state, action, seat);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            seat,
          ),
        ).toEqual(result);
        if (result.events.some((e) => e.message.kind === "playedResponse"))
          responders.push(seat);
        state = result.state;
      }

      if (n !== "络命") {
        await submit({ kind: "draw", count: 0 });
        const offer = engine
          .legalActions(state, 0)
          .find((o) => o.action.kind === "skill" && o.action.skill === n);
        if (!offer?.selection) throw new Error("缺少技能费用");
        await submit({
          ...offer.action,
          cards: offer.selection.cards.slice(0, offer.selection.count),
        });
      }
      for (let i = 0; state.decision && i < 12; i++) {
        const opt =
          (branch !== "放弃"
            ? undefined
            : state.decision.options.find((o) => o.id === "pass")) ??
          state.decision.options[0];
        await submit(
          {
            kind: "answer",
            option: opt.id,
            cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
          },
          state.decision.seat,
        );
      }
      expect(state.decision).toBeUndefined();
      const [self, b, c] = state.fighters;
      if (!self || !b || !c) throw new Error("需要三个座位");
      if (n === "旋流") {
        expect([self.hand.length, b.hp, c.hand.length, c.hp]).toEqual(
          ok ? [0, 2, 3, 4] : [3, 2, 5, 2],
        );
      } else if (n === "游鲸") {
        expect(responders).toEqual(ok ? [0, 2] : []);
        expect([self.hp, b.hp, c.hp, c.hand.length]).toEqual(
          branch !== "放弃" ? [4, 4, 4, 4] : [3, 4, 3, 5],
        );
      } else expect(b.hp).toBe(ok ? 2 : 4);
    }
  },
);

test("御前决斗恢复时校验询问位置和角色槽位，成功交换双方，放弃只结算一次", async () => {
  const duel = card("御前决斗");
  const normal = card("普通攻击");
  const engine = createEngine({
    ...rules,
    cards: {
      [duel.名称]: { template: duel },
      [normal.名称]: { template: normal },
    },
    deck: Array.from({ length: 10 }, (_, i) => ({
      ...sampleCard,
      id: i + 1,
      instanceId: String(i + 1),
      kind: normal.名称,
    })),
    mode: {
      ...rules.mode,
      initialHand: [1, 2],
      initialize(game) {
        fighterAt(game.state.fighters, 0).hand.push({
          ...takeCard(game),
          kind: duel.名称,
        });
      },
    },
  });
  const start = await engine.start(["a", "a"], 12);
  const ready = await engine.dispatch(start.state, { kind: "draw", count: 0 });
  const id = requireAt(fighterAt(ready.state.fighters, 0).hand, 0, "决斗牌").id;
  const waiting = await engine.dispatch(ready.state, {
    kind: "play",
    card: id,
    target: 1,
  });
  const snapshot = JSON.stringify(waiting.state);
  const decision = waiting.state.decision;
  if (decision?.handler.kind !== "alternate") throw new Error("缺少决斗询问");
  const pass = { kind: "answer", option: "pass", cards: [] };
  for (const change of [
    { version: "旧版" },
    { position: "无此位置" },
    {
      next: {
        ...decision.handler.next,
        locals: [{ kind: "number", name: "首名目标", value: 1 }],
      },
    },
  ]) {
    const invalid = JSON.parse(snapshot);
    Object.assign(invalid.decision.handler, change);
    await expect(engine.dispatch(invalid, pass, 1)).rejects.toThrow(/打出请求/);
  }
  const illegal = await engine.dispatch(
    JSON.parse(snapshot),
    { ...pass, option: "不存在" },
    1,
  );
  expect(illegal.ok).toBe(false);
  expect(illegal.events).toEqual([]);
  expect(JSON.stringify(illegal.state)).toBe(snapshot);
  let state = waiting.state;
  for (const seat of [1, 0, 1]) {
    const prompt = state.decision;
    expect(prompt?.seat).toBe(seat);
    const option = prompt?.options.find((o) => o.responseCard !== undefined);
    if (!option) throw new Error("缺少可打出的攻击牌");
    const action =
      seat === 1 && fighterAt(state.fighters, 1).hand.length === 1
        ? pass
        : { ...pass, option: option.id };
    const restored = JSON.parse(JSON.stringify(state));
    expect(engine.legalActions(restored, seat)).toEqual(
      engine.legalActions(state, seat),
    );
    const result = await engine.dispatch(restored, action, seat);
    expect(result).toEqual(await engine.dispatch(state, action, seat));
    expect(result.ok).toBe(true);
    state = result.state;
  }
  expect(state.decision).toBeUndefined();
  expect(state.fighters.map((f) => [f.hp, f.hand.length])).toEqual([
    [4, 0],
    [2, 1],
  ]);
});
