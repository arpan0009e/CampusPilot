import api, { extractApiError } from './api';

const DEFAULT_MESSAGES = [
  {
    id: 'welcome',
    sender: 'ai',
    text: 'Hello! I am CampusPilot AI. Ask me about your coursework, deadlines, or study plans.',
  },
];

function toHistoryPayload(messages = []) {
  return messages
    .filter((m) => m.id !== 'welcome' && m.text)
    .slice(-8)
    .map((m) => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text,
    }));
}

export const chatService = {
  getDefaultMessages: () => DEFAULT_MESSAGES,

  getStatus: async () => {
    try {
      const res = await api.get('/chat/status');
      return res.data;
    } catch {
      return { status: 'offline', mode: 'offline_mock', api_key_configured: false };
    }
  },

  getSessions: async () => {
    try {
      const res = await api.get('/chat/sessions');
      return res.data;
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Failed to load chat history');
      return [];
    }
  },

  getSession: async (sessionId) => {
    const res = await api.get(`/chat/sessions/${sessionId}`);
    return res.data;
  },

  deleteSession: async (sessionId) => {
    await api.delete(`/chat/sessions/${sessionId}`);
  },

  sendMessage: async ({ message, history = [], context = null, sessionId = null }) => {
    try {
      const res = await api.post('/chat/message', {
        message,
        history: toHistoryPayload(history),
        context,
        session_id: sessionId,
      });
      return {
        id: `${Date.now()}-ai`,
        sender: 'ai',
        text: res.data.response,
        sessionId: res.data.session_id,
        suggestedFollowups: res.data.suggested_followups || [],
      };
    } catch (err) {
      if (err.response) throw extractApiError(err, 'Could not reach CampusPilot AI');
      return {
        id: `${Date.now()}-ai`,
        sender: 'ai',
        text: 'Backend appears offline. Focus on your highest-priority pending tasks in 25-minute blocks and reconnect to use Gemini AI.',
        sessionId,
        suggestedFollowups: [
          'What should I focus on today?',
          'Help me create a 2-hour study schedule.',
        ],
      };
    }
  },

  streamMessage: async ({ message, history = [], context = null, sessionId = null, onChunk }) => {
    const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
    const token = localStorage.getItem('token');

    try {
      const response = await fetch(`${baseURL}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message,
          history: toHistoryPayload(history),
          context,
          session_id: sessionId,
        }),
      });

      if (!response.ok || !response.body) {
        return await chatService.sendMessage({ message, history, context, sessionId });
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      let finalMeta = { session_id: sessionId, suggested_followups: [] };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = JSON.parse(trimmed.slice(5).trim());
          if (payload.type === 'chunk' && payload.text) {
            fullText += payload.text;
            if (onChunk) onChunk(fullText);
          } else if (payload.type === 'done') {
            finalMeta = payload;
          }
        }
      }

      return {
        id: `${Date.now()}-ai`,
        sender: 'ai',
        text: fullText || 'I am here to help. Could you clarify your question?',
        sessionId: finalMeta.session_id || sessionId,
        suggestedFollowups: finalMeta.suggested_followups || [],
      };
    } catch {
      return await chatService.sendMessage({ message, history, context, sessionId });
    }
  },

  getTaskSuggestions: async ({ title, description, subject, due_date, available_hours_per_day = 2.0 }) => {
    try {
      const res = await api.post('/chat/task-suggestions', {
        title,
        description: description || null,
        subject: subject || null,
        due_date: due_date || null,
        available_hours_per_day,
      });
      return res.data;
    } catch (err) {
      throw extractApiError(err, 'Failed to generate AI task breakdown');
    }
  },

  summarizeNote: async ({ title, subject, content, summary_length = 'medium', format_type = 'bullet_points' }) => {
    try {
      const res = await api.post('/chat/summarize-note', {
        title,
        subject,
        content,
        summary_length,
        format_type,
      });
      return res.data;
    } catch (err) {
      throw extractApiError(err, 'Failed to summarize note');
    }
  },

  generateFlashcards: async ({ content, card_count = 5, focus_topic = null }) => {
    try {
      const res = await api.post('/chat/flashcards', {
        content,
        card_count,
        focus_topic,
      });
      return res.data;
    } catch (err) {
      throw extractApiError(err, 'Failed to generate flashcards');
    }
  },

  generateQuiz: async ({ content, question_count = 3 }) => {
    try {
      const res = await api.post('/chat/quiz', {
        content,
        question_count,
      });
      return res.data;
    } catch (err) {
      throw extractApiError(err, 'Failed to generate quiz');
    }
  },

  askAcademicDoubt: async ({ subject, topic, question, difficulty_level = 'college' }) => {
    try {
      const res = await api.post('/chat/academic-doubt', {
        subject,
        topic: topic || null,
        question,
        difficulty_level,
      });
      return res.data;
    } catch (err) {
      throw extractApiError(err, 'Failed to clarify academic doubt');
    }
  },
};
