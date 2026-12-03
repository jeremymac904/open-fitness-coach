# Open Fitness Coach

**A free, open-source health, wellness and strength coach.** It is a coaching method, a knowledge base, a set of ready-to-use templates, and (soon) an app. All of it is meant to run on your own device with your own data.

> Working name. The project is early: today this repo is the **foundation** (knowledge, templates, prompts, research and a build-out plan). The app comes next. See [`docs/build-out-plan.md`](docs/build-out-plan.md).

## Why this exists

The good tools in this space are mostly paid subscriptions, and the open-source ones are mostly trackers with no coaching brain. Nobody has combined all of this in one free, open package:

- a real coaching *method* (assess, plan, execute, log, evaluate, adapt),
- training, nutrition, recovery **and** the life/mindset side,
- honest, sourced answers on supplements, PEDs and hormones (education, not protocols),
- your data stored in plain files you own (CSV/Markdown/JSON),
- bring-your-own AI model, or no AI at all.

The research behind that claim is in [`research/competitive-landscape.md`](research/competitive-landscape.md).

## What is in here

| Path | What it is |
|---|---|
| [`knowledge/`](knowledge/) | The coaching knowledge base: coaching loop, intake, training, nutrition, supplements, PEDs and hormones, recovery, mindset and life coaching, safety, logging, communication style. |
| [`templates/`](templates/) | Workout tracker, weekly program, nutrition and bodyweight tracker, check-in tracker (CSV), intake questionnaire, printable workout log (HTML + PDF). |
| [`programs/`](programs/) | Generic example programs (3-day full body, 4-day upper/lower). Examples only. |
| [`prompts/`](prompts/) | System prompts that turn any capable LLM into the coach, built from the knowledge base. |
| [`research/`](research/) | Competitive landscape study with cited sources. |
| [`docs/`](docs/) | The full product build-out plan. |
| [`packages/core/`](packages/core/) | The coaching engine: pure TypeScript, no UI, works with no AI. |
| [`apps/web/`](apps/web/) | The local-first PWA: intake, program generator, workout logger, exports, BYO-key coach. |

## Features (planned) and status

| Feature | Status |
|---|---|
| Coaching knowledge base | Draft v0.1 (this repo) |
| Spreadsheet/PDF/CSV templates | Draft v0.1 |
| LLM system prompt | Draft v0.1 |
| Local-first workout tracker | Built (MVP) |
| Program generator (rule-based, optional AI) | Built (MVP), rules only |
| Safety gate and red-team suite | Built (MVP) |
| BYO-key AI coach chat | Built (MVP) |
| Exports to Sheets/PDF/CSV/JSON | Built (MVP) |
| Live session mode | Chat mode only (MVP); dedicated in-workout UI planned (v1) |
| Check-ins and progress reviews | Reviews built (MVP); check-in logging planned (v1) |
| Nutrition and weight-trend engine | Planned (v1) |
| Optional self-hosted sync | Planned (v2) |

## Roadmap summary

1. **Foundation (now):** knowledge, templates, prompts, research, plan.
2. **MVP:** offline-first logger plus rule-based program generator and progression engine, CSV/PDF export, BYO-key chat coach.
3. **v1:** nutrition and weight trend, check-ins, progress reviews, live session mode, import from other trackers.
4. **v2:** optional encrypted sync, wearable import, community program library, translations.

Full detail: [`docs/build-out-plan.md`](docs/build-out-plan.md).

## Try it today (no code)

1. Copy a system prompt from [`prompts/`](prompts/) into any capable chat model.
2. Answer the intake questions.
3. Print or import a tracker from [`templates/`](templates/).

## Run the app

Requires Node 22.12 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the web app with hot reload |
| `npm run build` | Typecheck and build `packages/core` and `apps/web` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the unit tests (Vitest) |
| `npm run lint` | ESLint across the monorepo |
| `npm run format` | Prettier write (`npm run format:check` runs in CI) |
| `npm run typecheck` | `tsc --noEmit` for every package |
| `npm run check` | Lint, format check, typecheck, test and build in one go |

### Data and privacy

The app stores everything in IndexedDB in your browser: no account, no server, no
analytics. The only network requests are the ones you make to the AI provider you
configure yourself. Your API key stays on the device and is never part of an
export or a backup.

### Deploying

`npm run build` writes a static site to `apps/web/dist`. It uses relative asset
paths and hash routing, so the same build works on GitHub Pages (including a
project subpath), Vercel or Netlify.

## Contributing

Corrections to the knowledge base (with sources), new templates, translations, example programs and code are all welcome. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) first. Be kind: see [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

## Privacy

Nothing in this repo is personal data, and the project is designed so users keep their data on their own devices. Do not commit personal logs, medical data or API keys. `.gitignore` is set up to help.

## Disclaimer

Open Fitness Coach is educational and is **not medical advice**. It is not a doctor, dietitian, physical therapist or mental-health professional and does not diagnose or treat anything. Talk to a qualified clinician before changing training, diet or supplements if you have a medical condition, are pregnant, are under 18, take prescription medication, or have a history of disordered eating. If you have chest pain, fainting, new neurological symptoms or other red-flag symptoms, stop and get urgent medical care. See [`knowledge/safety-red-flags.md`](knowledge/safety-red-flags.md).

Mentions of other products, companies and public figures are for comparison and education. No endorsement by, or affiliation with, any of them is claimed.

## License

[MIT](LICENSE). Copyright (c) 2026 Jeremy McDonald.
