import React from 'react';
import { Trash2, Tag, Pencil, Sparkles } from 'lucide-react';

export const NoteCard = ({ note, onEdit, onDelete, onStudy }) => {
  const topicLabel = note.topic || note.category;

  return (
    <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '150px' }}>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <h4 style={{ fontWeight: 600, fontSize: '0.95rem', color: '#0f172a' }}>{note.title}</h4>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {onEdit && (
              <button onClick={() => onEdit(note)} title="Edit note" style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>
                <Pencil size={15} />
              </button>
            )}
            <button onClick={() => onDelete(note.id)} title="Delete note" style={{ background: 'none', border: 'none', color: '#e11d48', cursor: 'pointer' }}>
              <Trash2 size={15} />
            </button>
          </div>
        </div>
        <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: '1.45', whiteSpace: 'pre-line' }}>
          {note.content}
        </p>
      </div>

      <div style={{ marginTop: '0.85rem', paddingTop: '0.65rem', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        {topicLabel ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', color: '#0284c7', fontWeight: 500 }}>
            <Tag size={12} /> {topicLabel}
          </div>
        ) : <span />}

        {onStudy && (
          <button
            onClick={() => onStudy(note)}
            className="btn btn-secondary btn-sm"
            style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
          >
            <Sparkles size={13} /> Study Tools
          </button>
        )}
      </div>
    </div>
  );
};
