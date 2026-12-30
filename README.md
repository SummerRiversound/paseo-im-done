# im done for Paseo

**English** | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | [Français](README.fr.md)

See which sessions in a Paseo workspace are really finished, then archive them and the workspace together. One checklist card at the bottom of the chat lists this session, its subagents, the other sessions and the workspace; fixed rules and AI say what is done. Open it with the im done chip above the composer, or ⌘⇧. on macOS (Ctrl+Shift+. on Windows and Linux).

![The im done card at the bottom of a chat, with the sessions of a workspace and their checkboxes](assets/card.png)

## Install

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

Requires Paseo 0.22.0 or later. [OVERVIEW.md](OVERVIEW.md) describes how the card decides, what AI reads and the limits.

## Develop

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## Support

If im done saves you time, you can [buy me a coffee](https://ko-fi.com/riversound) ☕ — it helps keep the project going. Thank you!

<a href="https://ko-fi.com/riversound"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" height="36"></a>

## License

MIT
