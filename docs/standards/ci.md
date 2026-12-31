# 持续集成

[GitHub Actions 工作流](../../.github/workflows/ci.yml) 在向 `main` 推送、发起或更新拉取请求以及手动触发时运行。

## 复现检查

使用 [本地开发环境](../../README.md#本地运行)，按工作流中 `build` 作业的顺序执行各个 `run` 命令。安装时使用 `--frozen-lockfile`，避免本地自动更新锁文件掩盖依赖不一致。浏览器测试前需要安装 Chromium，在 Linux 上还需安装系统依赖。

失败时先查首个失败步骤，再按 [代码质量](quality.md) 定位对应测试。检查和测试通过后，`pnpm build` 将静态站点输出到 `dist/`。

## 部署

只有来自 `main` 且事件类型不是拉取请求的运行才会上传构建产物并部署到 GitHub Pages。自行托管时将整个 `dist/` 发布到支持 HTTPS 的静态站点，更新时沿用原部署路径。

## 版本与发行

Web 和三份 PDF 共用根 [package.json](../../package.json) 的产品版本。网页「关于」和 PDF 封面还显示 Git 提交短哈希，用于区分同版构建。无法读取 Git 时只显示产品版本。短哈希不包含未提交的改动。

- 新增卡牌、调整玩法或平衡性、发布重要功能时递增次版本号，修订号归零。影响实体卡与规则兼容性的变更须在部署前随代码一起升版。
- 发布缺陷修复、规则勘误或印刷修正时递增修订号。日常重构、测试和零散界面调整可沿用当前版本。
- 核心玩法稳定并正式发行时使用 `1.0.0`。此后若旧版实体卡或规则不再兼容，递增主版本号，其余两段归零。

每次发行按以下顺序操作，以 `v0.2.0` 为例。

1. 更新根版本号和 [更新日志](../../CHANGELOG.md)，说明玩家可见的变化及兼容性影响。按 [提交规范](commits.md) 提交。
2. 在发行提交上执行 `git tag -a v0.2.0 -m "原神杀 v0.2.0"`。推送 `main`，确认该提交通过 CI 并完成部署，再执行 `git push origin v0.2.0`。
3. 从该标签的干净工作区运行 `pnpm install --frozen-lockfile`、`pnpm build:site` 和 `node scripts/check-downloads.ts`。对照 `dist/version.json` 核实三份 PDF 封面的版本和提交。
4. 在 [GitHub Releases](https://github.com/Juemuren/genshin-elemental-clash/releases) 选择已推送的标签，复制更新日志中本版的内容，附上 `dist/downloads/` 中的 `rules.pdf`、`archives.pdf` 和 `deck.pdf`。核对附件后发布。站点下载链接随部署更新，不能用来代替历史附件。
