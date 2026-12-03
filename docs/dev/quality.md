# 代码质量

## 静态检查和格式化

使用 Biome 进行静态检查和格式化：

```sh
pnpm check
```

## 单元测试和集成测试

使用 Vitest 进行单元测试和集成测试：

```sh
pnpm test:unit
```

主要用于无副作用且不依赖浏览器运行时的模块。

测试内容包括：

- 游戏规则
- 卡牌效果
- 角色技能
- 元素反应
- 游戏模式

## 端到端测试

使用 Playwright 进行端到端测试：

```sh
pnpm exec playwright install chromium
pnpm test:e2e
```

主要用于存在副作用或依赖浏览器运行时的代码。

测试内容包括：

- 界面交互
- 完整对局
