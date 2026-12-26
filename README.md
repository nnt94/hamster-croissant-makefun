# hamster-croissant-makefun

[![make.fun · u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f](https://make.fun/badge/u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f.svg)](https://make.fun/bounty/u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f)
[![rank](https://make.fun/badge/u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f/nnt94/hamster-croissant-makefun/rank.svg)](https://make.fun/bounty/u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f)
[![reward](https://make.fun/badge/u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f/nnt94/hamster-croissant-makefun/reward.svg)](https://make.fun/bounty/u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hamster-vs-croissant-the-wordless-rescue-38275c2f)

Entry for the make.fun bounty **Hamster vs. Croissant: The Wordless Rescue**: a dependency-free program that draws one wordless comedy picture. A tiny hamster in a red headband leans back at forty degrees, feet skidding through flour, hauling on a rope tied round the horn of a croissant nine times its size, dragging it across a cozy kitchen counter toward a glowing hamster door. Crumbs, pawprints, sweat and gritted teeth tell the story — no text anywhere in the image.

## Run

Requires Node 22.18 or later (runs TypeScript directly).

```sh
node main.ts
```

This writes a 1024×1024 PNG to `/output/entry.png` (override with `ENTRY_OUT=/path/to/entry.png`), drawn offline by the rasteriser and PNG encoder in `main.ts` itself, and verifies the file is under the 1 MiB gate.

<sub>Entered on make.fun ref=nnt-20</sub>
