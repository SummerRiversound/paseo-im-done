# Paseo용 im done

[English](README.md) | **한국어** | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | [Français](README.fr.md)

Paseo 워크스페이스에서 정말 끝난 세션이 무엇인지 확인하고, 세션과 워크스페이스를 함께 보관합니다. 채팅 맨 아래의 체크리스트 카드에 이 세션, 서브에이전트, 다른 세션, 워크스페이스가 나오고, 정해진 규칙과 AI가 무엇이 끝났는지 알려 줍니다. 입력창 위의 im done 칩이나 ⌘⇧.(macOS, Windows와 Linux는 Ctrl+Shift+.)로 엽니다.

![채팅 맨 아래의 im done 카드와 워크스페이스 세션별 체크박스](assets/card-ko.png)

## 설치

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

Paseo 0.22.0 이상이 필요합니다. 카드가 판단하는 방법, AI가 읽는 것, 한계는 [OVERVIEW.ko.md](OVERVIEW.ko.md)에 있습니다.

## 개발

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## 후원

이 플러그인이 도움이 됐다면 [커피 한 잔](https://ko-fi.com/riversound)으로 응원해 주실 수 있어요 ☕ 고맙습니다!

<a href="https://ko-fi.com/riversound"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" height="36"></a>

## 라이선스

MIT
