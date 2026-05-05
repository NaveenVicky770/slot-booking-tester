import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../api';
import { buildApiUrl, getApiBase } from '../apiConfig';

const LIST_POLL_INTERVAL = 15000;
const ITEM_POLL_INTERVAL = 8000;

function Badge({ status }) {
  if (!status) return null;
  return <span className={`badge badge-${status}`}>{status}</span>;
}

function formatDate(str) {
  if (!str) return null;
  const d = new Date(str);
  if (isNaN(d)) return str;
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
}

function getNotebookName(nb) {
  return nb.name ?? nb.notebookName ?? nb.notebook_name ?? '';
}

function NotebookRow({ initialNotebook }) {
  const [nb, setNb] = useState(initialNotebook);
  const [autoPoll, setAutoPoll] = useState(false);
  const [checkLoading, setCheckLoading] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const timerRef = useRef(null);

  const name = getNotebookName(nb);
  const bookingId = nb.bookingId ?? nb.booking_id ?? null;
  const latestEvent = nb.latestEvent ?? nb.latest_event ?? nb.event ?? null;
  const updatedAt = formatDate(nb.updatedAt ?? nb.updated_at ?? nb.lastSeenAt ?? nb.last_seen_at);

  useEffect(() => {
    if (!autoPoll) setNb(initialNotebook);
  }, [initialNotebook, autoPoll]);

  const fetchStatus = useCallback(async (showSpinner = false) => {
    if (!name) return;
    if (showSpinner) setCheckLoading(true);
    setStatusError(null);
    try {
      const data = await api.getNotebookStatus(name);
      setNb(prev => ({
        ...prev,
        ...data,
        name: data.name ?? data.notebookName ?? data.notebook_name ?? prev.name,
        status: data.status ?? prev.status,
      }));
    } catch (e) {
      setStatusError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      if (showSpinner) setCheckLoading(false);
    }
  }, [name]);

  useEffect(() => {
    if (autoPoll) {
      fetchStatus();
      timerRef.current = setInterval(() => fetchStatus(), ITEM_POLL_INTERVAL);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [autoPoll, fetchStatus]);

  return (
    <div className="booking-row" id={`notebook-row-${name}`} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div className="booking-info" style={{ flex: 1 }}>
          <div className="booking-name">{name || 'Unnamed notebook'}</div>
          <div className="booking-meta">
            {bookingId && `Booking #${bookingId}`}
            {bookingId && latestEvent && ' · '}
            {latestEvent && `Latest event: ${latestEvent}`}
            {(bookingId || latestEvent) && updatedAt && ' · '}
            {updatedAt && `Updated ${updatedAt}`}
            {!bookingId && !latestEvent && !updatedAt && 'Read-only notebook status'}
          </div>
        </div>
        <Badge status={nb.status} />
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          className="btn btn-ghost"
          style={autoPoll ? { borderColor: 'var(--accent)', color: 'var(--accent)', fontSize: 12, padding: '6px 10px' } : { fontSize: 12, padding: '6px 10px' }}
          onClick={() => setAutoPoll(p => !p)}
          title={`Poll every ${ITEM_POLL_INTERVAL / 1000}s`}
        >
          {autoPoll ? '⏸ Auto-polling' : '📡 Poll Status'}
        </button>

        {!autoPoll && (
          <button
            className="btn btn-ghost"
            style={{ fontSize: 12, padding: '6px 10px' }}
            onClick={() => fetchStatus(true)}
            disabled={checkLoading || !name}
            title="Check status once"
          >
            {checkLoading ? <span className="spinner" /> : '↻'} Check
          </button>
        )}
      </div>

      {statusError && (
        <div className="alert alert-error" style={{ fontSize: 12, padding: '8px 12px', marginTop: 0 }}>
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{statusError}</pre>
        </div>
      )}
    </div>
  );
}

function ManualStatusPanel() {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const run = async () => {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    setResult(null);
    setError(null);
    try {
      const res = await api.getNotebookStatus(n);
      setResult(res);
    } catch (e) {
      setError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-title">🔎 Notebook Status by Name</div>
      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
        Notebook APIs are read/status-only. Use My Bookings for cancel, terminate, reset, extend, and active notebook links.
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div className="field" style={{ flex: 1, minWidth: 200 }}>
          <label>Notebook name</label>
          <input
            id="manual-nb-name-input"
            type="text"
            value={name}
            placeholder="e.g. cpu-test-27-4"
            onChange={e => { setName(e.target.value); setResult(null); setError(null); }}
            onKeyDown={e => e.key === 'Enter' && run()}
          />
        </div>
        <button
          id="manual-status-btn"
          className="btn btn-ghost"
          style={{ marginBottom: 2 }}
          onClick={run}
          disabled={busy || !name.trim()}
        >
          {busy ? <><span className="spinner" /> Checking…</> : '↻ Check Status'}
        </button>
      </div>

      {name.trim() && (
        <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-dim)', fontFamily: 'monospace', background: 'var(--surface2)', padding: '8px 12px', borderRadius: 6 }}>
          GET {buildApiUrl(`/v1/notebook/status/${name.trim()}`, getApiBase())}
        </div>
      )}

      {result && (
        <div className="alert alert-success" style={{ marginTop: 10 }}>
          ✓ Status loaded
          <pre style={{ marginTop: 6, fontSize: 12, margin: 0 }}>{JSON.stringify(result, null, 2)}</pre>
        </div>
      )}
      {error && (
        <div className="alert alert-error" style={{ marginTop: 10 }}>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0, fontSize: 12 }}>{error}</pre>
        </div>
      )}
    </div>
  );
}

