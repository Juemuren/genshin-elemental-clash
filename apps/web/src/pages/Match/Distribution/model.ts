import type { Distribution, Offer, Seat } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { copy } from "../../../game/messages";
import { zoneLabel } from "../zoneLabel";

export function describeDistribution(
  t: TFunction,
  seat: Seat,
  { source, lanes }: Distribution,
) {
  let origin: string;
  if (source === "top") {
    origin = copy(t, "match.zone.deckTop");
  } else if (source === "shown") {
    origin = copy(t, "match.zone.revealedCards");
  } else {
    origin = source.zones
      .map((zone) => zoneLabel(t, seat, zone, source.owner, source.name))
      .join(" / ");
  }
  return {
    source: copy(t, "match.distribution.source", { source: origin }),
    labels: lanes
      .map(({ zone, owner, name, order, faceDown }) => {
        if (order)
          return copy(t, "match.distribution.toDeck", {
            position: copy(
              t,
              order === "bottom"
                ? "match.zone.deckBottom"
                : "match.zone.deckTop",
            ),
          });
        if (owner === "other") return copy(t, "match.distribution.other");
        if (zone === "手牌区" && owner === seat)
          return copy(t, "match.distribution.hand");
        const label = zoneLabel(t, seat, zone, owner, name);
        return faceDown
          ? copy(t, "match.zone.faceDown", { zone: label })
          : label;
      })
      .map((label, i, all) =>
        all.indexOf(label) === all.lastIndexOf(label)
          ? label
          : `${label} · ${i + 1}`,
      ),
  };
}

export function distributionPlans(offers: Offer[]) {
  return offers.flatMap((offer) => {
    const selection = offer.selection;
    const spec = selection?.distribution;
    if (!selection || !spec) return [];
    let offset = 0;
    const blocks = spec.groupBy
      ? spec.lanes.map(({ count }) => {
          const block = selection.cards.slice(offset, offset + count);
          offset += count;
          return block;
        })
      : undefined;
    return [{ offer, spec, blocks }];
  });
}

type Plan = ReturnType<typeof distributionPlans>[number];

export function accepts(plan: Plan, groups: number[][]) {
  return (
    groups.length === plan.spec.lanes.length &&
    groups.every((group, i) => {
      const lane = plan.spec.lanes[i];
      if (!lane || group.length > lane.count) return false;
      const block = plan.blocks?.[i];
      return (
        !plan.blocks || (!!block && group.every((id) => block.includes(id)))
      );
    })
  );
}

export function placeGroup(
  plans: Plan[],
  groups: number[][],
  id: number,
  lane: number,
) {
  const from = groups.findIndex((group) => group.includes(id));
  const next = groups.map((group, i) =>
    i === from || i === lane ? [] : group,
  );
  if (lane < 0) return next;
  const possible = plans.filter(
    (plan) => plan.blocks?.[lane]?.includes(id) && accepts(plan, next),
  );
  const blocks = possible[0]?.blocks;
  if (!blocks?.[lane]) return groups;
  if (possible.length === 1)
    return blocks.map((block, i) => (next[i]?.length ? next[i] : block));
  next[lane] = blocks[lane];
  return next;
}
