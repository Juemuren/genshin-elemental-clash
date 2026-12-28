import {
  createContext,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";
import type { HintItem } from "../components/KeyHint";
import type { Command, TextField } from "./controls";
import { itemActions } from "./item";
import {
  adjacent,
  locate,
  orderedRegions,
  type Position,
  switchRegion,
} from "./regions";

// 舞台提示和键盘路由共用同一个菜单判定。
export const openMenuSelector =
  ":is([role=listbox],[role=tree],[role=group]):popover-open";

const openTipSelector = "[role=tooltip]:popover-open";

type Scene = "room" | "match" | "picker" | "distribution" | "playback";
type Handler = (key: Command) => void;
type SceneInput = {
  scene: Scene;
  root?: RefObject<HTMLElement | null>;
  run: Handler;
  hints?: HintItem[];
  boundary?: (key: "prev" | "next") => boolean;
};
export function sceneRegistry() {
  return new Map<Scene, () => SceneInput>();
}
type Registry = ReturnType<typeof sceneRegistry>;
export const Scenes = createContext<Registry | null>(null);
export function useCommands(active: boolean, input: SceneInput) {
  const scenes = useContext(Scenes);
  const latest = useRef(input);
  useLayoutEffect(() => {
    latest.current = input;
  });
  const { scene } = input;
  useLayoutEffect(() => {
    if (!active || !scenes) return;
    const read = () => latest.current;
    scenes.set(scene, read);
    return () => {
      if (scenes.get(scene) === read) scenes.delete(scene);
    };
  }, [active, scene, scenes]);
}

function visible(node: HTMLElement) {
  return (
    node.checkVisibility({ visibilityProperty: true }) &&
    !node.closest("[inert],[hidden]")
  );
}
function startButton(root: HTMLElement) {
  const button = root.querySelector<HTMLButtonElement>(
    "button[data-start]:enabled",
  );
  return button && visible(button) ? button : undefined;
}
function layer() {
  const layers = [
    ...document.querySelectorAll<HTMLElement>(
      "dialog[open],[role=dialog],[role=alertdialog]",
    ),
  ].filter(visible);
  return (
    document.querySelector<HTMLElement>(openMenuSelector) ??
    document.activeElement?.closest<HTMLElement>("dialog:modal") ??
    layers.findLast((node) => node.matches(":modal")) ??
    layers.at(-1)
  );
}
function currentScene(scenes: Registry, modal?: HTMLElement) {
  for (const name of [
    "playback",
    "distribution",
    "picker",
    "match",
    "room",
  ] as const) {
    const input = scenes.get(name)?.();
    if (!input) continue;
    const root = input.root?.current;
    if (root && !visible(root)) continue;
    if (!modal || (root && modal.contains(root))) return input;
  }
}
function field(node: Element | null): node is TextField {
  return (
    (node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement) &&
    !node.readOnly &&
    !node.matches("[type=checkbox],[type=radio],[type=range],[type=file]")
  );
}
type Region = { name: string; items: HTMLElement[] };
function regions(root: HTMLElement, scene?: Scene) {
  const groups = new Map<string, HTMLElement[]>();
  for (const node of root.querySelectorAll<HTMLElement>(
    "button, input, textarea, a[href], summary, [tabindex='0'], [data-inspect], [data-scroll], [title]",
  )) {
    if (node.matches(":disabled:not([title])") || !visible(node)) continue;
    const parent = node.closest<HTMLElement>("[data-region]");
    const name =
      parent && root.contains(parent) ? parent.dataset.region : undefined;
    if (
      node.matches(
        "[title]:not(button,input,textarea,a,summary,[data-inspect])",
      ) &&
      !node.title
    )
      continue;
    const review =
      scene === "match" &&
      node.matches("[data-review] [data-inspect][aria-disabled=true]");
    if (scene && scene !== "room" && !name && !review) continue;
    if (scene === "picker" && node.closest("[data-picker-grid]")) continue;
    const id = name ?? (review ? "review" : "content");
    const list = groups.get(id) ?? [];
    list.push(node);
    groups.set(id, list);
  }
  const result: Region[] = [];
  for (const [name, items] of groups) result.push({ name, items });
  return orderedRegions(scene ?? root.dataset.scene ?? "dialog", result);
}
function send(node: Element, key: string) {
  node.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
}
function show(node: HTMLElement) {
  if (!node.matches("button,input,textarea,a,summary,[tabindex]"))
    node.tabIndex = -1;
  node.dataset.navFocus = "";
  node.focus({ preventScroll: true });
  node.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function identify(node: HTMLElement) {
  return node.dataset.navId ?? node;
}
type Memory = {
  positions: Map<string, Position<string | HTMLElement>>;
  area?: string;
  index?: number;
  exit?: "next" | "prev";
  scene?: Scene;
  page?: string;
};
export function createRouter(
  scenes: Registry,
  notice: (target?: HTMLElement) => void,
  edit: (node: TextField) => void,
) {
  let onChange: (() => void) | undefined;
  const refresh = () => onChange?.();
  const memory = new WeakMap<HTMLElement, Memory>();
  let editing: TextField | undefined;
  let inspecting: HTMLElement | undefined;
  let last: HTMLElement | undefined;
  let described: HTMLElement | undefined;
  function showTitle(target?: HTMLElement) {
    described = target;
    notice(target);
  }
  const pointer = () => {
    showTitle();
    const state = memory.get(
      layer() ?? document.querySelector("main") ?? document.body,
    );
    if (state) state.exit = undefined;
    last?.removeAttribute("data-nav-focus");
    last = undefined;
    editing = undefined;
    inspecting = undefined;
  };
  // 普通浮层不会像 showModal 那样归还焦点。保留每层的触发项，关闭后只恢复当前层。
  let previousLayer = layer();
  const restore = new MutationObserver((mutations) => {
    if (
      mutations.every(
        (change) =>
          change.target instanceof Element &&
          change.target.closest("[data-command-hints]"),
      )
    )
      return;
    refresh();
    if (!last && !described) return;
    if (described && !described.isConnected) showTitle();
    const modal = layer();
    if (previousLayer === modal && last?.isConnected !== false) return;
    const closed =
      previousLayer && (!previousLayer.isConnected || !visible(previousLayer));
    previousLayer = modal;
    if (!last || (!closed && last.isConnected)) return;
    const root = modal ?? document.querySelector("main");
    if (!root) return;
    const state = memory.get(root);
    if (!state?.area || state.page !== root.dataset.scene) {
      last = undefined;
      return;
    }
    const groups = regions(root, state.scene);
    const group =
      groups.find((item) => item.name === state.area) ??
      groups[state.index ?? 0] ??
      groups[0];
    if (!group) return;
    const pos = locate(
      group.items.map(identify),
      state.positions.get(group.name),
    );
    const target = group.items[pos.index];
    if (
      !target ||
      (document.activeElement !== document.body &&
        document.activeElement !== target)
    )
      return;
    last = target;
    show(target);
  });
  restore.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      "open",
      "data-cursor",
      "aria-pressed",
      "disabled",
      "hidden",
      "data-scene",
    ],
  });
  function beginEditing(event: Event) {
    if (
      event.isTrusted &&
      event.target instanceof Element &&
      field(event.target)
    )
      editing = event.target;
    refresh();
  }
  document.addEventListener("input", beginEditing, true);
  document.addEventListener("pointerdown", pointer, true);
  function run(key: Command, pad: boolean) {
    const modal = layer();
    const root = modal ?? document.querySelector("main");
    if (!root) return false;
    if (described) {
      showTitle();
      if (key === "back" || key === "details") return true;
    }
    const focus =
      last?.matches(":disabled") && root.contains(last)
        ? last
        : document.activeElement;
    const swap = key === "prev" || key === "next";
    const up = key === "up" || key === "down";
    const direction = up || key === "left" || key === "right";
    const step = key === "up" || key === "left" || key === "prev" ? -1 : 1;
    if (
      field(focus) &&
      root.contains(focus) &&
      !pad &&
      (focus !== last || editing === focus)
    ) {
      if (key !== "back" && !swap) return false;
      editing = undefined;
      last = focus;
      if (!swap) {
        show(focus);
        return true;
      }
    }
    if (modal?.matches("[role=group]:popover-open")) {
      if (key === "back" || swap) {
        modal.hidePopover();
        document
          .querySelector<HTMLElement>(
            `[popovertarget="${CSS.escape(modal.id)}"]`,
          )
          ?.focus();
        return true;
      }
    } else if (modal?.matches(":popover-open")) {
      const target = focus && modal.contains(focus) ? focus : modal;
      if (key === "back" || swap) send(target, "Escape");
      else if (direction)
        send(target, `Arrow${key.charAt(0).toUpperCase()}${key.slice(1)}`);
      else if (key === "pick" || key === "accept") send(target, "Enter");
      return true;
    }
    if (key === "back") {
      const tip = root.querySelector<HTMLElement>(openTipSelector);
      if (tip) {
        tip.hidePopover();
        return true;
      }
    }
    if (inspecting && root.contains(inspecting)) {
      const old = inspecting;
      inspecting = undefined;
      itemActions.get(old)?.close();
      if (key === "details" || key === "back") return true;
    }
    if (key === "accept" && modal) {
      const submit = modal.querySelector<HTMLElement>("[data-confirm]");
      if (submit) {
        submit.click();
        return true;
      }
    }
    const input = currentScene(scenes, modal);
    if (key === "accept" && !modal && !input) {
      const start = startButton(root);
      if (start) {
        start.click();
        return true;
      }
    }
    const prior = memory.get(root);
    const state: Memory =
      prior && prior.scene === input?.scene && prior.page === root.dataset.scene
        ? prior
        : {
            positions: new Map(),
            page: root.dataset.scene,
            scene: input?.scene,
          };
    memory.set(root, state);
    const custom = input && input.scene !== "room";
    if (input?.scene === "room" && key === "back") {
      input.run(key);
      return true;
    }
    if (custom && !state.exit && (!swap || input.boundary?.(key) === false)) {
      input.run(key);
      if (direction || swap)
        requestAnimationFrame(() => {
          if (layer() !== modal) return;
          root
            .querySelector<HTMLElement>("[data-cursor=true]")
            ?.scrollIntoView({ block: "nearest", inline: "nearest" });
        });
      return true;
    }
    const groups = regions(root, input?.scene);
    const focused = groups.find((group) =>
      group.items.some((node) => node === focus),
    );
    const current =
      focused ?? groups.find((group) => group.name === state.area);
    let group = current ?? groups[0];
    function enter(node: HTMLElement, area: Region) {
      last?.removeAttribute("data-nav-focus");
      last = node;
      state.area = area.name;
      state.index = groups.indexOf(area);
      state.positions.set(area.name, {
        id: identify(node),
        index: area.items.indexOf(node),
      });
      show(node);
    }
    if (swap || (custom && key === "back")) {
      const destination = switchRegion(
        groups,
        current,
        key,
        !!custom,
        state.exit,
      );
      if (destination.kind === "scene") {
        state.exit = undefined;
        state.area = undefined;
        last?.removeAttribute("data-nav-focus");
        last?.blur();
        last = undefined;
        if (destination.advance) input?.run(key);
        return true;
      }
      group = destination.group;
      state.exit = destination.exit;
      const pos = locate(
        group.items.map(identify),
        state.positions.get(group.name),
      );
      const node = group.items[pos.index];
      if (node) enter(node, group);
      return true;
    }
    if (key === "back") {
      if (modal instanceof HTMLDialogElement && modal.matches(":modal"))
        modal.requestClose();
      else if (modal) {
        const cancel = modal.querySelector<HTMLElement>("[data-cancel]");
        if (cancel) cancel.click();
        else send(modal, "Escape");
      } else
        (
          root.querySelector<HTMLElement>("[data-return]") ??
          root.querySelector<HTMLElement>("[data-home-link]")
        )?.click();
      return true;
    }
    if (!group) return !!modal;
    const pos = locate(
      group.items.map(identify),
      state.positions.get(group.name),
    );
    const node =
      focused && focus instanceof HTMLElement ? focus : group.items[pos.index];
    if (!node) return true;
    if (pos.stale && !direction) {
      enter(node, group);
      return true;
    }
    if (direction) {
      if (
        focused &&
        up &&
        node.matches("[data-scroll],[role=log],textarea[readonly]")
      ) {
        node.scrollBy(0, step * 80);
        return true;
      }
      const grid = node.closest<HTMLElement>("[data-grid]");
      const columns =
        up && grid
          ? getComputedStyle(grid).gridTemplateColumns.split(" ").length
          : 1;
      const next = adjacent(
        group.items,
        focused ? node : undefined,
        step * columns,
      );
      if (next) enter(next, group);
    } else if (
      key === "pick" ||
      key === "accept" ||
      key === "details" ||
      key === "sort"
    ) {
      enter(node, group);
      if (
        node.matches(":disabled") ||
        (key === "details" && node.title && !itemActions.has(node))
      ) {
        showTitle(node);
      } else if (field(node)) {
        if (pad) edit(node);
        else {
          editing = node;
          node.select();
        }
      } else if (key === "details" || node.ariaDisabled === "true") {
        if (node.hasAttribute("data-inspect")) {
          inspecting = node;
          itemActions.get(node)?.details();
        } else if (node.hasAttribute("aria-describedby")) node.click();
      } else if (key === "accept" && itemActions.get(node)?.accept) {
        itemActions.get(node)?.accept?.();
      } else if (key === "sort") {
        itemActions.get(node)?.accept?.();
      } else node.click();
    }
    return true;
  }
  function context() {
    const modal = layer();
    const root = modal ?? document.querySelector("main");
    if (!root) return;
    const input = currentScene(scenes, modal);
    const state = memory.get(root);
    const custom =
      input?.hints && !(state?.scene === input.scene && state.exit);
    const areas = modal && !custom ? regions(root, input?.scene) : undefined;
    let node =
      last?.matches(":disabled") && root.contains(last)
        ? last
        : document.activeElement;
    if (custom) node = root.querySelector("[data-cursor=true]");
    else if (!node || !root.contains(node) || node === root)
      node = (areas ?? regions(root, input?.scene))[0]?.items[0] ?? null;
    return {
      modal,
      node,
      root,
      scene: input?.scene,
      // 未分区的关闭按钮不单独算作一个操作区域。
      regionCount: areas?.filter((area) => area.name !== "content").length,
      hints: custom ? input?.hints : undefined,
      start: !modal && !input ? startButton(root) : undefined,
      pickerConfirm:
        custom &&
        input?.scene === "picker" &&
        root.querySelector<HTMLElement>("[data-picker-confirm]:enabled"),
      menu: root.querySelector<HTMLElement>("[data-menu-hints]"),
      editing:
        document.activeElement === node &&
        field(node) &&
        (editing === node || node !== last),
      text: field(node),
      inserting: node instanceof HTMLElement && !!itemActions.get(node)?.accept,
      inspecting: !!(
        described ||
        inspecting ||
        root.querySelector(openTipSelector)
      ),
      back: !!modal || !!input || root.dataset.scene !== "home",
    };
  }
  return {
    context,
    subscribe(listener: () => void) {
      onChange = listener;
      document.addEventListener("focusin", refresh, true);
      document.addEventListener("toggle", refresh, true);
      window.addEventListener("resize", refresh);
      return () => {
        onChange = undefined;
        document.removeEventListener("focusin", refresh, true);
        document.removeEventListener("toggle", refresh, true);
        window.removeEventListener("resize", refresh);
      };
    },
    run(key: Command, pad: boolean) {
      const handled = run(key, pad);
      if (handled) refresh();
      return handled;
    },
    dispose() {
      restore.disconnect();
      document.removeEventListener("input", beginEditing, true);
      document.removeEventListener("pointerdown", pointer, true);
    },
  };
}
