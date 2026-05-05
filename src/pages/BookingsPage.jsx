import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../api';
import { buildApiUrl, getApiBase } from '../apiConfig';

const STATUS_ORDER = ['scheduled', 'ready', 'active', 'shutting_down', 'completed', 'expired', 'cancelled'];
const POLL_INTERVAL = 15000;

function Badge({ status }) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}

function formatDate(str) {
  if (!str) return '—';
  const d = new Date(str);
  if (isNaN(d)) return str;
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
}

function BookingTimeline({ status }) {
  const isCancelled = status === 'cancelled';
  const isExpired = status === 'expired';
  
  const stages = [
    { id: 'scheduled', label: isCancelled ? 'Cancelled' : 'Sched' },
    { id: 'ready', label: isExpired ? 'Expired' : 'Ready' },
    { id: 'active', label: 'Active' },
    { id: 'shutting_down', label: 'Shutting' },
    { id: 'completed', label: 'Completed' }
  ];

  let currentIndex = 0;
  if (status === 'ready' || status === 'expired') currentIndex = 1;
  if (status === 'active') currentIndex = 2;
  if (status === 'shutting_down') currentIndex = 3;
  if (status === 'completed') currentIndex = 4;

  return (
    <div className="booking-tl">
      {stages.map((st, i) => {
        const isError = (st.id === 'scheduled' && isCancelled) || (st.id === 'ready' && isExpired);
        const isDone = i < currentIndex || (i === currentIndex && status === 'completed');
        const isActive = i === currentIndex && !isError && status !== 'completed';
        
        let stateClass = '';
        if (isError) stateClass = 'error';
        else if (isDone) stateClass = 'done';
        else if (isActive) stateClass = 'active';

        const isLast = i === stages.length - 1;
        const stepClass = isLast ? `btl-step-last ${stateClass}` : `btl-step ${stateClass}`;

        return (
          <div key={st.id} className={stepClass}>
            <div className="btl-node">
              <div className="btl-dot" />
              <div className="btl-label">{st.label}</div>
            </div>
            {!isLast && <div className="btl-line" />}
          </div>
        );
      })}
    </div>
  );
}

