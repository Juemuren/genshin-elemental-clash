import type { SkillDefinition } from "../../engine/skills";

export default function 僵尸(): SkillDefinition {
  return {
    id: "zombie",
    description:
      "锁定技，当你进入【濒死状态】后，立即将牌堆顶的 1 张牌正面朝上置于你的角色牌上，称为【尸】，然后你的 HP 回复至 1 点；若你有 2 个点数相同的【尸】，则你立即阵亡。",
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
