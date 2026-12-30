# Paseo 版 im done

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | **简体中文** | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | [Français](README.fr.md)

看清 Paseo 工作区里哪些会话是真的完成了，然后把会话和工作区一起归档。聊天底部的清单卡片列出此会话、子智能体、其他会话和工作区，由固定规则和 AI 说明哪些已经完成。点击输入框上方的 im done 标签，或在 macOS 上按 ⌘⇧.（Windows 和 Linux 上按 Ctrl+Shift+.）即可打开。

![聊天底部的 im done 卡片，以及工作区各会话的复选框](assets/card-zh-CN.png)

## 安装

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

需要 Paseo 0.22.0 或更高版本。卡片如何判断、AI 读取什么以及限制见 [OVERVIEW.zh-CN.md](OVERVIEW.zh-CN.md)。

## 开发

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## 支持

如果这个插件帮你节省了时间，可以[请我喝杯咖啡](https://ko-fi.com/riversound) ☕ 谢谢！

<a href="https://ko-fi.com/riversound"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" height="36"></a>

## 许可证

MIT
