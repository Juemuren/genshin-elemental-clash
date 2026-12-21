import type {
  Instruction,
  Lane,
  Numeric,
  Program,
} from "@gec/dsl/language/ast";
import type {
  Allocation,
  Branch,
  BranchChoice,
  Destination,
  DiscardCost,
  Execution,
  Facts,
  Local,
  Order,
  SelectionRequest,
} from "@gec/dsl/runtime/program";

type Command =
  | { kind: "nearby"; center: string; name: string; body: Instruction }
  | Extract<Instruction, { kind: "extraDiscard" }>
  | {
      kind: "relay";
      initial: number;
      op: Extract<Instruction, { kind: "relay" }>;
    }
  | { kind: "defeat" }
  | { kind: "splitDeck"; group?: "花色"; count: number }
  | {
      kind: "splitColor";
      op: Extract<Instruction, { kind: "splitColor" }>;
      cards: readonly string[];
    }
  | {
      kind: "ifSameRank";
      op: Extract<Instruction, { kind: "ifSameRank" }>;
      cards: readonly string[];
    }
  | {
      kind: "duel";
      initiator: string;
      opponent: string;
      first: string;
      second: string;
      赢: Instruction;
      平: Instruction;
      输: Instruction;
    }
  | {
      kind: "alternate";
      op: Extract<Instruction, { kind: "alternate" }>;
      first: string;
      second: string;
    }
  | Extract<Instruction, { kind: "cancel" }>
  | { kind: "replaceJudgment"; card?: string }
  | Extract<
      Instruction,
      {
        kind:
          | "boostAttack"
          | "infuseAttack"
          | "blockResponses"
          | "restrictOthers";
      }
    >
  | { kind: "increaseDamage"; count: number }
  | {
      kind: "judge";
      target: string;
      op: Extract<Instruction, { kind: "judge" }>;
    }
  | {
      kind: "pickTarget";
      op: Extract<Instruction, { kind: "pickTarget" }>;
      maximum: number;
    }
  | Extract<Instruction, { kind: "consume" | "endPhase" | "healTo" }>
  | { kind: "freeCards" | "extraRanges"; count: number }
  | { kind: "reduceHPLimit"; count: number }
  | { kind: "reduceAPLimit"; count: number }
  | { kind: "loseHp"; count: number }
  | (Extract<ReturnType<typeof directCommand>, { kind: "damage" }> & {
      notDying: Instruction;
    })
  | {
      kind: "swapEquipment";
      actors: readonly string[];
      name: string;
      body: Instruction;
    }
  | {
      kind: "eachCard";
      cards: readonly string[];
      name: string;
      body: Instruction;
    }
  | { kind: "each"; actors: readonly string[]; name: string; body: Instruction }
  | SelectionRequest
  | {
      kind: "filterSuit";
      match: "current" | "repeated";
      cards: readonly string[];
      name: string;
      body: Instruction;
    }
  | { kind: "revealTop"; count: number; name: string; body: Instruction }
  | { kind: "reveal" | "toDiscard" | "discard"; cards: readonly string[] }
  | ReturnType<typeof directCommand>
  | { kind: "choose"; chooser: string; options: Branch[] }
  | { kind: "gain"; cards: readonly string[]; target: string }
  | {
      kind: "move";
      cards: readonly string[];
      target: string;
      face: "正面" | "背面";
      pile: string;
    }
  | {
      kind: "restrict";
      target: string;
      rule: Extract<Instruction, { kind: "restrict" }>["rule"];
    }
  | { kind: "turnDistance"; from: string; to: string; distance: number }
  | { kind: "gainPoints"; target: string; point: string; count: number }
  | { kind: "skip"; phase: "摸牌阶段" | "出牌阶段" }
  | {
      kind: "preview";
      source?: "discard";
      count: number;
      lanes: Destination[];
    };

type Result =
  | { kind: "done" }
  | { kind: "emit"; command: Command; next: Execution };

function single(values: readonly string[]) {
  if (values.length !== 1 || values[0] === undefined)
    throw new Error("发动参数必须是单个实例");
  return values[0];
}

