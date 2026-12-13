// One-time cleanup for browser versions that persisted bearer tokens.
export function clearLegacyTokens() {
  for (const storage of [sessionStorage, localStorage]) {
    storage.removeItem('access_token');
    storage.removeItem('refresh_token');
  }
}
