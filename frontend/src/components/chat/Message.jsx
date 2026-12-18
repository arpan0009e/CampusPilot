import React, { useState } from 'react';
import { Bot, User, Copy, Check } from 'lucide-react';

function renderInline(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

function renderMarkdown(content) {
  const blocks = String(content || '').split(/```([\s\S]*?)```/g);
  return blocks.map((block, bIdx) => {
    if (bIdx % 2 === 1) {
      const cleaned = block.replace(/^[a-zA-Z0-9_-]+\n/, '');
      return (
        <pre key={bIdx}>
          <code>{cleaned}</code>
        </pre>
      );
    }

    const lines = block.split('\n');
    const elements = [];
    let listItems = [];
    let listType = null; // 'ul' | 'ol'

    const flushList = (keyPrefix) => {
      if (listItems.length > 0) {
        const ListTag = listType === 'ol' ? 'ol' : 'ul';
        elements.push(
          <ListTag key={`${keyPrefix}-${ListTag}`}>
            {listItems.map((item, i) => (
              <li key={i}>{renderInline(item)}</li>
            ))}
          </ListTag>
        );
        listItems = [];
        listType = null;
      }
    };

    lines.forEach((rawLine, idx) => {
      const line = rawLine.trim();
      if (!line) {
        flushList(`${bIdx}-${idx}`);
        return;
      }

      if (/^---+$/.test(line)) {
        flushList(`${bIdx}-${idx}`);
        elements.push(<hr key={`${bIdx}-${idx}`} className="chat-hr" />);
        return;
      }

      if (/^[-*]\s+/.test(line)) {
        if (listType && listType !== 'ul') flushList(`${bIdx}-${idx}`);
        listType = 'ul';
        listItems.push(line.replace(/^[-*]\s+/, ''));
        return;
      }

      if (/^\d+\.\s+/.test(line)) {
        if (listType && listType !== 'ol') flushList(`${bIdx}-${idx}`);
        listType = 'ol';
        listItems.push(line.replace(/^\d+\.\s+/, ''));
        return;
      }

      flushList(`${bIdx}-${idx}`);

      if (line.startsWith('#### ')) {
        elements.push(<h4 key={`${bIdx}-${idx}`}>{renderInline(line.slice(5))}</h4>);
      } else if (line.startsWith('### ')) {
        elements.push(<h4 key={`${bIdx}-${idx}`}>{renderInline(line.slice(4))}</h4>);
      } else if (line.startsWith('## ')) {
        elements.push(<h3 key={`${bIdx}-${idx}`}>{renderInline(line.slice(3))}</h3>);
      } else if (line.startsWith('# ')) {
        elements.push(<h3 key={`${bIdx}-${idx}`}>{renderInline(line.slice(2))}</h3>);
      } else if (line.startsWith('> ')) {
        elements.push(
          <blockquote key={`${bIdx}-${idx}`} className="chat-quote">
            {renderInline(line.slice(2))}
          </blockquote>
        );
      } else {
        elements.push(<p key={`${bIdx}-${idx}`}>{renderInline(line)}</p>);
      }
    });

    flushList(`${bIdx}-end`);
    return <React.Fragment key={bIdx}>{elements}</React.Fragment>;
  });
}

export const Message = ({ message, onSaveAsNote, onCreateTask }) => {
  const [copied, setCopied] = useState(false);
  const isAi = message.sender === 'ai';
  const showActions = isAi && message.id !== 'welcome' && Boolean(message.text);

  const handleCopy = () => {
    if (!message.text || !navigator.clipboard) return;
    navigator.clipboard.writeText(message.text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };

  return (
    <div style={{ display: 'flex', gap: '0.75rem', justifyContent: isAi ? 'flex-start' : 'flex-end', marginBottom: '1rem' }}>
      {isAi && (
        <div style={{ background: 'rgba(2, 132, 199, 0.12)', color: 'var(--accent-blue)', padding: '0.45rem', borderRadius: '50%', height: 'fit-content' }}>
          <Bot size={18} />
        </div>
      )}
      <div style={{ maxWidth: '78%' }}>
        <div
          className={isAi ? 'chat-markdown' : ''}
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '10px',
            fontSize: '0.875rem',
            lineHeight: '1.5',
            background: isAi ? 'var(--bg-subtle)' : '#0284c7',
            color: isAi ? 'var(--text-primary)' : '#ffffff',
            border: isAi ? '1px solid var(--border-color)' : 'none',
          }}
        >
          {isAi ? renderMarkdown(message.text) : message.text}
        </div>
        {showActions && (
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '0.3rem', paddingLeft: '0.2rem' }}>
            <button
              type="button"
              onClick={handleCopy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', background: 'none', border: 'none', fontSize: '0.72rem', color: 'var(--text-muted)', cursor: 'pointer', fontWeight: 500 }}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            {onSaveAsNote && (
              <button
                type="button"
                onClick={() => onSaveAsNote(message)}
                style={{ background: 'none', border: 'none', fontSize: '0.72rem', color: 'var(--text-muted)', cursor: 'pointer', fontWeight: 500 }}
              >
                Save as Note
              </button>
            )}
            {onCreateTask && (
              <button
                type="button"
                onClick={() => onCreateTask(message)}
                style={{ background: 'none', border: 'none', fontSize: '0.72rem', color: 'var(--text-muted)', cursor: 'pointer', fontWeight: 500 }}
              >
                Create Task
              </button>
            )}
          </div>
        )}
      </div>
      {!isAi && (
        <div style={{ background: 'var(--border-color)', color: 'var(--text-secondary)', padding: '0.45rem', borderRadius: '50%', height: 'fit-content' }}>
          <User size={18} />
        </div>
      )}
    </div>
  );
};
