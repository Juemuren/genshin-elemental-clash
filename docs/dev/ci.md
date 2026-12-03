# 持续集成

通过 GitHub Actions 执行自动化测试及构建，并部署至 GitHub Pages。

## 安装依赖

使用 pnpm 作为包管理器：

```sh
pnpm ci
```

## 构建

通过 Vite 构建静态资源：

```sh
pnpm build
```

产物目录为 `dist/`。

## 测试

使用 Playwright 进行测试：

```sh
pnpm exec playwright install chromium
pnpm test:e2e
```
