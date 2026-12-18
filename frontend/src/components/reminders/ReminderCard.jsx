import React from 'react';
import { Clock, Trash2, CheckSquare, Square, Pencil } from 'lucide-react';

function formatReminderTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ReminderCard = ({ reminder, onToggleComplete, onEdit, onDelete }) => {
  const timeValue = reminder.reminder_time || reminder.dateTime;
  const parsed = timeValue ? new Date(timeValue) : null;
  const isCompleted = Boolean(reminder.is_completed);
  const isOverdue = !isCompleted && parsed && !Number.isNaN(parsed.getTime()) && parsed.getTime() < Date.now();

  return (
    <div className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', opacity: isCompleted ? 0.65 : 1 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', flex: 1 }}>
        {onToggleComplete && (
          <button
            onClick={() => onToggleComplete(reminder)}
            title={isCompleted ? 'Mark upcoming' : 'Mark completed'}
            style={{ background: 'none', border: 'none', color: isCompleted ? '#059669' : '#64748b', cursor: 'pointer', marginTop: '0.15rem' }}
          >
            {isCompleted ? <CheckSquare size={19} /> : <Square size={19} />}
          </button>
        )}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <h4 style={{ fontWeight: 600, fontSize: '0.95rem', textDecoration: isCompleted ? 'line-through' : 'none' }}>
              {reminder.title}
            </h4>
            {isOverdue && <span className="badge badge-high">Due</span>}
          </div>
          {reminder.description && (
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{reminder.description}</p>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.45rem', fontSize: '0.8rem', color: isOverdue ? '#be123c' : '#d97706' }}>
            <Clock size={14} /> {formatReminderTime(timeValue)}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
        {onEdit && (
          <button onClick={() => onEdit(reminder)} title="Edit reminder" style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>
            <Pencil size={15} />
          </button>
        )}
        <button onClick={() => onDelete(reminder.id)} title="Delete reminder" style={{ background: 'none', border: 'none', color: '#e11d48', cursor: 'pointer' }}>
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
};
