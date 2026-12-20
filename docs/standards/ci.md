# 持续集成

[GitHub Actions 工作流](../../.github/workflows/ci.yml) 在向 `main` 推送、发起或更新拉取请求以及手动触发时运行。

## 复现检查

使用 [本地开发环境](../../README.md#本地运行)，按工作流中 `build` 作业的顺序执行各个 `run` 命令。安装时使用 `--frozen-lockfile`，避免本地自动更新锁文件掩盖依赖不一致。浏览器测试前需要安装 Chromium，在 Linux 上还需安装系统依赖。

失败时先查首个失败步骤，再按 [代码质量](quality.md) 定位对应测试。检查和测试通过后，`pnpm build` 将静态站点输出到 `dist/`。

## 部署

只有来自 `main` 且事件类型不是拉取请求的运行才会上传构建产物并部署到 GitHub Pages。自行托管时将整个 `dist/` 发布到支持 HTTPS 的静态站点，更新时沿用原部署路径。