export function begin(
  program: Program,
  self: string,
  input: {
    source?: string;
    paid: number;
    targets: readonly string[];
    cards: readonly string[];
  },
): Execution {
  const locals = program.发动.map(({ name, input: declaration }): Local => {
    switch (declaration.kind) {
      case "alternative":
        if (
          !(
            (input.paid === 0 && input.cards.length === 1) ||
            (input.paid === declaration.cost && !input.cards.length)
          )
        )
          throw new Error("备选费用无效");
        return { kind: "number", name, value: input.paid };
      case "pay":
      case "spend": {
        const invalidPayment = () => {
          if (declaration.kind === "pay") {
            if (declaration.cost === "全部") {
              return input.paid < 0;
            }
            return input.paid !== declaration.cost;
          }
          return input.paid < declaration.minimum;
        };
        if (!Number.isSafeInteger(input.paid) || invalidPayment())
          throw new Error("支付结果与发动声明不一致");
        return { kind: "number", name, value: input.paid };
      }
      case "characters":
        if (
          input.targets.length < declaration.minimum ||
          (declaration.maximum === "paid"
            ? input.targets.length !== input.paid
            : input.targets.length > declaration.maximum) ||
          new Set(input.targets).size !== input.targets.length
        )
          throw new Error("目标集合无效");
        return { kind: "characters", name, value: [...input.targets] };
      case "character":
        return { kind: "character", name, value: single(input.targets) };
      case "cards":
        if (input.cards.length < declaration.minimum)
          throw new Error("选牌不足");
        return { kind: "cards", name, value: [...input.cards] };
      case "paidCard":
      case "card":
        return { kind: "card", name, value: single(input.cards) };
      default:
        return declaration satisfies never;
    }
  });
  return {
    kind: "resolving",
    program: program.名称,
    self,
    ...(input.source ? { source: input.source } : {}),
    locals,
    remaining: [structuredClone(program.效果)],
  };
}

function lookup(locals: readonly Local[], name: string, kind: Local["kind"]) {
  const found = locals.find((item) => item.name === name);
  if (!found || found.kind !== kind)
    throw new Error(`找不到 ${kind} 绑定 ${name}`);
  return found;
}
function selected(locals: readonly Local[], name: string) {
  const ref = lookup(locals, name, "cards");
  if (ref.kind !== "cards") throw new Error("需要牌集合");
  return ref.value;
}
function integer(n: number) {
  if (!Number.isSafeInteger(n)) throw new Error("表达式结果不是安全整数");
  return n;
}
function checked(n: number) {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new Error("表达式结果不是安全非负整数");
  return n;
}

export function evaluate(
  node: Numeric,
  facts: Facts,
  locals: readonly Local[] = [],
): number {
  const read = (n: Numeric) => evaluate(n, facts, locals);
  switch (node.kind) {
    case "lostHp":
      if (facts.lostHp === undefined) throw new Error("缺少生命上限");
      return integer(facts.lostHp);
    case "living":
      if (facts.living === undefined) throw new Error("缺少存活人数");
      return checked(facts.living);
    case "phaseAP":
      if (facts.phaseAP === undefined) throw new Error("缺少阶段角色");
      return checked(facts.phaseAP);
    case "zoneCount":
      if (!facts.zoneCount) throw new Error("缺少牌区");
      return checked(facts.zoneCount(node.owner, node.pile));
    case "length":
      return selected(locals, node.cards.name).length;
    case "literal":
      return checked(node.value);
    case "hp":
      return integer(facts.hp);
    case "ap":
      return checked(facts.ap);
    case "playDamage":
      return checked(facts.playDamage);
    case "available":
      return checked(facts.available);
    case "variable": {
      const ref = lookup(locals, node.name, "number");
      if (ref.kind !== "number") throw new Error("需要数值引用");
      return integer(ref.value);
    }
    case "add":
      return integer(read(node.left) + read(node.right));
    case "multiply":
      return integer(read(node.left) * read(node.right));
    case "subtract":
      return Math.max(0, read(node.left) - read(node.right));
    case "minimum":
      return Math.min(read(node.left), read(node.right));
    case "floorDivide":
      return integer(Math.floor(read(node.left) / read(node.right)));
    default:
      return node satisfies never;
  }
}

