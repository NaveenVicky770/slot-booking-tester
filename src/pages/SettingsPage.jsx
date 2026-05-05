import { useState, useEffect } from 'react';
import { storeTokenResponse } from '../tokenRefresh';
import { API_ENVIRONMENTS, buildApiUrl, getApiBase, getApiEnv } from '../apiConfig';

const KC_DEFAULTS = {
  url: 'https://v2.dev.keycloak.iudx.io/auth/realms/iudx-v2/protocol/openid-connect/token',
  clientId: 'angular-client',
  username: 'vamsi.naik@datakaveri.org',
  password: 'Vamsi@123',
};

function TokenCountdown({ expiresAt }) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    const tick = () => {
      const secs = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
      setRemaining(secs);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  const pct = Math.min(100, Math.round((remaining / 300) * 100));
  const color = remaining > 120 ? 'var(--success)' : remaining > 60 ? 'var(--warning)' : 'var(--danger)';

  if (remaining === 0) return <span style={{ color: 'var(--danger)', fontSize: 12 }}>⚠️ Token expired</span>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 12, color }}>
        Token expires in: <strong>{Math.floor(remaining / 60)}m {remaining % 60}s</strong>
      </span>
      <div style={{ height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.1)', overflow: 'hidden', width: 200 }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 999, transition: 'width 1s linear' }} />
      </div>
    </div>
  );
}

