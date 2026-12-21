import type { 模式定义, 模式开局 } from "@gec/dsl/types/modes";
import type { CharacterRule } from "@gec/engine/rules";
import { characters } from "./characters";

type SeatSetup = 模式开局["座位"][number];

export function pairedSeats(
  definition: 模式定义,
  seats: readonly SeatSetup[],
  revealOrder?: readonly number[],
) {
  const rule = definition.特殊玩法?.双将;
  const selection = definition.开始.选角[0];
  if (!rule || !selection || !("同势力" in selection) || !selection.同势力)
    throw new Error("双将模式需要同势力选角");
  if (
    revealOrder &&
    (revealOrder.length !== seats.length ||
      new Set(revealOrder).size !== seats.length ||
      revealOrder.some(
        (seat) => !Number.isInteger(seat) || seat < 0 || seat >= seats.length,
      ))
  )
    throw new Error("亮将顺序必须包含每个座位");

  const roster: Record<string, CharacterRule> = { ...characters };
  const pairs = seats.map(({ character, deputy }, seat) => {
    const main = characters[character];
    const second = deputy ? characters[deputy] : undefined;
    const faction = main?.template?.子势力;
    if (
      character === deputy ||
      !faction ||
      main.template?.势力 !== "原神" ||
      second?.template?.势力 !== "原神" ||
      second.template.子势力 !== faction
    )
      throw new Error("主副将必须是同势力的不同原神角色");
    const id = `双将-${seat}`;
    const hp = main.hp + second.hp;
    const ap = main.ap + second.ap;
    roster[id] = {
      ...main,
      hp: Math.floor(hp / 2),
      ap: Math.floor(ap / 2),
      skills: [...new Set([...main.skills, ...second.skills])],
    };
    return {
      id,
      faction,
      main: { element: main.element, skills: main.skills },
      second: { element: second.element, skills: second.skills },
      bonus: {
        [rule.亮出双将后半点积分.体力]: hp % 2,
        [rule.亮出双将后半点积分.行动]: ap % 2,
      },
    };
  });

  const division = definition.阵营.划分;
  if (!("同势力为同阵营" in division)) throw new Error("双将模式需要势力规则");
  const limit = Math.floor(seats.length * division.超过总人数比例成为野心家);
  return { roster, pairs, limit, revealOrder };
}
