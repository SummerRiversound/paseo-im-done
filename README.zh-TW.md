# Paseo 版 im done

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | **繁體中文** | [Español](README.es.md) | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | [Français](README.fr.md)

看清 Paseo 工作區裡哪些工作階段是真的完成了，然後把工作階段和工作區一起封存。聊天底部的清單卡片列出此工作階段、子代理、其他工作階段和工作區，由固定規則和 AI 說明哪些已經完成。點一下輸入框上方的 im done 標籤，或在 macOS 上按 ⌘⇧.（Windows 和 Linux 上按 Ctrl+Shift+.）即可開啟。

![聊天底部的 im done 卡片，以及工作區各工作階段的核取方塊](assets/card.png)

## 安裝

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

需要 Paseo 0.22.0 或更新版本。卡片如何判斷、AI 讀取什麼以及限制請見 [OVERVIEW.zh-TW.md](OVERVIEW.zh-TW.md)。

## 開發

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## 支持

如果這個外掛幫你節省了時間，可以[請我喝杯咖啡](https://ko-fi.com/riversound) ☕ 謝謝！

<a href="https://ko-fi.com/riversound"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" height="36"></a>

## 授權

MIT
