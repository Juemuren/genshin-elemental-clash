import { characterInfo } from "@gec/content/characters";
import { deputiesFor } from "@gec/content/mode-setup";
import { ArrowLeftRight, ChevronLeft, X } from "lucide-react";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ElementIcon } from "../../../game/elements/ElementIcon";
import { entity } from "../../../game/messages";
import { elementAppearance } from "../../../game/presentation/element-appearance";
import { SkillList } from "../../../game/skills/SkillList";
import type { ExactProps } from "../../../shared/exactProps";
import { text } from "../../../shared/i18n/translator";
import { useControls } from "../../../shared/input/controls";
import { useCommands } from "../../../shared/input/scene";
import { Button, ButtonIcon } from "../../../shared/ui/Button";
import { HelpTip } from "../../../shared/ui/HelpTip";
import { usePaginatedLayout } from "./hooks";
import * as S from "./styles";

type Slot = "character" | "deputy";
type Choice = { character: string; deputy?: string };
const slots = {
  character: "mode.nationWar.general.main.name",
  deputy: "mode.nationWar.general.deputy.name",
} as const;
const dragType = "application/x-elemental-clash-general";

function directionOffset(key: string, columns: number) {
  switch (key) {
    case "left":
      return -1;
    case "right":
      return 1;
    case "up":
      return -columns;
    case "down":
      return columns;
    default:
      return 0;
  }
}
export function GeneralHelp<P>(_props: ExactProps<unknown, P>) {
  const { t } = useTranslation();
  return (
    <HelpTip
      label={text(t, "mode.nationWar.general.help.title")}
      text={text(t, "mode.nationWar.general.assign.hint")}
    />
  );
}

