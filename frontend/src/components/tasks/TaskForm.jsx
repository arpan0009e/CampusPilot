import React, { useState, useEffect } from 'react';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { ErrorMessage } from '../common/ErrorMessage';
import { chatService } from '../../services/chatService';
import { Sparkles, X } from 'lucide-react';

function toDateInputValue(iso) {
  if (!iso) return '';
  return String(iso).slice(0, 10);
}

export const TaskForm = ({ initialTask = null, onSubmit, onCancel }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState('medium');
  const [status, setStatus] = useState('pending');
  const [dueDate, setDueDate] = useState('');
  const [createReminder, setCreateReminder] = useState(false);
  const [subtasks, setSubtasks] = useState([]);
  const [aiTips, setAiTips] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    if (initialTask) {
      setTitle(initialTask.title || '');
      setDescription(initialTask.description || '');
      setSubject(initialTask.subject || '');
      setPriority((initialTask.priority || 'medium').toLowerCase());
      setStatus((initialTask.status || 'pending').toLowerCase());
      setDueDate(toDateInputValue(initialTask.due_date || initialTask.dueDate));
      setSubtasks(initialTask.subtasks || []);
      setCreateReminder(false);
    } else {
      setTitle('');
      setDescription('');
      setSubject('');
      setPriority('medium');
      setStatus('pending');
      setDueDate('');
      setSubtasks([]);
      setCreateReminder(false);
    }
    setAiTips(null);
    setAiError('');
  }, [initialTask]);

  const handleAiBreakdown = async () => {
    if (!title.trim() || aiLoading) return;
    setAiError('');
    setAiLoading(true);
    try {
      const res = await chatService.getTaskSuggestions({
        title: title.trim(),
        description: description.trim() || null,
        subject: subject.trim() || null,
        due_date: dueDate ? `${dueDate}T23:59:00` : null,
      });
      if (res.suggested_priority) {
        setPriority(res.suggested_priority.toLowerCase());
      }
      if (Array.isArray(res.subtasks)) {
        setSubtasks(
          res.subtasks.map((st) => ({
            title: st.title,
            completed: false,
            estimated_minutes: st.estimated_minutes || 30,
          }))
        );
      }
      setAiTips({
        reason: res.priority_reason,
        minutes: res.estimated_total_minutes,
        tips: res.study_tips || [],
      });
    } catch (err) {
      setAiError(typeof err === 'string' ? err : 'Could not generate AI breakdown');
    } finally {
      setAiLoading(false);
    }
  };

  const handleRemoveSubtask = (index) => {
    setSubtasks((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSubmit(
      {
        title: title.trim(),
        description: description.trim() || null,
        subject: subject.trim() || null,
        priority,
        status,
        due_date: dueDate || null,
        subtasks,
      },
      { createReminder: !initialTask && Boolean(dueDate) && createReminder }
    );
  };

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
        <Input
          label="Task Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          placeholder="e.g. Read Physics Chapter 2"
        />
        <Input
          label="Subject (Optional)"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="e.g. CS301"
        />
      </div>

      <div className="input-group">
        <label className="input-label">Description (Optional)</label>
        <textarea
          className="input-field"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Take notes on key formulas and solve exercise problems"
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: initialTask ? '1fr 1fr 1fr' : '1fr 1fr', gap: '0.75rem' }}>
        <div className="input-group">
          <label className="input-label">Priority</label>
          <select className="input-field" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>

        {initialTask && (
          <div className="input-group">
            <label className="input-label">Status</label>
            <select className="input-field" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        )}

        <Input label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </div>

      {!initialTask && dueDate && (
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={createReminder}
            onChange={(e) => setCreateReminder(e.target.checked)}
          />
          <span>Also create a reminder 1 day before due date</span>
        </label>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          {subtasks.length > 0 ? `${subtasks.length} steps planned` : 'Break task into steps with AI'}
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleAiBreakdown}
          disabled={!title.trim() || aiLoading}
        >
          <Sparkles size={14} />
          {aiLoading ? 'Planning...' : 'AI Breakdown'}
        </Button>
      </div>

      {aiError && <ErrorMessage message={aiError} />}

      {aiTips && (
        <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '6px', padding: '0.65rem 0.75rem', marginBottom: '0.85rem', fontSize: '0.8rem', color: '#334155' }}>
          <div style={{ fontWeight: 600, color: '#0369a1', marginBottom: '0.25rem' }}>
            Estimated Effort: ~{aiTips.minutes} mins
          </div>
          {aiTips.reason && <div style={{ marginBottom: '0.25rem' }}>{aiTips.reason}</div>}
          {aiTips.tips.length > 0 && (
            <div style={{ color: '#475569' }}>Tip: {aiTips.tips[0]}</div>
          )}
        </div>
      )}

      {subtasks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1rem', maxHeight: '150px', overflowY: 'auto' }}>
          {subtasks.map((st, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                padding: '0.4rem 0.65rem',
                background: '#f8fafc',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                fontSize: '0.8rem',
              }}
            >
              <span style={{ flex: 1 }}>
                {st.title}
                {st.estimated_minutes ? ` (${st.estimated_minutes}m)` : ''}
              </span>
              <button
                type="button"
                onClick={() => handleRemoveSubtask(idx)}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}
                title="Remove step"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit">{initialTask ? 'Save Changes' : 'Create Task'}</Button>
      </div>
    </form>
  );
};
