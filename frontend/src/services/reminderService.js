import api, { extractApiError } from './api';

const DEFAULT_REMINDERS = [
  {
    id: '1',
    title: 'Submit DBMS ER Diagram Draft',
    description: 'Upload 3NF schema PDF to course portal',
    reminder_time: '2026-12-18T11:00:00',
    is_completed: false,
  },
  {
    id: '2',
    title: 'Operating Systems Lab Viva Prep',
    description: 'Review semaphore deadlocks and mutex code',
    reminder_time: '2026-12-19T16:30:00',
    is_completed: false,
  },
  {
    id: '3',
    title: 'Computer Networks Project Checkpoint',
    description: 'Demo TCP echo server with Dr. Kulkarni',
    reminder_time: '2026-12-20T14:00:00',
    is_completed: false,
  },
  {
    id: '4',
    title: 'Upload Technical Writing Abstract',
    description: 'Submitted 250-word abstract on portal',
    reminder_time: '2026-12-15T16:00:00',
    is_completed: true,
  },
];

function normalizeReminderPayload(data) {
  const payload = { ...data };
  if (payload.dateTime !== undefined && payload.reminder_time === undefined) {
    payload.reminder_time = payload.dateTime;
    delete payload.dateTime;
  }
  return payload;
}

export const reminderService = {
  getReminders: async () => {
    try {
      const res = await api.get('/reminders');
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to load reminders');
      const saved = localStorage.getItem('cp_reminders');
      if (!saved) {
        localStorage.setItem('cp_reminders', JSON.stringify(DEFAULT_REMINDERS));
        return DEFAULT_REMINDERS;
      }
      return JSON.parse(saved);
    }
  },

  createReminder: async (data) => {
    const payload = normalizeReminderPayload(data);
    try {
      const res = await api.post('/reminders', payload);
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to create reminder');
      const list = await reminderService.getReminders();
      const newItem = { ...payload, id: Date.now().toString(), is_completed: false };
      const updated = [newItem, ...list];
      localStorage.setItem('cp_reminders', JSON.stringify(updated));
      return newItem;
    }
  },

  updateReminder: async (id, updates) => {
    const payload = normalizeReminderPayload(updates);
    try {
      const res = await api.put(`/reminders/${id}`, payload);
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to update reminder');
      const list = await reminderService.getReminders();
      const updated = list.map((r) => (r.id === id ? { ...r, ...payload } : r));
      localStorage.setItem('cp_reminders', JSON.stringify(updated));
      return updated.find((r) => r.id === id);
    }
  },

  deleteReminder: async (id) => {
    try {
      await api.delete(`/reminders/${id}`);
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to delete reminder');
      const list = await reminderService.getReminders();
      const updated = list.filter((r) => r.id !== id);
      localStorage.setItem('cp_reminders', JSON.stringify(updated));
    }
  },
};
