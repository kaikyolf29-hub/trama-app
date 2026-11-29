# @trama/desktop — o app de computador

O mesmo site do Trama, empacotado com o [Tauri 2](https://tauri.app) (etapa 4.3). A conta é a
mesma (o login fala com o mesmo Supabase) e os projetos são os mesmos: o app não guarda nada no
computador. O site é construído no modo `desktop` (`apps/web/.env.desktop`), que aponta para a
API e o conector publicados, e navega pelo `#` (a página é um arquivo local).

## Comandos (da raiz)

| Comando                                   | O que faz                                                          |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `pnpm --filter @trama/desktop app:dev`    | Abre o app com o site do `pnpm dev` (localhost:5173)               |
| `pnpm --filter @trama/desktop app:bundle` | Gera o instalador deste sistema em `src-tauri/target/`             |
| `pnpm --filter @trama/desktop app:icon`   | Refaz os ícones a partir do `LogoMark` (precisa do `rsvg-convert`) |

Precisa do Rust (`rustup`) e, no Linux, de `libwebkit2gtk-4.1-dev libappindicator3-dev
librsvg2-dev patchelf`. Os instaladores de Windows, macOS e Linux saem pelo GitHub Actions
(`.github/workflows/desktop.yml`, à mão ou com uma tag `app-v*`), num rascunho de release.

## O que ainda não faz

- Sem assinatura de código (é paga): o Windows e o macOS avisam que o app é de um desenvolvedor
  não identificado na primeira vez.
- A voz usa o mesmo Whisper do navegador; o whisper.cpp nativo, mais rápido, fica para depois.
- Links que abrem em outra aba (`target="_blank"`) dependem do sistema; copie o link se não abrir.
