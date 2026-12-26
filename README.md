# Deadline Day

A daily web game: guess what five football transfers cost, and watch your bid land as cash.

```bash
npm install
npm run dev     # play locally
npm test        # rules, timing and data checks
npm run build   # production build in dist/
```

In development, add `?day=12` to the address to preview any day without touching saved progress. The final screen also has a dev-only "Play again" button.

| Where | What |
| --- | --- |
| `src/reveal.ts` | Scoring, near-miss messages and reveal timing |
| `src/daily.ts` | Daily sets, saved progress, streaks and share text |
| `src/CashScene.tsx`, `src/cashArt.ts` | The 3D cash |
| `src/sound.ts` | Sound effects, made in code except the whistle |
| `src/shareCard.ts`, `src/cashStacks.ts` | The share image |
| `data/` | Transfers, clubs and daily sets. See `data/README.md` before adding any |

Player photos are from Wikimedia Commons, credited in `data/transfers.json` and on each card. Transfers cover 38 days from 26 December 2026, then repeat.