export function CharacterPicker<P>({
  candidates,
  initial,
  paired = false,
  busy = false,
  confirm,
}: ExactProps<
  {
    candidates: readonly string[];
    initial?: string;
    paired?: boolean;
    busy?: boolean;
    confirm: (choice: Choice) => void;
  },
  P
>) {
  const { t } = useTranslation();
  const [selection, select] = useState(initial);
  const selected =
    selection && candidates.includes(selection) ? selection : undefined;
  const [assigned, assign] = useState<Partial<Choice>>({});
  const main = paired ? assigned.character : selected;
  const deputy = assigned.deputy;
  const anchor = assigned.character ?? deputy;
  const available = anchor
    ? [anchor, ...deputiesFor(anchor, candidates)]
    : candidates;
  function place(slot: Slot, name: string) {
    if (!available.includes(name)) return;
    const other = slot === "character" ? "deputy" : "character";
    const partner = assigned[other];
    assign({
      ...assigned,
      [slot]: name,
      [other]: partner === name ? assigned[slot] : partner,
    });
    select(name);
  }

  const root = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [hovered, move] = useState<string>();
  const cursor = hovered && available.includes(hovered) ? hovered : undefined;
  const current = cursor ?? selected ?? available[0];
  const { back, navigating } = useControls();
  const preview = current;
  const paginated = usePaginatedLayout(root);
  const [view, setView] = useState<"list" | "detail">("list");
  const backButton = useRef<HTMLButtonElement>(null);
  const cardNodes = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocus = useRef<string | undefined>(undefined);
  const listScroll = useRef(0);
  function inspect(name: string, choose = true) {
    move(name);
    if (choose) select(name);
    if (paginated) {
      listScroll.current = grid.current?.scrollTop ?? 0;
      setView("detail");
    }
  }
  function returnToList() {
    restoreFocus.current = preview ?? selected;
    setView("list");
  }
  useLayoutEffect(() => {
    if (!paginated) return;
    if (view === "detail") {
      backButton.current?.focus();
      return;
    }
    const target = restoreFocus.current;
    restoreFocus.current = undefined;
    if (!target) return;
    if (grid.current) grid.current.scrollTop = listScroll.current;
    const card = cardNodes.current.get(target);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  }, [paginated, view]);
  function finish() {
    if (
      !busy &&
      main &&
      candidates.includes(main) &&
      (!paired || (deputy && candidates.includes(deputy)))
    )
      confirm({ character: main, deputy });
  }
  useCommands(true, {
    scene: "picker",
    hints: [
      [["prev", "next"], text(t, "app.input.region.action")],
      !busy &&
        view === "list" && [
          ["left", "right", "up", "down"],
          text(t, "app.input.move.action"),
        ],
      !busy &&
        view === "list" && [["pick"], text(t, "app.input.select.action")],
      paginated &&
        view === "list" && [["details"], text(t, "app.input.details.action")],
      view === "detail" && [["up", "down"], text(t, "app.input.scroll.action")],
      [["back"], text(t, "shared.back.action")],
    ],
    run: (key) => {
      if (busy) {
        if (key === "back") back();
        return;
      }
      if (key === "accept") {
        if (!main || (paired && !deputy)) {
          move(current);
          return;
        }
        return finish();
      }
      if (key === "back") {
        if (paginated && view === "detail") {
          returnToList();
          return;
        }
        if (deputy) assign({ character: main });
        else if (main) {
          assign({});
          select(undefined);
        } else if (root.current?.closest("dialog"))
          root.current.closest("dialog")?.close();
        else back();
        return;
      }
      if (paginated && view === "detail") {
        if (key === "details") returnToList();
        else if (key === "up" || key === "down")
          root.current
            ?.querySelector("[data-scroll]")
            ?.scrollBy(0, key === "up" ? -80 : 80);
        return;
      }
      if (!current || !candidates.includes(current)) {
        move(available[0]);
        return;
      }
      if (key === "details") {
        inspect(current, false);
        return;
      }
      if (key === "pick") {
        if (paired) place(main ? "deputy" : "character", current);
        else select(current);
        return;
      }
      const columns = grid.current
        ? getComputedStyle(grid.current).gridTemplateColumns.split(" ").length
        : 1;
      const delta = directionOffset(key, columns);
      if (delta) {
        let index =
          (candidates.indexOf(current) + delta + candidates.length * columns) %
          candidates.length;
        while (grid.current?.children[index]?.matches(":disabled")) {
          index =
            (index + Math.sign(delta) + candidates.length) % candidates.length;
        }
        move(candidates[index]);
        grid.current?.children[index]?.scrollIntoView({ block: "nearest" });
      }
    },
    root,
  });
  const confirmButton = (
    <Button
      type="button"
      variant="primary"
      disabled={busy || !main || (paired && !deputy)}
      data-picker-confirm=""
      onClick={finish}
    >
      {text(t, "setup.character.confirm.action")}
      <span data-key-slot="" />
    </Button>
  );
  return (
    <S.Picker ref={root}>
      <S.Layout data-paginated={paginated}>
        {(!paginated || view === "list") && (
          <S.Choices>
            <S.Cards
              ref={grid}
              data-picker-grid=""
              aria-label={text(t, "setup.character.choose.title")}
            >
              {candidates.map((name) => (
                <S.Card
                  key={name}
                  ref={(node) => {
                    if (node) cardNodes.current.set(name, node);
                    else cardNodes.current.delete(name);
                  }}
                  type="button"
                  style={elementAppearance(characterInfo(name).element).style}
                  data-cursor={navigating && current === name}
                  aria-pressed={selected === name}
                  data-assigned={
                    (main === name && paired) || deputy === name || undefined
                  }
                  disabled={!available.includes(name)}
                  draggable={paired && available.includes(name)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData(dragType, name);
                    event.dataTransfer.effectAllowed = "move";
                    move(undefined);
                    select(name);
                  }}
                  onClick={() => inspect(name)}
                >
                  <CharacterFace usage="card" name={name} faction={paired} />
                </S.Card>
              ))}
            </S.Cards>
            <div
              data-hint-area=""
              css={{ textAlign: "center", "&:empty": { display: "none" } }}
            />
          </S.Choices>
        )}
        {(!paginated || view === "detail") && (
          <S.Detail data-paginated={paginated}>
            {preview && (
              <S.DetailTitle>
                <CharacterFace usage="title" name={preview} faction={paired} />
              </S.DetailTitle>
            )}
            {preview && (
              <S.Skills data-region="description" tabIndex={0} data-scroll="">
                <SkillList character={preview} />
              </S.Skills>
            )}
            {paginated && (
              <div data-hint-area="" css={{ "&:empty": { display: "none" } }} />
            )}
          </S.Detail>
        )}
        <S.Actions data-region="assignment">
          {paginated && view === "detail" ? (
            <Button
              ref={backButton}
              type="button"
              aria-label={text(t, "setup.character.back.action")}
              onClick={returnToList}
            >
              <ButtonIcon icon={ChevronLeft} />
              {text(t, "shared.back.action")}
            </Button>
          ) : (
            paired && (
              <S.Slots>
                {(Object.keys(slots) as Slot[]).map((slot) => {
                  const name = assigned[slot];
                  const label = text(t, slots[slot]);
                  return (
                    <Fragment key={slot}>
                      {slot === "deputy" && (
                        <S.Swap
                          type="button"
                          aria-label={text(
                            t,
                            "mode.nationWar.general.swap.action",
                          )}
                          disabled={!main || !deputy}
                          onClick={() =>
                            assign({ character: deputy, deputy: main })
                          }
                        >
                          <ButtonIcon icon={ArrowLeftRight} size="control" />
                        </S.Swap>
                      )}
                      <S.Slot data-filled={Boolean(name)}>
                        <S.DropTarget
                          type="button"
                          aria-label={label}
                          draggable={Boolean(name)}
                          onDragStart={(event) => {
                            if (!name) return;
                            event.dataTransfer.setData(dragType, name);
                            event.dataTransfer.effectAllowed = "move";
                            move(undefined);
                            select(name);
                          }}
                          onDragOver={(event) => {
                            if (!event.dataTransfer.types.includes(dragType))
                              return;
                            event.preventDefault();
                            event.dataTransfer.dropEffect = "move";
                          }}
                          onDrop={(event) => {
                            event.preventDefault();
                            place(slot, event.dataTransfer.getData(dragType));
                          }}
                          onClick={() => {
                            if (name) inspect(name);
                            else if (selected) place(slot, selected);
                          }}
                        >
                          <strong>{label}</strong>
                          {name && (
                            <span>{entity(t, "characters", name, "name")}</span>
                          )}
                        </S.DropTarget>
                        {name && (
                          <S.Remove
                            type="button"
                            aria-label={text(
                              t,
                              "mode.nationWar.general.remove.accessibleName",
                              {
                                slot: label,
                              },
                            )}
                            onClick={() => {
                              assign({ ...assigned, [slot]: undefined });
                            }}
                          >
                            <ButtonIcon icon={X} size="control" />
                          </S.Remove>
                        )}
                      </S.Slot>
                    </Fragment>
                  );
                })}
              </S.Slots>
            )
          )}
          <span
            data-hint-keys="prev back"
            css={{ display: "flex", "&:empty": { display: "none" } }}
          />
          {confirmButton}
        </S.Actions>
      </S.Layout>
    </S.Picker>
  );
}

function CharacterFace({
  name,
  faction,
  usage,
}: {
  name: string;
  faction: boolean;
  usage: "card" | "title";
}) {
  const { t } = useTranslation();
  const character = characterInfo(name);
  return (
    <>
      <ElementIcon usage={usage} element={character.element} />
      <strong>{entity(t, "characters", name, "name")}</strong>
      {faction && <span>{character.template.子势力}</span>}
      <span>
        {text(t, "character.limits.label", {
          hp: character.hp,
          ap: character.ap,
        })}
      </span>
    </>
  );
}
