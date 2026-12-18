import api, { extractApiError } from './api';

const DEFAULT_NOTES = [
  {
    id: '1',
    title: 'Data Structures Quick Reference',
    topic: 'CS',
    content: 'Arrays: O(1) access. Linked Lists: O(1) insertion. Binary Search Tree: O(log n) search.',
  },
  {
    id: '2',
    title: 'Physics Formulae - Waves',
    topic: 'Physics',
    content: 'v = f * lambda. Doppler effect frequency calculation notes.',
  },
];

function normalizeNotePayload(data) {
  const payload = { ...data };
  if (payload.category !== undefined && payload.topic === undefined) {
    payload.topic = payload.category || 'General';
    delete payload.category;
  }
  if (payload.topic !== undefined && !String(payload.topic).trim()) {
    payload.topic = 'General';
  }
  return payload;
}

export const noteService = {
  getNotes: async () => {
    try {
      const res = await api.get('/notes');
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to load notes');
      const saved = localStorage.getItem('cp_notes');
      if (!saved) {
        localStorage.setItem('cp_notes', JSON.stringify(DEFAULT_NOTES));
        return DEFAULT_NOTES;
      }
      return JSON.parse(saved);
    }
  },

  createNote: async (noteData) => {
    const payload = normalizeNotePayload(noteData);
    try {
      const res = await api.post('/notes', payload);
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to create note');
      const notes = await noteService.getNotes();
      const newNote = { ...payload, id: Date.now().toString() };
      const updated = [newNote, ...notes];
      localStorage.setItem('cp_notes', JSON.stringify(updated));
      return newNote;
    }
  },

  updateNote: async (id, updates) => {
    const payload = normalizeNotePayload(updates);
    try {
      const res = await api.put(`/notes/${id}`, payload);
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to update note');
      const notes = await noteService.getNotes();
      const updated = notes.map((n) => (n.id === id ? { ...n, ...payload } : n));
      localStorage.setItem('cp_notes', JSON.stringify(updated));
      return updated.find((n) => n.id === id);
    }
  },

  deleteNote: async (id) => {
    try {
      await api.delete(`/notes/${id}`);
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to delete note');
      const notes = await noteService.getNotes();
      const updated = notes.filter((n) => n.id !== id);
      localStorage.setItem('cp_notes', JSON.stringify(updated));
    }
  },

  extractTextFromFile: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await api.post('/notes/extract-text', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to extract text from file');
      if (/\.(txt|md|markdown|csv|json|log)$/i.test(file.name)) {
        const text = await file.text();
        return {
          filename: file.name,
          suggested_title: file.name.replace(/\.[^/.]+$/, ''),
          content: text.trim(),
        };
      }
      throw 'Backend is offline. PDF, Word, and PowerPoint uploads require the backend server.';
    }
  },
};
