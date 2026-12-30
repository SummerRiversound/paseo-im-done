# Paseo 用 im done

[English](README.md) | [한국어](README.ko.md) | **日本語** | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | [Français](README.fr.md)

Paseo のワークスペースで本当に終わったセッションを確認し、セッションとワークスペースをまとめてアーカイブします。チャットの一番下のチェックリストカードに、このセッション、サブエージェント、他のセッション、ワークスペースが並び、固定ルールと AI が何が終わったかを伝えます。入力欄の上の im done チップ、または macOS では ⌘⇧.（Windows と Linux では Ctrl+Shift+.）で開きます。

![チャットの一番下の im done カードと、ワークスペースのセッションごとのチェックボックス](assets/card.png)

## インストール

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

Paseo 0.22.0 以降が必要です。カードの判断方法、AI が読み取る内容、制限は [OVERVIEW.ja.md](OVERVIEW.ja.md) にあります。

## 開発

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## サポート

このプラグインが役に立ったら、[コーヒーを一杯](https://ko-fi.com/riversound)おごっていただけるとうれしいです ☕ ありがとうございます！

<a href="https://ko-fi.com/riversound"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" height="36"></a>

## ライセンス

MIT
