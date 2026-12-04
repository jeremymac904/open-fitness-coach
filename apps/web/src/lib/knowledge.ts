import type { CoachMode } from '@ofc/core';

/**
 * The knowledge base and prompt pack are bundled into the app as text, straight
 * from knowledge/ and prompts/ in the repository, so there is one source of
 * truth and no network fetch at runtime.
 */

const knowledgeFiles = import.meta.glob('../../../../knowledge/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const promptFiles = import.meta.glob('../../../../prompts/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function promptByName(name: string): string {
  const entry = Object.entries(promptFiles).find(([path]) => path.endsWith(`/${name}`));
  return entry?.[1] ?? '';
}

function cleanPrompt(text: string): string {
  return text
    .replace(/^# .*\n+/, '')
    .replace(/^> .*\n+/gm, '')
    .replace(/^---\n+/gm, '')
    .trim();
}

export interface PromptOptions {
  coachName: string;
  voice: string;
  variant: 'full' | 'compact';
  mode: CoachMode;
}

export function buildSystemPrompt(options: PromptOptions): string {
  const base =
    options.variant === 'compact'
      ? cleanPrompt(promptByName('coach-system-prompt-compact.md'))
      : cleanPrompt(promptByName('coach-system-prompt.md'));
  const modeAddOn =
    options.mode === 'live_session'
      ? cleanPrompt(promptByName('live-session-mode.md'))
      : options.mode === 'weekly_review'
        ? cleanPrompt(promptByName('weekly-review-mode.md'))
        : '';
  return [base, modeAddOn]
    .filter(Boolean)
    .join('\n\n')
    .replaceAll('{{coach_name}}', options.coachName)
    .replaceAll('{{voice}}', options.voice);
}

export interface KnowledgeChunk {
  id: string;
  doc: string;
  heading: string;
  text: string;
  tokens: Map<string, number>;
}

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'you',
  'your',
  'are',
  'was',
  'were',
  'have',
  'has',
  'had',
  'not',
  'but',
  'from',
  'they',
  'them',
  'their',
  'there',
  'about',
  'into',
  'when',
  'what',
  'how',
  'why',
  'can',
  'should',
  'would',
  'could',
  'will',
  'just',
  'like',
  'than',
  'then',
  'also',
  'its',
  'our',
  'out',
  'use',
  'using',
  'one',
  'two',
  'any',
  'all',
  'more',
  'most',
  'some',
  'such',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

function countTokens(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokenize(text)) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

function chunkDocument(path: string, text: string): KnowledgeChunk[] {
  const doc = path.split('/').pop()?.replace(/\.md$/, '') ?? path;
  const lines = text.split('\n');
  const chunks: KnowledgeChunk[] = [];
  let heading = doc;
  let buffer: string[] = [];

  const flush = () => {
    const body = buffer.join('\n').trim();
    if (body.length > 40) {
      chunks.push({
        id: `${doc}#${heading}`,
        doc,
        heading,
        text: body,
        tokens: countTokens(`${heading} ${body}`),
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    if (line.startsWith('## ')) {
      flush();
      heading = line.slice(3).trim();
      continue;
    }
    if (line.startsWith('# ')) continue;
    buffer.push(line);
  }
  flush();
  return chunks;
}

export const KNOWLEDGE_CHUNKS: KnowledgeChunk[] = Object.entries(knowledgeFiles).flatMap(
  ([path, text]) => chunkDocument(path, text),
);

const DOC_FREQUENCY: Map<string, number> = (() => {
  const frequency = new Map<string, number>();
  for (const chunk of KNOWLEDGE_CHUNKS) {
    for (const token of chunk.tokens.keys()) {
      frequency.set(token, (frequency.get(token) ?? 0) + 1);
    }
  }
  return frequency;
})();

/** Keyword retrieval over the bundled knowledge base: the top few relevant sections. */
export function retrieveKnowledge(query: string, limit = 3, maxChars = 4000): KnowledgeChunk[] {
  const queryTokens = [...countTokens(query).keys()];
  if (queryTokens.length === 0) return [];
  const total = KNOWLEDGE_CHUNKS.length;

  const scored = KNOWLEDGE_CHUNKS.map((chunk) => {
    let score = 0;
    for (const token of queryTokens) {
      const tf = chunk.tokens.get(token);
      if (!tf) continue;
      const df = DOC_FREQUENCY.get(token) ?? 1;
      score += (1 + Math.log(tf)) * Math.log(1 + total / df);
    }
    const length = [...chunk.tokens.values()].reduce((sum, value) => sum + value, 0) || 1;
    return { chunk, score: score / Math.sqrt(length) };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id));

  const picked: KnowledgeChunk[] = [];
  let chars = 0;
  for (const entry of scored) {
    if (picked.length >= limit) break;
    if (chars + entry.chunk.text.length > maxChars) continue;
    picked.push(entry.chunk);
    chars += entry.chunk.text.length;
  }
  return picked;
}

export function knowledgeDocNames(): string[] {
  return [...new Set(KNOWLEDGE_CHUNKS.map((chunk) => chunk.doc))].sort();
}
