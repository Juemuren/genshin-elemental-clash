import type { SkillDefinition } from "../../engine/skills";

export default function 僵尸(): SkillDefinition {
  return {
    id: "zombie",
    description:
      "濒死时将牌顶一张牌置为「尸」并回复至 1 HP。若两张「尸」点数相同，立即阵亡。",
    onDying(game, seat) {
      const [corpse] = game.take(1);
      if (!corpse) return true;
      const corpses = game.pile(seat, "corpses");
      const duplicate = corpses.some((card) => card.rank === corpse.rank);
      game.placeInPile(seat, "corpses", corpse);
      game.log({ kind: "corpsePlaced", skill: "zombie", face: corpse });
      if (duplicate) game.die(seat);
      else game.heal(seat, 1 - game.fighter(seat).hp);
      return true;
    },
  };
}
