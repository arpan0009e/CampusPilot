import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { taskService } from '../services/taskService';
import { noteService } from '../services/noteService';
import { reminderService } from '../services/reminderService';
import { subjectService } from '../services/subjectService';
import { SummaryCard } from '../components/dashboard/SummaryCard';
import { PriorityList } from '../components/dashboard/PriorityList';
import { UpcomingList } from '../components/dashboard/UpcomingList';
import { AISuggestion } from '../components/dashboard/AISuggestion';
import { AIPopupWidget } from '../components/dashboard/AIPopupWidget';
import { Loading } from '../components/common/Loading';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { CheckSquare, BookOpen, Bell, Sparkles, Plus, X, Play, Pause, RotateCcw, Timer } from 'lucide-react';

export const Dashboard = () => {
  const { user } = useAuth();
  const {
    timerMode,
    secondsLeft,
    timerRunning,
    setTimerRunning,
    switchTimerMode,
    focusTaskId,
    setFocusTaskId,
  } = useApp();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tasks, setTasks] = useState([]);
  const [notes, setNotes] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [isChatPopupOpen, setIsChatPopupOpen] = useState(false);

  const fetchData = async () => {
    try {
      setError('');
      const [t, n, r, s] = await Promise.all([
        taskService.getTasks(),
        noteService.getNotes(),
        reminderService.getReminders(),
        subjectService.getSubjects(),
      ]);
      setTasks(t);
      setNotes(n);
      setReminders(r);
      setSubjects(s);
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const pendingTasks = useMemo(
    () => tasks.filter((t) => (t.status || 'pending').toLowerCase() !== 'completed'),
    [tasks]
  );

  const highPriorityTasks = useMemo(
    () => pendingTasks.filter((t) => (t.priority || '').toLowerCase() === 'high'),
    [pendingTasks]
  );

  const completedCount = tasks.length - pendingTasks.length;
  const completionPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const dailyBrief = useMemo(() => {
    const overdueCount = pendingTasks.filter((t) => {
      if (!t.due_date) return false;
      const d = new Date(t.due_date);
      return !Number.isNaN(d.getTime()) && d.getTime() < Date.now();
    }).length;
    const upcomingRemindersCount = reminders.filter((r) => !r.is_completed).length;
    const lowAttendance = subjects.filter((s) => {
      if (!s.total_classes) return false;
      return (s.attended_classes / s.total_classes) * 100 < (s.target_attendance || 75);
    });

    if (tasks.length === 0 && upcomingRemindersCount === 0 && lowAttendance.length === 0) {
      return 'Your workspace is clear. Add assignments, notes, or subjects to build your daily plan.';
    }
    const parts = [];
    if (overdueCount > 0) {
      parts.push(`${overdueCount} overdue task${overdueCount > 1 ? 's' : ''} need immediate attention`);
    }
    if (highPriorityTasks.length > 0) {
      parts.push(`start with "${highPriorityTasks[0].title}" (${highPriorityTasks.length} high-priority active)`);
    } else if (pendingTasks.length > 0) {
      parts.push(`${pendingTasks.length} active task${pendingTasks.length > 1 ? 's' : ''} remaining (${completionPct}% complete)`);
    } else {
      parts.push('all tasks are completed');
    }
    if (lowAttendance.length > 0) {
      parts.push(`attendance alert in ${lowAttendance.map((s) => s.code).join(', ')}`);
    }
    if (upcomingRemindersCount > 0) {
      parts.push(`${upcomingRemindersCount} upcoming reminder${upcomingRemindersCount > 1 ? 's' : ''}`);
    }
    return `Today's overview: ${parts.join(' · ')}.`;
  }, [tasks.length, pendingTasks, highPriorityTasks, completionPct, reminders, subjects]);

  const studentContext = useMemo(() => {
    const topTasks = pendingTasks.slice(0, 5).map((t) => `${t.title} (${t.priority})`).join(', ');
    const topReminders = reminders.filter((r) => !r.is_completed).slice(0, 3).map((r) => r.title).join(', ');
    return [
      user?.department ? `Department: ${user.department}` : '',
      user?.semester ? `Semester: ${user.semester}` : '',
      topTasks ? `Pending tasks: ${topTasks}` : 'No pending tasks',
      topReminders ? `Upcoming reminders: ${topReminders}` : '',
    ].filter(Boolean).join(' | ');
  }, [user, pendingTasks, reminders]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  if (loading) return <Loading text="Loading Dashboard..." />;

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {user?.name || 'Student'}</h1>
          <p className="page-subtitle">
            {[user?.department, user?.semester ? `Semester ${user.semester}` : null].filter(Boolean).join(' · ') || 'Your academic overview for today.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn btn-primary btn-sm" onClick={() => navigate('/tasks')}>
            <Plus size={14} /> Add Task
          </button>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={fetchData} />}

      {/* Daily Study Brief */}
      <div style={{ marginBottom: '1.25rem' }}>
        <AISuggestion suggestion={dailyBrief} />
      </div>

      {/* Summary Cards */}
      <div className="grid-4" style={{ marginBottom: '1.25rem' }}>
        <SummaryCard title="Active Tasks" count={pendingTasks.length} icon={CheckSquare} color="#3b82f6" />
        <SummaryCard title="Completed" count={`${completedCount}/${tasks.length}`} icon={CheckSquare} color="#10b981" />
        <SummaryCard title="Saved Notes" count={notes.length} icon={BookOpen} color="#8b5cf6" />
        <SummaryCard title="Upcoming Reminders" count={reminders.filter((r) => !r.is_completed).length} icon={Bell} color="#f59e0b" />
      </div>

      {/* Progress & Focus Timer */}
      <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>Task Completion</h3>
            <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--accent-blue)' }}>{completionPct}%</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${completionPct}%` }} />
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {completedCount} of {tasks.length} tasks finished. Keep momentum with short focused blocks.
          </p>
        </div>

        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Timer size={18} color="#0284c7" />
              <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>Focus Timer</h3>
            </div>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button
                type="button"
                className={`btn btn-sm ${timerMode === 'focus' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => switchTimerMode('focus')}
              >
                Focus
              </button>
              <button
                type="button"
                className={`btn btn-sm ${timerMode === 'break' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => switchTimerMode('break')}
              >
                Break
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '1.75rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#0f172a' }}>
              {mins}:{secs}
            </div>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setTimerRunning((r) => !r)}
              >
                {timerRunning ? <Pause size={14} /> : <Play size={14} />}
                {timerRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => switchTimerMode(timerMode)}
                title="Reset timer"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          {pendingTasks.length > 0 && (
            <select
              className="input-field"
              style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem' }}
              value={focusTaskId}
              onChange={(e) => setFocusTaskId(e.target.value)}
            >
              <option value="">Select task to focus on (optional)</option>
              {pendingTasks.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Lists */}
      <div className="grid-2">
        <PriorityList tasks={highPriorityTasks} />
        <UpcomingList reminders={reminders} />
      </div>

      {/* Floating Circular Ask AI Popup Button on Right Side */}
      <button
        onClick={() => setIsChatPopupOpen(prev => !prev)}
        className="floating-ai-btn"
        title={isChatPopupOpen ? "Close Assistant" : "Ask CampusPilot AI"}
        style={{
          position: 'fixed',
          bottom: '2rem',
          right: '2.5rem',
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #0284c7, #2563eb)',
          color: '#ffffff',
          border: 'none',
          boxShadow: '0 6px 20px rgba(2, 132, 199, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          zIndex: 90,
          transition: 'all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)'
        }}
      >
        {isChatPopupOpen ? <X size={24} /> : <Sparkles size={24} />}
      </button>

      {/* Quick AI Chat Popup Widget */}
      <AIPopupWidget 
        isOpen={isChatPopupOpen} 
        onClose={() => setIsChatPopupOpen(false)} 
        context={studentContext}
      />
    </div>
  );
};
