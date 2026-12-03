# Open Fitness Coach: build-out plan

*Status: draft v0.1, 2026-12-03. Informed by [`../research/competitive-landscape.md`](../research/competitive-landscape.md) and the [`../knowledge/`](../knowledge/) base.*

## 1. Vision

A **free, open-source health and wellness coach and personal trainer** that anyone can run on their own device. It coaches training, nutrition, recovery and the life side (motivation, habits, check-ins), generates trackers and plans you can export, and never locks your data in.

**One-line pitch:** *the coach you'd hire, in a folder you own.*

## 2. Target users

| Persona | Need |
|---|---|
| **New lifter** | Clear plan, form cues, no jargon, safe progress |
| **Intermediate lifter** | Real progression logic, deloads, flexible programs, sheets |
| **Busy adult** | Short sessions, habit support, missed-session handling |
| **Self-tracker / privacy-minded** | Local data, open formats, no account |
| **Coaches and trainers** | A free client-tracking base they can customize (later) |
| **Contributors / researchers** | A transparent, reviewable coaching method |

Non-targets (for now): clinical care, medical-condition management, eating-disorder treatment, elite sport.

## 3. Differentiators

1. **Free core, MIT licensed, local-first.**
2. **A written coaching method** (the knowledge base) that anyone can read, challenge and improve.
3. **Works without AI** (rules engine). **AI optional** (bring your own key or local model).
4. **Training + nutrition + recovery + life coaching** in one loop.
5. **Open data** (CSV/JSON/Markdown). Export to Sheets and PDF anytime.
6. **Honest safety handling**, including supplements and PED education without protocols.
7. **Adherence-neutral, no-shame design.**

## 4. Feature set

| Feature | Description | Phase |
|---|---|---|
| Intake wizard | Progressive profile building ([assessment-intake](../knowledge/assessment-intake.md)) | MVP |
| Workout tracker | Fast set logging (load, reps, RIR), rest timer, notes, pain flag, units | MVP |
| Program generator | Rule-based from profile; templates + double progression | MVP |
| Exports | CSV, printable PDF/HTML, Google Sheets-friendly CSV | MVP |
| AI coach chat (BYO LLM) | System prompts + retrieval over knowledge base | MVP |
| Live session mode | One exercise at a time; adapt; summary | v1 |
| Nutrition tracking | Calorie/protein log, weight trend, weekly adjustment | v1 |
| Check-ins | Daily 1-10 ratings, notes, trends | v1 |
| Progress reviews | Weekly and block reviews in a fixed format | v1 |
| Supplement/PED education assistant | Evidence-tier answers with citations, safety rails | v1 |
| Imports | Hevy/Strong/MyFitnessPal CSV, Apple Health/Health Connect | v1-v2 |
| Reminders (opt-in) | Local notifications | v1 |
| Optional sync | End-to-end encrypted sync/self-host | v2 |
| Community program library | Reviewed, labeled example programs | v2 |
| Wearable data | Sleep/HRV/steps import | v2 |
| Translations | i18n | v2 |

## 5. Architecture options

| Option | Pros | Cons |
|---|---|---|
| **A. Local-first PWA (web)** | One codebase, installable, works offline, easy to contribute, no store fees | iOS PWA limits (notifications, background) |
| **B. Cross-platform mobile (React Native/Flutter)** | Native feel, notifications, health APIs | More build/release complexity |
| **C. Self-hosted server (Django/Node + DB) like wger** | Multi-user, coaches | Hosting burden; privacy worries |
| **D. CLI / Markdown-only toolkit** | Tiny, hackable | Not usable for most people |

### Recommended stack (MVP)

- **TypeScript monorepo.**
- **Core library (`packages/core`)**: pure TypeScript with no UI: coaching engine (progression, volume, deload detection, nutrition math), zod-validated schemas. Fully unit-tested. Runs anywhere (web, mobile, CLI, server).
- **App (`apps/web`)**: Local-first PWA (React/Vite or SvelteKit), data in **SQLite (WASM) or IndexedDB**, export/import JSON + CSV.
- **LLM layer (`packages/llm`)**: provider-agnostic interface; BYO API key stored locally; supports local models (Ollama/llama.cpp); prompt packs from `prompts/`; retrieval over `knowledge/`.
- **Later**: Capacitor/React Native wrapper for native health APIs; optional sync server (E2E encrypted) for v2.
- **License:** MIT for code and knowledge (consider CC BY-SA for knowledge docs if contributors prefer; open question).

Rationale: the biggest risk is building a UI before the coaching logic is right. A pure core library lets the method be tested and shared by every front end.

## 6. Data model (sketch)

