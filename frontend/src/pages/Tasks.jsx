import React, { useState, useEffect, useMemo } from 'react';
import { taskService } from '../services/taskService';
import { reminderService } from '../services/reminderService';
import { chatService } from '../services/chatService';
import { TaskList } from '../components/tasks/TaskList';
import { TaskFilter } from '../components/tasks/TaskFilter';
import { TaskForm } from '../components/tasks/TaskForm';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Loading } from '../components/common/Loading';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { EmptyState } from '../components/common/EmptyState';
import { Plus, Calendar } from 'lucide-react';

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

export const Tasks = () => {
  const [tasks, setTasks] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'agenda'
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('default');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  const fetchTasks = async () => {
    try {
      setError('');
      const [taskData, remData] = await Promise.all([
        taskService.getTasks(),
        reminderService.getReminders(),
      ]);
      setTasks(taskData);
      setReminders(remData);
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const handleSaveTask = async (taskData, options = {}) => {
    try {
      setError('');
      if (editingTask) {
        await taskService.updateTask(editingTask.id, taskData);
      } else {
        await taskService.createTask(taskData);
        if (options.createReminder && taskData.due_date) {
          const due = new Date(`${String(taskData.due_date).slice(0, 10)}T09:00:00`);
          if (!Number.isNaN(due.getTime())) {
            due.setDate(due.getDate() - 1);
            await reminderService.createReminder({
              title: `Due tomorrow: ${taskData.title}`,
              description: taskData.subject ? `Subject: ${taskData.subject}` : null,
              reminder_time: due.toISOString().slice(0, 16),
            });
          }
        }
      }
      setIsModalOpen(false);
      setEditingTask(null);
      fetchTasks();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to save task');
    }
  };

  const handleToggleStatus = async (task) => {
    const current = (task.status || 'pending').toLowerCase();
    const newStatus = current === 'completed' ? 'pending' : 'completed';
    try {
      await taskService.updateTask(task.id, { status: newStatus });
      fetchTasks();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to update task');
    }
  };

  const handleToggleSubtask = async (task, subtaskIndex) => {
    const updatedSubtasks = (task.subtasks || []).map((st, idx) =>
      idx === subtaskIndex ? { ...st, completed: !st.completed } : st
    );
    try {
      await taskService.updateTask(task.id, { subtasks: updatedSubtasks });
      fetchTasks();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to update milestone');
    }
  };

  const handleGeneratePlan = async (task) => {
    try {
      setError('');
      const res = await chatService.getTaskSuggestions({
        title: task.title,
        description: task.description,
        subject: task.subject || null,
        due_date: task.due_date || null,
      });
      const subtasks = (res.subtasks || []).map((st) => ({
        title: st.title,
        completed: false,
        estimated_minutes: st.estimated_minutes || 30,
      }));
      await taskService.updateTask(task.id, { subtasks });
      fetchTasks();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to generate AI plan');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this task?')) {
      try {
        await taskService.deleteTask(id);
        fetchTasks();
      } catch (err) {
        setError(typeof err === 'string' ? err : 'Failed to delete task');
      }
    }
  };

  const openCreateModal = () => {
    setEditingTask(null);
    setIsModalOpen(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);
    setIsModalOpen(true);
  };

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      const status = (t.status || 'pending').toLowerCase();
      if (filter !== 'all' && status !== filter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.subject || '').toLowerCase().includes(q)
      );
    });

    if (sortBy === 'due_date') {
      return [...list].sort((a, b) => {
        if (!a.due_date) return 1;
        if (!b.due_date) return -1;
        return new Date(a.due_date) - new Date(b.due_date);
      });
    }
    if (sortBy === 'priority') {
      return [...list].sort(
        (a, b) => (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9)
      );
    }
    return list;
  }, [tasks, filter, search, sortBy]);

  const agendaItems = useMemo(() => {
    const now = Date.now();
    const horizon = now + 7 * 24 * 60 * 60 * 1000;
    const items = [];

    tasks.forEach((t) => {
      if ((t.status || '').toLowerCase() === 'completed' || !t.due_date) return;
      const ts = new Date(t.due_date).getTime();
      if (!Number.isNaN(ts) && ts <= horizon) {
        items.push({ id: `t-${t.id}`, kind: 'Task', title: t.title, meta: t.subject || t.priority, date: t.due_date, ts });
      }
    });
    reminders.forEach((r) => {
      if (r.is_completed || !r.reminder_time) return;
      const ts = new Date(r.reminder_time).getTime();
      if (!Number.isNaN(ts) && ts <= horizon) {
        items.push({ id: `r-${r.id}`, kind: 'Reminder', title: r.title, meta: r.description || '', date: r.reminder_time, ts });
      }
    });
    return items.sort((a, b) => a.ts - b.ts);
  }, [tasks, reminders]);

  return (
    <div>
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h1 className="page-title">Tasks Management</h1>
          <p className="page-subtitle">Track, sort, and break down your academic tasks.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button
            variant={viewMode === 'list' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('list')}
          >
            Task List
          </Button>
          <Button
            variant={viewMode === 'agenda' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('agenda')}
          >
            <Calendar size={14} /> 7-Day Agenda
          </Button>
          <Button onClick={openCreateModal}>
            <Plus size={16} /> Add Task
          </Button>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={fetchTasks} />}

      {viewMode === 'list' ? (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <div style={{ flex: '1 1 240px', maxWidth: '340px' }}>
              <Input
                placeholder="Search tasks or subjects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ marginBottom: 0 }}
              />
            </div>
            <select
              className="input-field"
              style={{ width: 'auto', minWidth: '160px' }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="default">Sort: Default</option>
              <option value="due_date">Sort: Due Date</option>
              <option value="priority">Sort: Priority</option>
            </select>
          </div>

          <TaskFilter filter={filter} setFilter={setFilter} />

          {loading ? <Loading text="Loading tasks..." /> : (
            <TaskList
              tasks={filteredTasks}
              onToggleStatus={handleToggleStatus}
              onEdit={openEditModal}
              onDelete={handleDelete}
              onToggleSubtask={handleToggleSubtask}
              onGeneratePlan={handleGeneratePlan}
            />
          )}
        </>
      ) : loading ? (
        <Loading text="Loading agenda..." />
      ) : agendaItems.length === 0 ? (
        <EmptyState title="Nothing due in the next 7 days" description="Tasks with due dates and upcoming reminders will appear here." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {agendaItems.map((item) => (
            <div key={item.id} className="glass-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span className={`badge ${item.kind === 'Task' ? 'badge-info' : 'badge-medium'}`}>{item.kind}</span>
                  <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{item.title}</span>
                </div>
                {item.meta && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{item.meta}</div>
                )}
              </div>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: item.ts < Date.now() ? '#e11d48' : 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                {new Date(item.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
              </span>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setEditingTask(null); }}
        title={editingTask ? 'Edit Task' : 'Create New Task'}
      >
        <TaskForm
          initialTask={editingTask}
          onSubmit={handleSaveTask}
          onCancel={() => { setIsModalOpen(false); setEditingTask(null); }}
        />
      </Modal>
    </div>
  );
};
