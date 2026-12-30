import type { Predicate } from "../ir";
import type { Build, Scope } from "./ast";
import type { reference } from "./compiler";

import { 数值 } from "./expressions";

export class 角色 {
  readonly kind = "角色";
  constructor(
    readonly build: Build<
      { kind: "self" | "source" } | ReturnType<typeof reference>
    >,
  ) {}
}
export class 单牌 {
  readonly kind = "单牌";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}

export class 牌集合 {
  readonly kind = "牌集合";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
  get 张数() {
    return new 数值((s) => ({ kind: "length", cards: this.build(s) }));
  }
}

export class 牌面 {
  constructor(
    private readonly field: "current" | "previous",
    private readonly key: symbol,
  ) {}
  private read(scope: Scope) {
    if (!scope.has(this.key)) throw new Error("牌面引用超出作用域");
    return this.field;
  }
  private same(field: "花色" | "点数", other: 牌面): Build<Predicate> {
    return (s) => ({
      kind: "same",
      field,
      left: this.read(s),
      right: other.read(s),
    });
  }
  花色相同(other: 牌面) {
    return this.same("花色", other);
  }
  点数相同(other: 牌面) {
    return this.same("点数", other);
  }
}
export const 伤害来源 = new 角色(() => ({ kind: "source" }));
export const 自己 = new 角色(() => ({ kind: "self" }));
export class 已弃单牌 {
  readonly kind = "已弃单牌";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}
export class 角色集合 {
  readonly kind = "角色集合";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}
