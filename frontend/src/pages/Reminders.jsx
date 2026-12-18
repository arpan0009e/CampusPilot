import React, { useState, useEffect } from 'react';
import { reminderService } from '../services/reminderService';
import { ReminderList } from '../components/reminders/ReminderList';
import { ReminderForm } from '../components/reminders/ReminderForm';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { Plus, BellRing } from 'lucide-react';

export const Reminders = () => {
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('upcoming');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState(null);
  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const fetchReminders = async () => {
    try {
      setError('');
      const data = await reminderService.getReminders();
      setReminders(data);
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to load reminders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReminders();
  }, []);

  useEffect(() => {
    if (notifPermission !== 'granted') return undefined;
    const notifiedIds = new Set();
    const timer = setInterval(() => {
      const now = Date.now();
      reminders.forEach((item) => {
        if (item.is_completed || notifiedIds.has(item.id)) return;
        const ts = new Date(item.reminder_time || item.dateTime).getTime();
        if (!Number.isNaN(ts) && ts <= now && now - ts < 60000) {
          notifiedIds.add(item.id);
          new Notification('CampusPilot Reminder', { body: item.title });
        }
      });
    }, 15000);
    return () => clearInterval(timer);
  }, [reminders, notifPermission]);

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
  };

  const handleSaveReminder = async (data) => {
    try {
      setError('');
      if (editingReminder) {
        await reminderService.updateReminder(editingReminder.id, data);
      } else {
        await reminderService.createReminder(data);
      }
      setIsModalOpen(false);
      setEditingReminder(null);
      fetchReminders();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to save reminder');
    }
  };

  const handleToggleComplete = async (reminder) => {
    try {
      await reminderService.updateReminder(reminder.id, {
        is_completed: !reminder.is_completed,
      });
      fetchReminders();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to update reminder');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this reminder?')) {
      try {
        await reminderService.deleteReminder(id);
        fetchReminders();
      } catch (err) {
        setError(typeof err === 'string' ? err : 'Failed to delete reminder');
      }
    }
  };

  const filteredReminders = reminders.filter((r) => {
    if (filter === 'upcoming') return !r.is_completed;
    if (filter === 'completed') return Boolean(r.is_completed);
    return true;
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Reminders</h1>
          <p className="page-subtitle">Stay ahead of deadlines, office hours, and study sessions.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {notifPermission === 'default' && (
            <Button variant="secondary" onClick={handleEnableNotifications}>
              <BellRing size={15} /> Enable Alerts
            </Button>
          )}
          <Button onClick={() => { setEditingReminder(null); setIsModalOpen(true); }}>
            <Plus size={16} /> Add Reminder
          </Button>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={fetchReminders} />}

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        {[
          { key: 'upcoming', label: 'Upcoming' },
          { key: 'completed', label: 'Completed' },
          { key: 'all', label: 'All' },
        ].map((tab) => (
          <button
            key={tab.key}
            className={`btn btn-sm ${filter === tab.key ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? <Loading text="Loading reminders..." /> : (
        <ReminderList
          reminders={filteredReminders}
          onToggleComplete={handleToggleComplete}
          onEdit={(item) => { setEditingReminder(item); setIsModalOpen(true); }}
          onDelete={handleDelete}
        />
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setEditingReminder(null); }}
        title={editingReminder ? 'Edit Reminder' : 'Create New Reminder'}
      >
        <ReminderForm
          initialReminder={editingReminder}
          onSubmit={handleSaveReminder}
          onCancel={() => { setIsModalOpen(false); setEditingReminder(null); }}
        />
      </Modal>
    </div>
  );
};
