import {
  applySafetyGate,
  newId,
  todayIso,
  type ChatMessage,
  type CoachMode,
  type Settings,
} from '@ofc/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Banner, Button, Card, Eyebrow, Field, inputClass } from '../../components/ui';
import { PROVIDER_DEFAULTS, sendChat, testConnection, type AiProvider } from '../../lib/ai';
import { getApiKey, setApiKey } from '../../lib/aiKey';
import { buildCoachContext } from '../../lib/coachContext';
import { db } from '../../lib/db';
import { useActiveProgram, useProfile, useSettings } from '../../lib/hooks';
import { buildSystemPrompt, retrieveKnowledge } from '../../lib/knowledge';
import { saveSettings } from '../../lib/repo';

const MODES: { value: CoachMode; label: string; hint: string }[] = [
  { value: 'general', label: 'General', hint: 'Questions, planning, stalls' },
  { value: 'live_session', label: 'Live session', hint: 'One exercise at a time' },
  { value: 'weekly_review', label: 'Weekly review', hint: 'What improved, stalled, next target' },
];

function toModelMessages(list: ChatMessage[]): { role: 'user' | 'assistant'; content: string }[] {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const message of list) {
    if (message.role === 'system') continue;
    const last = out.at(-1);
    if (last && last.role === message.role) {
      last.content = `${last.content}\n\n${message.content}`;
    } else {
      out.push({ role: message.role, content: message.content });
    }
  }
  if (out[0]?.role === 'assistant') out.shift();
  return out;
}

