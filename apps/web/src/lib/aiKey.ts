/**
 * The API key lives in localStorage on this device only. It is never written to
 * IndexedDB, never included in a backup or export, and never sent anywhere
 * except to the provider the person chose.
 */

const PREFIX = 'ofc.aiKey.';

export function getApiKey(provider: string): string | undefined {
  try {
    return window.localStorage.getItem(`${PREFIX}${provider}`) ?? undefined;
  } catch {
    return undefined;
  }
}

export function setApiKey(provider: string, key: string): void {
  try {
    if (key.trim()) window.localStorage.setItem(`${PREFIX}${provider}`, key.trim());
    else window.localStorage.removeItem(`${PREFIX}${provider}`);
  } catch {
    // Storage can be unavailable in private mode; the key then lives only in memory.
  }
}

export function hasApiKey(provider: string): boolean {
  return Boolean(getApiKey(provider));
}
