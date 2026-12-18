import React, { useEffect, useRef } from 'react';
import { Message } from './Message';
import { Loading } from '../common/Loading';

export const ChatWindow = ({ messages, loading, onSaveAsNote, onCreateTask }) => {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  return (
    <div
      className="glass-card"
      style={{
        height: '420px',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        padding: '1.25rem',
      }}
    >
      {messages.map((msg) => (
        <Message
          key={msg.id}
          message={msg}
          onSaveAsNote={onSaveAsNote}
          onCreateTask={onCreateTask}
        />
      ))}
      {loading && <Loading text="CampusPilot AI is thinking..." />}
      <div ref={bottomRef} />
    </div>
  );
};
