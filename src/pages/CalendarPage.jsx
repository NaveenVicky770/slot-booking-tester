import { useState, useEffect } from 'react';
import { api } from '../api';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toIST(date) {
  // Returns YYYY-MM-DD in IST
  return new Date(date.getTime() + (5.5 * 3600000))
    .toISOString().slice(0, 10);
}

function todayIST() {
  return toIST(new Date());
}

export default function CalendarPage({ category, onSelectDate, selectedDate }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-based
  const [calData, setCalData] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [raw, setRaw] = useState(null);

  const monthStr = `${year}-${String(month).padStart(2, '0')}`;
  const today = todayIST();

  const load = async () => {
    if (!category) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getCalendar(category, monthStr);
      setRaw(data);
      // Normalize to { 'YYYY-MM-DD': { totalSlots, bookedSlots, availableSlots } }
      const map = {};
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.days) ? data.days
        : Array.isArray(data?.data) ? data.data
        : [];
      list.forEach(d => {
        const key = d.date ?? d.day ?? d.slotDate;
        if (key) map[key] = d;
      });
      // Also handle object keyed by date
      if (list.length === 0 && typeof data === 'object') {
        Object.entries(data).forEach(([k, v]) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(k)) map[k] = v;
        });
      }
      setCalData(map);
    } catch (e) {
      setError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [category, monthStr]);

  const prevMonth = () => {
    if (month === 1) { setYear(y => y - 1); setMonth(12); }
    else setMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (month === 12) { setYear(y => y + 1); setMonth(1); }
    else setMonth(m => m + 1);
  };

  // Build grid
  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <div>
      {!category && (
        <div className="alert alert-info">ℹ️ Go to Categories and select one to load the calendar.</div>
      )}

      {error && (
        <div className="alert alert-error">
          <span>⚠️</span>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>{error}</pre>
        </div>
      )}

      {category && (
        <div className="sb-cal-container">
          <div className="sb-cal-header">
            <div className="sb-cal-year-selector">
              {year} <span style={{fontSize: 10, marginLeft: 4}}>▼</span>
            </div>
            <div className="sb-cal-nav">
              <button id="cal-prev-btn" onClick={prevMonth}>‹</button>
              <button id="cal-next-btn" onClick={nextMonth}>›</button>
            </div>
          </div>

          {loading && <div className="loading-center"><span className="spinner" /></div>}

          {!loading && (
            <>
              <div className="sb-cal-grid">
                {DAYS.map(d => <div key={d} className="sb-cal-day-label">{d.substring(0, 2)}</div>)}
                
                {firstDay > 0 && (
                  <div style={{
                    gridColumn: `1 / ${firstDay + 1}`,
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--sb-text-secondary)',
                    textTransform: 'uppercase',
                    display: 'flex',
                    alignItems: 'center',
                    paddingLeft: 8
                  }}>
                    {new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}
                  </div>
                )}
                {/* if first day is 0, we still want the month abbr, so let's put it on top if it doesn't fit */}
                {firstDay === 0 && (
                   <div style={{
                     gridColumn: '1 / 8',
                     fontSize: 12,
                     fontWeight: 700,
                     color: 'var(--sb-text-secondary)',
                     textTransform: 'uppercase',
                     marginBottom: 8,
                     paddingLeft: 8
                   }}>
                     {new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}
                   </div>
                )}

                {cells.map((day, i) => {
                  if (!day) return <div key={`e-${i}`} className="sb-cal-day empty" />;
                  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const isSelected = dateStr === selectedDate;
                  const isExpired = dateStr < today;
                  const dayInfo = calData[dateStr];
                  const hasAvailability = typeof dayInfo?.hasAvailability === 'boolean' ? dayInfo.hasAvailability : null;
                  const dotClass =
                    hasAvailability === true
                      ? 'available'
                      : hasAvailability === false
                        ? 'unavailable'
                        : null;

                  return (
                    <div
                      key={dateStr}
                      className={`sb-cal-day ${isSelected ? 'selected' : ''} ${isExpired ? 'expired' : ''}`}
                      onClick={() => {
                        if (!isExpired) onSelectDate(dateStr);
                      }}
                    >
                      <span className="sb-cal-day-number">{day}</span>
                      {dotClass && <span className={`sb-cal-day-dot ${dotClass}`} aria-hidden="true" />}
                    </div>
                  );
                })}
              </div>

              <div className="sb-cal-footer">
                Bookings available up to 30 days in advance
              </div>
            </>
          )}
        </div>
      )}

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
