import { useEffect, useRef, useState, useCallback } from 'react';

// ── Storage helpers ─────────────────────────────────────────
export function storeTokenResponse(data, kcUrl, clientId) {
  const { access_token, refresh_token, expires_in = 300, refresh_expires_in = 1800 } = data;
  localStorage.setItem('api_token',              access_token);
  localStorage.setItem('kc_refresh_token',       refresh_token ?? '');
  localStorage.setItem('kc_token_expires_at',    String(Date.now() + expires_in * 1000));
  localStorage.setItem('kc_refresh_expires_at',  String(Date.now() + refresh_expires_in * 1000));
  if (kcUrl)    localStorage.setItem('kc_url',       kcUrl);
  if (clientId) localStorage.setItem('kc_client_id', clientId);
}

export function getTokenMeta() {
  return {
    expiresAt:        Number(localStorage.getItem('kc_token_expires_at')   || 0),
    refreshExpiresAt: Number(localStorage.getItem('kc_refresh_expires_at') || 0),
    refreshToken:     localStorage.getItem('kc_refresh_token') ?? '',
    kcUrl:            localStorage.getItem('kc_url')           ?? '',
    clientId:         localStorage.getItem('kc_client_id')     ?? '',
  };
}

// ── Core refresh call ───────────────────────────────────────
export async function doRefreshToken() {
  const { kcUrl, clientId, refreshToken, refreshExpiresAt } = getTokenMeta();

  if (!kcUrl || !clientId || !refreshToken) {
    throw new Error('No refresh token stored — please log in from Settings.');
  }
  if (refreshExpiresAt && Date.now() > refreshExpiresAt) {
    throw new Error('Refresh token has also expired — please log in again from Settings.');
  }

  const body = new URLSearchParams({
    grant_type:    'refresh_token',
    client_id:     clientId,
    refresh_token: refreshToken,
  });

  const res  = await fetch(kcUrl, {
    method:  'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:    body.toString(),
  });
  const data = await res.json();
  if (!res.ok) throw data;

  storeTokenResponse(data, kcUrl, clientId);
  return data;
}

// ── React hook ──────────────────────────────────────────────
// Refreshes the access token 60 s before it expires.
// Call scheduleRefresh() again after a manual login to re-arm.
const REFRESH_BEFORE_MS = 60_000; // refresh 60s before expiry

export function useAutoTokenRefresh(onRefreshed) {
  const timerRef = useRef(null);
  const [status,      setStatus]      = useState(null); // null | 'refreshing' | 'ok' | 'error'
  const [lastAt,      setLastAt]      = useState(null);
  const [errorMsg,    setErrorMsg]    = useState(null);
  const [nextRefresh, setNextRefresh] = useState(null); // Date of scheduled refresh

  const scheduleRefresh = useCallback(() => {
    clearTimeout(timerRef.current);
    const { expiresAt, refreshToken } = getTokenMeta();
    if (!expiresAt || !refreshToken) return; // nothing stored yet

    const delay = Math.max(0, expiresAt - Date.now() - REFRESH_BEFORE_MS);
    setNextRefresh(new Date(Date.now() + delay));

    timerRef.current = setTimeout(async () => {
      setStatus('refreshing');
      setErrorMsg(null);
      try {
        const data = await doRefreshToken();
        setStatus('ok');
        setLastAt(new Date());
        onRefreshed?.(data);
        scheduleRefresh(); // arm for next cycle
      } catch (e) {
        setStatus('error');
        setErrorMsg(e?.error_description ?? e?.message ?? JSON.stringify(e));
      }
    }, delay);
  }, [onRefreshed]);

  useEffect(() => {
    scheduleRefresh();
    return () => clearTimeout(timerRef.current);
  }, []);

  return { status, lastAt, errorMsg, nextRefresh, scheduleRefresh };
}