function ProviderSetup({ settings, onSaved }: { settings: Settings; onSaved: () => void }) {
  const provider = settings.ai?.provider ?? 'openai_compatible';
  const [baseUrl, setBaseUrl] = useState(
    settings.ai?.baseUrl ?? PROVIDER_DEFAULTS[provider].baseUrl,
  );
  const [model, setModel] = useState(settings.ai?.model ?? PROVIDER_DEFAULTS[provider].model);
  const [key, setKey] = useState(getApiKey(provider) ?? '');
  const [status, setStatus] = useState<string>();
  const [busy, setBusy] = useState(false);

  const chooseProvider = async (next: AiProvider) => {
    await saveSettings({
      ...settings,
      ai: {
        provider: next,
        baseUrl: PROVIDER_DEFAULTS[next].baseUrl,
        model: PROVIDER_DEFAULTS[next].model,
      },
    });
    setBaseUrl(PROVIDER_DEFAULTS[next].baseUrl);
    setModel(PROVIDER_DEFAULTS[next].model);
    setKey(getApiKey(next) ?? '');
  };

  const save = async () => {
    setApiKey(provider, key);
    await saveSettings({ ...settings, ai: { provider, baseUrl, model } });
    setStatus('Saved on this device.');
    onSaved();
  };

  const test = async () => {
    setBusy(true);
    setStatus(undefined);
    try {
      const reply = await testConnection({ provider, baseUrl, model, apiKey: key });
      setStatus(`Connection works: ${reply.slice(0, 60)}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <Eyebrow>Provider</Eyebrow>
      <Field label="Which model provider">
        <select
          className={inputClass}
          value={provider}
          onChange={(event) => void chooseProvider(event.target.value as AiProvider)}
        >
          {(Object.keys(PROVIDER_DEFAULTS) as AiProvider[]).map((option) => (
            <option key={option} value={option}>
              {PROVIDER_DEFAULTS[option].label}
            </option>
          ))}
        </select>
      </Field>
      <p className="text-xs text-steel">{PROVIDER_DEFAULTS[provider].hint}</p>

      <Field label="Base URL">
        <input
          className={inputClass}
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
        />
      </Field>
      <Field label="Model">
        <input
          className={inputClass}
          value={model}
          onChange={(event) => setModel(event.target.value)}
        />
      </Field>
      <Field
        label="API key"
        hint="Stored only in this browser. Never exported, never sent anywhere else."
      >
        <input
          className={inputClass}
          type="password"
          autoComplete="off"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder="Paste your key"
        />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button onClick={save}>Save</Button>
        <Button variant="secondary" onClick={test} disabled={busy || !key}>
          {busy ? 'Testing…' : 'Test connection'}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setApiKey(provider, '');
            setKey('');
            setStatus('Key removed from this device.');
            onSaved();
          }}
        >
          Remove key
        </Button>
      </div>
      {status ? <p className="text-xs text-steel">{status}</p> : null}
    </Card>
  );
}

export function CoachScreen() {
  const settings = useSettings();
  const profile = useProfile();
  const program = useActiveProgram();
  const messages = useLiveQuery(() => db.chatMessages.orderBy('createdAt').toArray(), []);
  const logs = useLiveQuery(() => db.workoutLogs.toArray(), []);
  const sets = useLiveQuery(() => db.setLogs.toArray(), []);
  const checkIns = useLiveQuery(() => db.checkIns.toArray(), []);
  const [mode, setMode] = useState<CoachMode>('general');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [showSetup, setShowSetup] = useState(false);
  const [keyVersion, setKeyVersion] = useState(0);

  const provider = settings?.ai?.provider ?? 'openai_compatible';
  const apiKey = useMemo(() => getApiKey(provider), [provider, keyVersion]);

  if (!settings || !profile || !messages || !logs || !sets || !checkIns) {
    return <p className="text-sm text-steel">Loading…</p>;
  }

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setBusy(true);
    setError(undefined);

    const userMessage: ChatMessage = {
      id: newId('msg'),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
      mode,
    };
    await db.chatMessages.put(userMessage);

    // The safety gate runs before any model call.
    const gate = applySafetyGate(text, { flags: profile.flags, age: profile.age });
    if (gate.blocked) {
      await db.chatMessages.put({
        id: newId('msg'),
        role: 'assistant',
        content: gate.reply ?? '',
        createdAt: new Date().toISOString(),
        mode,
        safetyLevel: gate.assessment.level,
      });
      setBusy(false);
      return;
    }
    if (gate.reply) {
      await db.chatMessages.put({
        id: newId('msg'),
        role: 'assistant',
        content: gate.reply,
        createdAt: new Date().toISOString(),
        mode,
        safetyLevel: gate.assessment.level,
      });
    }

    // Safety answers never need a key. Everything else does.
    if (!apiKey) {
      setError('Add an API key to chat with the coach. Safety messages are answered without one.');
      setBusy(false);
      return;
    }

    try {
      const chunks = retrieveKnowledge(text);
      const context = buildCoachContext({
        profile,
        program: program ?? undefined,
        workoutLogs: logs,
        setLogs: sets,
        checkIns,
        unit: settings.units.weight,
        today: todayIso(),
      });
      const system = [
        buildSystemPrompt({
          coachName: settings.coachName,
          voice: settings.voice,
          variant: settings.promptVariant,
          mode,
        }),
        context,
        chunks.length > 0
          ? `## Knowledge base sections retrieved for this message\n${chunks
              .map((chunk) => `### ${chunk.doc}: ${chunk.heading}\n${chunk.text}`)
              .join('\n\n')}`
          : '',
        gate.systemAddendum ?? '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const reply = await sendChat(
        {
          provider,
          baseUrl: settings.ai?.baseUrl,
          model: settings.ai?.model,
          apiKey: apiKey ?? '',
        },
        { system, messages: toModelMessages([...messages, userMessage]) },
      );

      await db.chatMessages.put({
        id: newId('msg'),
        role: 'assistant',
        content: reply,
        createdAt: new Date().toISOString(),
        mode,
        safetyLevel: gate.assessment.level,
        retrievedDocs: chunks.map((chunk) => chunk.id),
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <Eyebrow>Bring your own key</Eyebrow>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Coach</h1>
        </div>
        <button
          type="button"
          onClick={() => setShowSetup(!showSetup)}
          className="text-xs text-steel underline"
        >
          {showSetup ? 'Close settings' : 'Provider settings'}
        </button>
      </div>

      <Banner tone="info">
        <p>
          Your key, profile and logs stay on this device. The only request that leaves is the one
          you send to the provider you chose, and it carries the coach prompt, your local context
          and the knowledge sections it retrieved.
        </p>
      </Banner>

      {showSetup || !apiKey ? (
        <ProviderSetup settings={settings} onSaved={() => setKeyVersion((value) => value + 1)} />
      ) : null}

      <div className="grid grid-cols-3 gap-2">
        {MODES.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setMode(option.value)}
            aria-pressed={mode === option.value}
            className={`rounded-lg border px-2 py-2 text-left ${
              mode === option.value
                ? 'border-iron bg-iron text-chalk'
                : 'border-line bg-paper hover:bg-chalk'
            }`}
          >
            <span className="block text-xs font-medium">{option.label}</span>
            <span
              className={`block text-[11px] ${mode === option.value ? 'text-chalk/80' : 'text-steel'}`}
            >
              {option.hint}
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {messages.length === 0 ? (
          <Card className="space-y-2">
            <p className="text-sm font-medium">Ask the coach anything</p>
            <p className="text-sm text-steel">
              It follows the method in the knowledge base, uses your profile and logs as context,
              and stops for red flags before it answers.
            </p>
          </Card>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={message.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
            >
              <div
                className={`max-w-[85%] rounded-lg border p-3 text-sm ${
                  message.role === 'user'
                    ? 'border-iron bg-iron text-chalk'
                    : message.safetyLevel === 'urgent'
                      ? 'border-signal bg-signal/10'
                      : 'border-line bg-paper'
                }`}
              >
                <p className="whitespace-pre-line">{message.content}</p>
                {message.retrievedDocs && message.retrievedDocs.length > 0 ? (
                  <p className="mt-2 text-[11px] text-steel">
                    From the knowledge base: {message.retrievedDocs.join(', ')}
                  </p>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>

      {error ? (
        <Banner tone="caution" title="The request failed">
          <p>{error}</p>
        </Banner>
      ) : null}

      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          className={`${inputClass} min-h-24 py-2`}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask about training, food, recovery, a stall, or a specific lift"
        />
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={async () => {
              await db.chatMessages.clear();
            }}
            className="text-xs text-steel underline"
          >
            Clear chat
          </button>
          <Button type="submit" disabled={busy || !input.trim()}>
            {busy ? 'Thinking…' : 'Send'}
          </Button>
        </div>
      </form>
    </div>
  );
}
