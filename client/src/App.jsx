import React, { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";

const SLOTS = ["Morning (fasting)", "After breakfast", "After lunch", "After dinner"];
const today = () => new Date().toISOString().slice(0, 10);
const displayDate = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
  month: "short", day: "numeric", year: "numeric",
});

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await api(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(form),
      });
      onAuthenticated(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Brand />
        <p className="eyebrow">YOUR HEALTH, IN YOUR HANDS</p>
        <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="muted">A little care, one reading at a time.</p>
        <form onSubmit={submit} className="stack">
          {mode === "signup" && (
            <label>Name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          )}
          <label>Email<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Password<input required type="password" minLength="8" autoComplete={mode === "login" ? "current-password" : "new-password"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</button>
        </form>
        <p className="switch-auth">
          {mode === "login" ? "New to Sweety?" : "Already have an account?"}{" "}
          <button className="text-button" onClick={() => { setError(""); setMode(mode === "login" ? "signup" : "login"); }}>
            {mode === "login" ? "Sign up" : "Log in"}
          </button>
        </p>
      </section>
    </main>
  );
}

function Brand() {
  return <div className="brand"><span className="brand-mark">✳</span><span>Sweety</span></div>;
}

function MetricCard({ title, report, range }) {
  return (
    <article className="metric-card">
      <div className="metric-heading"><span>{title}</span><span className="metric-dot" /></div>
      <p className="date-range">{range}</p>
      {report.count === 0 ? (
        <div className="empty-report">No readings yet</div>
      ) : (
        <>
          <div className="average">{report.average}<small> mg/dl avg</small></div>
          <div className="metric-foot">
            <span>Low <b>{report.lowest}</b></span>
            <span>High <b>{report.highest}</b></span>
            <span><b>{report.count}</b> {report.count === 1 ? "reading" : "readings"}</span>
          </div>
        </>
      )}
    </article>
  );
}

