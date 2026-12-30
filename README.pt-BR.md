# im done para Paseo

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | **Português** | [Deutsch](README.de.md) | [Français](README.fr.md)

Veja quais sessões de um workspace do Paseo estão realmente concluídas e arquive-as junto com o workspace. Um cartão com caixas de seleção no fim do chat lista esta sessão, os subagentes dela, as outras sessões e o workspace; regras fixas e a IA dizem o que foi concluído. Abra pela etiqueta im done acima do campo de mensagem ou com ⌘⇧. no macOS (Ctrl+Shift+. no Windows e no Linux).

![O cartão do im done no fim de um chat, com as sessões de um workspace e suas caixas de seleção](assets/card.png)

## Instalação

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

Requer Paseo 0.22.0 ou posterior. [OVERVIEW.pt-BR.md](OVERVIEW.pt-BR.md) descreve como o cartão decide, o que a IA lê e os limites.

## Desenvolvimento

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## Apoio

Se este plugin economiza seu tempo, você pode [me pagar um café](https://ko-fi.com/riversound) ☕ Obrigado!

<a href="https://ko-fi.com/riversound"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" height="36"></a>

## Licença

MIT
