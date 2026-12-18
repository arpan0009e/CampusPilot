import api, { extractApiError } from './api';

const DEFAULT_SUBJECTS = [
  {
    id: '1',
    code: 'CS301',
    name: 'Operating Systems',
    instructor: 'Dr. R. Mehta',
    credits: 4,
    attended_classes: 18,
    total_classes: 21,
    target_attendance: 75,
    schedule: [
      { day: 'Mon', start_time: '09:00', end_time: '10:00', room: 'LH-204' },
      { day: 'Wed', start_time: '09:00', end_time: '10:00', room: 'LH-204' },
    ],
  },
  {
    id: '2',
    code: 'CS304',
    name: 'Database Management Systems',
    instructor: 'Prof. S. Nair',
    credits: 4,
    attended_classes: 14,
    total_classes: 20,
    target_attendance: 75,
    schedule: [
      { day: 'Tue', start_time: '11:00', end_time: '12:00', room: 'CS-102' },
      { day: 'Thu', start_time: '11:00', end_time: '12:00', room: 'CS-102' },
    ],
  },
];

export const subjectService = {
  getSubjects: async () => {
    try {
      const res = await api.get('/subjects');
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to load subjects');
      const saved = localStorage.getItem('cp_subjects');
      if (!saved) {
        localStorage.setItem('cp_subjects', JSON.stringify(DEFAULT_SUBJECTS));
        return DEFAULT_SUBJECTS;
      }
      return JSON.parse(saved);
    }
  },

  createSubject: async (data) => {
    try {
      const res = await api.post('/subjects', data);
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to create subject');
      const list = await subjectService.getSubjects();
      const newItem = { ...data, id: Date.now().toString() };
      const updated = [...list, newItem];
      localStorage.setItem('cp_subjects', JSON.stringify(updated));
      return newItem;
    }
  },

  updateSubject: async (id, updates) => {
    try {
      const res = await api.put(`/subjects/${id}`, updates);
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to update subject');
      const list = await subjectService.getSubjects();
      const updated = list.map((s) => (s.id === id ? { ...s, ...updates } : s));
      localStorage.setItem('cp_subjects', JSON.stringify(updated));
      return updated.find((s) => s.id === id);
    }
  },

  deleteSubject: async (id) => {
    try {
      await api.delete(`/subjects/${id}`);
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to delete subject');
      const list = await subjectService.getSubjects();
      const updated = list.filter((s) => s.id !== id);
      localStorage.setItem('cp_subjects', JSON.stringify(updated));
    }
  },
};
