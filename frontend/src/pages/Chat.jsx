import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { chatService } from '../services/chatService';
import { taskService } from '../services/taskService';
import { noteService } from '../services/noteService';
import { reminderService } from '../services/reminderService';
import { ChatWindow } from '../components/chat/ChatWindow';
import { ChatInput } from '../components/chat/ChatInput';
import { SuggestedPrompts } from '../components/chat/SuggestedPrompts';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { Plus, Trash2 } from 'lucide-react';

export const Chat = () => {
  const { user } = useAuth();
  const [mode, setMode] = useState('chat'); // 'chat' | 'doubt'
  const [aiStatus, setAiStatus] = useState(null);

  // Chat state
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState(() => chatService.getDefaultMessages());
  const [followups, setFollowups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Context data
  const [tasks, setTasks] = useState([]);
  const [reminders, setReminders] = useState([]);

  // Concept Tutor state
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('college');
  const [question, setQuestion] = useState('');
  const [doubtResult, setDoubtResult] = useState(null);

  const loadInitialData = async () => {
    const [statusRes, sessionsRes, tasksRes, remindersRes] = await Promise.allSettled([
      chatService.getStatus(),
      chatService.getSessions(),
      taskService.getTasks(),
      reminderService.getReminders(),
    ]);
    if (statusRes.status === 'fulfilled') setAiStatus(statusRes.value);
    if (sessionsRes.status === 'fulfilled') setSessions(sessionsRes.value || []);
    if (tasksRes.status === 'fulfilled') setTasks(tasksRes.value || []);
    if (remindersRes.status === 'fulfilled') setReminders(remindersRes.value || []);
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const studentContext = useMemo(() => {
    const activeTasks = tasks
      .filter((t) => (t.status || '').toLowerCase() !== 'completed')
      .slice(0, 6)
      .map((t) => `${t.title} (${t.priority}${t.due_date ? `, due ${String(t.due_date).slice(0, 10)}` : ''})`)
      .join('; ');
    const activeReminders = reminders
      .filter((r) => !r.is_completed)
      .slice(0, 4)
      .map((r) => r.title)
      .join('; ');

    return [
      user?.department ? `Department: ${user.department}` : '',
      user?.semester ? `Semester: ${user.semester}` : '',
      activeTasks ? `Pending tasks: ${activeTasks}` : '',
      activeReminders ? `Upcoming reminders: ${activeReminders}` : '',
    ].filter(Boolean).join(' | ');
  }, [user, tasks, reminders]);

  const handleSelectSession = async (session) => {
    setError('');
    setActiveSessionId(session.id);
    setFollowups([]);
    const mapped = (session.messages || []).map((m, i) => ({
      id: `${session.id}-${i}`,
      sender: m.role === 'user' ? 'user' : 'ai',
      text: m.content,
    }));
    setMessages(mapped.length > 0 ? mapped : chatService.getDefaultMessages());
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setMessages(chatService.getDefaultMessages());
    setFollowups([]);
    setError('');
  };

  const handleDeleteSession = async (e, id) => {
    e.stopPropagation();
    try {
      await chatService.deleteSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeSessionId === id) handleNewChat();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to delete session');
    }
  };

  const handleSend = async (text) => {
    setError('');
    setActionNotice('');
    const userMsg = { id: `${Date.now()}-u`, sender: 'user', text };
    const streamMsgId = `${Date.now()}-stream`;
    const priorMessages = messages;
    setMessages((prev) => [...prev, userMsg, { id: streamMsgId, sender: 'ai', text: '' }]);
    setFollowups([]);
    setLoading(true);

    try {
      const aiReply = await chatService.streamMessage({
        message: text,
        history: priorMessages,
        context: studentContext || null,
        sessionId: activeSessionId,
        onChunk: (partialText) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === streamMsgId ? { ...m, text: partialText } : m))
          );
        },
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === streamMsgId ? { ...aiReply, id: streamMsgId } : m))
      );
      setFollowups(aiReply.suggestedFollowups || []);
      if (aiReply.sessionId) {
        setActiveSessionId(aiReply.sessionId);
        chatService.getSessions().then(setSessions).catch(() => {});
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== streamMsgId));
      setError(typeof err === 'string' ? err : "Couldn't reach the AI assistant.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAsNote = async (msg) => {
    const firstLine = (msg.text || '').split('\n')[0].replace(/[#*`]/g, '').trim();
    try {
      await noteService.createNote({
        title: firstLine.slice(0, 60) || 'AI Study Note',
        topic: 'AI Assistant',
        content: msg.text,
      });
      setActionNotice('Saved response to Study Notes.');
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to save as note');
    }
  };

  const handleCreateTaskFromMsg = async (msg) => {
    const firstLine = (msg.text || '').split('\n')[0].replace(/[#*`]/g, '').trim();
    try {
      await taskService.createTask({
        title: firstLine.slice(0, 80) || 'Follow-up study task',
        description: msg.text.slice(0, 400),
        priority: 'medium',
        status: 'pending',
      });
      setActionNotice('Created task from AI response.');
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to create task');
    }
  };

  const handleAskDoubt = async (e) => {
    e.preventDefault();
    if (!subject.trim() || !question.trim() || loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await chatService.askAcademicDoubt({
        subject: subject.trim(),
        topic: topic.trim() || null,
        question: question.trim(),
        difficulty_level: difficulty,
      });
      setDoubtResult(res);
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to generate concept explanation');
    } finally {
      setLoading(false);
    }
  };

  const isLive = aiStatus?.mode === 'live_gemini';

  return (
    <div>
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <h1 className="page-title">CampusPilot Assistance</h1>
            {aiStatus && (
              <span className={`badge ${isLive ? 'badge-low' : 'badge-neutral'}`}>
                {isLive ? 'Gemini Live' : 'Offline Mode'}
              </span>
            )}
          </div>
          <p className="page-subtitle">Context-aware study chat and structured concept tutor.</p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            className={`btn btn-sm ${mode === 'chat' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setMode('chat')}
          >
            Academic Chat
          </button>
          <button
            className={`btn btn-sm ${mode === 'doubt' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setMode('doubt')}
          >
            Concept Tutor
          </button>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={() => setError('')} />}
      {actionNotice && (
        <div style={{ marginBottom: '0.85rem', padding: '0.55rem 0.85rem', borderRadius: '8px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', fontSize: '0.82rem' }}>
          {actionNotice}
        </div>
      )}

      {mode === 'chat' ? (
        <div style={{ display: 'grid', gridTemplateColumns: sessions.length > 0 ? '220px 1fr' : '1fr', gap: '1rem', alignItems: 'start' }}>
          {sessions.length > 0 && (
            <div className="glass-card" style={{ padding: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Conversations</span>
                <button className="btn btn-secondary btn-sm" onClick={handleNewChat} title="New conversation" style={{ padding: '0.2rem 0.45rem' }}>
                  <Plus size={13} />
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '390px', overflowY: 'auto' }}>
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => handleSelectSession(s)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.35rem',
                      padding: '0.45rem 0.6rem',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '0.8rem',
                      background: activeSessionId === s.id ? '#e0f2fe' : '#f8fafc',
                      color: activeSessionId === s.id ? '#0369a1' : '#334155',
                      fontWeight: activeSessionId === s.id ? 600 : 400,
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(e, s.id)}
                      style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                      title="Delete session"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <ChatWindow
              messages={messages}
              loading={loading}
              onSaveAsNote={handleSaveAsNote}
              onCreateTask={handleCreateTaskFromMsg}
            />
            <SuggestedPrompts
              prompts={followups.length > 0 ? followups : undefined}
              onSelect={(prompt) => !loading && handleSend(prompt)}
            />
            <ChatInput onSend={handleSend} disabled={loading} />
          </div>
        </div>
      ) : (
        <div className="glass-card">
          <form onSubmit={handleAskDoubt}>
            <div className="grid-2" style={{ gap: '0.75rem' }}>
              <Input
                label="Subject / Course"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
                placeholder="e.g. Operating Systems"
              />
              <Input
                label="Topic (Optional)"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Semaphores vs Mutexes"
              />
            </div>

            <div className="input-group">
              <label className="input-label">Academic Level</label>
              <select className="input-field" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="beginner">Beginner</option>
                <option value="college">College</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            <div className="input-group">
              <label className="input-label">Question or Concept</label>
              <textarea
                className="input-field"
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                required
                placeholder="Describe what you want clarified..."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="submit" disabled={loading || !subject.trim() || !question.trim()}>
                {loading ? 'Analyzing...' : 'Explain Concept'}
              </Button>
            </div>
          </form>

          {loading && <Loading text="Preparing structured explanation..." />}

          {doubtResult && !loading && (
            <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem' }}>
              <div>
                <h4 style={{ fontWeight: 600, marginBottom: '0.35rem' }}>Explanation</h4>
                <p style={{ color: '#334155', lineHeight: 1.55, whiteSpace: 'pre-line' }}>{doubtResult.explanation}</p>
              </div>

              {doubtResult.key_concepts?.length > 0 && (
                <div>
                  <h4 style={{ fontWeight: 600, marginBottom: '0.35rem' }}>Key Concepts</h4>
                  <ul style={{ paddingLeft: '1.2rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    {doubtResult.key_concepts.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
              )}

              {doubtResult.examples?.length > 0 && (
                <div>
                  <h4 style={{ fontWeight: 600, marginBottom: '0.35rem' }}>Examples</h4>
                  <ul style={{ paddingLeft: '1.2rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    {doubtResult.examples.map((ex, i) => <li key={i}>{ex}</li>)}
                  </ul>
                </div>
              )}

              {doubtResult.recommended_study_steps?.length > 0 && (
                <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '8px', padding: '0.75rem' }}>
                  <h4 style={{ fontWeight: 600, color: '#0369a1', marginBottom: '0.35rem' }}>Recommended Study Steps</h4>
                  <ul style={{ paddingLeft: '1.2rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    {doubtResult.recommended_study_steps.map((step, i) => <li key={i}>{step}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
