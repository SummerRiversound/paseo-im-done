# im done pour Paseo

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | **Français**

Voyez quelles sessions d’un espace de travail Paseo sont vraiment terminées, puis archivez-les avec l’espace de travail. Une carte à cocher en bas du chat liste cette session, ses sous-agents, les autres sessions et l’espace de travail ; des règles fixes et l’IA indiquent ce qui est terminé. Ouvrez-la avec la pastille im done au-dessus du champ de message ou avec ⌘⇧. sous macOS (Ctrl+Shift+. sous Windows et Linux).

![La carte im done en bas d’un chat, avec les sessions d’un espace de travail et leurs cases à cocher](assets/card.png)

## Installation

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

Nécessite Paseo 0.22.0 ou version ultérieure. [OVERVIEW.fr.md](OVERVIEW.fr.md) décrit comment la carte décide, ce que l’IA lit et les limites.

## Développement

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## Licence

MIT
