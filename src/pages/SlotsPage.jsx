import { useState, useEffect, useCallback } from 'react';
import { api } from '../api';

const ClockIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
);

const ChipIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="14" x2="23" y2="14"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="14" x2="4" y2="14"></line></svg>
);

function toIST(date) {
  return new Date(date.getTime() + (5.5 * 3600000));
}

function todayIST() {
  return toIST(new Date()).toISOString().slice(0, 10);
}

function nowMinutesIST() {
  const now = toIST(new Date());
  return now.getUTCHours() * 60 + now.getUTCMinutes();
}

function parseStartMinutes(slot, fallbackKey) {
  const candidate =
    slot?.startTime ??
    slot?.start ??
    slot?.time ??
    slot?.slotTime ??
    fallbackKey;
  const m = String(candidate ?? '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return (hours * 60) + minutes;
}

function parseDurationMinutes(slot) {
  const hours = Number(slot?.durationHours ?? slot?.duration ?? 4);
  if (Number.isNaN(hours) || hours <= 0) return 240;
  return Math.round(hours * 60);
}

function slotKeyOf(slot, fallback) {
  return slot?.key ?? slot?.slotKey ?? slot?.id ?? fallback;
}

function validateNotebookName(name) {
  if (!name) return 'Name is required';
  if (name.length < 4) return 'At least 4 characters required';
  if (name.length > 50) return 'Max 50 characters';
  if (!/^[a-z0-9]/.test(name)) return 'Must start with a lowercase letter or digit';
  if (!/[a-z0-9]$/.test(name)) return 'Must end with a lowercase letter or digit';
  if (!/^[a-z0-9-]+$/.test(name)) return 'Only lowercase letters, digits, and hyphens allowed';
  return null;
}

export default function SlotsPage({ category, selectedDate, onSelectDate }) {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [raw, setRaw] = useState(null);

  // Booking form state
  const [selectedSlotKeys, setSelectedSlotKeys] = useState([]);
  const [notebookName, setNotebookName] = useState('');
  const [booking, setBooking] = useState(false);
  const [bookingResult, setBookingResult] = useState(null);
  const [bookingError, setBookingError] = useState(null);
  const [nameError, setNameError] = useState(null);

  const loadSlots = useCallback(async () => {
    if (!category || !selectedDate) return;
    setLoading(true);
    setError(null);
    setSlots([]);
    setSelectedSlotKeys([]);
    setBookingResult(null);
    setBookingError(null);
    try {
      const data = await api.getAvailableSlots(category, selectedDate);
      setRaw(data);
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.slots) ? data.slots
        : Array.isArray(data?.data) ? data.data
        : [];
      setSlots(list);
    } catch (e) {
      setError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setLoading(false);
    }
  }, [category, selectedDate]);

  useEffect(() => { loadSlots(); }, [loadSlots]);

  const handleBook = async () => {
    const err = validateNotebookName(notebookName);
    if (err) { setNameError(err); return; }
    if (!selectedSlotKeys.length) return;
    const selected = slots
      .map((slot, i) => ({ slot, key: String(slotKeyOf(slot, String(i))) }))
      .filter(({ key }) => selectedSlotKeys.includes(key))
      .sort((a, b) => {
        const aMins = parseStartMinutes(a.slot, a.key) ?? 0;
        const bMins = parseStartMinutes(b.slot, b.key) ?? 0;
        return aMins - bMins;
      });
    const sortedSlotKeys = selected.map(({ key }) => key);
    setBooking(true);
    setBookingError(null);
    setBookingResult(null);
    try {
      const body = {
        notebookName,
        category,
        slotDate: selectedDate,
        slotKeys: sortedSlotKeys,
      };
      const result = await api.createBooking(body);
      setBookingResult(result);
    } catch (e) {
      setBookingError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setBooking(false);
    }
  };

  if (!category || !selectedDate) {
    return (
      <div>
        <div className="alert alert-info">ℹ️ Select a category and a date from the Calendar to see available slots.</div>
      </div>
    );
  }

  const formattedDate = selectedDate ? new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const today = todayIST();
  const nowMins = nowMinutesIST();
  const selectedCount = selectedSlotKeys.length;

  return (
    <div>
      <div className="sb-slots-header">
        <div className="sb-slots-title">Available Time Slots</div>
        <div className="sb-slots-date">{formattedDate}</div>
      </div>
      
      <div className="sb-legend">
        <div className="sb-legend-item">
          <div className="sb-legend-box sb-legend-avail" /> Available (&gt;50% slots)
        </div>
        <div className="sb-legend-item">
          <div className="sb-legend-box sb-legend-limited" /> Limited (&lt;=50% slots)
        </div>
        <div className="sb-legend-item">
          <div className="sb-legend-box sb-legend-full" /> Full (0 slots)
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <button id="refresh-slots-btn" className="btn btn-ghost" onClick={loadSlots} disabled={loading}>
          {loading ? <span className="spinner" /> : '↻'} Refresh
        </button>
      </div>

      {error && (
        <div className="alert alert-error">
          <span>⚠️</span>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>{error}</pre>
        </div>
      )}

      {loading && <div className="loading-center"><span className="spinner" /></div>}

      {!loading && slots.length === 0 && !error && (
        <div className="alert alert-info" style={{background: 'var(--sb-card-bg)', color: 'var(--sb-text-muted)'}}>ℹ️ No slots returned for this date.</div>
      )}

      {!loading && slots.length > 0 && (
        <>
          <div className="sb-slots-grid" style={{ marginBottom: 24 }}>
            {slots.map((slot, i) => {
              const key = String(slotKeyOf(slot, String(i)));
              const avail = slot.availableSlots ?? slot.available ?? 0;
              const total = slot.totalSlots ?? slot.total ?? 0;
              const isFull = avail === 0;
              const isSelected = selectedSlotKeys.includes(key);
              const startMins = parseStartMinutes(slot, key);
              const durationMins = parseDurationMinutes(slot);
              const isPastDate = selectedDate < today;
              // Disable only fully completed slots; keep currently running slot enabled.
              const isTodayPastSlot = selectedDate === today && startMins != null && (startMins + durationMins) <= nowMins;
              const isExpired = isPastDate || isTodayPastSlot;

              // Extract time matching image: e.g. "08:00 AM to 12:00 PM"
              // In current API we get time like "14:00". Let's format it.
              const timeMatch = key.match(/(\d{1,2}:\d{2})$/);
              let timeStr = timeMatch ? timeMatch[1] : key;
              let statusClass = 'full';
              const pct = total > 0 ? (avail / total) : 0;
              if (pct > 0.5) statusClass = 'available';
              else if (pct > 0) statusClass = 'limited';
              
              const classes = `sb-slot-card ${statusClass} ${isSelected ? 'selected' : ''} ${isExpired ? 'expired' : ''}`;

              return (
                <div
                  key={key}
                  id={`slot-tile-${key}`}
                  className={classes}
                  onClick={() => {
                    if (isFull || isExpired) return;
                    setSelectedSlotKeys((prev) => {
                      if (prev.includes(key)) return prev.filter((k) => k !== key);
                      return [...prev, key];
                    });
                  }}
                >
                  <div className="sb-slot-pill">4h Session</div>
                  <div className="sb-slot-row">
                    <ClockIcon /> {timeStr}
                  </div>
                  <div className="sb-slot-row">
                    <ChipIcon /> <span className="sb-slot-avail-text">{avail}/{total} slots Available</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Booking form */}
          {selectedSlotKeys.length > 0 && (
            <div className="card" style={{ background: 'var(--sb-card-bg)', borderColor: 'var(--sb-border)', color: 'var(--sb-text)' }}>
              <div className="card-title" style={{ color: 'var(--sb-text)' }}>Create Booking</div>

              {bookingResult && (
                <div className="alert alert-success">✓ Booking created!
                  <pre style={{ marginTop: 8, fontSize: 12 }}>{JSON.stringify(bookingResult, null, 2)}</pre>
                </div>
              )}
              {bookingError && (
                <div className="alert alert-error">
                  <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>{bookingError}</pre>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 480 }}>
                <div style={{ fontSize: 12, color: 'var(--sb-text-muted)' }}>
                  Selected: {selectedCount} slot{selectedCount === 1 ? '' : 's'} (sent as <code>slotKeys</code>)
                </div>
                <div className="field">
                  <label style={{ color: 'var(--sb-text-muted)' }}>Notebook Name</label>
                  <input
                    id="notebook-name-input"
                    type="text"
                    value={notebookName}
                    placeholder="e.g. session-1"
                    onChange={e => { setNotebookName(e.target.value); setNameError(null); }}
                    style={{ borderColor: 'var(--sb-border)' }}
                  />
                  {nameError && <span style={{ fontSize: 12, color: 'var(--danger)' }}>{nameError}</span>}
                </div>
                <button
                  id="create-booking-btn"
                  className="btn btn-primary"
                  onClick={handleBook}
                  disabled={booking}
                  style={{ alignSelf: 'flex-start', background: 'var(--sb-accent)', boxShadow: 'none' }}
                >
                  {booking ? <><span className="spinner" /> Booking…</> : 'Create Booking'}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {raw && (
        <details style={{ marginTop: 16 }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--sb-text-muted)' }}>Raw API response</summary>
          <pre style={{ marginTop: 8, fontSize: 12, background: 'var(--surface)', padding: 16, borderRadius: 8, overflow: 'auto', color: 'var(--sb-text-secondary)', maxHeight: 300, border: '1px solid var(--sb-border)' }}>
            {JSON.stringify(raw, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
