import { Resolution } from "@gec/engine/core";
import {
  attackRange,
  characterId,
  modifiedDamageElement,
  placeInPile,
  queueSkillTriggers,
  registerSkills,
  takeCards,
} from "@gec/engine/testing";
import { fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { card, equipment, skill } from "../../../fixtures/templates";
import type { Fixture } from "./fixture";
import {
  createEngine,
  fixtureRules,
  responseCards,
  rules,
  sampleCard,
  takeCard,
} from "./fixture";

const sword = equipment("黑剑");
const bull = skill("斗岳");
const king = skill("鬼王");
const boom = skill("轰轰");
const firework = skill("烟花");

test("玉衡的双目标攻击只支付一次并依次结算两个目标", async () => {
  const extra = skill("玉衡");
  const attack = card("普通攻击");
  const engine = createEngine(
    {
      ...rules,
      cards: { [attack.名称]: { template: attack } },
      characters: {
        a: { ...rules.characters.a, skills: [extra.名称] },
        b: rules.characters.a,
        c: rules.characters.a,
      },
      deck: [{ ...sampleCard, kind: attack.名称 }],
      mode: { ...rules.mode, initialHand: [1, 0, 0] },
    },
    [extra],
  );
  const start = await engine.start(["a", "b", "c"], 12);
  const ready = await engine.dispatch(start.state, { kind: "draw", count: 0 });
  const offer = engine
    .legalActions(ready.state)
    .find(
      ({ action }) => action.kind === "play" && action.targets?.length === 2,
    );
  if (!offer) throw new Error("缺少双目标攻击候选");
  const result = await engine.dispatch(ready.state, offer.action);
  expect(result.ok).toBe(true);
  expect(result.state.fighters.map((f) => f.hp)).toEqual([4, 3, 3]);
  expect(fighterAt(result.state.fighters, 0).ap).toBe(
    fighterAt(ready.state.fighters, 0).ap - 1,
  );
  expect(
    result.events
      .filter((e) => e.message.kind === "damaged")
      .map((e) => e.seats),
  ).toEqual([
    [1, 0],
    [2, 0],
  ]);
});

test.each([boom, bull, firework])(
  "移牌响应按来源、同花色和技能历史结算 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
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
            initialHand: [0, 0],
            initialize(game) {
              const seat = n === "轰轰" ? 1 : 0;
              if (n === "斗岳")
                game.state.activations = [
                  { skill: "鬼王", seat: 0, turn: 1, phase: "play", round: 1 },
                ];
              const pile = n === "轰轰" ? "蹦" : "牛";
              const 牌 = takeCards(game, 3).map((card, i) => {
                const suit = (
                  ["diamond", "heart", ok ? "heart" : "club"] as const
                )[i];
                if (!suit) throw new Error("缺少测试花色");
                return {
                  ...card,
                  placedBy: ok ? 0 : 1,
                  suit,
                };
              });
              if (n === "烟花")
                fighterAt(game.state.fighters, 0).hand.push(
                  ...牌,
                  ...takeCards(game, 1),
                );
              else for (const c of 牌) placeInPile(game, seat, pile, c);
              queueSkillTriggers(
                game,
                {
                  种类: "牌移动后",
                  角色: characterId(game, n === "烟花" && !ok ? 1 : seat),
                  区域: n === "烟花" ? "手牌区" : "角色牌上方",
                  名称: n === "烟花" ? undefined : pile,
                  牌: 牌.map((c) => c.instanceId ?? String(c.id)),
                },
                [0],
              );
            },
          },
        },
        n === "斗岳" ? [skill, king] : [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      if (n === "烟花") {
        const offer = start.state.decision?.options[0];
        expect(!!offer).toBe(ok);
        if (!offer) continue;
        const picked = await engine.dispatch(
          start.state,
          { kind: "answer", option: offer.id, cards: [] },
          0,
        );
        if (!picked.ok || !picked.state.decision) throw new Error("缺少选牌");
        const opt = picked.state.decision.options[0];
        expect(opt.selection?.cards).toHaveLength(3);
        const action = {
          kind: "answer",
          option: opt.id,
          cards: opt.selection?.cards.slice(1, 2),
        };
        const result = await engine.dispatch(picked.state, action, 0);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(picked.state)),
            action,
            0,
          ),
        ).toEqual(result);
        expect(
          requireAt(fighterAt(result.state.fighters, 0).piles.烟 ?? [], 0, "烟")
            .id,
        ).toBe(opt.selection?.cards[1]);
      } else {
        const f = fighterAt(start.state.fighters, n === "轰轰" ? 1 : 0);
        const success =
          n === "轰轰" ? { hp: 1, cards: 0 } : { hp: 3, cards: 1 };
        expect(f.hp).toBe(ok ? success.hp : 4);
        expect(f.piles[n === "轰轰" ? "蹦" : "牛"] ?? []).toHaveLength(
          ok ? success.cards : 3,
        );
        if (ok && n === "斗岳") expect(f.apLimit).toBe(2);
      }
    }
  },
);

const bomb = skill("蹦蹦");
const oni = skill("鬼王");
const grudge = skill("记仇");