function readers(
  state: Pick<Execution, "self" | "source" | "locals">,
  facts: Facts,
) {
  const number = (n: Numeric) => checked(evaluate(n, facts, state.locals));
  function id(name: string, kind: "character" | "card") {
    const ref = lookup(state.locals, name, kind);
    if (typeof ref.value !== "string") throw new Error("需要实例引用");
    return ref.value;
  }
  const actor = (a: Extract<Lane, { kind: "hand" }>["owner"]) => {
    if (a.kind === "variable") return id(a.name, "character");
    if (a.kind === "self") return state.self;
    if (!state.source) throw new Error("伤害来源未绑定");
    return state.source;
  };
  return { actor, number, id };
}
export function directCommand(
  op: import("@gec/dsl/language/ast").Direct,
  state: Pick<Execution, "self" | "source" | "locals">,
  facts: Facts,
) {
  const { actor, number } = readers(state, facts);
  switch (op.kind) {
    case "damage":
      return {
        ...op,
        source: actor(op.source),
        target: actor(op.target),
        count: number(op.count),
      };
    case "reduceDamage":
      return { ...op, count: number(op.count) };
    case "skipPhases":
    case "status":
    case "attach":
    case "clearStatuses":
    case "clearAura":
      return { ...op, target: actor(op.target) };
    case "loseAP":
    case "shield":
    case "draw":
    case "heal":
    case "restoreAP":
      return { ...op, target: actor(op.target), count: number(op.count) };
    default:
      return op satisfies never;
  }
}
// 只展开控制流。每次至多向领域层发出一个命令，下一步重新读取局面。
export function step(state: Execution, facts: Facts): Result {
  const { actor, number, id } = readers(state, facts);
  let remaining = state.remaining;
  while (remaining.length) {
    const [op, ...rest] = remaining;
    if (!op) throw new Error("缺少结算指令");
    const emit = (command: Command): Result => ({
      kind: "emit",
      command,
      next: { ...state, remaining: rest },
    });
    switch (op.kind) {
      case "swapEquipment":
      case "each": {
        const group = lookup(state.locals, op.actors.name, "characters");
        if (group.kind !== "characters") throw new Error("需要角色集合");
        return emit({ ...op, actors: group.value });
      }
      case "repeat": {
        const n = number(op.count);
        if (n === 0) {
          remaining = rest;
        } else if (n === 1) {
          remaining = [op.body, ...rest];
        } else {
          remaining = [
            op.body,
            { ...op, count: { kind: "literal", value: n - 1 } },
            ...rest,
          ];
        }
        break;
      }
      case "judge":
        return emit({ kind: "judge", target: actor(op.target), op });
      case "pickTarget":
        return emit({
          kind: op.kind,
          op,
          maximum: op.maximum ? number(op.maximum) : 1,
        });
      case "trackDamage": {
        const hit = directCommand(op.damage, state, facts);
        if (hit.kind !== "damage") throw new Error("需要伤害指令");
        return emit({ ...hit, notDying: op.notDying });
      }
      case "consume":
      case "endPhase":
      case "healTo":
        return emit(op);
      case "freeCards":
      case "extraRanges":
      case "reduceHPLimit":
      case "reduceAPLimit":
      case "loseHp":
        return emit({ kind: op.kind, count: number(op.count) });
      case "ifSelf":
        remaining = [actor(op.actor) === state.self ? op.yes : op.no, ...rest];
        break;
      case "sequence":
        remaining = [...op.steps, ...rest];
        break;
      case "ifSource":
        remaining = [state.source ? op.consequent : op.otherwise, ...rest];
        break;
      case "increaseDamage":
        return emit({ kind: op.kind, count: number(op.count) });
      case "if": {
        if (op.test.kind === "activated") {
          if (!facts.activated) throw new Error("缺少发动记录");
          const branch = facts.activated.includes(op.test.skill)
            ? op.consequent
            : op.otherwise;
          remaining = branch ? [branch, ...rest] : rest;
          break;
        }
        if (op.test.kind === "noAura") {
          if (facts.attached === undefined) throw new Error("缺少附着信息");
          const branch = facts.attached ? op.otherwise : op.consequent;
          remaining = branch ? [branch, ...rest] : rest;
          break;
        }
        const left = number(op.test.left),
          right = number(op.test.right);
        const pass = op.test.kind === "equal" ? left === right : left >= right;
        const branch = pass ? op.consequent : op.otherwise;
        remaining = branch ? [branch, ...rest] : rest;
        break;
      }
      case "skipPhases":
      case "status":
      case "attach":
      case "clearStatuses":
      case "clearAura":
      case "loseAP":
      case "shield":
      case "damage":
      case "reduceDamage":
      case "draw":
      case "heal":
      case "restoreAP":
        return emit(directCommand(op, state, facts));
      case "extraDiscard":
        return emit(op);
      case "relay":
        return emit({ kind: op.kind, initial: number(op.initial), op });
      case "nearby":
        return emit({ ...op, center: actor(op.center) });
      case "alternate":
        return emit({
          kind: "alternate",
          op,
          first: actor(op.first),
          second: actor(op.second),
        });
      case "duel":
        return emit({
          ...op,
          initiator: actor(op.initiator),
          opponent: actor(op.opponent),
          first: single(selected(state.locals, op.first.name)),
          second: single(selected(state.locals, op.second.name)),
        });
      case "select":
        return emit({
          ...op,
          owner: actor(op.owner),
          ...(op.suitOf
            ? { suitInstance: selected(state.locals, op.suitOf.name)[0] }
            : {}),
          ...(op.rankOf
            ? { rankInstance: single(selected(state.locals, op.rankOf.name)) }
            : {}),
          ...(op.pile ? { instances: selected(state.locals, "区域牌") } : {}),
          ...(op.gained
            ? { instances: selected(state.locals, "获得的牌") }
            : {}),
          chooser: actor(op.chooser),
          count: number(op.count),
        });
      case "eachCard":
      case "filterSuit":
        return emit({ ...op, cards: selected(state.locals, op.cards.name) });
      case "defeat":
        return emit(op);
      case "splitDeck":
        return emit({ ...op, count: number(op.count) });
      case "splitColor":
        return emit({
          kind: op.kind,
          op,
          cards: selected(state.locals, op.cards.name),
        });
      case "ifSameRank":
        return emit({
          kind: op.kind,
          op,
          cards: selected(state.locals, op.cards.name),
        });
      case "revealTop":
        return emit({ ...op, count: number(op.count) });
      case "reveal":
      case "toDiscard":
      case "discard":
        return emit({
          kind: op.kind,
          cards: selected(state.locals, op.cards.name),
        });
      case "choose":
        return emit({
          kind: "choose",
          chooser: actor(op.chooser),
          options: op.options.map((o) => ({
            label: o.label,
            body: o.body,
            discard: o.discard ? number(o.discard) : 0,
          })),
        });
      case "gain":
        return emit({
          kind: op.kind,
          target: actor(op.target),
          cards: selected(state.locals, op.cards.name),
        });
      case "move":
        return emit({
          kind: op.kind,
          cards: state.locals.some(
            (x) => x.name === op.card.name && x.kind === "cards",
          )
            ? selected(state.locals, op.card.name)
            : [id(op.card.name, "card")],
          target: actor(op.target),
          pile: op.pile,
          face: op.face,
        });
      case "replaceJudgment":
        return emit({
          kind: op.kind,
          card: op.card ? id(op.card.name, "card") : undefined,
        });
      case "blockResponses":
      case "restrictOthers":
      case "boostAttack":
      case "infuseAttack":
      case "cancel":
        return emit(op);
      case "restrict":
        return emit({ ...op, target: actor(op.target) });
      case "turnDistance":
        return emit({ ...op, from: actor(op.from), to: actor(op.to) });
      case "gainPoints":
        return emit({
          ...op,
          target: actor(op.target),
          count: number(op.count),
        });
      case "skip":
        return emit({ kind: op.kind, phase: op.phase });
      case "distribute": {
        const count = number(op.count);
        const lanes = op.lanes.map(
          (lane): Destination =>
            lane.kind === "hand"
              ? {
                  kind: "hand",
                  owner: actor(lane.owner),
                  count: number(lane.count),
                }
              : { kind: lane.kind, count: number(lane.count) },
        );
        if (
          count > facts.available ||
          count !== lanes.reduce((sum, lane) => sum + lane.count, 0)
        )
          throw new Error("分配数量与可预览牌数不一致");
        if (count === 0) {
          remaining = rest;
          break;
        }
        return emit({
          kind: "preview",
          count,
          lanes,
          ...(op.source === "discard" ? { source: op.source } : {}),
        });
      }
      default:
        return op satisfies never;
    }
  }
  return { kind: "done" };
}

