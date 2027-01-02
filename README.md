<div align="center">

<br>

<img src="assets/icons/favicon.svg" width="96" height="96" alt="">

<br>

# <ruby>原神杀<rt>Genshin: Elemental Clash</rt></ruby>

原神同人卡牌游戏

**支持单机与局域网联机** · **打开网页即可游玩**

<a href="https://juemuren.github.io/genshin-elemental-clash/">
  <img src="assets/icons/play-online.svg" width="184" height="48" alt="在线游玩">
</a>

<br>

[![游戏规则 PDF](https://img.shields.io/badge/PDF-游戏规则-B4534B?logo=files&logoColor=white)](https://juemuren.github.io/genshin-elemental-clash/downloads/rules.pdf)
[![游戏图鉴 PDF](https://img.shields.io/badge/PDF-游戏图鉴-B4534B?logo=files&logoColor=white)](https://juemuren.github.io/genshin-elemental-clash/downloads/archives.pdf)
[![实体卡套装 PDF](https://img.shields.io/badge/PDF-实体卡套装-B4534B?logo=files&logoColor=white)](https://juemuren.github.io/genshin-elemental-clash/downloads/deck.pdf)

<br>

[![CI](https://github.com/Juemuren/genshin-elemental-clash/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Juemuren/genshin-elemental-clash/actions/workflows/ci.yml)
[![Deploy](https://img.shields.io/github/deployments/Juemuren/genshin-elemental-clash/github-pages?label=Deploy)](https://github.com/Juemuren/genshin-elemental-clash/deployments/github-pages)
[![Release](https://img.shields.io/github/v/release/Juemuren/genshin-elemental-clash?label=Release)](https://github.com/Juemuren/genshin-elemental-clash/releases/latest)
[![Node.js](https://img.shields.io/badge/dynamic/json?url=https://raw.githubusercontent.com/Juemuren/genshin-elemental-clash/main/package.json&query=$.devEngines.runtime.version&label=Node.js&logo=nodedotjs&logoColor=white&color=5FA04E)](package.json)
[![pnpm](https://img.shields.io/badge/dynamic/json?url=https://raw.githubusercontent.com/Juemuren/genshin-elemental-clash/main/package.json&query=$.devEngines.packageManager.version&label=pnpm&logo=pnpm&logoColor=white&color=F69220)](package.json)
[![PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-5366a3)](LICENSE.md)

<br>

</div>

---

## 玩家文档

- [游戏规则](docs/user/rules.md)：对局流程和结算规则。
- [游戏图鉴](docs/user/archives.md)：角色、技能和卡牌。
- [无障碍说明](ACCESSIBILITY.md)：键盘、手柄及屏幕阅读器的使用方法。
- [更新日志](CHANGELOG.md)：各版变化。补印实体卡时，可从 [历次发行](https://github.com/Juemuren/genshin-elemental-clash/releases) 下载同版规则、图鉴和卡牌。

## 本地运行

安装 [package.json](package.json) 中指定版本的 Node.js 和 pnpm。

在项目根目录执行：

```sh
pnpm install
pnpm dev
```

然后打开终端显示的地址，开始享受游戏吧！

## 开发文档

- 初次参与开发，先看 [贡献指南](CONTRIBUTING.md) 和 [待办清单](TODO.md)。
- 查找功能由哪个模块负责，见 [架构概览](docs/architecture/README.md#模块与入口)。跟踪一次操作从提交到结算的过程，见 [对局边界](docs/architecture/README.md#对局边界)。
- 编写角色、技能或关卡，从 [添加游戏内容](docs/DSL/README.md) 开始。
- 其它维护任务和开发规范见 [文档索引](docs/README.md)。

## 许可证

本项目的原创代码采用 [PolyForm Noncommercial 1.0.0](LICENSE.md) 许可证。可以遵照许可条款，为非商业目的使用、修改和分发代码。商业使用须另行获得授权。

本项目为非官方同人作品，与米哈游无关联。《原神》相关角色、名称及美术素材等内容的权利归各自权利人所有，不在上述许可范围内。
