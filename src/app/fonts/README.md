# Self-hosted fonts

Latin-subset WOFF2 files for the four fonts in `src/app/layout.tsx`, downloaded
from Google Fonts on 2026-12-14. They are bundled so production builds do not
fetch from Google Fonts (a fresh, uncached Vercel build failed when that fetch
returned an unexpected response).

| File | Font | Weights |
|---|---|---|
| `plus-jakarta-sans-latin.woff2` | Plus Jakarta Sans (variable) | 300–800 |
| `outfit-latin.woff2` | Outfit (variable) | 300–800 |
| `jetbrains-mono-latin.woff2` | JetBrains Mono (variable) | 400–700 |
| `atkinson-hyperlegible-*-latin.woff2` | Atkinson Hyperlegible | 400, 700; normal and italic |

All four are licensed under the SIL Open Font License 1.1.
