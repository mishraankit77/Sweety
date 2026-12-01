import { useCallback, useEffect, useRef, useState } from 'react';
import { api, clearSession, currentUser, saveSession } from './api';
import AuthScreen from './components/AuthScreen';
import BrandMark from './components/BrandMark';
import ConfirmDeleteDialog from './components/ConfirmDeleteDialog';
import ReadingForm from './components/ReadingForm';
import ReadingsTable from './components/ReadingsTable';
import ReportCard from './components/ReportCard';
import './styles.css';

const today = () => new Date().toISOString().slice(0, 10);

function shiftDate(dateStr, deltaDays) {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return today();
  parsed.setUTCDate(parsed.getUTCDate() + deltaDays);
  return parsed.toISOString().slice(0, 10);
}

function formatDateHeading(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

function CheckCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.707-9.293a1 1 0 0 0-1.414-1.414L9 10.586 7.707 9.293a1 1 0 0 0-1.414 1.414l2 2a1 1 0 0 0 1.414 0l4-4Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM9 6a1 1 0 1 1 2 0v4a1 1 0 1 1-2 0V6Zm1 8a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M11.78 5.22a.75.75 0 0 1 0 1.06L8.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 1 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export default function App() {
  const [user, setUser] = useState(currentUser());
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [date, setDate] = useState(today());
  const [readings, setReadings] = useState([]);
  const [reports, setReports] = useState({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const loadSeqRef = useRef(0);
  const mainRef = useRef(null);

  const handleUnauthorized = useCallback(() => {
    clearSession();
    setUser(null);
    setReadings([]);
    setReports({});
    setEditing(null);
    setDeleteTarget(null);
    setNotice('');
    setLoadError('');
    setAuthMode('login');
    setAuthError('Your session expired. Please log in again.');
  }, []);

  const load = useCallback(
    async (dateStr) => {
      const seq = ++loadSeqRef.current;
      setLoading(true);
      setLoadError('');
      try {
        const [day, mtd, monthly] = await Promise.all([
          api.getReport('daily', dateStr),
          api.getReport('month-to-date', dateStr),
          api.getReport('monthly', dateStr),
        ]);
        if (seq !== loadSeqRef.current) return;
        setReports({ daily: day, mtd, monthly });
        setReadings(day.readings || []);
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        if (err.status === 401) {
          handleUnauthorized();
          return;
        }
        setLoadError(err.message || 'Could not load readings and reports.');
      } finally {
        if (seq === loadSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [handleUnauthorized],
  );

  useEffect(() => {
    if (!user) {
      document.title =
        authMode === 'signup'
          ? 'Sign up | Sweety — Blood-glucose tracker'
          : 'Log in | Sweety — Blood-glucose tracker';
    } else {
      document.title = 'Dashboard | Sweety — Blood-glucose tracker';
    }
  }, [user, authMode]);

  useEffect(() => {
    if (user) {
      load(date);
    }
  }, [user, date, load]);

  async function handleAuth(mode, email, password) {
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const data =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(email, password);
      saveSession(data);
      setUser(data.user);
      setDate(today());
      setNotice('');
      setLoadError('');
    } catch (err) {
      setAuthError(err.message || 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  function logout() {
    loadSeqRef.current += 1;
    clearSession();
    setUser(null);
    setReadings([]);
    setReports({});
    setEditing(null);
    setDeleteTarget(null);
    setDeleteError('');
    setNotice('');
    setLoadError('');
    setAuthError('');
    setAuthMode('login');
  }

  function handleDateChange(nextDate) {
    if (!nextDate || !/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return;
    setEditing(null);
    setNotice('');
    setDate(nextDate);
  }

  async function handleAdd(reading) {
    try {
      await api.addReading(reading);
      setNotice('Reading saved.');
      if (reading.date === date) {
        await load(reading.date);
      } else {
        setDate(reading.date);
      }
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }
      throw err;
    }
  }

  async function handleUpdate(reading) {
    try {
      await api.updateReading(editing.id, reading);
      setEditing(null);
      setNotice('Reading updated.');
      if (reading.date === date) {
        await load(reading.date);
      } else {
        setDate(reading.date);
      }
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }
      throw err;
    }
  }

  function handleRequestDelete(reading) {
    setDeleteError('');
    setDeleteTarget(reading);
  }

  function handleCancelDelete() {
    setDeleteError('');
    setDeleteTarget(null);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.deleteReading(targetId);
      if (editing?.id === targetId) {
        setEditing(null);
      }
      setDeleteTarget(null);
      setNotice('Reading deleted.');
      await load(date);
      mainRef.current?.focus();
    } catch (err) {
      if (err.status === 401) {
        setDeleteTarget(null);
        handleUnauthorized();
        return;
      }
      setDeleteError(err.message || 'Could not delete reading.');
    } finally {
      setDeleting(false);
    }
  }

  if (!user) {
    return (
      <AuthScreen
        authMode={authMode}
        onModeChange={(nextMode) => {
          setAuthMode(nextMode);
          setAuthError('');
        }}
        onSubmit={handleAuth}
        authError={authError}
        submitting={authSubmitting}
      />
    );
  }

  const todayStr = today();

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand-lockup">
            <BrandMark size="sm" />
            <div>
              <span className="brand-name">Sweety</span>
              <span className="brand-tagline">Blood-glucose tracker</span>
            </div>
          </div>

          <div className="header-account">
            <span className="user-badge">
              <span className="visually-hidden">Signed in as </span>
              <span className="user-badge-email">{user.email}</span>
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
        <div className="loading-bar-slot">
          {loading && <progress className="loading-bar" aria-label="Loading readings and reports" />}
        </div>
      </header>

      <main id="main-content" ref={mainRef} tabIndex={-1} className="dashboard-main">
        <div className="status-region" role="status" aria-live="polite" aria-atomic="true">
          {notice && (
            <div className="alert alert-success">
              <div className="alert-body">
                <span className="alert-icon">
                  <CheckCircleIcon />
                </span>
                <span>{notice}</span>
              </div>
              <button
                type="button"
                className="alert-dismiss"
                aria-label="Dismiss notification"
                onClick={() => setNotice('')}
              >
                <CloseIcon />
              </button>
            </div>
          )}
        </div>

        {loadError && (
          <div role="alert" className="alert alert-error">
            <div className="alert-body">
              <span className="alert-icon">
                <AlertIcon />
              </span>
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => load(date)}
            >
              Retry
            </button>
          </div>
        )}

        <section className="card date-bar">
          <div className="date-bar-heading">
            <h1 id="dashboard-title" className="page-title">
              Daily glucose log
            </h1>
            <div className="date-summary-row">
              <span className="tabular-nums">{formatDateHeading(date)}</span>
              {date === todayStr && <span className="today-pill">Today</span>}
              {loading && (
                <span className="loading-pill" aria-hidden="true">
                  <span className="spinner" />
                  <span>Updating…</span>
                </span>
              )}
            </div>
          </div>

          <div className="date-controls">
            <div className="date-input-group">
              <label htmlFor="dashboard-date" className="field-label">
                Selected date
              </label>
              <input
                id="dashboard-date"
                name="date"
                type="date"
                className="input-control tabular-nums"
                value={date}
                max={todayStr}
                onChange={(e) => handleDateChange(e.target.value)}
              />
            </div>
            <div className="date-nav-group" role="group" aria-label="Change date">
              <button
                type="button"
                className="btn btn-secondary date-nav-btn"
                onClick={() => handleDateChange(shiftDate(date, -1))}
              >
                <ChevronLeftIcon />
                <span>
                  Prev<span className="date-nav-suffix">ious Day</span>
                </span>
              </button>
              <button
                type="button"
                className="btn btn-subtle date-nav-btn"
                onClick={() => handleDateChange(todayStr)}
                disabled={date === todayStr}
              >
                Today
              </button>
              <button
                type="button"
                className="btn btn-secondary date-nav-btn"
                onClick={() => handleDateChange(shiftDate(date, 1))}
                disabled={date >= todayStr}
              >
                <span>
                  Next<span className="date-nav-suffix"> Day</span>
                </span>
                <ChevronRightIcon />
              </button>
            </div>
          </div>
        </section>

        <div className="dashboard-grid">
          <div className="primary-column">
            <section className="card">
              <div className="section-header">
                <h2 id="form-section-title" className="section-title">
                  {editing ? 'Edit reading' : 'Log a reading'}
                </h2>
                <span
                  className={
                    readings.length >= 4 ? 'slot-counter slot-counter--full' : 'slot-counter'
                  }
                >
                  {readings.length} / 4 daily slots
                </span>
              </div>

              {editing ? (
                <ReadingForm
                  key={`edit-${editing.id}`}
                  date={date}
                  initial={editing}
                  submitLabel="Update reading"
                  onSubmit={handleUpdate}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <ReadingForm key="create" date={date} onSubmit={handleAdd} />
              )}
            </section>

            <section className="card">
              <div className="section-header">
                <h2 id="readings-heading" className="section-title">
                  Readings for <span className="tabular-nums">{date}</span>
                </h2>
              </div>

              <ReadingsTable
                date={date}
                readings={readings}
                loading={loading}
                editingId={editing?.id ?? null}
                headingId="readings-heading"
                onEdit={(r) => setEditing(r)}
                onDelete={handleRequestDelete}
              />
            </section>
          </div>

          <aside className="reports-section" aria-labelledby="reports-section-title">
            <h2 id="reports-section-title" className="section-title">
              Reports
            </h2>
            <div className="reports-grid">
              <ReportCard title="Daily" report={reports.daily} loading={loading} />
              <ReportCard title="Month-to-date" report={reports.mtd} loading={loading} />
              <ReportCard
                title="Monthly (previous month)"
                report={reports.monthly}
                loading={loading}
              />
            </div>
            {/* TODO: Recharts line chart of readings over time (bonus, after required parts are polished). */}
          </aside>
        </div>
      </main>

      <ConfirmDeleteDialog
        target={deleteTarget}
        deleting={deleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
      />
    </div>
  );
}
