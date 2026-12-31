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

在 `main` 上提交游戏改动，保留 [更新日志](../../CHANGELOG.md) 的编辑。在文件开头的一级标题下新增本版二级标题（如 `## v0.3.0`），写明玩家可见的变化及兼容性影响。运行以下命令准备发行：

```sh
pnpm release minor
```

[发行脚本](../../scripts/release.ts) 接受 `patch`、`minor`、`major` 或更高的具体版本（如 `0.3.0`）。它检查分支、工作区、标签和日志，更新根版本号，提交版本与日志并创建附注标签。核对本地提交后执行脚本输出的推送命令，如 `git push --atomic origin main v0.3.0`。

推送 `v*` 标签触发 [Release 工作流](../../.github/workflows/release.yml)。工作流核对标签和版本，提取本版日志，从标签构建站点并验证三份 PDF 下载，随后发布到 [GitHub Releases](https://github.com/Juemuren/genshin-elemental-clash/releases)。站点仍由 `main` 独立部署。

补发已有标签时，先确保工作流已进入远端 `main`，标签已推送。在 GitHub Actions 的 Release 页面选择 Run workflow，从 `main` 运行并填写标签（如 `v0.2.0`）。此入口使用所选分支的发行脚本和标签中的游戏源码，无需移动标签。
