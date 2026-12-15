const PLAYER_TOKEN_KEY = 'takzero_player_token';

/**
 * Returns a persistent anonymous device token used by the server to prevent nickname impersonation.
 */
export function getOrCreatePlayerToken(): string {
  try {
    const existing = localStorage.getItem(PLAYER_TOKEN_KEY);
    if (existing && existing.length >= 12) return existing;

    const fresh =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `tk_${crypto.randomUUID().replace(/-/g, '')}`
        : `tk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;

    localStorage.setItem(PLAYER_TOKEN_KEY, fresh);
    return fresh;
  } catch {
    return `tk_ephemeral_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
}
