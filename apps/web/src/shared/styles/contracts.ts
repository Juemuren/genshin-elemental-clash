import { spacing } from "./tokens";

// 密集操作的可点击边长最多补偿到三倍，舞台缩放低于 1/3 后随舞台缩小。
export const denseTouchTarget = { screenMin: 24, maxScale: 3 } as const;

// 按钮边框同时界定可见范围和点击范围，尺寸随舞台字号缩放。
export const choiceButtonContract = {
  height: "2.5em",
  paddingInline: "0.65em",
  gap: "0.375em",
  icon: "1.125em",
} as const satisfies {
  height: `${number}em`;
  paddingInline: `${number}em`;
  gap: `${number}em`;
  icon: `${number}em`;
};

type PanelCommon = {
  /** 面板作为尺寸查询容器时使用的名称。 */
  container: string;
  /** 内容框的最小宽度，低于该值时按退化方式切换布局。 */
  minWidth: number;
  /** 内容框的最小高度，低于该值时收缩留白和次要信息。 */
  minHeight: number;
  /** 正文至少完整可见的行数。 */
  bodyLines: number;
  /** 关键操作保持固定可见，或允许随正文滚动。 */
  actions: "fixed" | "scroll";
};

export type PanelContract = PanelCommon &
  (
    | { fallback: "compress" }
    | {
        fallback: "paginate";
        /** 并排时两栏的最小宽度与栏间距，单位 px。 */
        columns: { list: number; detail: number; gap: number };
        /** 分页布局必须提供回到列表的操作。 */
        back: "list";
      }
  );

function definePanel<const T extends PanelContract>(contract: T) {
  return contract;
}

export const pickerColumns = {
  list: 320,
  detail: 280,
  gap: spacing.md,
} as const;

const pickerMinWidth =
  pickerColumns.list + pickerColumns.detail + pickerColumns.gap;

export const panelContracts = {
  settings: definePanel({
    container: "settings",
    minWidth: 600,
    minHeight: 344,
    bodyLines: 4,
    actions: "fixed",
    fallback: "compress",
  }),
  training: definePanel({
    container: "training",
    minWidth: pickerMinWidth,
    // 容器查询以扣除公共面板上下留白后的内容框为准。
    minHeight: 440 - 2 * spacing.md,
    bodyLines: 4,
    actions: "fixed",
    fallback: "compress",
  }),
  picker: definePanel({
    container: "picker",
    minWidth: pickerMinWidth,
    minHeight: 360,
    bodyLines: 4,
    actions: "fixed",
    fallback: "paginate",
    columns: pickerColumns,
    back: "list",
  }),
};

export function containerQuery(
  contract: PanelContract,
  axis: "width" | "height",
) {
  const limit = axis === "width" ? contract.minWidth : contract.minHeight;
  return `@container ${contract.container} (${axis} < ${limit}px)`;
}

export const panelQueries = {
  settingsCompactWidth: containerQuery(panelContracts.settings, "width"),
  settingsCompactHeight: containerQuery(panelContracts.settings, "height"),
  trainingCompactHeight: containerQuery(panelContracts.training, "height"),
  pickerCompactHeight: containerQuery(panelContracts.picker, "height"),
};
