import {
  characterId,
  placeInPile,
  queueDamage,
  queueSkillTriggers,
  takeCards,
} from "@gec/engine/testing";
import { fighterAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { card, equipment, skill } from "../../../fixtures/templates";
import { createEngine, rules, sampleCard, takeCard } from "./fixture";

const sword = equipment("黑剑");
const armor = equipment("雨帘剑");
const shield = skill("盾术");
const swapGear = skill("公英");
const spear = skill("枪术");

test.each([shield, spear, swapGear])(
  "多目标与备选费用按候选支付并结算 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const low of [false, true]) {
      const card = n === "盾术" ? armor : sword;
      const engine = createEngine(
        {
          ...rules,
          cards: { [card.名称]: { template: { ...card, 技能: [] } } },
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
            c: rules.characters.a,
          },
          deck: Array.from({ length: 20 }, (_, i) => ({
            ...sampleCard,
            kind: card.名称,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: { ...rules.mode, initialHand: [2, 2, 2] },
        },
        [skill],
      );
      const start = await engine.start(["a", "b", "c"], 12);
      const play = await engine.dispatch(
        start.state,
        { kind: "draw", count: 0 },
        0,
      );
      if (!play.ok) throw new Error("无法进入出牌阶段");
      const state = play.state;
      fighterAt(state.fighters, 0).hp = 3;
      if (n === "公英")
        fighterAt(state.fighters, 0).piles.装备区 = fighterAt(
          state.fighters,
          0,
        ).hand.splice(0, low ? 0 : 1);
      const offers = engine
        .legalActions(state, 0)
        .filter((o) => o.action.kind === "skill" && o.action.skill === n);
      const offer = low ? offers.at(-1) : offers[0];
      if (!offer) throw new Error("缺少候选");
      const action = {
        ...offer.action,
        cards: offer.selection?.cards.slice(0, offer.selection.count) ?? [],
      };
      const result = await engine.dispatch(state, action, 0);
      expect(result.ok).toBe(true);
      expect(
        await engine.dispatch(JSON.parse(JSON.stringify(state)), action, 0),
      ).toEqual(result);
      const self = fighterAt(result.state.fighters, 0);
      if (n === "公英") {
        expect(self.hp).toBe(low ? 4 : 3);
        expect(self.piles.装备区 ?? []).toHaveLength(0);
      } else if (n === "枪术") {
        expect(self.ap).toBe(low ? 1 : 2);
        expect(result.state.fighters.filter((f) => f.hp < 4)).toHaveLength(
          low ? 3 : 2,
        );
      } else {
        expect(self.ap).toBe(low ? 0 : 3);
        expect(self.hand).toHaveLength(low ? 2 : 1);
      }
    }
  },
);

const thunderbird = skill("雷鸟");
const whip = skill("魔鞭");
const hunting = skill("狩猎");

test.each([hunting, whip, thunderbird])(
  "伤害响应核对来源、装备类型与放置者并可读档 $名称",
  async (skill) => {
    const n = skill.名称;
    const wing = card("雪隐之翼");
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          cards: {
            ...rules.cards,
            [sword.名称]: { template: { ...sword, 技能: [] } },
            [wing.名称]: { template: { ...wing, 技能: [] } },
          },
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
              fighterAt(game.state.fighters, 0).hp = 2;
              const self = characterId(game, 0),
                other = characterId(game, 1);
              placeInPile(game, 1, "装备区", {
                ...takeCard(game),
                kind: wing.名称,
              });
              placeInPile(game, 1, "装备区", {
                ...takeCard(game),
                kind: sword.名称,
              });
              placeInPile(game, 1, "鸟", {
                ...takeCard(game),
                placedBy: ok ? 0 : 1,
              });
              queueSkillTriggers(
                game,
                {
                  种类: "伤害结算后",
                  角色: other,
                  来源: ok ? self : other,
                  点数: 1,
                  是攻击牌: ok,
                },
                [0],
              );
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      expect(!!start.state.decision).toBe(ok);
      if (!ok) continue;
      let state:
        | typeof start.state
        | Awaited<ReturnType<typeof engine.dispatch>>["state"] = start.state;
      for (let i = 0; state.decision && i < 4; i++) {
        const opt = state.decision.options[0];
        if (n === "狩猎" && opt.selection)
          expect(opt.selection.cards).toHaveLength(1);
        const action = {
          kind: "answer",
          option: opt.id,
          cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
        };
        const result = await engine.dispatch(
          state,
          action,
          state.decision.seat,
        );
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            state.decision.seat,
          ),
        ).toEqual(result);
        state = result.state;
      }
      expect(state.decision).toBeUndefined();
      if (n === "雷鸟") expect(fighterAt(state.fighters, 1).hp).toBe(3);
      else expect(fighterAt(state.fighters, 1).piles.装备区).toHaveLength(1);
    }
  },
);

const jadeCost = skill("天权");
const jadeGuard = skill("天玑");

test.each([jadeCost, jadeGuard])(
  "玉的数量、阶段角色 AP 与来源距离边界 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
            c: rules.characters.a,
            d: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [1, 1, 1, 1],
            initialize(game) {
              const source = ok ? 2 : 1;
              fighterAt(game.state.fighters, source).ap = ok ? 1 : 2;
              for (const c of takeCards(game, 2))
                placeInPile(game, source, "玉", c);
              if (n === "天权")
                queueSkillTriggers(
                  game,
                  {
                    种类: "结束阶段",
                    阶段: "出牌阶段",
                    角色: characterId(game, source),
                  },
                  [0],
                );
              else queueDamage(game, { source, target: 0, amount: 2 });
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b", "c", "d"], 12);
      if (n === "天玑") {
        expect(fighterAt(start.state.fighters, 0).hp).toBe(ok ? 3 : 2);
        continue;
      }
      const offer = start.state.decision?.options[0];
      expect(!!offer).toBe(ok);
      if (!offer) continue;
      const action = { kind: "answer", option: offer.id, cards: [] };
      const result = await engine.dispatch(start.state, action, 0);
      expect(result.ok).toBe(true);
      expect(fighterAt(result.state.fighters, 2).hp).toBe(2);
      expect(fighterAt(result.state.fighters, 2).piles.玉 ?? []).toHaveLength(
        0,
      );
      expect(
        await engine.dispatch(
          JSON.parse(JSON.stringify(start.state)),
          action,
          0,
        ),
      ).toEqual(result);
    }
  },
);
