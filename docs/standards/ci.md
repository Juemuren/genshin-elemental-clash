# 持续集成

通过 GitHub Actions 运行测试、构建并部署到 GitHub Pages。

## 安装依赖

```sh
pnpm install --frozen-lockfile
```

## 检查与测试

```sh
pnpm check
pnpm test:unit
pnpm test:integration
pnpm exec playwright install chromium
pnpm test:e2e
```

各项检查和测试的范围见 [quality.md](quality.md)。

## 构建

```sh
pnpm build
```

Vite 将静态文件输出到 `dist/`，并生成 PWA 应用清单、Service Worker 和预缓存清单。

## 部署

将 `dist/` 下的全部文件发布到支持 HTTPS 的静态站点。更新时沿用原部署路径。
