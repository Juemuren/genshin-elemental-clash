import type { TFunction } from "i18next";
import type { Distribution, Offer, Seat } from "../../../../engine/types";
import { copy } from "../../../i18n";
import { zoneLabel } from "../zoneLabel";

export function describeDistribution(
  t: TFunction,
  seat: Seat,
  { source, lanes }: Distribution,
) {
  const origin =
    source === "top"
      ? copy(t, "distributionSourceTop")
      : source === "shown"
        ? copy(t, "distributionShown")
        : source.zones
            .map((zone) => zoneLabel(t, seat, zone, source.owner, source.name))
            .join(" / ");
  return {
    source: copy(t, "distributionSource", { source: origin }),
    labels: lanes
      .map(({ zone, owner, name, order, faceDown }) => {
        if (order)
          return copy(
            t,
            order === "bottom"
              ? "distributionBottom"
              : source === "top"
                ? "distributionTop"
                : "distributionToTop",
          );
        if (owner === "other") return copy(t, "distributionOther");
        if (zone === "手牌区" && owner === seat)
          return copy(t, "distributionHand");
        const label = zoneLabel(t, seat, zone, owner, name);
        return faceDown
          ? copy(t, "distributionHidden", { zone: label })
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
  return groups.every(
    (group, i) =>
      group.length <= plan.spec.lanes[i].count &&
      (!plan.blocks || group.every((id) => plan.blocks?.[i].includes(id))),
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
    (plan) => plan.blocks?.[lane].includes(id) && accepts(plan, next),
  );
  const blocks = possible[0]?.blocks;
  if (!blocks) return groups;
  if (possible.length === 1)
    return blocks.map((block, i) => (next[i].length ? next[i] : block));
  next[lane] = blocks[lane];
  return next;
}