export default function NotebooksPage() {
  const [notebooks, setNotebooks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [limit, setLimit] = useState(20);
  const [offset, setOffset] = useState(0);
  const [polling, setPolling] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(null);
  const timerRef = useRef(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await api.getNotebooks({ limit, offset, order: 'desc' });
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.notebooks) ? data.notebooks
        : Array.isArray(data?.data) ? data.data
        : [];
      setNotebooks(list);
      setLastRefresh(new Date());
    } catch (e) {
      if (!silent) setError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [limit, offset]);

  useEffect(() => {
    load();
    if (polling) {
      timerRef.current = setInterval(() => load(true), LIST_POLL_INTERVAL);
    }
    return () => clearInterval(timerRef.current);
  }, [load, polling]);

  return (
    <div>
      <div className="page-header">
        <h1>📓 Notebooks</h1>
        <p>Read-only notebook list and status checks. Lifecycle controls and notebook launch links live on My Bookings.</p>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-ghost" onClick={() => load(false)} disabled={loading}>
          {loading ? <span className="spinner" /> : '↻'} Refresh List
        </button>
        <button
          id="toggle-nb-polling-btn"
          className={`btn ${polling ? 'btn-ghost' : 'btn-primary'}`}
          onClick={() => setPolling(p => !p)}
        >
          {polling ? '⏸ Pause Polling' : '▶ Resume Polling'}
        </button>
        {lastRefresh && (
          <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>
            Last: {lastRefresh.toLocaleTimeString('en-IN')}
          </span>
        )}
        {polling && (
          <div className="poll-indicator">
            <div className="poll-dot" />
            Polling every {LIST_POLL_INTERVAL / 1000}s
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">List Options</div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ width: 100 }}>
            <label>Limit</label>
            <input id="nb-limit-input" type="number" value={limit} onChange={e => setLimit(Number(e.target.value) || 20)} />
          </div>
          <div className="field" style={{ width: 100 }}>
            <label>Offset</label>
            <input id="nb-offset-input" type="number" value={offset} onChange={e => setOffset(Number(e.target.value) || 0)} />
          </div>
        </div>
      </div>

      <ManualStatusPanel />

      {error && (
        <div className="alert alert-error">
          <span>⚠️</span>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>{error}</pre>
        </div>
      )}

      {loading && notebooks.length === 0 && (
        <div className="loading-center"><span className="spinner" /> Loading notebooks…</div>
      )}

      {!loading && notebooks.length === 0 && !error && (
        <div className="alert alert-info">ℹ️ No notebooks found.</div>
      )}

      <div className="bookings-list">
        {notebooks.map((nb, i) => (
          <NotebookRow
            key={getNotebookName(nb) || i}
            initialNotebook={nb}
          />
        ))}
      </div>

      {notebooks.length > 0 && (
        <div style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            id="nb-prev-btn"
            className="btn btn-ghost"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - limit))}
          >
            ‹ Prev
          </button>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {offset + 1} – {offset + notebooks.length}
          </span>
          <button
            id="nb-next-btn"
            className="btn btn-ghost"
            disabled={notebooks.length < limit}
            onClick={() => setOffset(offset + limit)}
          >
            Next ›
          </button>
        </div>
      )}
    </div>
  );
}