Open JSON schemas, CSV-exportable.

```
Profile { id, createdAt, units{weight,length}, goals[], experience, scheduleDaysPerWeek, sessionMinutes,
          equipment[], preferences{}, limits[]{area, note, clinicianLimit?}, voice, remindersOptIn{} }
Program { id, name, phase, startDate, weeks, sessions[] }
Session { id, programId, name, order, exercises[] }
PlannedExercise { exerciseId, order, workingSets, repMin, repMax, effortTarget{type:"RIR"|"RPE", value}, restSec, cues[], substitutions[], progressionRule }
Exercise { id, name, pattern, primaryMuscles[], equipment[], cues[], videoUrl? (verified only) }
WorkoutLog { id, date, sessionId?, notes, readiness{sleep,energy,pain} }
SetLog { id, workoutLogId, exerciseId, variationNote, setIndex, type:"warmup"|"working", load, unit, reps, rir?, rpe?, restSec?, pain0to10? }
BodyLog { date, weight, unit, conditions? }
NutritionDay { date, calories?, proteinG?, carbsG?, fatG?, fiberG?, waterL?, notes? }
NutritionTarget { effectiveDate, calories, proteinG, carbsG?, fatG?, assumptions, reason }
CheckIn { date, energy, mood, sleep, stress, motivation, notes? }
Supplement { name, label, servingSize, timing, reason, startDate, stimulantMgCaffeine? }
Adjustment { date, area, change, reason, reviewDate }
CoachingSummary { date, text }   // generated, human-readable
```

Principles: units always stored with values; dates ISO; estimates flagged as `estimated:true`; never fabricate missing values.

## 7. Coaching engine (rules first)

Implement the knowledge docs as testable rules:

- **Progression:** double progression, per-exercise state; suggestions with reasons.
- **Fatigue/deload detection:** cluster rule (performance decline over 2+ sessions + recovery signals) rather than single-session triggers.
- **Volume tracker:** hard sets per muscle per week vs starting ranges.
- **Nutrition:** baseline estimate (with range), weight-trend smoothing, calorie adjustment suggestions with adherence/data checks first.
- **Safety gate:** keyword and structured red-flag checks that short-circuit to the urgent-care message; minors, pregnancy, eating-disorder flags suppress deficit/PED content.
- **Review generator:** What Improved > What Stalled > Recovery > Adjustments > Next Target.

LLM use is **additive**: natural-language chat, explanation, plan customization, and review text, always constrained by the safety gate and by "never invent data" tests.

## 8. Phased roadmap

### Phase 0: Foundation (now)
Knowledge base, templates, prompts, research, this plan. **Exit:** repo public, README clear, 3+ outside reviewers on the knowledge docs.

### Phase 1: MVP (about 8-12 weeks of part-time volunteer effort)
- Monorepo scaffold, CI, lint/test
- `core`: schemas, progression engine, volume calc, CSV import/export
- Web PWA: profile intake, program from template, set logging, history, export, printable log
- Chat coach (BYO key) using prompt pack
- **Milestones:** M1 data model + tests; M2 logger usable in a real gym; M3 generator + progression suggestions; M4 export/PDF; M5 chat coach beta.
- **Exit criteria:** 20 beta users complete 4 weeks, with data export working and no data loss bugs.

### Phase 2: v1 (about 3-5 months after MVP)
- Nutrition tracking + weight trend + target adjustments
- Daily check-ins and trend views
- Live session mode
- Weekly/block reviews
- Opt-in reminders, imports (Hevy/Strong/MyFitnessPal CSV)
- Safety gate hardening, red-team test suite
- Accessibility pass, localization groundwork
- **Exit:** 200+ active users, safety test suite passing, external review of safety-critical content.

### Phase 3: v2
- Optional E2E-encrypted sync/self-host server
- Wearable and Health Connect/Apple Health import
- Community program library with review process
- Coach mode (multi-client) as an extension
- Translations, native wrappers, plugin API

## 9. Safety, compliance and privacy

