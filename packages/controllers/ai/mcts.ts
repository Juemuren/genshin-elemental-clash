type MaybeAsync<T> = T | Promise<T>;

export interface SearchMove<A> {
  key: string;
  action: A;
  /** 正权重，在当前节点归一化。 */
  prior?: number;
}

export interface SearchDomain<S, A> {
  /** 每次迭代独立采样，根节点的可见信息和操作集必须一致。 */
  sample(iteration: number, signal?: AbortSignal): MaybeAsync<S>;
  /** 终局返回 undefined。信息集标识只包含行动者可见的信息。 */
  observe(
    state: S,
    depth: number,
  ): { seat: number; key: string; moves: readonly SearchMove<A>[] } | undefined;
  advance(state: S, action: A, signal?: AbortSignal): MaybeAsync<S>;
  /** 新边之后沿默认策略模拟到深度上限，终局或提前截断返回 undefined。 */
  rollout?(state: S, signal?: AbortSignal): MaybeAsync<A | undefined>;
  /** 无法得到可比较的收益时返回 undefined，停止扩展并保留已完成路径。 */
  evaluate(
    state: S,
    signal?: AbortSignal,
  ): MaybeAsync<((seat: number) => number) | undefined>;
}

export interface SearchBudget {
  iterations: number;
  depth: number;
  exploration?: number;
  /** 未访问的分支沿用当前节点均值，避免阵营本身的优势压制探索。 */
  inheritMean?: boolean;
  signal?: AbortSignal;
  /** 由调用方提供时钟或调度器。超时丢弃尚未完成的路径。 */
  expired?: () => boolean;
  yieldControl?: () => Promise<void>;
}

interface Edge {
  visits: number;
  total: number;
  children: Map<string, NodeStats>;
}
interface NodeStats {
  total: number;
  visits: number;
  edges: Map<string, Edge>;
}

function select<A>(
  node: NodeStats,
  moves: readonly SearchMove<A>[],
  exploration: number,
  inheritMean: boolean,
) {
  if (!moves.length) throw new Error("非终局缺少候选");
  let sum = 0;
  for (const move of moves) {
    const weight = move.prior ?? 1;
    if (!Number.isFinite(weight) || weight <= 0)
      throw new RangeError("先验权重必须为正有限数");
    sum += weight;
  }
  const scale = (exploration * Math.sqrt(node.visits + 1)) / sum;
  let best: { edge: Edge; action: A; score: number } | undefined;
  const initialMean = inheritMean && node.visits ? node.total / node.visits : 0;
  const seen = new Set<string>();
  for (const move of moves) {
    if (seen.has(move.key)) throw new Error("候选标识重复");
    seen.add(move.key);
    let edge = node.edges.get(move.key);
    if (!edge) {
      if (node.visits) throw new Error("同一信息集候选发生变化");
      edge = { visits: 0, total: 0, children: new Map() };
      node.edges.set(move.key, edge);
    }
    const mean = edge.visits ? edge.total / edge.visits : initialMean;
    const score = mean + (scale * (move.prior ?? 1)) / (1 + edge.visits);
    if (!best || score > best.score)
      best = { edge, action: move.action, score };
  }
  if (!best || node.edges.size !== seen.size)
    throw new Error("同一信息集候选发生变化");
  return best;
}

export async function searchMcts<S, A>(
  domain: SearchDomain<S, A>,
  budget: SearchBudget,
) {
  const { signal, iterations, depth, exploration = 1.5 } = budget;
  if (
    ![iterations, depth].every((n) => Number.isSafeInteger(n) && n > 0) ||
    !Number.isFinite(exploration) ||
    exploration < 0
  )
    throw new RangeError("无效搜索预算");
  const roots = new Map<string, NodeStats>();
  let rootMoves: readonly SearchMove<A>[] = [];
  let maxDepth = 0;
  let incomplete = false;
  function stopped() {
    signal?.throwIfAborted();
    return budget.expired?.() ?? false;
  }
  search: for (let i = 0; i < iterations; i++) {
    if (stopped()) break;
    if (i && budget.yieldControl) await budget.yieldControl();
    if (stopped()) break;
    let state = await domain.sample(i, signal);
    let children = roots;
    const path = [];
    while (path.length < depth) {
      if (stopped()) break search;
      const view = domain.observe(state, path.length);
      if (!view) {
        if (!path.length) throw new Error("不能搜索已结束的对局");
        break;
      }
      const key = JSON.stringify([view.seat, view.key]);
      let node = children.get(key);
      if (!node) {
        if (!path.length) {
          if (roots.size) throw new Error("根节点可见信息发生变化");
          rootMoves = view.moves;
        }
        node = { total: 0, visits: 0, edges: new Map() };
        children.set(key, node);
      }
      const { edge, action } = select(
        node,
        view.moves,
        exploration,
        budget.inheritMean ?? false,
      );
      path.push({ node, edge, seat: view.seat });
      state = await domain.advance(state, action, signal);
      if (!edge.visits) break;
      children = edge.children;
    }
    if (stopped()) break;
    if (domain.rollout) {
      for (let step = path.length; step < depth; step++) {
        const action = await domain.rollout(state, signal);
        if (stopped()) break search;
        if (action === undefined) break;
        state = await domain.advance(state, action, signal);
        if (stopped()) break search;
      }
    }
    const reward = await domain.evaluate(state, signal);
    if (stopped()) break;
    if (!reward) {
      incomplete = true;
      break;
    }
    // 按实际决策座位回传，兼容连续行动、插入响应和多方博弈。
    for (const { node, edge, seat } of path) {
      const value = reward(seat);
      if (!Number.isFinite(value)) throw new RangeError("局面收益必须是有限数");
      node.total += value;
      node.visits++;
      edge.visits++;
      edge.total += value;
    }
    maxDepth = Math.max(maxDepth, path.length);
  }
  signal?.throwIfAborted();
  const root = roots.values().next().value;
  const moves = rootMoves
    .map(({ action, key }) => {
      const edge = root?.edges.get(key);
      const visits = edge?.visits ?? 0;
      return {
        action,
        key,
        visits,
        mean: edge && visits ? edge.total / visits : 0,
      };
    })
    .sort((a, b) => b.visits - a.visits || b.mean - a.mean);
  return {
    action: root?.visits ? moves[0]?.action : undefined,
    iterations: root?.visits ?? 0,
    ...(incomplete && { incomplete: true as const }),
    maxDepth,
    moves,
  };
}
