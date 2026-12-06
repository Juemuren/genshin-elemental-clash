# 代码质量

## 目录结构

```txt
tests/
├── unit/             # 单元测试
├── integration/      # 集成测试
├── e2e/              # 端到端测试
└── fixtures/         # 测试共用场景与数据
```

## 静态检查和格式化

使用 Biome 进行静态检查和格式化：

```sh
pnpm check
```

## 单元测试

使用 Vitest 进行单元测试：

```sh
pnpm test:unit
```

单元测试内容包含：

- `engine/`：规则扩展与结算恢复
- `content/`：原子效果与元素反应

游戏内容的 DSL 不需要逐个测试，只需要测试提供给 DSL 的接口是否正确。

## 集成测试

使用 Vitest 进行集成测试：

```sh
pnpm test:integration
```

集成测试内容包含：

- `engine/`：回合推进与通用结算
- `modes/`：模式规则与对局流程

## 端到端测试

使用 Playwright 进行端到端测试：

```sh
pnpm exec playwright install chromium
pnpm test:e2e
```

主要用于存在副作用或依赖浏览器运行时的代码。

测试内容包括：

- 界面交互：选角、技能与出牌
- 完整对局：开局、结算与返回