- **Not a medical device.** Position strictly as **general wellness**. In January 2026 FDA published updated *General Wellness: Policy for Low Risk Devices* guidance; low-risk general-wellness products are generally not examined for device compliance, but products must not provide clinical alerts, treatment guidance or disease monitoring ([FDA guidance](https://www.fda.gov/media/90652/download)). Avoid diagnostic claims and keep within that scope; get legal review before any feature that detects, diagnoses or monitors disease. See also FDA's [mobile medical applications overview](https://www.fda.gov/medical-devices/digital-health-center-excellence/device-software-functions-including-mobile-medical-applications).
- **Health-data privacy.** Local-first storage by default. If any server is used, minimize collection, encrypt in transit and at rest, and support delete/export. The FTC's Health Breach Notification Rule can apply to health apps outside HIPAA, including notification duties after unauthorized disclosure ([FTC policy statement](https://search.ftc.gov/system/files/documents/rules/health-breach-notification-rule/statement_of_the_commission_on_breaches_by_health_apps_and_other_connected_devices.pdf); [16 CFR Part 318](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-318); [HHS health apps resources](https://www.hhs.gov/hipaa/for-professionals/special-topics/health-apps/index.html)). GDPR/CCPA apply if you offer hosted services; get legal advice before launching one.
- **LLM privacy.** BYO key sends data to the chosen provider. Say so clearly, offer local models, and never log prompts remotely.
- **Content safety.** Enforce the rules in `knowledge/safety-red-flags.md` and `knowledge/peds-and-hormones.md`: red-flag stop, minors/pregnancy/eating-disorder handling, no PED protocols. Create a regression test set of tricky prompts (dose requests, cycles, crash diets, minors) and run on every prompt or model change.
- **Medical review.** Recruit clinicians, dietitians and certified trainers to review safety-critical docs, and record review dates.
- **Third-party content.** No scraped databases or copyrighted exercise videos. Link only verified sources; prefer openly licensed exercise data (e.g., check licensing for wger's exercise data before reuse).

## 10. Community and contribution model

- Public roadmap and issues; labels: `knowledge`, `template`, `core`, `app`, `safety`, `good-first-issue`.
- Knowledge changes require a **source** and, for safety-critical files, **two reviewers**.
- RFC process for engine rules (e.g. how to change deload logic).
- Governance: BDFL (Jeremy) initially, with a path to maintainer group; Code of Conduct (Contributor Covenant).
- Credit contributors in a CONTRIBUTORS file; welcome non-coders (coaches, dietitians, translators).

## 11. Sustainability without paywalling the core

- **Core stays free and MIT.** Commitment in the README.
- Options for funding: GitHub Sponsors / Open Collective; optional **hosted sync** at cost; donations; grants (open-source health, accessibility); paid coach tooling (multi-client dashboards) as an optional add-on, not a gate on personal use; sponsored but independent educational content (never ads in coaching).
- Keep costs near zero: local-first means no server bills.
- Be transparent about money and conflicts of interest (especially around supplements: no affiliate links in the knowledge base).

## 12. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Harmful advice from an LLM | Rules-based safety gate, tests, prompt hardening, disclaimers where relevant, clinician review |
| Regulatory drift into "medical device" | Stay within general wellness; legal review for new features |
| Data breach or privacy failure | Local-first, minimal server, encryption, security reviews |
| Contributor burnout / bus factor | Clear docs, maintainers group, small scope |
| Scope creep | Strict MVP; rules-first; one platform first |
| Inaccurate or stale knowledge | Source requirement, review dates, yearly audit |
| Competitor free tiers | Differentiate on openness, coaching method, privacy |
| LLM cost/variance | Rules engine works without LLM; local-model option |
| Licensing of exercise data/media | Use openly licensed data; community-created content |
| Eating-disorder and minors risks | Detection flags, content suppression, helpline resources |

## 13. Success metrics

- Users who complete 4+ weeks of logging
- Data export usage (proof of no lock-in)
- Contributor count and merged knowledge PRs with sources
- Safety test pass rate (target 100% on critical tests)
- Self-reported adherence and satisfaction (opt-in surveys only, no tracking)

## 14. Open questions for Jeremy

1. **Name:** keep "Open Fitness Coach" or rebrand? Check domain/trademark first.
2. **Platform first:** PWA (recommended), native iOS, or something else?
3. **Funding stance:** donations only, or optional hosted sync / coach tools later?
4. **Knowledge license:** keep everything MIT, or put knowledge docs under CC BY-SA?
5. **AI default:** bring-your-own key only, or support a hosted option later (cost and privacy implications)?
6. **Governance:** who else should be a maintainer? Any clinicians or coaches to invite for safety review?
7. **Scope for PED/hormone content:** keep it education-only as written, or limit further for app-store and legal reasons?
8. **Public posture:** when to announce, and where (nothing posted without your go-ahead)?
9. **Time budget:** how much effort should the MVP assume?

## 15. Next 30 days

1. Review and approve this plan and the name.
2. Invite 2-3 outside reviewers for the knowledge base (a trainer, a dietitian, a clinician).
3. Scaffold the monorepo and CI; implement `core` schemas and progression engine with tests.
4. Build the minimal logger PWA and CSV export.
5. Build the safety regression test set.
6. Open `good-first-issue` tickets for templates, translations and example programs.