export function waitForOrder(
  next: Execution,
  lanes: readonly Destination[],
  preview: readonly number[],
): Allocation {
  if (
    preview.length !== lanes.reduce((n, l) => n + l.count, 0) ||
    new Set(preview).size !== preview.length
  )
    throw new Error("无效的牌堆预览");
  return { kind: "allocation", next, lanes, preview: [...preview] };
}

export function answer(state: Allocation, order: Order) {
  const { ids } = order;
  const pending = new Set(state.preview);
  if (
    ids.length !== state.preview.length ||
    !ids.every((id) => pending.delete(id))
  )
    return { ok: false, state } as const;
  let offset = 0;
  const groups = state.lanes.map((lane) => {
    const cards = ids.slice(offset, offset + lane.count);
    offset += lane.count;
    return { lane, cards };
  });
  return { ok: true, groups, next: state.next } as const;
}

export function chooseBranch(
  waiting: BranchChoice,
  input: { kind: "choose"; index: number },
  hand: readonly number[],
): Execution | DiscardCost | undefined {
  const branch = waiting.options[input.index];
  if (!branch || branch.discard > hand.length) return;
  const next = {
    ...waiting.next,
    remaining: [branch.body, ...waiting.next.remaining],
  };
  if (!branch.discard) return next;
  return {
    kind: "discardCost",
    count: branch.discard,
    candidates: [...hand],
    next,
  };
}

export function acceptCost(
  waiting: DiscardCost,
  input: { kind: "discard"; cards: readonly number[] },
) {
  const { cards } = input;
  if (
    cards.length !== waiting.count ||
    new Set(cards).size !== cards.length ||
    !cards.every((id) => waiting.candidates.includes(id))
  )
    return;
  return waiting.next;
}
