import { useState, useCallback } from 'react';
import './index.css';
import './booking-ui.css';
import { useAutoTokenRefresh } from './tokenRefresh';
import SettingsPage    from './pages/SettingsPage';
import CategoriesPage  from './pages/CategoriesPage';
import CalendarPage    from './pages/CalendarPage';
import SlotsPage       from './pages/SlotsPage';
import BookingsPage    from './pages/BookingsPage';
import NotebooksPage   from './pages/NotebooksPage';

// ── Stepper config ───────────────────────────────────────────
const STEPS = [
  { id: 'category', icon: '🗂️', label: 'Category' },
  { id: 'book',     icon: '📅', label: 'Slot Booking' },
];

function Stepper({ current, onStepClick }) {
  return (
    <div className="stepper-wrap">
      <div className="stepper">
        {STEPS.map((s, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : '';
          return (
            <div key={s.id} style={{ display: 'flex', alignItems: 'flex-start', flex: 1 }}>
              <div 
                className={`step-item ${state}`} 
                onClick={() => i < current && onStepClick && onStepClick(i)}
                style={{ cursor: i < current ? 'pointer' : 'default' }}
              >
                <div className="step-circle">
                  {i < current ? '✓' : s.icon}
                </div>
                <div className="step-label">{s.label}</div>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`step-connector${i < current ? ' done' : ''}`} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Token status pill ─────────────────────────────────────────
function TokenPill({ status, nextRefresh, lastAt, errorMsg }) {
  const cfg = {
    refreshing: { color: 'var(--info)',    dot: true,  text: 'Refreshing…' },
    ok:         { color: 'var(--success)', dot: false, text: `Refreshed ${lastAt?.toLocaleTimeString('en-IN') ?? ''}` },
    error:      { color: 'var(--danger)',  dot: false, text: 'Refresh failed' },
    null:       { color: 'var(--text-dim)',dot: false, text: nextRefresh ? `Token · next ${nextRefresh.toLocaleTimeString('en-IN')}` : 'Token auto-refresh' },
  }[status] ?? { color: 'var(--text-dim)', dot: false, text: 'Token auto-refresh' };

  return (
    <div className="token-pill" title={errorMsg ?? undefined}>
      <div
        className="token-dot"
        style={{
          background: cfg.color,
          animation: cfg.dot ? 'pulse 1s infinite' : 'none',
        }}
      />
      <span style={{ color: cfg.color }}>{cfg.text}</span>
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────
const TABS = [
  { id: 'book',      icon: '📅', label: 'Book a Slot' },
  { id: 'bookings',  icon: '📋', label: 'My Bookings' },
  { id: 'notebooks', icon: '📓', label: 'Notebooks' },
  { id: 'settings',  icon: '⚙️', label: 'Settings' },
];

export default function App() {
  const [tab, setTab] = useState('book');

  // Stepper state
  const [step, setStep]         = useState(0); // 0=category 1=calendar 2=slot
  const [category, setCategory] = useState('');
  const [selectedDate, setSelectedDate] = useState('');

  // ── Global auto token refresh ────────────────────────────
  const { status: refreshStatus, lastAt, errorMsg, nextRefresh, scheduleRefresh } =
    useAutoTokenRefresh();

  const handleTokenRefreshed = useCallback(() => {
    scheduleRefresh();
  }, [scheduleRefresh]);

  // ── Step handlers ────────────────────────────────────────
  const handleCategorySelect = (key) => {
    setCategory(key);
    setSelectedDate('');
    setStep(1); // advance to calendar
  };

  const handleDateSelect = (date) => {
    setSelectedDate(date);
    setStep(2); // advance to slot
  };

  const goBack = () => setStep(s => Math.max(0, s - 1));

  const handleStepClick = (targetStep) => {
    if (targetStep < step) setStep(targetStep);
  };

  return (
    <div className="app-shell">
      {/* ── Header ── */}
      <header className="app-header">
        <div className="app-logo">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8"  y1="2" x2="8"  y2="6"/>
            <line x1="3"  y1="10" x2="21" y2="10"/>
          </svg>
          SlotBooker Tester
        </div>

        <div className="app-tabs">
          {TABS.map(t => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              className={`app-tab${tab === t.id ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <div className="app-header-right">
          <TokenPill
            status={refreshStatus}
            nextRefresh={nextRefresh}
            lastAt={lastAt}
            errorMsg={errorMsg}
          />
        </div>
      </header>

      {/* ── Main ── */}
      <main className="main-content">
        {/* ── Settings tab ── */}
        {tab === 'settings' && (
          <SettingsPage onTokenRefreshed={handleTokenRefreshed} />
        )}

        {/* ── My Bookings tab ── */}
        {tab === 'bookings' && <BookingsPage />}

        {/* ── Notebooks tab ── */}
        {tab === 'notebooks' && <NotebooksPage />}

        {/* ── Book a Slot tab (stepper) ── */}
        {tab === 'book' && (
          <>

            <div className="page-header">
              <h1>Book a Slot</h1>
              <p>Pick a category, then choose a date and time slot.</p>
            </div>

            <Stepper current={step > 0 ? 1 : 0} onStepClick={handleStepClick} />

            {/* Step 0 — Category */}
            {step === 0 && (
              <CategoriesPage selected={category} onSelect={handleCategorySelect} />
            )}

            {/* Step 1 — Combined Calendar & Slots (Dark Theme Design) */}
            {step > 0 && (
              <div className="sb-theme">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
                  <h2 className="sb-page-title" style={{ marginBottom: 0 }}>Slot Booking</h2>
                  <button className="btn btn-ghost" onClick={goBack}>← Back to Categories</button>
                </div>
                <div className="sb-layout">
                  <div className="sb-left-col">
                    <CalendarPage
                      category={category}
                      selectedDate={selectedDate}
                      onSelectDate={setSelectedDate}
                    />
                  </div>
                  <div className="sb-right-col">
                    <SlotsPage
                      category={category}
                      selectedDate={selectedDate}
                      onSelectDate={setSelectedDate}
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
