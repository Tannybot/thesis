const accessKey = 'access_token';
const refreshKey = 'refresh_token';

export function getAccessToken() {
  return sessionStorage.getItem(accessKey) || localStorage.getItem(accessKey);
}

export function clearAuthTokens() {
  for (const storage of [sessionStorage, localStorage]) {
    storage.removeItem(accessKey);
    storage.removeItem(refreshKey);
  }
}

export function saveAuthTokens(accessToken: string, refreshToken: string, remember: boolean) {
  clearAuthTokens();
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(accessKey, accessToken);
  storage.setItem(refreshKey, refreshToken);
}