export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [raw, setRaw] = useState(null);
  const [cancelingId, setCancelingId] = useState(null);
  const [cancelMsg, setCancelMsg] = useState({});
  const [polling, setPolling] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [statusFilter, setStatusFilter] = useState('scheduled,ready,active,shutting_down');
  const [limit, setLimit] = useState(20);
  const [offset, setOffset] = useState(0);
  const timerRef = useRef(null);

  // Manual cancel by ID
  const [manualId, setManualId] = useState('');
  const [manualCanceling, setManualCanceling] = useState(false);
  const [manualResult, setManualResult] = useState(null);
  const [manualError, setManualError] = useState(null);

  const handleManualCancel = async () => {
    const id = manualId.trim();
    if (!id) return;
    setManualCanceling(true);
    setManualResult(null);
    setManualError(null);
    try {
      const r = await api.cancelBooking(id);
      setManualResult(r);
      load(true);
    } catch (e) {
      setManualError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setManualCanceling(false);
    }
  };

  // Reset
  const [resetingId, setResetingId] = useState(null);
  const [resetMsg, setResetMsg] = useState({});
  const [manualResetId, setManualResetId] = useState('');
  const [manualReseting, setManualReseting] = useState(false);
  const [manualResetResult, setManualResetResult] = useState(null);
  const [manualResetError, setManualResetError] = useState(null);

  const handleReset = async (id) => {
    setResetingId(id);
    setResetMsg(m => ({ ...m, [id]: null }));
    try {
      const r = await api.resetBooking(id);
      setResetMsg(m => ({ ...m, [id]: { ok: true, msg: 'Reset.', detail: r } }));
      load(true);
    } catch (e) {
      setResetMsg(m => ({ ...m, [id]: { ok: false, msg: JSON.stringify(e?.data ?? e) } }));
    } finally {
      setResetingId(null);
    }
  };

  const handleManualReset = async () => {
    const id = manualResetId.trim();
    if (!id) return;
    setManualReseting(true);
    setManualResetResult(null);
    setManualResetError(null);
    try {
      const r = await api.resetBooking(id);
      setManualResetResult(r);
      load(true);
    } catch (e) {
      setManualResetError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setManualReseting(false);
    }
  };

  // Terminate
  const [terminatingId, setTerminatingId] = useState(null);
  const [terminateMsg, setTerminateMsg] = useState({});
  const [manualTerminateId, setManualTerminateId] = useState('');
  const [manualTerminating, setManualTerminating] = useState(false);
  const [manualTerminateResult, setManualTerminateResult] = useState(null);
  const [manualTerminateError, setManualTerminateError] = useState(null);
  const [extendingId, setExtendingId] = useState(null);
  const [extendMsg, setExtendMsg] = useState({});
  const [manualExtendId, setManualExtendId] = useState('');
  const [manualExtending, setManualExtending] = useState(false);
  const [manualExtendResult, setManualExtendResult] = useState(null);
  const [manualExtendError, setManualExtendError] = useState(null);

  const handleTerminate = async (id) => {
    setTerminatingId(id);
    setTerminateMsg(m => ({ ...m, [id]: null }));
    try {
      const r = await api.terminateBooking(id);
      setTerminateMsg(m => ({ ...m, [id]: { ok: true, msg: r?.message ?? 'Terminated.', detail: r } }));
      load(true);
    } catch (e) {
      setTerminateMsg(m => ({ ...m, [id]: { ok: false, msg: JSON.stringify(e?.data ?? e) } }));
    } finally {
      setTerminatingId(null);
    }
  };

  const handleManualTerminate = async () => {
    const id = manualTerminateId.trim();
    if (!id) return;
    setManualTerminating(true);
    setManualTerminateResult(null);
    setManualTerminateError(null);
    try {
      const r = await api.terminateBooking(id);
      setManualTerminateResult(r);
      load(true);
    } catch (e) {
      setManualTerminateError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setManualTerminating(false);
    }
  };

  const handleExtend = async (id) => {
    setExtendingId(id);
    setExtendMsg((m) => ({ ...m, [id]: null }));
    try {
      const r = await api.extendBooking(id);
      setExtendMsg((m) => ({ ...m, [id]: { ok: true, msg: r?.message ?? 'Extended.', detail: r } }));
      load(true);
    } catch (e) {
      setExtendMsg((m) => ({ ...m, [id]: { ok: false, msg: JSON.stringify(e?.data ?? e) } }));
    } finally {
      setExtendingId(null);
    }
  };

  const handleManualExtend = async () => {
    const id = manualExtendId.trim();
    if (!id) return;
    setManualExtending(true);
    setManualExtendResult(null);
    setManualExtendError(null);
    try {
      const r = await api.extendBooking(id);
      setManualExtendResult(r);
      load(true);
    } catch (e) {
      setManualExtendError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setManualExtending(false);
    }
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await api.getBookings({ status: statusFilter, limit, offset });
      setRaw(data);
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.bookings) ? data.bookings
        : Array.isArray(data?.data) ? data.data
        : [];
        
      // Sort by latest (descending by createdAt or id)
      list.sort((a, b) => {
        const timeA = new Date(a.createdAt ?? a.created_at ?? 0).getTime();
        const timeB = new Date(b.createdAt ?? b.created_at ?? 0).getTime();
        if (timeA !== timeB && !isNaN(timeA) && !isNaN(timeB)) {
          return timeB - timeA;
        }
        return (b.id ?? b.bookingId ?? 0) - (a.id ?? a.bookingId ?? 0);
      });

      setBookings(list);
      setLastRefresh(new Date());
    } catch (e) {
      if (!silent) setError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, limit, offset]);

  // Polling
  useEffect(() => {
    load();
    if (polling) {
      timerRef.current = setInterval(() => load(true), POLL_INTERVAL);
    }
    return () => clearInterval(timerRef.current);
  }, [load, polling]);

  const handleCancel = async (id) => {
    setCancelingId(id);
    setCancelMsg(m => ({ ...m, [id]: null }));
    try {
      await api.cancelBooking(id);
      setCancelMsg(m => ({ ...m, [id]: { ok: true, msg: 'Cancelled.' } }));
      load(true);
    } catch (e) {
      setCancelMsg(m => ({ ...m, [id]: { ok: false, msg: JSON.stringify(e?.data ?? e) } }));
    } finally {
      setCancelingId(null);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>📋 My Bookings</h1>
        <p>Auto-polls every {POLL_INTERVAL / 1000}s. Bookings now own lifecycle actions: cancel scheduled, terminate or extend active, and reset stuck sessions.</p>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        <button id="refresh-bookings-btn" className="btn btn-ghost" onClick={() => load(false)} disabled={loading}>
          {loading ? <span className="spinner" /> : '↻'} Refresh
        </button>
        <button
          id="toggle-polling-btn"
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
      </div>

      {polling && (
        <div className="poll-indicator" style={{ marginBottom: 16 }}>
          <div className="poll-dot" />
          Polling every {POLL_INTERVAL / 1000}s
        </div>
      )}

      {/* Filters */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">Filters</div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: 1 }}>
            <label>Status (comma-separated)</label>
            <input
              id="status-filter-input"
              type="text"
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setOffset(0); }}
              placeholder="scheduled,ready,active,..."
            />
          </div>
          <div className="field" style={{ width: 100 }}>
            <label>Limit</label>
            <input
              id="limit-input"
              type="text"
              value={limit}
              onChange={e => setLimit(Number(e.target.value) || 20)}
            />
          </div>
          <div className="field" style={{ width: 100 }}>
            <label>Offset</label>
            <input
              id="offset-input"
              type="text"
              value={offset}
              onChange={e => setOffset(Number(e.target.value) || 0)}
            />
          </div>
          <div style={{ marginBottom: 2 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {['all', 'scheduled,ready,active,shutting_down', 'completed', 'expired,cancelled'].map(f => (
                <button
                  key={f}
                  className={`btn btn-ghost ${statusFilter === f ? 'active' : ''}`}
                  style={{ fontSize: 12, padding: '6px 10px', ...(statusFilter === f ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : {}) }}
                  onClick={() => { setStatusFilter(f); setOffset(0); }}
                >
                  {f === 'all' ? 'All' : f === 'scheduled,ready,active,shutting_down' ? 'Active' : f === 'completed' ? 'Completed' : 'Expired/Cancelled'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Manual Cancel ── */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">✂️ Cancel Booking by ID</div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', maxWidth: 520 }}>
          <div className="field" style={{ flex: 1 }}>
            <label>Booking ID</label>
            <input
              id="manual-cancel-id-input"
              type="text"
              value={manualId}
              onChange={e => { setManualId(e.target.value); setManualResult(null); setManualError(null); }}
              onKeyDown={e => e.key === 'Enter' && handleManualCancel()}
              placeholder="e.g. 7"
            />
          </div>
          <button
            id="manual-cancel-btn"
            className="btn btn-danger"
            onClick={handleManualCancel}
            disabled={manualCanceling || !manualId.trim()}
            style={{ marginBottom: 2 }}
          >
            {manualCanceling ? <><span className="spinner" /> Cancelling…</> : '✂️ Cancel Booking'}
          </button>
        </div>

        {manualId.trim() && (
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-dim)', fontFamily: 'monospace', background: 'var(--surface2)', padding: '8px 12px', borderRadius: 6 }}>
            PATCH {buildApiUrl(`/v1/bookings/${manualId.trim()}/cancel`, getApiBase())}
          </div>
        )}

        {manualResult && (
          <div className="alert alert-success" style={{ marginTop: 10 }}>
            ✓ Cancelled successfully
            <pre style={{ marginTop: 6, fontSize: 12, margin: 0 }}>{JSON.stringify(manualResult, null, 2)}</pre>
          </div>
        )}
        {manualError && (
          <div className="alert alert-error" style={{ marginTop: 10 }}>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0, fontSize: 12 }}>{manualError}</pre>
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert-error">
          <span>⚠️</span>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>{error}</pre>
        </div>
      )}

      {loading && <div className="loading-center"><span className="spinner" /> Loading bookings…</div>}

      {!loading && bookings.length === 0 && !error && (
        <div className="alert alert-info">ℹ️ No bookings found for the current filters.</div>
      )}

      <div className="bookings-list">
        {bookings.map((b, i) => {
          const id = b.id ?? b.bookingId ?? i;
          const status = b.status ?? 'unknown';
          const name = b.notebookName ?? b.notebook_name ?? b.name ?? `Booking #${id}`;
          const category = b.category ?? b.categoryId ?? '—';
          const slotKey = b.slotKey ?? b.slot_key ?? null;
          const slotKeys = Array.isArray(b.slotKeys) ? b.slotKeys : Array.isArray(b.slot_keys) ? b.slot_keys : [];
          const slotDisplay = slotKeys.length ? slotKeys.join(', ') : (slotKey ?? '—');
          const slotDate = b.slotDate ?? b.slot_date ?? b.date ?? '—';
          const createdAt = b.createdAt ?? b.created_at ?? null;
          const notebookUrl = b.notebookUrl ?? b.notebook_url ?? null;
          const canCancel    = status === 'scheduled';
          const canTerminate = status === 'active';
          const canReset = status === 'ready' || status === 'shutting_down';
          const canExtend = status === 'active';
          const canOpenNotebook = status === 'active' && notebookUrl;
          const durationMinutes =
            Number(b.durationMinutes ?? b.duration_minutes) ||
            (slotKeys.length > 0 ? slotKeys.length * 240 : null);
          const msg = cancelMsg[id];

          return (
            <div key={id} id={`booking-row-${id}`} className="booking-row">
              <div className="booking-info">
                <div className="booking-name">{name}</div>
                <div className="booking-meta">
                  #{id} · {category} · {slotDisplay} · {slotDate}
                  {durationMinutes && ` · ${Math.round(durationMinutes / 60)}h`}
                  {createdAt && ` · Created ${formatDate(createdAt)}`}
                </div>
                {canOpenNotebook && (
                  <div style={{ marginTop: 6, fontSize: 12, wordBreak: 'break-all', color: 'var(--text-dim)' }}>
                    🔗 <a href={notebookUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>{notebookUrl}</a>
                  </div>
                )}
                <BookingTimeline status={status} />
                {msg && (
                  <div style={{ marginTop: 6, fontSize: 12, color: msg.ok ? 'var(--success)' : 'var(--danger)' }}>
                    {msg.msg}
                  </div>
                )}
                {resetMsg[id] && (
                  <div style={{ marginTop: 6, fontSize: 12, color: resetMsg[id].ok ? 'var(--warning)' : 'var(--danger)' }}>
                    {resetMsg[id].ok ? '🔄 ' : '⚠️ '}{resetMsg[id].msg}
                  </div>
                )}
                {terminateMsg[id] && (
                  <div style={{ marginTop: 6, fontSize: 12, color: terminateMsg[id].ok ? 'var(--accent)' : 'var(--danger)' }}>
                    {terminateMsg[id].ok ? '⛔ ' : '⚠️ '}{terminateMsg[id].msg}
                  </div>
                )}
                {extendMsg[id] && (
                  <div style={{ marginTop: 6, fontSize: 12, color: extendMsg[id].ok ? 'var(--success)' : 'var(--danger)' }}>
                    {extendMsg[id].ok ? '➕ ' : '⚠️ '}{extendMsg[id].msg}
                  </div>
                )}
              </div>
              <Badge status={status} />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {canOpenNotebook && (
                  <a
                    id={`open-notebook-btn-${id}`}
                    href={notebookUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary"
                    style={{ textDecoration: 'none', fontSize: 12, padding: '7px 12px' }}
                  >
                    🚀 Open Notebook
                  </a>
                )}
                {canCancel && (
                  <button
                    id={`cancel-btn-${id}`}
                    className="btn btn-danger"
                    style={{ fontSize: 12, padding: '7px 12px' }}
                    onClick={() => handleCancel(id)}
                    disabled={cancelingId === id}
                  >
                    {cancelingId === id ? <span className="spinner" /> : '✂️ Cancel'}
                  </button>
                )}
                {canReset && (
                  <button
                    id={`reset-btn-${id}`}
                    className="btn"
                    style={{ fontSize: 12, padding: '7px 12px', background: 'rgba(245,158,11,0.15)', color: 'var(--warning)', border: '1px solid rgba(245,158,11,0.3)' }}
                    onClick={() => handleReset(id)}
                    disabled={resetingId === id}
                    title="Reset a stuck booking session"
                  >
                    {resetingId === id ? <span className="spinner" /> : '🔄 Reset'}
                  </button>
                )}
                {canTerminate && (
                  <button
                    id={`terminate-btn-${id}`}
                    className="btn"
                    style={{ fontSize: 12, padding: '7px 12px', background: 'rgba(239,68,68,0.12)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)' }}
                    onClick={() => handleTerminate(id)}
                    disabled={terminatingId === id}
                    title="Marks booking completed, ends session, deletes notebook+PVC (idempotent)"
                  >
                    {terminatingId === id ? <span className="spinner" /> : '⛔ Terminate'}
                  </button>
                )}
                {canExtend && (
                  <button
                    id={`extend-btn-${id}`}
                    className="btn"
                    style={{ fontSize: 12, padding: '7px 12px', background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.3)' }}
                    onClick={() => handleExtend(id)}
                    disabled={extendingId === id}
                    title="Extends active booking by one next slot"
                  >
                    {extendingId === id ? <span className="spinner" /> : '➕ Extend'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Manual Extend ── */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">➕ Extend Booking by ID</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.6 }}>
          Works only for <span className="badge badge-active" style={{ fontSize: 11 }}>active</span> bookings.
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', maxWidth: 520 }}>
          <div className="field" style={{ flex: 1 }}>
            <label>Booking ID</label>
            <input
              id="manual-extend-id-input"
              type="text"
              value={manualExtendId}
              onChange={e => { setManualExtendId(e.target.value); setManualExtendResult(null); setManualExtendError(null); }}
              onKeyDown={e => e.key === 'Enter' && handleManualExtend()}
              placeholder="e.g. 123"
            />
          </div>
          <button
            id="manual-extend-btn"
            className="btn"
            onClick={handleManualExtend}
            disabled={manualExtending || !manualExtendId.trim()}
            style={{ marginBottom: 2, background: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.3)' }}
          >
            {manualExtending ? <><span className="spinner" /> Extending…</> : '➕ Extend Booking'}
          </button>
        </div>

        {manualExtendId.trim() && (
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-dim)', fontFamily: 'monospace', background: 'var(--surface2)', padding: '8px 12px', borderRadius: 6 }}>
            PATCH {buildApiUrl(`/v1/bookings/${manualExtendId.trim()}/extend`, getApiBase())}
          </div>
        )}

        {manualExtendResult && (
          <div className="alert alert-success" style={{ marginTop: 10 }}>
            ✓ {manualExtendResult?.message ?? 'Extended successfully'}
            <pre style={{ marginTop: 6, fontSize: 12, margin: 0 }}>{JSON.stringify(manualExtendResult, null, 2)}</pre>
          </div>
        )}
        {manualExtendError && (
          <div className="alert alert-error" style={{ marginTop: 10 }}>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0, fontSize: 12 }}>{manualExtendError}</pre>
          </div>
        )}
      </div>

      {bookings.length > 0 && (
        <div style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            id="prev-page-btn"
            className="btn btn-ghost"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - limit))}
          >
            ‹ Prev
          </button>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {offset + 1} – {offset + bookings.length}
          </span>
          <button
            id="next-page-btn"
            className="btn btn-ghost"
            disabled={bookings.length < limit}
            onClick={() => setOffset(offset + limit)}
          >
            Next ›
          </button>
        </div>
      )}

      {/* ── Manual Reset ── */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">🔄 Reset Booking by ID</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.6 }}>
          Use reset for stuck sessions such as <span className="badge badge-ready" style={{ fontSize: 11 }}>ready</span>{' '}
          or <span className="badge badge-shutting_down" style={{ fontSize: 11 }}>shutting_down</span> bookings.
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', maxWidth: 520 }}>
          <div className="field" style={{ flex: 1 }}>
            <label>Booking ID</label>
            <input
              id="manual-reset-id-input"
              type="text"
              value={manualResetId}
              onChange={e => { setManualResetId(e.target.value); setManualResetResult(null); setManualResetError(null); }}
              onKeyDown={e => e.key === 'Enter' && handleManualReset()}
              placeholder="e.g. 7"
            />
          </div>
          <button
            id="manual-reset-btn"
            className="btn"
            onClick={handleManualReset}
            disabled={manualReseting || !manualResetId.trim()}
            style={{ marginBottom: 2, background: 'rgba(245,158,11,0.15)', color: 'var(--warning)', border: '1px solid rgba(245,158,11,0.3)' }}
          >
            {manualReseting ? <><span className="spinner" /> Resetting…</> : '🔄 Reset Booking'}
          </button>
        </div>

        {manualResetId.trim() && (
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-dim)', fontFamily: 'monospace', background: 'var(--surface2)', padding: '8px 12px', borderRadius: 6 }}>
            PATCH {buildApiUrl(`/v1/bookings/${manualResetId.trim()}/reset`, getApiBase())}
          </div>
        )}

        {manualResetResult && (
          <div className="alert alert-success" style={{ marginTop: 10 }}>
            ✓ Reset successful
            <pre style={{ marginTop: 6, fontSize: 12, margin: 0 }}>{JSON.stringify(manualResetResult, null, 2)}</pre>
          </div>
        )}
        {manualResetError && (
          <div className="alert alert-error" style={{ marginTop: 10 }}>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0, fontSize: 12 }}>{manualResetError}</pre>
          </div>
        )}
      </div>

      {/* ── Manual Terminate ── */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">⛔ Terminate Booking by ID</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.6 }}>
          Works for <span className="badge badge-active" style={{ fontSize: 11 }}>active</span> sessions and moves the booking toward completion.
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', maxWidth: 520 }}>
          <div className="field" style={{ flex: 1 }}>
            <label>Booking ID</label>
            <input
              id="manual-terminate-id-input"
              type="text"
              value={manualTerminateId}
              onChange={e => { setManualTerminateId(e.target.value); setManualTerminateResult(null); setManualTerminateError(null); }}
              onKeyDown={e => e.key === 'Enter' && handleManualTerminate()}
              placeholder="e.g. 123"
            />
          </div>
          <button
            id="manual-terminate-btn"
            className="btn"
            onClick={handleManualTerminate}
            disabled={manualTerminating || !manualTerminateId.trim()}
            style={{ marginBottom: 2, background: 'rgba(239,68,68,0.12)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)' }}
          >
            {manualTerminating ? <><span className="spinner" /> Terminating…</> : '⛔ Terminate Booking'}
          </button>
        </div>

        {manualTerminateId.trim() && (
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-dim)', fontFamily: 'monospace', background: 'var(--surface2)', padding: '8px 12px', borderRadius: 6 }}>
            PATCH {buildApiUrl(`/v1/bookings/${manualTerminateId.trim()}/terminate`, getApiBase())}
          </div>
        )}

        {manualTerminateResult && (
          <div className="alert alert-success" style={{ marginTop: 10 }}>
            ✓ {manualTerminateResult?.message ?? 'Terminated successfully'}
            <pre style={{ marginTop: 6, fontSize: 12, margin: 0 }}>{JSON.stringify(manualTerminateResult, null, 2)}</pre>
          </div>
        )}
        {manualTerminateError && (
          <div className="alert alert-error" style={{ marginTop: 10 }}>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0, fontSize: 12 }}>{manualTerminateError}</pre>
          </div>
        )}
      </div>

      {raw && (
        <details style={{ marginTop: 16 }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--text-muted)' }}>Raw API response</summary>
          <pre style={{ marginTop: 8, fontSize: 12, background: 'var(--surface2)', padding: 16, borderRadius: 8, overflow: 'auto', color: 'var(--text-muted)', maxHeight: 300 }}>
            {JSON.stringify(raw, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
