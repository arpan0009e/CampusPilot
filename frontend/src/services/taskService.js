import api, { extractApiError } from './api';

const DEFAULT_TASKS = [
  {
    id: '1',
    title: 'Finish Database Normalization & ER Diagram',
    subject: 'CS304',
    priority: 'high',
    status: 'in_progress',
    due_date: '2026-12-19T18:00:00',
    description: 'Convert schema to 3NF and document foreign key constraints for Lab 4.',
    focus_minutes: 50,
    subtasks: [
      { title: 'Identify functional dependencies', completed: true, estimated_minutes: 20 },
      { title: 'Normalize tables to 3NF', completed: true, estimated_minutes: 30 },
      { title: 'Export final ER diagram PDF', completed: false, estimated_minutes: 15 },
    ],
  },
  {
    id: '2',
    title: 'Operating Systems Lab 5: Process Synchronization',
    subject: 'CS301',
    priority: 'high',
    status: 'pending',
    due_date: '2026-12-20T23:59:00',
    description: 'Implement producer-consumer using mutexes and POSIX semaphores in C.',
    focus_minutes: 25,
    subtasks: [
      { title: 'Review semaphore wait/signal semantics', completed: true, estimated_minutes: 20 },
      { title: 'Implement bounded buffer ring', completed: false, estimated_minutes: 45 },
      { title: 'Test multi-threaded race conditions', completed: false, estimated_minutes: 25 },
      { title: 'Write brief lab observations', completed: false, estimated_minutes: 15 },
    ],
  },
  {
    id: '3',
    title: 'Calculus III Problem Set #6',
    subject: 'MA202',
    priority: 'high',
    status: 'pending',
    due_date: '2026-12-17T17:00:00',
    description: 'Complete vector fields, line integrals, and Green theorem exercises (1-12).',
    focus_minutes: 0,
    subtasks: [],
  },
  {
    id: '4',
    title: 'Computer Networks: Socket Programming Assignment',
    subject: 'CS310',
    priority: 'medium',
    status: 'in_progress',
    due_date: '2026-12-22T18:00:00',
    description: 'Build a multi-client TCP chat echo server and verify packet framing.',
    focus_minutes: 75,
    subtasks: [
      { title: 'Set up TCP listener and client threads', completed: true, estimated_minutes: 40 },
      { title: 'Handle graceful client disconnect', completed: true, estimated_minutes: 20 },
      { title: 'Document protocol message format', completed: false, estimated_minutes: 20 },
    ],
  },
  {
    id: '5',
    title: 'Prepare Slides for Software Engineering Sprint Review',
    subject: 'CS308',
    priority: 'medium',
    status: 'pending',
    due_date: '2026-12-23T15:00:00',
    description: 'Summarize architecture diagram, API endpoints, and test coverage metrics.',
    focus_minutes: 0,
    subtasks: [],
  },
  {
    id: '6',
    title: 'Review Lecture Notes on B+ Trees & Indexing',
    subject: 'CS304',
    priority: 'low',
    status: 'pending',
    due_date: '2026-12-25T20:00:00',
    description: 'Go through node splitting examples and generate flashcards for midterm prep.',
    focus_minutes: 0,
    subtasks: [],
  },
  {
    id: '7',
    title: 'Submit Technical Writing Abstract Draft',
    subject: 'HS201',
    priority: 'medium',
    status: 'completed',
    due_date: '2026-12-15T17:00:00',
    description: 'Finalize 250-word abstract and IEEE citations for seminar paper.',
    focus_minutes: 50,
    subtasks: [],
  },
  {
    id: '8',
    title: 'Solve Discrete Math Graph Theory Practice Sheet',
    subject: 'MA204',
    priority: 'low',
    status: 'completed',
    due_date: '2026-12-16T18:00:00',
    description: 'Review Dijkstra, MST, and planar graph proofs before quiz.',
    focus_minutes: 25,
    subtasks: [],
  },
];

function normalizeTaskPayload(data) {
  const payload = { ...data };
  if (payload.priority) payload.priority = String(payload.priority).toLowerCase();
  if (payload.status) payload.status = String(payload.status).toLowerCase();
  if (payload.dueDate !== undefined) {
    payload.due_date = payload.dueDate || null;
    delete payload.dueDate;
  }
  if (payload.due_date === '') payload.due_date = null;
  if (payload.due_date && /^\d{4}-\d{2}-\d{2}$/.test(payload.due_date)) {
    payload.due_date = `${payload.due_date}T23:59:00`;
  }
  return payload;
}

export const taskService = {
  getTasks: async () => {
    try {
      const res = await api.get('/tasks');
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to load tasks');
      const saved = localStorage.getItem('cp_tasks');
      if (!saved) {
        localStorage.setItem('cp_tasks', JSON.stringify(DEFAULT_TASKS));
        return DEFAULT_TASKS;
      }
      return JSON.parse(saved);
    }
  },

  createTask: async (taskData) => {
    const payload = normalizeTaskPayload(taskData);
    try {
      const res = await api.post('/tasks', payload);
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to create task');
      const tasks = await taskService.getTasks();
      const newTask = {
        ...payload,
        id: Date.now().toString(),
        status: payload.status || 'pending',
        priority: payload.priority || 'medium',
        subtasks: payload.subtasks || [],
      };
      const updated = [newTask, ...tasks];
      localStorage.setItem('cp_tasks', JSON.stringify(updated));
      return newTask;
    }
  },

  updateTask: async (id, updates) => {
    const payload = normalizeTaskPayload(updates);
    try {
      const res = await api.put(`/tasks/${id}`, payload);
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to update task');
      const tasks = await taskService.getTasks();
      const updated = tasks.map((t) => (t.id === id ? { ...t, ...payload } : t));
      localStorage.setItem('cp_tasks', JSON.stringify(updated));
      return updated.find((t) => t.id === id);
    }
  },

  deleteTask: async (id) => {
    try {
      await api.delete(`/tasks/${id}`);
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to delete task');
      const tasks = await taskService.getTasks();
      const updated = tasks.filter((t) => t.id !== id);
      localStorage.setItem('cp_tasks', JSON.stringify(updated));
    }
  },
};
