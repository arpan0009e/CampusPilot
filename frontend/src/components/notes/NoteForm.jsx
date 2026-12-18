import React, { useState, useEffect, useRef } from 'react';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { ErrorMessage } from '../common/ErrorMessage';
import { noteService } from '../../services/noteService';
import { Upload } from 'lucide-react';

export const NoteForm = ({ initialNote = null, onSubmit, onCancel }) => {
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [content, setContent] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (initialNote) {
      setTitle(initialNote.title || '');
      setTopic(initialNote.topic || initialNote.category || '');
      setContent(initialNote.content || '');
    } else {
      setTitle('');
      setTopic('');
      setContent('');
    }
    setImportError('');
  }, [initialNote]);

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    setImporting(true);
    try {
      const res = await noteService.extractTextFromFile(file);
      if (!title.trim() && res.suggested_title) {
        setTitle(res.suggested_title);
      }
      setContent(res.content || '');
    } catch (err) {
      setImportError(typeof err === 'string' ? err : 'Failed to import file');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    onSubmit({
      title: title.trim(),
      topic: topic.trim() || 'General',
      content: content.trim(),
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Write notes or upload PDF, Word (.docx), PPT (.pptx), or text files
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.pptx,.txt,.md,.markdown,.csv,.json"
          onChange={handleFileImport}
          style={{ display: 'none' }}
        />
        <Button type="button" variant="secondary" size="sm" disabled={importing} onClick={() => fileInputRef.current?.click()}>
          <Upload size={13} /> {importing ? 'Uploading...' : 'Upload File'}
        </Button>
      </div>
      {importError && <ErrorMessage message={importError} />}
      <Input label="Note Title" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. Organic Chemistry Reactions" />
      <Input label="Topic / Subject" value={topic} onChange={(e) => setTopic(e.target.value)} required placeholder="e.g. Chemistry" />
      <div className="input-group">
        <label className="input-label">Content</label>
        <textarea
          className="input-field"
          rows={5}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          placeholder="Write your study notes here..."
        />
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit">{initialNote ? 'Save Changes' : 'Save Note'}</Button>
      </div>
    </form>
  );
};
