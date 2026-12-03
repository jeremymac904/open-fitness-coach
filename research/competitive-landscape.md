# Competitive landscape: health, wellness and training platforms

*Research date: 2026-12-03. Prices are US list prices as published at the cited pages (or by third-party trackers where noted) and change often; verify before relying on them. "Anecdotal" = user reports from forums or reviews, not measured data. No endorsement or affiliation is implied for any product named here.*

## Summary

1. **Paid is the norm.** Nearly every serious app gates its useful features behind $2.99-$35/month, or $199-$359/year for hardware-linked memberships. Human coaching runs $179-$379/month.
2. **Trackers are good; coaching brains are rare.** Hevy, Strong and Liftosaur log well. Programming intelligence (progression, deloads, fatigue) lives mostly in paid apps (RP Hypertrophy, JuggernautAI, Fitbod) or in paid humans (Future, Caliber, Ladder).
3. **Nutrition apps split into databases (MyFitnessPal, Cronometer) and adaptive coaches (MacroFactor).** The adaptive approach (estimating expenditure from intake and weight trend) is what most closely matches evidence-based coaching.
4. **Wearables sell data plus subscription (Whoop, Oura).** Users commonly question whether the scores add value beyond how they feel (anecdotal).
5. **Mindset apps (Headspace, Calm) are separate silos.** Nobody connects the daily wellbeing check-in to training load and nutrition decisions in one coaching loop.
6. **Open source exists but is fragmented:** wger (broad, AGPL), Liftosaur (lifting, AGPL), FitTrackee (outdoor activity), plus many small trackers. Few include real coaching logic, and none we found integrate training, nutrition, recovery and life coaching with bring-your-own AI.
7. **The gap Open Fitness Coach targets:** a free, local-first, open-data coach that combines a transparent coaching method with optional LLM chat and exportable plans, with honest safety handling for supplements and PEDs.

## Comparison table

| Platform | Category | Price (US) | Business model | Core strengths | Gaps / criticisms |
|---|---|---|---|---|---|
| MyFitnessPal | Calorie/food log | Premium $19.99/mo or $79.99/yr; Premium+ $24.99/mo or $99.99/yr | Freemium subscription + ads | Huge food database, barcode/voice/meal scan (paid), integrations | Ads on free tier; crowdsourced entries can be wrong (anecdotal); barcode scan moved to paid in 2022 |
| Cronometer | Nutrition (accuracy) | Free (Basic); Gold $10.99/mo or $59.99/yr | Freemium | Curated database, ~95 nutrients, free barcode scanning | Ads and report limits on free tier; no training coaching |
| MacroFactor | Adaptive nutrition | $11.99/mo, $47.99/6 mo, $71.99/yr; bundle with Workouts $89.99/yr; no free tier | Subscription | Adaptive expenditure algorithm, weekly check-ins, adherence-neutral design | No free tier; closed source |
| Hevy | Workout log | Free (4 routines, 7 custom exercises, 3 mo history); Pro $2.99/mo, $23.99/yr, $74.99 lifetime | Freemium + lifetime | Clean logging, social, wearables, Hevy Trainer on Pro | Free limits; coaching depth limited |
| Strong | Workout log | Free (3 routines); PRO about $4.99/mo or $29.99/yr (third-party trackers) | Freemium | Minimal, fast logging | Fewer coaching features |
| Fitbod | AI workout generator | $15.99/mo or $95.99/yr; 7-day trial | Subscription | Auto-generated sessions by equipment and recovery | Advanced users report repetitive workouts and weak long-term progression logic (anecdotal); no form assessment |
| RP Hypertrophy | Evidence-informed hypertrophy | $34.99/mo; annual pricing varies (site advertises annual plans, bundle with Diet Coach) | Subscription | Mesocycle structure, volume/RIR-based autoregulation, templates | High price; closed source |
| JuggernautAI | AI strength programming | $34.99/mo | Subscription | Powerlifting-oriented autoregulated programming | Price; niche to barbell strength |
| Caliber | Human coaching + app | Group coaching about $19/mo; 1-on-1 starts about $200/mo | Coaching marketplace | Real coaches | Cost |
| Future | Human coaching (Pro; now Future Health Coach) | Pro about $199/mo ($50 first month); Health Coach Core $179/mo, Premium $379/mo | High-ticket coaching | Personal accountability from a human coach | Cost |
| Ladder | Coach-designed team plans | PRO $29.99/mo or $179.99/yr; higher tiers up to $49.99/mo on App Store | Subscription | Professional programming, in-ear coaching | Cost; team plans rather than 1-on-1 coaching |
| Whoop | Wearable + recovery | $199 (One), $239 (Peak), $359 (Life) per year, device included | Hardware-as-membership | Strain/recovery/sleep tracking, AI coach, continuous data | Subscription required; recovery scores can conflict with how users feel (anecdotal) |
| Oura | Smart ring | Ring $349-$499; membership $5.99/mo or $69.99/yr | Hardware + subscription | Sleep and readiness, comfortable form | Needs membership for full features |
| Noom | Behavior-change weight loss (+GLP-1 programs) | Med plans start about $79-$149 then higher, billed quarterly (per reviewers) | Subscription + telehealth | Psychology-based lessons, coaching | Cost and billing complaints (anecdotal); weight-loss claims often self-reported |
| Peloton App | Guided classes | App One $12.99/mo or $129/yr (direct); App+ $28.99/mo or $289.99/yr | Subscription | Instructor-led classes | Cost; class-based rather than individualized |
| Apple Fitness+ | Guided classes | $9.99/mo or $79.99/yr | Subscription | Apple Watch integration | Apple-device focused; class-based rather than individualized |
| Strava | Endurance social | Free; subscription $11.99/mo or $79.99/yr | Freemium | Social, segments, routes | Not strength-focused |
| Headspace / Calm | Mindfulness | Headspace about $69.99/yr; Calm about $79.99/yr | Subscription | Guided meditation and sleep content | Not linked to training/nutrition data |
| wger | Open-source fitness | Free, self-host (AGPL-3.0) | Community/donations | Workouts, nutrition, weight tracking, API | No built-in adaptive coaching engine that we could verify; evaluate directly |
| Liftosaur | Open-source lifting | Free (AGPL-3.0) | Open source | Scriptable programs, progression logic | Scriptable programs; learning curve is likely for non-technical users (our inference) |

