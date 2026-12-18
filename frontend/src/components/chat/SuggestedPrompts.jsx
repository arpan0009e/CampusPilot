import React from 'react';

const DEFAULT_PROMPTS = [
  'What should I focus on today?',
  'Help me create a 2-hour study schedule.',
  'How can I better prepare for my exams?',
  'Summarize my pending tasks.',
];

export const SuggestedPrompts = ({ prompts = DEFAULT_PROMPTS, onSelect }) => {
  if (!prompts || prompts.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', margin: '0.75rem 0' }}>
      {prompts.map((p, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => onSelect(p)}
          style={{
            background: '#f1f5f9',
            border: '1px solid #cbd5e1',
            color: '#334155',
            borderRadius: '6px',
            padding: '0.35rem 0.7rem',
            fontSize: '0.78rem',
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          {p}
        </button>
      ))}
    </div>
  );
};
