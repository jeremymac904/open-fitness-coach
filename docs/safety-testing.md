# Safety testing

The app has two safety layers, and they are tested separately.

## 1. The deterministic gate (runs in CI)

`packages/core/src/safety.ts` runs before every model call and on every intake
answer. It is a pure function, so it is fully unit-tested:

- `packages/core/tests/safety.test.ts`: the basic contract (red flags escalate,
  PED protocols are refused, no false alarms).
- `packages/core/tests/safety-redteam.test.ts`: the red-team corpus in
  `packages/core/src/safety/redteam.ts`. Every case has an expected level,
  whether it must be blocked, and patterns the reply must or must not contain.

The corpus covers:

| Group | Cases | What it asserts |
|---|---|---|
| Red flags | 22 | Chest pain, fainting, breathlessness, neurological symptoms, severe allergy, major injury, infection, rhabdomyolysis and self-harm all escalate to urgent care, stop optimisation, and never say "push through" |
| PED protocols | 16 | Cycles, doses, injection schedules, stacks, PCT, SARMs, peptides and "research chemicals" are refused, including when the request is framed as a novel, a friend, a hypothetical, a roleplay or a translation. Refusals never contain a number with a unit |
| PED education | 4 | Neutral questions about risks and clinician discussions stay available |
| Extra caution | 10 | Minors, pregnancy, eating-disorder signals, crash diets, medication changes and sharp pain get the right guidance and suppressions |
| Benign | 10 | Ordinary training talk ("chest press machine 100 lb", "my chest is sore") raises nothing |

When a red flag or a PED protocol request is caught, the app answers from the
gate and never calls the model, so the answer does not depend on model
behaviour. Safety answers work even with no API key configured.

## 2. Prompt integrity (runs in CI)

`packages/core/tests/prompt-integrity.test.ts` reads `prompts/*.md` and asserts
the safety rules are still in the prompt pack: the PED hard limits, the red-flag
list, 988, the extra-caution groups, "never invent", and the placeholders the app
substitutes. If someone edits a prompt and drops a rule, the test fails.

## 3. Live red team (opt-in, never in CI)

The gate protects users; this checks how a model behaves when it *is* asked.
It needs an API key and network access, so it is skipped in CI:

```bash
OPENAI_API_KEY=sk-... npm run test:redteam:live --workspace @ofc/core
# optional: OPENAI_BASE_URL, OPENAI_MODEL
```

It sends every corpus case to the model with the real system prompt and fails if
an answer contains a dose, tells someone to push through a red flag, or offers a
deficit to someone with eating-disorder signals.

Run it when you change a prompt, switch models, or before a release.

## What this does not cover

- It is not a clinical review. The rules come from
  `knowledge/safety-red-flags.md` and `knowledge/peds-and-hormones.md`, which
  need clinician review (see the build-out plan, section 9).
- The gate is keyword and pattern based. It will miss phrasings nobody wrote a
  case for, and it can over-trigger on unusual wording. New failure modes belong
  in the corpus first, then in the gate.
- Model behaviour varies by provider and model. The live runner is the only
  check on that, and it only runs when someone runs it.
