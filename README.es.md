# im done para Paseo

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | **Español** | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | [Français](README.fr.md)

Mira qué sesiones de un espacio de trabajo de Paseo están terminadas de verdad y archívalas junto con el espacio de trabajo. Una tarjeta con casillas al final del chat enumera esta sesión, sus subagentes, las otras sesiones y el espacio de trabajo; unas reglas fijas y la IA indican qué está terminado. Ábrela con la etiqueta im done sobre el campo de mensaje o con ⌘⇧. en macOS (Ctrl+Shift+. en Windows y Linux).

![La tarjeta de im done al final de un chat, con las sesiones de un espacio de trabajo y sus casillas](assets/card.png)

## Instalación

```bash
paseo plugin add git:SummerRiversound/paseo-im-done
```

Requiere Paseo 0.22.0 o posterior. [OVERVIEW.es.md](OVERVIEW.es.md) describe cómo decide la tarjeta, qué lee la IA y los límites.

## Desarrollo

```bash
npm ci
npm run typecheck
npm test
paseo plugin install "$PWD"
```

## Apoyo

Si este plugin te ahorra tiempo, puedes [invitarme a un café](https://ko-fi.com/riversound) ☕ ¡Gracias!

<a href="https://ko-fi.com/riversound"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" height="36"></a>

## Licencia

MIT
