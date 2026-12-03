export type AiProvider = 'openai_compatible' | 'anthropic';

export interface ProviderConfig {
  provider: AiProvider;
  baseUrl?: string;
  model?: string;
  apiKey: string;
}

export interface ChatRequest {
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
}

export const PROVIDER_DEFAULTS: Record<
  AiProvider,
  { label: string; baseUrl: string; model: string; hint: string }
> = {
  openai_compatible: {
    label: 'OpenAI-compatible endpoint',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hint: 'Works with OpenAI, OpenRouter, Groq, Together, Ollama and LM Studio.',
  },
  anthropic: {
    label: 'Anthropic',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-3-5-sonnet-latest',
    hint: 'Uses the Anthropic Messages API directly from the browser.',
  },
};

async function errorText(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.slice(0, 400);
  } catch {
    return '';
  }
}

async function sendOpenAiCompatible(config: ProviderConfig, request: ChatRequest): Promise<string> {
  const base = (config.baseUrl || PROVIDER_DEFAULTS.openai_compatible.baseUrl).replace(/\/+$/, '');
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model || PROVIDER_DEFAULTS.openai_compatible.model,
      messages: [{ role: 'system', content: request.system }, ...request.messages],
      temperature: 0.4,
    }),
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${await errorText(response)}`);
  }
  const data: unknown = await response.json();
  const content = (data as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]
    ?.message?.content;
  if (typeof content !== 'string') throw new Error('The provider returned no message content.');
  return content;
}

async function sendAnthropic(config: ProviderConfig, request: ChatRequest): Promise<string> {
  const base = (config.baseUrl || PROVIDER_DEFAULTS.anthropic.baseUrl).replace(/\/+$/, '');
  const response = await fetch(`${base}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: config.model || PROVIDER_DEFAULTS.anthropic.model,
      max_tokens: 1200,
      system: request.system,
      messages: request.messages,
    }),
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}: ${await errorText(response)}`);
  }
  const data: unknown = await response.json();
  const parts = (data as { content?: { type?: string; text?: string }[] }).content ?? [];
  const text = parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text ?? '')
    .join('');
  if (!text) throw new Error('The provider returned no message content.');
  return text;
}

export async function sendChat(config: ProviderConfig, request: ChatRequest): Promise<string> {
  if (!config.apiKey) throw new Error('Add an API key first.');
  if (config.provider === 'anthropic') return sendAnthropic(config, request);
  return sendOpenAiCompatible(config, request);
}

export async function testConnection(config: ProviderConfig): Promise<string> {
  return sendChat(config, {
    system: 'You are a connection test. Reply with the single word: ready.',
    messages: [{ role: 'user', content: 'Connection test' }],
  });
}
