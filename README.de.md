# im done für Paseo

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Português](README.pt-BR.md) | **Deutsch** | [Français](README.fr.md)

Sieh, welche Sitzungen in einem Paseo-Workspace wirklich fertig sind, und archiviere sie zusammen mit dem Workspace. Eine Karte mit Häkchenliste am Ende des Chats führt diese Sitzung, ihre Subagenten, die anderen Sitzungen und den Workspace auf; feste Regeln und die KI sagen, was fertig ist. Öffne sie über den Chip im done über der Eingabe oder mit ⌘⇧. unter macOS (Ctrl+Shift+. unter Windows und Linux).

![Die im-done-Karte am Ende eines Chats mit den Sitzungen eines Workspaces und ihren Häkchen](assets/card.png)

## Installation

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

Erfordert Paseo 0.22.0 oder neuer. [OVERVIEW.de.md](OVERVIEW.de.md) beschreibt, wie die Karte entscheidet, was die KI liest und die Grenzen.

## Entwicklung

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## Unterstützung

Wenn dir dieses Plugin Zeit spart, kannst du mir [einen Kaffee spendieren](https://ko-fi.com/riversound) ☕ Danke!

<a href="https://ko-fi.com/riversound"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" height="36"></a>

## Lizenz

MIT
