// keyof 联合只保留公共键，逐个分支取键才能拒绝仅在某个分支出现的额外属性。
type Keys<T> = T extends unknown ? keyof T : never;
export type ExactProps<Shape, Props> = Shape &
  Props &
  Record<Exclude<Keys<Props>, keyof Shape>, never>;