function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem("sweety-session") || "null"); } catch { return null; }
  });
  const [selectedDate, setSelectedDate] = useState(today);
  const [report, setReport] = useState(null);
  const [readings, setReadings] = useState([]);
  const [form, setForm] = useState({ date: today(), slot: SLOTS[0], value: "" });
  const [editingId, setEditingId] = useState(null);
  const isEditing = editingId !== null;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const saveSession = useCallback((value) => {
    localStorage.setItem("sweety-session", JSON.stringify(value));
    setSession(value);
  }, []);

  const refresh = useCallback(async () => {
    if (!session?.token) return;
    setLoading(true);
    try {
      const [reportData, readingData] = await Promise.all([
        api(`/reports?date=${selectedDate}`, { token: session.token }),
        api("/readings", { token: session.token }),
      ]);
      setReport(reportData);
      setReadings(readingData.readings);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [session, selectedDate]);

  useEffect(() => { refresh(); }, [refresh]);

  const ranges = useMemo(() => {
    if (!report) return {};
    return {
      daily: displayDate(selectedDate),
      monthToDate: `${displayDate(report.reports.monthToDate.start)} – ${displayDate(report.reports.monthToDate.end)}`,
      monthly: `${displayDate(report.reports.monthly.start)} – ${displayDate(report.reports.monthly.end)}`,
    };
  }, [report, selectedDate]);
  const selectedDayReadingCount = readings.filter(
    (reading) => reading.date.slice(0, 10) === selectedDate,
  ).length;

  async function submitReading(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      await api(isEditing ? `/readings/${editingId}` : "/readings", {
        token: session.token,
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify({ ...form, value: Number(form.value) }),
      });
      setNotice(isEditing ? "Reading updated." : "Reading saved.");
      setEditingId(null);
      setForm({ date: today(), slot: SLOTS[0], value: "" });
      if (form.date !== selectedDate) setSelectedDate(form.date);
      else await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function startEdit(reading) {
    setEditingId(reading.id);
    setForm({ date: reading.date.slice(0, 10), slot: reading.slot, value: String(reading.value) });
    setError("");
    setNotice("");
  }

  function startNewReading() {
    setEditingId(null);
    setForm({ date: selectedDate, slot: SLOTS[0], value: "" });
    setError("");
    setNotice("");
  }

  async function deleteReading(id) {
    if (!window.confirm("Delete this reading?")) return;
    try {
      await api(`/readings/${id}`, { token: session.token, method: "DELETE" });
      setNotice("Reading deleted.");
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  if (!session) return <AuthScreen onAuthenticated={saveSession} />;

  return (
    <div className="app-shell">
      <header className="topbar">
        <Brand />
        <div className="topbar-right">
          <span className="user-greeting">Hello, {session.user.name}</span>
          <button className="logout" onClick={() => { localStorage.removeItem("sweety-session"); setSession(null); }}>Log out</button>
        </div>
      </header>
      <main className="dashboard">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">YOUR DAILY CHECK-IN</p>
            <h1>Good to see you, {session.user.name.split(" ")[0]} <span className="wave">✦</span></h1>
            <p className="muted">Every reading is a step towards feeling your best.</p>
          </div>
          <label className="date-picker">Report date<input type="date" max={today()} value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} /></label>
        </section>

        <section className="reports-section">
          <div className="section-title"><div><p className="eyebrow">AT A GLANCE</p><h2>Your glucose reports</h2></div>
            {loading && <span className="muted small">Updating…</span>}
          </div>
          {report && (
            <div className="metrics-grid">
              <MetricCard title="Daily" report={report.reports.daily} range={ranges.daily} />
              <MetricCard title="Month to date" report={report.reports.monthToDate} range={ranges.monthToDate} />
              <MetricCard title="Previous month" report={report.reports.monthly} range={ranges.monthly} />
            </div>
          )}
        </section>

        <div className="content-grid">
          <section className="panel readings-panel">
            <div className="panel-title"><div><p className="eyebrow">YOUR LOG</p><h2>All your readings</h2></div><span className="count-pill">{selectedDayReadingCount} / 4 for selected day</span></div>
            {readings.length === 0 ? (
              <div className="empty-state"><span className="empty-icon">♡</span><h3>No readings yet</h3><p>Your readings will appear here once you add one.</p></div>
            ) : (
              <div className="reading-list">
                {readings.map((reading) => (
                  <article className="reading-row" key={reading.id}>
                    <span className="slot-icon">{SLOTS.indexOf(reading.slot) + 1}</span>
                    <div className="reading-info"><strong>{reading.slot}</strong><span>{displayDate(reading.date.slice(0, 10))}</span></div>
                    <strong className="reading-value">{reading.value}<small> mg/dl</small></strong>
                    <button className="icon-button" aria-label={`Edit ${reading.slot}`} onClick={() => startEdit(reading)}>Edit</button>
                    <button className="icon-button danger-text" aria-label={`Delete ${reading.slot}`} onClick={() => deleteReading(reading.id)}>Delete</button>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="panel form-panel">
            <div className="panel-title"><div><p className="eyebrow">{isEditing ? "MAKE A CHANGE" : "NEW ENTRY"}</p><h2>{isEditing ? "Edit reading" : "Add a reading"}</h2></div>{isEditing && <button className="text-button" type="button" onClick={startNewReading}>Add a separate reading</button>}<span className="plus-mark">{isEditing ? "✎" : "+"}</span></div>
            <form onSubmit={submitReading} className="stack">
              <label>Date<input type="date" max={today()} required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
              <label>Time slot<select value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>{SLOTS.map((slot) => <option key={slot}>{slot}</option>)}</select></label>
              <label>Glucose value <span className="unit-label">(mg/dl)</span><input type="number" min="40" max="600" step="1" required placeholder="e.g. 110" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></label>
              <p className="hint">Enter a whole number between 40 and 600.</p>
              {error && <p className="error" role="alert">{error}</p>}
              {notice && <p className="success" role="status">{notice}</p>}
              <button className="primary full" type="submit">{isEditing ? "Save changes" : "Save reading"}</button>
              {isEditing && <button className="secondary full" type="button" onClick={() => { setEditingId(null); setForm({ date: today(), slot: SLOTS[0], value: "" }); }}>Cancel edit</button>}
            </form>
          </section>
        </div>
        <footer>Small steps, steady progress <span>♥</span></footer>
      </main>
    </div>
  );
}

export default App;