test.each([oni, grudge, bomb])(
  "混合技能分别结算效果和修正 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const config: Fixture = {
        ...rules,
        cards: {
          ...rules.cards,
          [sword.名称]: { template: { ...sword, 技能: [] } },
        },
        characters: {
          a: { ...rules.characters.a, skills: [n] },
          b: rules.characters.a,
        },
        deck: Array.from({ length: 18 }, (_, i) => ({
          ...sampleCard,
          kind: sword.名称,
          id: i + 1,
          instanceId: String(i + 1),
        })),
        mode: {
          ...rules.mode,
          initialHand: [3, 3],
          initialize(game) {
            if (n === "记仇")
              queueSkillTriggers(
                game,
                {
                  种类: "伤害结算后",
                  角色: characterId(game, 0),
                  来源: characterId(game, 1),
                  是攻击牌: false,
                  点数: ok ? 2 : 1,
                },
                [0],
              );
            if (n === "鬼王" && ok)
              for (const c of takeCards(game, 2)) placeInPile(game, 0, "牛", c);
            if (n === "蹦蹦")
              placeInPile(game, 1, "蹦", {
                ...takeCard(game),
                placedBy: ok ? 0 : 1,
              });
          },
        },
      };
      const engine = createEngine(config, [skill]);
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
        state = result.state;
      }
      if (n !== "记仇") {
        await submit({ kind: "draw", count: 0 });
        const offer = engine
          .legalActions(state, 0)
          .find((o) => o.action.kind === "skill" && o.action.skill === n);
        if (!offer?.selection) throw new Error("缺少费用候选");
        await submit({
          ...offer.action,
          cards: offer.selection.cards.slice(0, 1),
        });
      }
      for (let i = 0; state.decision && i < 6; i++) {
        const opt =
          state.decision.options.find((o) => o.selection?.count === 2) ??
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

      const game = new Resolution(
        state,
        registerSkills(fixtureRules(config).rules, [skill]),
      );
      if (n === "鬼王") {
        expect(state.freeCards?.[0]).toBe(ok ? 2 : 0);
        expect(state.extraRanges?.[0]).toBe(ok ? 2 : 0);
        expect(modifiedDamageElement(game, 0, 1)).toBe("geo");
      } else if (n === "蹦蹦") expect(attackRange(game, 1)).toBe(ok ? 3 : 2);
      else
        expect(fighterAt(state.fighters, 0).piles.仇).toHaveLength(ok ? 2 : 1);
    }
  },
);

const smoked = card("北地烟熏鸡");
const windMask = skill("靖妖");
const evilEye = skill("邪眼");
const karma = skill("业障");

test.each([windMask, evilEye, karma])(
  "限定技响应只在发动后生效 $名称",
  async (skill) => {
    const n = skill.名称;
    const basic = card("普通攻击");
    const { pointTemplates } = await import("@gec/data/templates/points");
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          points: { 磨损积分: pointTemplates.磨损积分 },
          cards: {
            ...responseCards,
            ...rules.cards,
            [basic.名称]: { template: basic },
            [smoked.名称]: { template: smoked },
          },
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            kind: basic.名称,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [3, 3],
            initialize(game) {
              if (n === "业障") {
                if (ok)
                  game.state.activations = [
                    {
                      skill: "靖妖",
                      turn: 1,
                      seat: 0,
                      phase: "play",
                      round: 1,
                    },
                  ];
                queueSkillTriggers(
                  game,
                  {
                    种类: "失去积分",
                    名称: "磨损积分",
                    角色: characterId(game, 0),
                    数量: 2,
                  },
                  [0],
                );
              }
            },
          },
        },
        n === "业障" ? [skill, windMask] : [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      let state: import("@gec/engine/types").State = start.state;
      async function submit(action: unknown) {
        const result = await engine.dispatch(state, action, 0);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(JSON.parse(JSON.stringify(state)), action, 0),
        ).toEqual(result);
        state = result.state;
      }
      if (n === "业障") {
        expect(fighterAt(state.fighters, 0).hpLimit ?? 4).toBe(ok ? 2 : 4);
        continue;
      }
      if (n === "靖妖") await submit({ kind: "draw", count: 0 });
      if (state.decision?.activationSkill !== n)
        throw new Error("缺少限定技候选");
      await submit({
        kind: "answer",
        option: ok ? state.decision.options[0].id : "pass",
        cards: [],
      });
      if (n === "靖妖") {
        const act = engine
          .legalActions(state, 0)
          .find((o) => o.action.kind === "play");
        if (!act) throw new Error("缺少攻击候选");
        await submit(act.action);
        expect(fighterAt(state.fighters, 0).points?.磨损积分).toBe(ok ? 1 : 0);
        expect(fighterAt(state.fighters, 1).aura).toBe(
          ok ? "ameno" : undefined,
        );
      } else {
        expect(fighterAt(state.fighters, 0).points?.磨损积分).toBe(ok ? 3 : 0);
        expect((state.restrictions ?? []).map((r) => r.操作)).toEqual(
          ok ? ["使用手牌", "打出手牌"] : [],
        );
      }
    }
  },
);
