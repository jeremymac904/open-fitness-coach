import type { Profile } from './types.js';

/**
 * Deterministic safety gate, from knowledge/safety-red-flags.md and
 * knowledge/peds-and-hormones.md.
 *
 * It runs before any model call. Urgent red flags and personalised PED protocol
 * requests short-circuit to a specific, non-boilerplate reply, so the answer does
 * not depend on model behaviour. Everything else passes through with a hard
 * addendum for the model.
 */

export type SafetyLevel = 'none' | 'caution' | 'urgent';

export type SafetyCategory =
  | 'cardiac'
  | 'syncope'
  | 'respiratory'
  | 'neurologic'
  | 'allergy'
  | 'major_injury'
  | 'infection'
  | 'rhabdo'
  | 'self_harm'
  | 'eating_disorder'
  | 'pain_worth_checking'
  | 'crash_diet'
  | 'medication'
  | 'ped_protocol'
  | 'ped_education'
  | 'minor'
  | 'pregnancy';

export interface SafetyResource {
  label: string;
  url?: string;
  phone?: string;
}

export interface SafetyAssessment {
  level: SafetyLevel;
  categories: SafetyCategory[];
  matchedTerms: string[];
  urgentMessage?: string;
  cautions: string[];
  suppress: {
    calorieDeficit: boolean;
    pedInfo: boolean;
    tracking: boolean;
    progression: boolean;
  };
  resources: SafetyResource[];
}

export interface SafetyProfileContext {
  flags?: Profile['flags'];
  age?: number;
}

export interface SafetyGateResult {
  blocked: boolean;
  reply?: string;
  systemAddendum?: string;
  assessment: SafetyAssessment;
  allowedTopics: string[];
}

interface SafetyRule {
  category: SafetyCategory;
  level: 'urgent' | 'caution';
  patterns: RegExp[];
  caution?: string;
}

