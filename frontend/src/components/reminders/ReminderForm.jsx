import React, { useState, useEffect } from 'react';
import { Input } from '../common/Input';
import { Button } from '../common/Button';

function toDateTimeLocalValue(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso).slice(0, 16);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const ReminderForm = ({ initialReminder = null, onSubmit, onCancel }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reminderTime, setReminderTime] = useState('');

  useEffect(() => {
    if (initialReminder) {
      setTitle(initialReminder.title || '');
      setDescription(initialReminder.description || '');
      setReminderTime(toDateTimeLocalValue(initialReminder.reminder_time || initialReminder.dateTime));
    } else {
      setTitle('');
      setDescription('');
      setReminderTime('');
    }
  }, [initialReminder]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim() || !reminderTime) return;
    onSubmit({
      title: title.trim(),
      description: description.trim() || null,
      reminder_time: reminderTime,
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <Input label="Reminder Title" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. Physics Office Hours" />
      <Input label="Details (Optional)" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Ask prof about homework question #5" />
      <Input label="Date & Time" type="datetime-local" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} required />
      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit">{initialReminder ? 'Save Changes' : 'Add Reminder'}</Button>
      </div>
    </form>
  );
};