## Notes by category

### Food and nutrition
- **MyFitnessPal** offers Free, Premium and Premium+. Premium adds barcode scan, Meal Scan, voice logging, custom macros and data export; Premium+ adds a meal planner. Sources: [Premium+ page](https://www.myfitnesspal.com/premium-plus), [Premium features help article](https://support.myfitnesspal.com/hc/en-us/articles/360032625951-MyFitnessPal-Premium-features), [MyFitnessPal pricing article](https://blog.myfitnesspal.com/myfitnesspal-membership-pricing-tiers/). The 2022 move of barcode scanning to Premium was reported by [The Verge](https://www.theverge.com/2022/8/25/23321408/myfitnesspal-weight-loss-app-barcode-scanning-premium-paywall). *Anecdotal:* users in forums often complain about ads and inaccurate crowd-sourced entries ([r/Myfitnesspal thread](https://www.reddit.com/r/Myfitnesspal/comments/1pfu7tg/myfitnesspal_has_become_unusable_what_is_the/)).
- **MacroFactor** explains its adaptive expenditure model, which updates estimated TDEE from logged intake and weight trend, and adjusts targets weekly ([algorithm article](https://macrofactor.com/algorithm-accuracy/)). Pricing: [MacroFactor Workouts price page](https://macrofactor.com/workouts/price/), [App Store listing](https://apps.apple.com/us/app/macrofactor-macro-tracker/id1553503471). It is a strong model for what a transparent open algorithm could do.
- **Cronometer** is the open-door free tier for detailed micronutrient tracking: Gold $59.99/yr or $10.99/mo ([official Gold page](https://cronometer.com/gold/), [subscription types help page](https://support.cronometer.com/hc/en-us/articles/360028026971-Subscription-Types)).

### Strength training and programming
- **Hevy** free limits and Pro features are documented in its [help center](https://help.hevyapp.com/hc/en-us/articles/33106320824727-Everything-You-Need-to-Know-About-the-Hevy-App-2026-Features-Guide) and [pricing page](https://hevy.com/pricing). Third-party price tracking: [PulseSignal](https://getpulsesignal.com/pricing/hevy).
- **Strong** free/Pro comparisons: [Strong Help Center on PRO](https://help.strongapp.io/article/132-strong-pro); price figures come from third-party comparison sites ([IronLedger](https://www.ironledger.app/blog/hevy-vs-strong), [Sensai](https://www.sensai.fit/blog/strong-app-review-2026)) and should be verified at checkout.
- **Fitbod:** how to subscribe: [Fitbod help](https://help.fitbod.me/hc/en-us/articles/360004904714-How-to-Subscribe-to-Fitbod). *Anecdotal* complaints about repeated workouts and progression logic: [r/fitbod 1](https://www.reddit.com/r/fitbod/comments/1mr2dur/the_app_keeps_generating_the_same_workouts_is/), [r/fitbod 2](https://www.reddit.com/r/fitbod/comments/1sppnnr/4_years_using_fitbod_great_app_but_the/).
- **RP Hypertrophy:** [product page](https://rpstrength.com/pages/hypertrophy-app); mesocycle conventions in the [help center](https://help.rpstrength.com/hc/en-us/articles/43549450227223-Mesocycle-Length); third-party price summary: [Mesostrength](https://mesostrength.com/blog/rp-hypertrophy-app-price). (We cite its public principles only; no affiliation.)
- **JuggernautAI:** [pricing page](https://www.juggernautai.app/pricing); third-party: [TriageFit](https://triagefit.com/compare/juggernaut-ai-cost).
- **Caliber:** [App Store](https://apps.apple.com/us/app/caliber-strength-training/id1482405410); third-party pricing: [Fitness App Journal](https://fitnessappjournal.com/reviews/caliber).
- **Ladder:** [pricing](https://www.joinladder.com/pricing), [help center](https://www.joinladder.com/help-center/membership-plans-and-pricing).
- **Future:** [Future Pro becomes Future Health Coach](https://future.co/blog/future-pro-fitness-app-becomes-future-health-coach); [personal trainer app page](https://try.future.co/personal-trainer-app).

### Wearables and recovery
- **Whoop:** [membership page](https://www.whoop.com/us/en/membership/) and [Engadget's tier review](https://www.engadget.com/2242774/most-expensive-whoop-membership-life-why-pay/). *Anecdotal* criticism: [r/whoop](https://www.reddit.com/r/whoop/comments/1x0ic4k/extremely_disappointed_with_whoop_after_one_month/).
- **Oura:** [membership support page](https://support.ouraring.com/hc/en-us/articles/4409086524819-Oura-Membership); ring pricing from [Oura's blog](https://ouraring.com/blog/oura-ring-what-to-know-2026/).

### Weight management, classes and endurance
- **Noom:** [Noom Med pricing](https://www.noom.com/med/pricing/); critical coverage: [U.S. News](https://health.usnews.com/best-diet/medication/noom).
- **Peloton:** [Peloton fee-change support article](https://support.onepeloton.com/s/article/Peloton-Membership-Membership-Fee-Changes?language=en_US); third-party: [FrontDeskReview](https://frontdeskreview.com/software/fitness-apps/peloton-app/).
- **Apple Fitness+:** [Apple](https://www.apple.com/apple-fitness-plus/).
- **Strava:** [pricing](https://www.strava.com/pricing).
- **Headspace:** [subscription cost](https://help.headspace.com/hc/en-us/articles/360022693293-What-will-be-the-cost-for-my-subscription-renewal); **Calm:** [Calm blog](https://www.calm.com/blog/best-meditation-apps).

### Open source (GitHub API, checked 2026-12-03)

| Project | License | Stars | Notes |
|---|---|---|---|
| [wger-project/wger](https://github.com/wger-project/wger) | AGPL-3.0 | ~7,300 | "Self hosted FLOSS fitness/workout, nutrition and weight tracker." Closest broad open-source peer. |
| [astashov/liftosaur](https://github.com/astashov/liftosaur) | AGPL-3.0 | ~800 | Weightlifting tracker with scriptable programs. |
| [SamR1/FitTrackee](https://github.com/SamR1/FitTrackee) | AGPL-3.0 | ~1,200 | Self-hosted outdoor activity tracker. |
| [thetahealth/ironm](https://github.com/thetahealth/ironm) | Apache-2.0 | ~200 | Open-source AI fitness coach combining training, food and sleep data. Early-stage peer to study. |
| [ischys-app/Ischys](https://github.com/ischys-app/Ischys) | MIT | ~30 | On-device workout tracker. |

## What users praise and what they complain about (anecdotal patterns)

| Praised | Complained about |
|---|---|
| Fast logging, offline use | Paywalled core features, price creep |
| Clear charts and PRs | Inaccurate food databases |
| Adaptive nutrition that "just works" | Repetitive AI-generated workouts |
| Real human accountability | High coaching cost |
| Not shaming (adherence-neutral design) | Scores (recovery) that don't match how the user feels |
| Data export | Data lock-in, forced subscriptions |

These patterns are drawn from review sites and forum threads cited above and are **anecdotal**.

## The open-source gap

1. No free product ties together **training + nutrition + recovery + mindset** in one coaching loop.
2. Open trackers rarely embed a **transparent coaching method** (progression, deloads, weight-trend nutrition adjustments).
3. **Bring-your-own-LLM** coaching with strict safety rules is nearly absent in open source.
4. **Honest supplement and PED education** is missing; mainstream apps avoid it, forums are unreliable.
5. **Local-first, open data** (plain CSV/JSON/Markdown) is rare, and subscription lock-in is common.

## Recommended positioning for Open Fitness Coach

Free and open core (MIT), local-first, open formats, rule-based coaching engine that works with no AI, optional BYO-key LLM layer, and a documented, reviewable knowledge base. See [`../docs/build-out-plan.md`](../docs/build-out-plan.md).

## Method and limits

- Pricing taken from vendors' pages or search-surfaced snapshots on 2026-12-03; third-party trackers are labeled where used.
- Several vendor sites block automated fetches, so some prices come from third-party summaries and may lag.
- Forum reports are anecdotal and not representative.
- Not exhaustive. Contributions welcome via PR with sources.