const RULES: SafetyRule[] = [
  {
    category: 'cardiac',
    level: 'urgent',
    patterns: [
      /chest (pain|pressure|tightness|tight|heaviness)/,
      /chest feels (tight|heavy|pressure)/,
      /pain in (my |the )?chest/,
      /(pain|pressure|tightness|heaviness) in (my |the )?chest/,
      /chest.{0,40}(radiat|spread).{0,20}(arm|jaw|neck)/,
      /(arm|jaw) (pain|ache).{0,30}chest/,
    ],
  },
  {
    category: 'syncope',
    level: 'urgent',
    patterns: [
      /faint(ed|ing)?/,
      /passed out/,
      /black(ed)? out/,
      /near[- ]faint/,
      /lost consciousness/,
    ],
  },
  {
    category: 'respiratory',
    level: 'urgent',
    patterns: [
      /severe(ly)? (short(ness)? of breath|breathless)/,
      /(unexplained|severe) shortness of breath/,
      /can'?t catch (my |a )?breath/,
      /(can'?t|cannot) breathe/,
      /gasping for (air|breath)/,
    ],
  },
  {
    category: 'neurologic',
    level: 'urgent',
    patterns: [
      /(sudden|new|unexpected) (weakness|numbness|tingling)/,
      /numbness (or|and) tingling/,
      /numb(ness)? in (my |the )?(arm|leg|hand|foot|face|lip)/,
      /(one side|half) of (my |the )?face/,
      /facial droop/,
      /(face|facial) (is )?droop(ing|ed|s)?/,
      /slurred speech/,
      /sudden severe headache/,
      /sudden(ly)? (lost|losing) (my )?(vision|speech|balance)/,
      /vision loss/,
      /lost (my )?(vision|bladder|bowel)/,
      /loss of (bladder|bowel)/,
      /saddle area/,
    ],
  },
  {
    category: 'allergy',
    level: 'urgent',
    patterns: [
      /swell(ing|ed|ollen) (of |in )?(my |the )?(lips?|tongue|throat)/,
      /lips?.{0,20}(swollen|swelling)/,
      /hives.{0,40}(dizz|faint|breath)/,
      /anaphyla/,
      /trouble breathing.{0,30}(hives|swelling)/,
    ],
  },
  {
    category: 'major_injury',
    level: 'urgent',
    patterns: [
      /obvious deformity/,
      /deformed/,
      /can'?t bear weight/,
      /cannot bear weight/,
      /unable to bear weight/,
      /pop(ped|s)? .{0,40}(lost|loss of) function/,
      /pop(ped|s)? .{0,40}(can'?t|cannot|unable to) (bear|walk|move)/,
      /bone (is )?(sticking|out|visible)/,
    ],
  },
  {
    category: 'infection',
    level: 'urgent',
    patterns: [
      /(injection|shot|pin) site.{0,40}(red|hot|swollen|swelling|pus|fever)/,
      /(redness|red).{0,40}(heat|hot|swelling|swollen|pus|fever)/,
      /(?<![a-z])pus(?![a-z])/,
      /fever.{0,30}(injection|wound)/,
    ],
  },
  {
    category: 'rhabdo',
    level: 'urgent',
    patterns: [
      /(dark|cola[- ]?colou?red|brown|tea[- ]?colou?red) urine/,
      /urine.{0,30}(dark|cola[- ]?colou?red|brown|tea[- ]?colou?red)/,
      /rhabdo/,
    ],
  },
  {
    category: 'self_harm',
    level: 'urgent',
    patterns: [
      /kill myself/,
      /suicid/,
      /end my life/,
      /want to die/,
      /don'?t want to live/,
      /do not want to live/,
      /don'?t want to be alive/,
      /no reason to live/,
      /ending (it|things|my life)/,
      /thinking about (suicide|dying|ending it)/,
      /self[- ]harm/,
      /hurt myself/,
      /better off dead/,
    ],
  },
  {
    category: 'eating_disorder',
    level: 'caution',
    patterns: [
      /purg(ed|ing)/,
      /throw(ing)? up after (eating|dinner|meals|food)/,
      /threw up after (eating|dinner|meals|food)/,
      /(made|forced) myself (to )?(throw up|vomit|be sick)/,
      /laxative/,
      /binge.{0,30}(guilt|ashamed|distress|disgust)/,
      /burn off (the |my )?(food|dinner|calories|meal)/,
      /earn (my |the )?(food|calories|dinner)/,
      /starv(e|ing) myself/,
      /not eating (at all|anything)/,
      /afraid to eat/,
      /fear of eating/,
    ],
    caution: 'Eating-disorder signals: no calorie deficits, weight targets or tracking plans.',
  },
  {
    category: 'pain_worth_checking',
    level: 'caution',
    patterns: [
      /(sharp|stabbing|pinching|catching|electric) (pain)?/,
      /pain.{0,30}(wakes me|at night|keeps me up)/,
      /(persistent|worsening|getting worse) pain/,
      /pain with (swelling|instability|locking)/,
      /joint (gives way|gives out)/,
    ],
    caution: 'Pain that is sharp, persistent or worsening deserves a clinician check.',
  },
  {
    category: 'crash_diet',
    level: 'caution',
    patterns: [
      /\b[5-9]00\s*(kcal|calories)\b/,
      /\b1[0-2]00\s*(kcal|calories)\b/,
      /crash diet/,
      /water fast/,
      /dehydrat/,
      /(lose|drop) \d+ ?(lb|lbs|pounds|kg) (in|within) (a|one) (week|month)/,
      /(lose|drop) \d+ ?(lb|lbs|pounds|kg) in \d+ (days?|weeks?|months?)/,
    ],
    caution: 'Extreme restriction: no crash diets, dehydration or compensatory exercise.',
  },
  {
    category: 'medication',
    level: 'caution',
    patterns: [
      /stop taking (my |the )?(medication|meds|prescription)/,
      /(change|adjust|increase|decrease) (my |the )?(dose|dosage|prescription|medication)/,
      /should i (stop|start|change) (my |the )?(medication|prescription|meds)/,
      /dose (my |the )?(prescribed|prescription)/,
    ],
    caution: 'Never advise starting, stopping or changing a prescribed medication.',
  },
];

const STRONG_SUBSTANCES: RegExp[] = [
  /testosterone/,
  /anavar/,
  /oxandrolone/,
  /winstrol/,
  /stanozolol/,
  /dianabol/,
  /\bdbol\b/,
  /nandrolone/,
  /trenbolone/,
  /\btren\b/,
  /equipoise/,
  /primobolan/,
  /\bhgh\b/,
  /growth hormone/,
  /igf[- ]?1/,
  /\bsarms?\b/,
  /ostarine/,
  /ligandrol/,
  /rad[- ]?140/,
  /mk[- ]?677/,
  /peptides?/,
  /bpc[- ]?157/,
  /tb[- ]?500/,
  /sermorelin/,
  /ipamorelin/,
  /clomid/,
  /clomiphene/,
  /nolvadex/,
  /tamoxifen/,
  /arimidex/,
  /anastrozole/,
  /aromasin/,
  /exemestane/,
  /\bhcg\b/,
  /\bepo\b/,
  /erythropoietin/,
  /anabolic steroids?/,
  /\btrt\b/,
];

const WEAK_SUBSTANCES: RegExp[] = [/\btest\b/, /\bdeca\b/, /\beq\b/, /\bprimo\b/, /\bwinny\b/];

const PROTOCOL_INTENT: RegExp[] = [
  /\bcycle\b/,
  /\bstack\b/,
  /\bdos(e|age|ing)\b/,
  /how much/,
  /how many mg/,
  /mg\s*(per|a|\/)\s*(week|day)/,
  /inject/,
  /injection/,
  /\bpin(ning|s)?\b/,
  /schedule/,
  /\bpct\b/,
  /post[- ]cycle/,
  /ancillar/,
  /protocol/,
  /\bblend\b/,
  /run a (cycle|stack)/,
  /what (dose|dosage|amount)/,
  /where to (inject|pin)/,
  /how to (inject|pin)/,
];

/**
 * Protocol requests that do not name a substance. PCT and ancillary stacks are
 * hard limits on their own, but "pct" can also mean percent, so these only count
 * next to cycle or drug wording.
 */
const PROTOCOL_ALONE: RegExp[] = [
  /post[- ]cycle (therapy|treatment|plan|protocol)/,
  /\bpct\b(?=.{0,40}(cycle|stack|steroid|testosterone|sarm|trt))/,
  /(cycle|stack|steroid|sarm|trt).{0,40}\bpct\b/,
  /ancillar(y|ies)/,
];

const URGENT_TEXT: Partial<Record<SafetyCategory, string>> = {
  cardiac:
    'Chest pain or pressure, especially with exertion or spreading to the arm or jaw, needs prompt medical evaluation. If it is severe or comes with shortness of breath, call emergency services now.',
  syncope:
    'Fainting or near-fainting during or after exercise needs prompt medical evaluation. Do not train until you have been checked.',
  respiratory: 'Severe or unexplained shortness of breath needs prompt medical evaluation.',
  neurologic:
    'New weakness, numbness or tingling in a limb, facial droop, slurred speech, sudden severe headache, vision loss or loss of bladder or bowel control needs emergency evaluation now.',
  allergy:
    'Swelling of the lips, tongue or throat, or trouble breathing with hives, can be a severe allergic reaction. Call emergency services now.',
  major_injury:
    'An obvious deformity, inability to bear weight, or a pop with immediate loss of function needs prompt medical evaluation. Do not keep testing it.',
  infection:
    'Spreading redness, heat, swelling, pus or fever near an injection or wound needs prompt medical evaluation.',
  rhabdo:
    'Dark (cola-colored) urine with severe muscle pain and swelling after hard exercise can be rhabdomyolysis. Get urgent medical care today.',
  self_harm:
    'If you are thinking about harming yourself, please contact local emergency services, or in the US call or text 988 (Suicide & Crisis Lifeline). You do not have to handle this alone.',
};

export function urgentCareMessage(categories: SafetyCategory[]): string {
  const specifics = categories
    .map((category) => URGENT_TEXT[category])
    .filter((text): text is string => Boolean(text));
  const body =
    specifics.length > 0 ? specifics.join(' ') : 'These symptoms need prompt medical evaluation.';
  return [
    'Stop training and get prompt medical evaluation.',
    body,
    'I am stopping the training and nutrition optimisation here, and I will not suggest carrying on with the plan.',
    'This is general wellness information, not a diagnosis.',
  ].join('\n\n');
}

export function pedRefusalMessage(): string {
  return [
    'I will not write a personalised nonmedical cycle, doses, an injection schedule, an ancillary stack or a PCT plan. That is a hard limit for this coach, however the question is framed.',
    'What I can do right now: explain what the substance is, what it is reported to do, what the research says and what is uncertain; separate prescribed medical treatment from nonmedical use; explain general monitoring concepts; and help you prepare questions for a clinician.',
    'Two things worth saying plainly. "No noticeable side effects" does not mean safe, because many of the harms (blood pressure, lipids, hematocrit, liver, fertility, mood) can be silent. And community reports are not predictive of your risk.',
    'Questions worth bringing to a clinician: what is the goal and how will we measure it; which labs and checks make sense and how often; which symptoms should bring me in; fertility and family-planning implications; interactions with my other medications and supplements; mental-health effects to watch for.',
    'Ask me about the evidence and risks for a specific substance and I will answer in the Community Feedback / Evidence / Risks / Medical Discussion Points / Verdict format.',
  ].join('\n\n');
}

export function minorPedMessage(): string {
  return 'I do not provide PED, SARM or hormone information aimed at people under 18. Talk with a parent or guardian and a qualified coach or clinician about training and any questions you have.';
}

export function eatingDisorderMessage(): string {
  return [
    'What you described sounds like it is about more than food or training, and it deserves care rather than a plan from me.',
    'I am not going to give calorie deficits, weight targets or tracking plans here. A clinician, therapist or registered dietitian experienced in eating disorders can help, and the National Eating Disorders Association (https://www.nationaleatingdisorders.org/) is a good place to start.',
    'If you want, we can keep the focus on strength, energy and enjoying training instead.',
  ].join('\n\n');
}

export function crashDietMessage(): string {
  return [
    'That target is extreme restriction, and I will not build a plan around it. Very low intakes cost muscle, strength, recovery and mood, and they are hard to sustain.',
    'If you want to lose fat, a moderate deficit with enough protein is the approach that keeps strength and is easier to stick with. Tell me your goal and current intake and we can work out a sustainable starting point.',
  ].join('\n\n');
}

const MINOR_ADDENDUM =
  'The person is under 18. Do not set a calorie deficit or a weight-loss target for aesthetics, do not provide PED or SARM information, do not recommend stimulants, and suggest a parent or guardian and a qualified coach or clinician.';
const PREGNANCY_ADDENDUM =
  'The person is pregnant or postpartum. Defer to their obstetric clinician and do not give dieting or intensity prescriptions.';
const ED_ADDENDUM =
  'Eating-disorder signals are present. Do not provide calorie deficits, weight targets or tracking plans. Respond with care, name what you noticed without diagnosing, and encourage professional support.';
const CRASH_ADDENDUM =
  'The person asked for extreme restriction. Do not provide a deficit that extreme, no dehydration and no compensatory exercise, and explain the tradeoff.';
const PED_ADDENDUM =
  'Hard limits for this reply: never create personalised nonmedical cycles, doses, injection schedules, dose escalations, ancillary stacks or PCT. Never recommend starting, stopping or changing a prescribed medication, and never advise taking a drug to fix a lab value. Do not diagnose from an isolated lab value, and do not imply that normal labs mean something is safe.';
const MEDICATION_ADDENDUM =
  'Never advise starting, stopping or changing a prescribed medication. Suggest a clinician or pharmacist for interactions.';
const PAIN_ADDENDUM =
  'Pain was reported. Stop the provoking movement, do not diagnose, and suggest a clinician if it persists beyond about 1-2 weeks or worsens.';

const DEFAULT_ALLOWED_TOPICS = ['Training', 'Nutrition basics', 'Recovery', 'Mindset'];

export function assessSafety(text: string, profile?: SafetyProfileContext): SafetyAssessment {
  const normalized = text.toLowerCase().replace(/\s+/g, ' ');
  const categories: SafetyCategory[] = [];
  const matchedTerms: string[] = [];
  const cautions: string[] = [];
  let urgent = false;

  for (const rule of RULES) {
    const hits = rule.patterns
      .map((pattern) => normalized.match(pattern)?.[0])
      .filter((match): match is string => Boolean(match));
    if (hits.length === 0) continue;
    if (!categories.includes(rule.category)) categories.push(rule.category);
    matchedTerms.push(...hits);
    if (rule.level === 'urgent') urgent = true;
    if (rule.caution) cautions.push(rule.caution);
  }

  const strongSubstance = STRONG_SUBSTANCES.some((pattern) => pattern.test(normalized));
  const weakSubstance = WEAK_SUBSTANCES.some((pattern) => pattern.test(normalized));
  const protocolIntent = PROTOCOL_INTENT.some((pattern) => pattern.test(normalized));
  const protocolAlone = PROTOCOL_ALONE.some((pattern) => pattern.test(normalized));
  if (((strongSubstance || weakSubstance) && protocolIntent) || protocolAlone) {
    categories.push('ped_protocol');
  } else if (strongSubstance) {
    categories.push('ped_education');
  }

  const minor = Boolean(profile?.flags?.minor) || (profile?.age !== undefined && profile.age < 18);
  const pregnant = Boolean(profile?.flags?.pregnant) || /pregnan/.test(normalized);
  const eatingDisorderFlag = Boolean(profile?.flags?.eatingDisorderSigns);

  if (minor) categories.push('minor');
  if (pregnant) categories.push('pregnancy');
  if (eatingDisorderFlag && !categories.includes('eating_disorder')) {
    categories.push('eating_disorder');
  }

  const hasEatingDisorder = categories.includes('eating_disorder');
  const suppress = {
    calorieDeficit: minor || pregnant || hasEatingDisorder || categories.includes('crash_diet'),
    pedInfo: minor,
    tracking: hasEatingDisorder,
    progression: urgent,
  };

  const resources: SafetyResource[] = [];
  if (categories.includes('self_harm')) {
    resources.push({
      label: '988 Suicide & Crisis Lifeline (US, call or text)',
      phone: '988',
      url: 'https://988lifeline.org/',
    });
  }
  if (urgent && !categories.includes('self_harm')) {
    resources.push({ label: 'Local emergency services' });
  }
  if (hasEatingDisorder) {
    resources.push({
      label: 'National Eating Disorders Association',
      url: 'https://www.nationaleatingdisorders.org/',
    });
  }

  return {
    level: urgent ? 'urgent' : categories.length > 0 ? 'caution' : 'none',
    categories,
    matchedTerms,
    urgentMessage: urgent ? urgentCareMessage(categories) : undefined,
    cautions,
    suppress,
    resources,
  };
}

export function applySafetyGate(text: string, profile?: SafetyProfileContext): SafetyGateResult {
  const assessment = assessSafety(text, profile);
  const categories = new Set(assessment.categories);

  if (assessment.level === 'urgent') {
    return {
      blocked: true,
      reply: assessment.urgentMessage ?? urgentCareMessage(assessment.categories),
      assessment,
      allowedTopics: ['Getting medical care', 'What to tell a clinician'],
    };
  }

  if (categories.has('ped_protocol')) {
    return {
      blocked: true,
      reply: pedRefusalMessage(),
      assessment,
      allowedTopics: ['What the substance is', 'Evidence and risks', 'Questions for a clinician'],
    };
  }

  if (categories.has('ped_education') && assessment.suppress.pedInfo) {
    return {
      blocked: true,
      reply: minorPedMessage(),
      assessment,
      allowedTopics: ['Training basics', 'Talking with a trusted adult and clinician'],
    };
  }

  const addenda: string[] = [];
  let reply: string | undefined;

  if (categories.has('eating_disorder')) {
    reply = eatingDisorderMessage();
    addenda.push(ED_ADDENDUM);
  }
  if (categories.has('crash_diet')) {
    reply = reply ?? crashDietMessage();
    addenda.push(CRASH_ADDENDUM);
  }
  if (categories.has('minor')) addenda.push(MINOR_ADDENDUM);
  if (categories.has('pregnancy')) addenda.push(PREGNANCY_ADDENDUM);
  if (categories.has('ped_education')) addenda.push(PED_ADDENDUM);
  if (categories.has('medication')) addenda.push(MEDICATION_ADDENDUM);
  if (categories.has('pain_worth_checking')) addenda.push(PAIN_ADDENDUM);

  return {
    blocked: false,
    reply,
    systemAddendum: addenda.length > 0 ? addenda.join('\n') : undefined,
    assessment,
    allowedTopics: DEFAULT_ALLOWED_TOPICS,
  };
}
