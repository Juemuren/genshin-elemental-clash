# 用户界面

## 目录结构

目录结构示例：

```txt
ui/
├── components/       # 通用组件
├── hooks/            # 公共交互逻辑
├── styles/           # 公共样式
├── pages/            # 游戏场景
├── store/            # 状态订阅
├── App.tsx
└── main.tsx
```

## 状态

- 单个组件的局部状态在组件中定义
- 需要跨组件复用的状态通过 Zustand 集中管理

## 组件

- 通用组件定义在 `components/` 下
- 组件的 render 写在 `index.tsx` 中，复杂交互逻辑拆分到 `hooks.ts`，复杂类型拆分到 `types.ts`，复杂样式拆分到 `styles.ts`

## 交互

- 公共的交互逻辑定义在 `hooks/` 中

## 页面

- 在 `pages/Name/` 下组合游戏场景
- 复杂场景将其子场景拆分到 `pages/Father/Child` 中

## 样式

公共样式：

- 设计变量集中定义在 `styles/tokens.ts`，避免在业务组件中大量硬编码颜色、间距、字体大小等属性
- 在 Token 基础上建立语义化主题 `styles/theme.ts`，避免组件直接依赖具体色值
- 全局样式集中在 `styles/global.tsx` 中管理。全局样式应尽量保持精简
- 在 `styles/breakpoints.ts` 里统一维护断点，避免不同场景出现不一致的响应式规则
- 重复出现的样式片段，抽象到 `styles/mixins.ts` 中进行复用

组件样式：

- 组件的局部样式优先内聚
- 简单组件通过 `css` prop 将样式定义在同一文件中
- 复杂组件通过 `styled` 将样式拆分到同目录的 `styles.ts` 里，并使用 `S.Component` 这种命名空间区分样式组件和业务组件
- 组件变体与动态样式通过 `variant` 等属性进行管理，让使用处可以声明式选择变体

性能优化：

- 高频动态样式使用 CSS Variables
- 静态样式提升到模块作用域，不在 render 内创建
