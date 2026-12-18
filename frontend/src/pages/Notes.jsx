import React, { useState, useEffect, useMemo } from 'react';
import { noteService } from '../services/noteService';
import { chatService } from '../services/chatService';
import { NoteList } from '../components/notes/NoteList';
import { NoteForm } from '../components/notes/NoteForm';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Loading } from '../components/common/Loading';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { Plus, RotateCw } from 'lucide-react';

export const Notes = () => {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);

  // Study Studio state
  const [studyNote, setStudyNote] = useState(null);
  const [studyTab, setStudyTab] = useState('summary');
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyError, setStudyError] = useState('');
  const [summaryData, setSummaryData] = useState(null);
  const [flashcardsData, setFlashcardsData] = useState([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [quizData, setQuizData] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});

  const fetchNotes = async () => {
    try {
      setError('');
      const data = await noteService.getNotes();
      setNotes(data);
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to load notes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

  const topics = useMemo(() => {
    const set = new Set(notes.map((n) => n.topic || n.category).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [notes]);

  const handleSaveNote = async (noteData) => {
    try {
      setError('');
      if (editingNote) {
        await noteService.updateNote(editingNote.id, noteData);
      } else {
        await noteService.createNote(noteData);
      }
      setIsModalOpen(false);
      setEditingNote(null);
      fetchNotes();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to save note');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this note?')) {
      try {
        await noteService.deleteNote(id);
        fetchNotes();
      } catch (err) {
        setError(typeof err === 'string' ? err : 'Failed to delete note');
      }
    }
  };

  const loadStudyTool = async (note, tab, forceRegenerate = false) => {
    setStudyTab(tab);
    setStudyError('');
    if ((note.content || '').trim().length < 20) {
      setStudyError('Add at least 20 characters of content to use AI study tools.');
      return;
    }

    if (!forceRegenerate) {
      if (tab === 'summary' && note.saved_summary) {
        setSummaryData(note.saved_summary);
        return;
      }
      if (tab === 'flashcards' && Array.isArray(note.saved_flashcards) && note.saved_flashcards.length > 0) {
        setFlashcardsData(note.saved_flashcards);
        setCardIndex(0);
        setCardFlipped(false);
        return;
      }
    }

    setStudyLoading(true);
    try {
      if (tab === 'summary') {
        const res = await chatService.summarizeNote({
          title: note.title,
          subject: note.topic || note.category,
          content: note.content,
        });
        setSummaryData(res);
        await noteService.updateNote(note.id, { saved_summary: res });
        setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, saved_summary: res } : n)));
        setStudyNote((prev) => (prev?.id === note.id ? { ...prev, saved_summary: res } : prev));
      } else if (tab === 'flashcards') {
        const res = await chatService.generateFlashcards({
          content: note.content,
          card_count: 5,
          focus_topic: note.topic || note.category,
        });
        const cards = (res.flashcards || []).map((c) => ({ ...c, confidence: 'unrated' }));
        setFlashcardsData(cards);
        setCardIndex(0);
        setCardFlipped(false);
        await noteService.updateNote(note.id, { saved_flashcards: cards });
        setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, saved_flashcards: cards } : n)));
        setStudyNote((prev) => (prev?.id === note.id ? { ...prev, saved_flashcards: cards } : prev));
      } else if (tab === 'quiz') {
        const res = await chatService.generateQuiz({
          content: note.content,
          question_count: 3,
        });
        setQuizData(res.questions || []);
        setQuizAnswers({});
      }
    } catch (err) {
      setStudyError(typeof err === 'string' ? err : 'Failed to run AI study tool');
    } finally {
      setStudyLoading(false);
    }
  };

  const openStudyStudio = (note) => {
    setStudyNote(note);
    setSummaryData(note.saved_summary || null);
    setFlashcardsData(note.saved_flashcards || []);
    setQuizData([]);
    setQuizAnswers({});
    setCardIndex(0);
    setCardFlipped(false);
    loadStudyTool(note, 'summary');
  };

  const handleRateFlashcard = async (rating) => {
    if (!studyNote || flashcardsData.length === 0) return;
    const updatedCards = flashcardsData.map((c, idx) =>
      idx === cardIndex ? { ...c, confidence: rating } : c
    );
    setFlashcardsData(updatedCards);
    setCardFlipped(false);
    if (cardIndex < updatedCards.length - 1) {
      setCardIndex((i) => i + 1);
    }
    try {
      await noteService.updateNote(studyNote.id, { saved_flashcards: updatedCards });
      setNotes((prev) => prev.map((n) => (n.id === studyNote.id ? { ...n, saved_flashcards: updatedCards } : n)));
    } catch {
      // ignore background rating persistence failure
    }
  };

  const handleTabSwitch = (tab) => {
    if (!studyNote) return;
    if (tab === 'summary' && summaryData) {
      setStudyTab(tab);
      return;
    }
    if (tab === 'flashcards' && flashcardsData.length > 0) {
      setStudyTab(tab);
      return;
    }
    if (tab === 'quiz' && quizData.length > 0) {
      setStudyTab(tab);
      return;
    }
    loadStudyTool(studyNote, tab);
  };

  const filteredNotes = notes.filter((n) => {
    const topicVal = n.topic || n.category || '';
    const matchesTopic = selectedTopic === 'All' || topicVal === selectedTopic;
    const q = search.toLowerCase();
    const matchesSearch =
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      topicVal.toLowerCase().includes(q);
    return matchesTopic && matchesSearch;
  });

  const activeCard = flashcardsData[cardIndex];
  const answeredCount = Object.keys(quizAnswers).length;
  const correctCount = quizData.filter((q, idx) => quizAnswers[idx] === q.correct_option_index).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Study Notes</h1>
          <p className="page-subtitle">Organize lecture notes and generate summaries, flashcards, and quizzes.</p>
        </div>
        <Button onClick={() => { setEditingNote(null); setIsModalOpen(true); }}>
          <Plus size={16} /> Add Note
        </Button>
      </div>

      {error && <ErrorMessage message={error} onRetry={fetchNotes} />}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <div style={{ flex: '1 1 280px', maxWidth: '400px' }}>
          <Input
            placeholder="Search notes by title, content, or topic..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ marginBottom: 0 }}
          />
        </div>

        {topics.length > 1 && (
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {topics.map((topic) => (
              <button
                key={topic}
                className={`btn btn-sm ${selectedTopic === topic ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setSelectedTopic(topic)}
              >
                {topic}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? <Loading text="Loading notes..." /> : (
        <NoteList
          notes={filteredNotes}
          onEdit={(note) => { setEditingNote(note); setIsModalOpen(true); }}
          onDelete={handleDelete}
          onStudy={openStudyStudio}
        />
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setEditingNote(null); }}
        title={editingNote ? 'Edit Note' : 'Create New Note'}
      >
        <NoteForm
          initialNote={editingNote}
          onSubmit={handleSaveNote}
          onCancel={() => { setIsModalOpen(false); setEditingNote(null); }}
        />
      </Modal>

      <Modal
        isOpen={Boolean(studyNote)}
        onClose={() => setStudyNote(null)}
        title={studyNote ? `Study Studio: ${studyNote.title}` : 'Study Studio'}
        wide
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {[
              { key: 'summary', label: 'Summary' },
              { key: 'flashcards', label: 'Flashcards' },
              { key: 'quiz', label: 'Practice Quiz' },
            ].map((tab) => (
              <button
                key={tab.key}
                className={`btn btn-sm ${studyTab === tab.key ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleTabSwitch(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {studyNote && (
            <Button
              variant="secondary"
              size="sm"
              disabled={studyLoading}
              onClick={() => loadStudyTool(studyNote, studyTab, true)}
            >
              <RotateCw size={13} /> Regenerate
            </Button>
          )}
        </div>

        {studyError && <ErrorMessage message={studyError} />}
        {studyLoading && <Loading text="Generating study material..." />}

        {!studyLoading && !studyError && studyTab === 'summary' && summaryData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem' }}>
            <div>
              <h4 style={{ fontWeight: 600, marginBottom: '0.35rem' }}>Summary</h4>
              <p style={{ color: '#334155', lineHeight: 1.5 }}>{summaryData.summary}</p>
            </div>
            {summaryData.key_takeaways?.length > 0 && (
              <div>
                <h4 style={{ fontWeight: 600, marginBottom: '0.35rem' }}>Key Takeaways</h4>
                <ul style={{ paddingLeft: '1.2rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  {summaryData.key_takeaways.map((pt, i) => <li key={i}>{pt}</li>)}
                </ul>
              </div>
            )}
            {summaryData.high_yield_exam_points?.length > 0 && (
              <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '8px', padding: '0.75rem' }}>
                <h4 style={{ fontWeight: 600, color: '#0369a1', marginBottom: '0.35rem' }}>Exam Focus Points</h4>
                <ul style={{ paddingLeft: '1.2rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  {summaryData.high_yield_exam_points.map((pt, i) => <li key={i}>{pt}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}

        {!studyLoading && !studyError && studyTab === 'flashcards' && activeCard && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
              <span>Card {cardIndex + 1} of {flashcardsData.length}</span>
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                {activeCard.confidence && activeCard.confidence !== 'unrated' && (
                  <span className={`badge ${activeCard.confidence === 'easy' ? 'badge-low' : activeCard.confidence === 'good' ? 'badge-medium' : 'badge-high'}`} style={{ textTransform: 'capitalize' }}>
                    {activeCard.confidence}
                  </span>
                )}
                {activeCard.concept && <span className="badge badge-info">{activeCard.concept}</span>}
              </div>
            </div>

            <div
              onClick={() => setCardFlipped((f) => !f)}
              style={{
                minHeight: '160px',
                padding: '1.5rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                background: cardFlipped ? 'rgba(2, 132, 199, 0.08)' : 'var(--bg-subtle)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                cursor: 'pointer',
                gap: '0.65rem',
              }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                {cardFlipped ? 'Answer' : 'Question (click to flip)'}
              </span>
              <p style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.5 }}>
                {cardFlipped ? activeCard.back_answer : activeCard.front_question}
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.9rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => { setCardIndex((i) => Math.max(0, i - 1)); setCardFlipped(false); }}
                  disabled={cardIndex === 0}
                >
                  Previous
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setCardFlipped((f) => !f)}>
                  <RotateCw size={13} /> Flip
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => { setCardIndex((i) => Math.min(flashcardsData.length - 1, i + 1)); setCardFlipped(false); }}
                  disabled={cardIndex >= flashcardsData.length - 1}
                >
                  Next
                </Button>
              </div>

              <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Rate:</span>
                <Button size="sm" variant="danger" onClick={() => handleRateFlashcard('hard')}>Hard</Button>
                <Button size="sm" variant="secondary" onClick={() => handleRateFlashcard('good')}>Good</Button>
                <Button size="sm" variant="primary" onClick={() => handleRateFlashcard('easy')}>Easy</Button>
              </div>
            </div>
          </div>
        )}

        {!studyLoading && !studyError && studyTab === 'quiz' && quizData.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {answeredCount === quizData.length && (
              <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', padding: '0.65rem 0.85rem', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600 }}>
                Score: {correctCount} / {quizData.length}
              </div>
            )}
            {quizData.map((q, qIdx) => {
              const picked = quizAnswers[qIdx];
              const isAnswered = picked !== undefined;
              return (
                <div key={qIdx} style={{ padding: '0.85rem', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.6rem' }}>
                    {qIdx + 1}. {q.question}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {q.options.map((opt, optIdx) => {
                      const isSelected = picked === optIdx;
                      const isCorrect = optIdx === q.correct_option_index;
                      let bg = '#ffffff';
                      let borderColor = '#cbd5e1';
                      if (isAnswered) {
                        if (isCorrect) {
                          bg = '#ecfdf5';
                          borderColor = '#10b981';
                        } else if (isSelected) {
                          bg = '#fff1f2';
                          borderColor = '#f43f5e';
                        }
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => !isAnswered && setQuizAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                          style={{
                            textAlign: 'left',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '6px',
                            border: `1px solid ${borderColor}`,
                            background: bg,
                            fontSize: '0.85rem',
                            cursor: isAnswered ? 'default' : 'pointer',
                          }}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {isAnswered && q.explanation && (
                    <div style={{ marginTop: '0.55rem', fontSize: '0.8rem', color: '#475569' }}>
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
};