export default function SettingsPage({ onTokenRefreshed }) {
  // API config
  const [apiEnv, setApiEnv] = useState(getApiEnv);
  const [base, setBase] = useState(getApiBase);
  const [token, setToken] = useState(localStorage.getItem('api_token') || '');
  const [saved, setSaved] = useState(false);

  // Keycloak fetcher
  const [kcUrl, setKcUrl] = useState(localStorage.getItem('kc_url') || KC_DEFAULTS.url);
  const [kcClientId, setKcClientId] = useState(localStorage.getItem('kc_client_id') || KC_DEFAULTS.clientId);
  const [kcUsername, setKcUsername] = useState(localStorage.getItem('kc_username') || KC_DEFAULTS.username);
  const [kcPassword, setKcPassword] = useState(KC_DEFAULTS.password);
  const [fetching, setFetching] = useState(false);
  const [kcError, setKcError] = useState(null);
  const [kcInfo, setKcInfo] = useState(null); // { email, name, expiresAt, scope }
  const [showPassword, setShowPassword] = useState(false);

  const save = () => {
    localStorage.setItem('api_env', apiEnv);
    localStorage.setItem('api_base', base.trim());
    localStorage.setItem('api_token', token.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const selectApiEnv = (envId) => {
    setApiEnv(envId);
    setBase(API_ENVIRONMENTS[envId].base);
    setSaved(false);
  };

  const fetchToken = async () => {
    setFetching(true);
    setKcError(null);
    setKcInfo(null);

    // Persist KC config (not password)
    localStorage.setItem('kc_url', kcUrl);
    localStorage.setItem('kc_client_id', kcClientId);
    localStorage.setItem('kc_username', kcUsername);

    const body = new URLSearchParams({
      grant_type: 'password',
      client_id: kcClientId,
      username: kcUsername,
      password: kcPassword,
    });

    try {
      const res = await fetch(kcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      const data = await res.json();
      if (!res.ok) {
        setKcError(JSON.stringify(data, null, 2));
        return;
      }

      const { access_token, expires_in, refresh_expires_in, scope } = data;

      // Persist tokens + expiry via shared utility (also saves refresh_token)
      storeTokenResponse(data, kcUrl, kcClientId);

      // Decode JWT payload for display
      let email = '', name = '';
      try {
        const payload = JSON.parse(atob(access_token.split('.')[1]));
        email = payload.email ?? '';
        name = payload.name ?? '';
      } catch {
        // Token display is best-effort; the token itself is already stored.
      }

      // Update the token textarea
      setToken(access_token);

      setKcInfo({
        email,
        name,
        scope,
        expiresAt:        Date.now() + expires_in         * 1000,
        refreshExpiresAt: Date.now() + (refresh_expires_in ?? 1800) * 1000,
        expiresIn:        expires_in,
      });

      // Re-arm the global auto-refresh timer
      onTokenRefreshed?.();
    } catch (e) {
      setKcError(`Fetch failed: ${e.message}\n\nThis may be a CORS issue if your Keycloak server blocks browser requests. In that case, copy the token manually from your terminal.`);
    } finally {
      setFetching(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>⚙️ Settings</h1>
        <p>Configure API connection and authenticate with Keycloak to get a bearer token.</p>
      </div>

      {/* ── Keycloak Token Fetcher ── */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title">🔑 Keycloak — Fetch Bearer Token</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560 }}>
          <div className="field">
            <label>Token Endpoint URL</label>
            <input
              id="kc-url-input"
              type="url"
              value={kcUrl}
              onChange={e => setKcUrl(e.target.value)}
              placeholder="https://.../protocol/openid-connect/token"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field">
              <label>Client ID</label>
              <input
                id="kc-client-id-input"
                type="text"
                value={kcClientId}
                onChange={e => setKcClientId(e.target.value)}
                placeholder="angular-client"
              />
            </div>
            <div className="field">
              <label>Username</label>
              <input
                id="kc-username-input"
                type="text"
                value={kcUsername}
                onChange={e => setKcUsername(e.target.value)}
                placeholder="user@example.org"
              />
            </div>
          </div>

          <div className="field">
            <label>Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="kc-password-input"
                type={showPassword ? 'text' : 'password'}
                value={kcPassword}
                onChange={e => setKcPassword(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && fetchToken()}
                placeholder="••••••••"
                style={{ paddingRight: 44 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--text-muted)', fontSize: 16,
                }}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Press Enter or click Fetch Token</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              id="fetch-token-btn"
              className="btn btn-primary"
              onClick={fetchToken}
              disabled={fetching || !kcUsername || !kcPassword}
            >
              {fetching ? <><span className="spinner" /> Fetching…</> : '🔐 Fetch Token'}
            </button>
            {kcInfo && <TokenCountdown expiresAt={kcInfo.expiresAt} />}
          </div>

          {kcError && (
            <div className="alert alert-error">
              <span>⚠️</span>
              <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0, fontSize: 12 }}>{kcError}</pre>
            </div>
          )}

          {kcInfo && (
            <div className="alert alert-success" style={{ flexDirection: 'column', gap: 4 }}>
              <div>✓ Token fetched and applied automatically!</div>
              <div style={{ fontSize: 12, opacity: 0.85 }}>
                👤 {kcInfo.name} ({kcInfo.email}) · Scope: {kcInfo.scope}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── API Config ── */}
      <div className="card">
        <div className="card-title">🌐 API Configuration</div>
        <div className="settings-grid">
          <div className="field">
            <label>Environment</label>
            <div className="env-toggle" role="group" aria-label="API environment">
              {Object.values(API_ENVIRONMENTS).map(env => (
                <button
                  key={env.id}
                  type="button"
                  className={`env-toggle-btn ${apiEnv === env.id ? 'active' : ''}`}
                  onClick={() => selectApiEnv(env.id)}
                >
                  <span>{env.label}</span>
                  <code>{env.base}</code>
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Base URL</label>
            <input
              id="setting-base-url"
              type="url"
              value={base}
              placeholder={API_ENVIRONMENTS.local.base}
              onChange={e => {
                setBase(e.target.value);
                setSaved(false);
              }}
            />
            <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              Health check: <code>{buildApiUrl('/v1/health', base || API_ENVIRONMENTS[apiEnv].base)}</code>
            </span>
          </div>
          <div className="field">
            <label>
              Bearer Token
              <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-dim)', fontWeight: 400 }}>
                (auto-filled when you fetch from Keycloak above)
              </span>
            </label>
            <textarea
              id="setting-token"
              value={token}
              placeholder="Paste JWT token here, or fetch from Keycloak above"
              onChange={e => setToken(e.target.value)}
              rows={4}
              style={{
                background: 'var(--surface2)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--text)',
                padding: '10px 14px',
                fontSize: 12,
                outline: 'none',
                width: '100%',
                resize: 'vertical',
                fontFamily: 'monospace',
                transition: 'border-color 0.2s',
              }}
              onFocus={e => e.target.style.borderColor = 'var(--accent)'}
              onBlur={e => e.target.style.borderColor = 'var(--border)'}
            />
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button id="save-settings-btn" className="btn btn-primary" onClick={save}>
              💾 Save Settings
            </button>
            {saved && (
              <span className="alert alert-success" style={{ margin: 0, padding: '8px 14px' }}>
                ✓ Saved!
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Lifecycle reference ── */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title">Quick Reference — Booking Lifecycle</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.8 }}>
          <code style={{ color: 'var(--accent)' }}>scheduled</code>
          {' → '}
          <code style={{ color: '#60a5fa' }}>ready</code>
          {' → '}
          <code style={{ color: 'var(--success)' }}>active</code>
          {' → '}
          <code style={{ color: 'var(--warning)' }}>shutting_down</code>
          {' → '}
          <code style={{ color: 'var(--text-dim)' }}>completed</code>
        </div>
        <div style={{ marginTop: 10, fontSize: 13, color: 'var(--text-muted)' }}>
          Cancel is only allowed when status is <code style={{ color: '#818cf8' }}>scheduled</code>.
          Token from Keycloak is valid for <strong>5 minutes</strong>.
        </div>
      </div>
    </div>
  );
}
