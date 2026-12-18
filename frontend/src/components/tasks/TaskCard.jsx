import React, { useState } from 'react';
import { CheckSquare, Square, Trash2, Calendar, Pencil, Sparkles, Clock } from 'lucide-react';

function formatDueDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function isTaskOverdue(task) {
  const status = (task.status || '').toLowerCase();
  if (status === 'completed' || !task.due_date) return false;
  const due = new Date(task.due_date);
  return !Number.isNaN(due.getTime()) && due.getTime() < Date.now();
}

const STATUS_LABELS = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
};

export const TaskCard = ({ task, onToggleStatus, onEdit, onDelete, onToggleSubtask, onGeneratePlan }) => {
  const [planning, setPlanning] = useState(false);
  const status = (task.status || 'pending').toLowerCase();
  const priority = (task.priority || 'medium').toLowerCase();
  const isDone = status === 'completed';
  const overdue = isTaskOverdue(task);
  const subtasks = task.subtasks || [];
  const completedSteps = subtasks.filter((s) => s.completed).length;

  const handlePlan = async () => {
    if (!onGeneratePlan || planning) return;
    setPlanning(true);
    try {
      await onGeneratePlan(task);
    } finally {
      setPlanning(false);
    }
  };

  return (
    <div className="glass-card" style={{ opacity: isDone ? 0.65 : 1 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flex: 1 }}>
          <button
            onClick={() => onToggleStatus(task)}
            title={isDone ? 'Mark as pending' : 'Mark as completed'}
            style={{ background: 'none', border: 'none', color: isDone ? '#059669' : '#64748b', cursor: 'pointer', marginTop: '0.15rem' }}
          >
            {isDone ? <CheckSquare size={20} /> : <Square size={20} />}
          </button>

          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600, fontSize: '0.95rem', textDecoration: isDone ? 'line-through' : 'none' }}>
                {task.title}
              </span>
              <span className={`badge badge-${priority}`} style={{ textTransform: 'capitalize' }}>
                {priority}
              </span>
              {task.subject && <span className="badge badge-neutral">{task.subject}</span>}
              {status === 'in_progress' && (
                <span className="badge badge-info">{STATUS_LABELS[status]}</span>
              )}
              {overdue && <span className="badge badge-high">Overdue</span>}
            </div>

            {task.description && (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                {task.description}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
              {(task.due_date || task.dueDate) && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', color: overdue ? '#be123c' : '#64748b' }}>
                  <Calendar size={12} /> Due {formatDueDate(task.due_date || task.dueDate)}
                </div>
              )}
              {task.focus_minutes > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.75rem', color: '#0284c7' }}>
                  <Clock size={12} /> {task.focus_minutes}m focused
                </div>
              )}
            </div>

            {subtasks.length > 0 && (
              <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  <span>Milestones</span>
                  <span>{completedSteps}/{subtasks.length}</span>
                </div>
                <div className="progress-track" style={{ marginBottom: '0.5rem' }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.round((completedSteps / subtasks.length) * 100)}%` }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {subtasks.map((st, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onToggleSubtask && onToggleSubtask(task, idx)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        background: 'none',
                        border: 'none',
                        textAlign: 'left',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        color: st.completed ? '#94a3b8' : '#334155',
                        textDecoration: st.completed ? 'line-through' : 'none',
                      }}
                    >
                      {st.completed ? <CheckSquare size={14} color="#059669" /> : <Square size={14} color="#64748b" />}
                      <span style={{ flex: 1 }}>{st.title}</span>
                      {st.estimated_minutes && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.72rem', color: '#64748b' }}>
                          <Clock size={11} /> {st.estimated_minutes}m
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          {subtasks.length === 0 && !isDone && onGeneratePlan && (
            <button
              onClick={handlePlan}
              disabled={planning}
              title="Generate AI step-by-step plan"
              className="btn btn-secondary btn-sm"
              style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
            >
              <Sparkles size={13} />
              {planning ? 'Planning...' : 'AI Plan'}
            </button>
          )}
          {onEdit && (
            <button
              onClick={() => onEdit(task)}
              title="Edit task"
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '0.2rem' }}
            >
              <Pencil size={15} />
            </button>
          )}
          <button
            onClick={() => onDelete(task.id)}
            title="Delete task"
            style={{ background: 'none', border: 'none', color: '#e11d48', cursor: 'pointer', padding: '0.2rem' }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};
