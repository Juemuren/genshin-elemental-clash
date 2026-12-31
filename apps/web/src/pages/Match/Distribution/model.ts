import type { Distribution, Offer, Seat } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { text } from "../../../shared/i18n/translator";
import { zoneLabel } from "../zoneLabel";

export function describeDistribution(
  t: TFunction,
  seat: Seat,
  { source, lanes }: Distribution,
) {
  let origin: string;
  if (source === "top") {
    origin = text(t, "match.zone.deckTop.label");
  } else if (source === "shown") {
    origin = text(t, "match.zone.revealedCards.label");
  } else {
    origin = source.zones
      .map((zone) => zoneLabel(t, seat, zone, source.owner, source.name))
      .join(" / ");
  }
  return {
    source: text(t, "match.distribution.source.label", { source: origin }),
    labels: lanes
      .map(({ zone, owner, name, order, faceDown }) => {
        if (order)
          return text(t, "match.distribution.toDeck.action", {
            position: text(
              t,
              order === "bottom"
                ? "match.zone.deckBottom.label"
                : "match.zone.deckTop.label",
            ),
          });
        if (owner === "other")
          return text(t, "match.distribution.other.action");
        if (zone === "手牌区" && owner === seat)
          return text(t, "match.distribution.hand.action");
        const label = zoneLabel(t, seat, zone, owner, name);
        return faceDown
          ? text(t, "match.zone.faceDown.label", { zone: label })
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
