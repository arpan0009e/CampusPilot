import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { chatService } from '../../services/chatService';
import { Message } from '../chat/Message';
import { Loading } from '../common/Loading';
import { Sparkles, X, Maximize2, Send } from 'lucide-react';

export const AIPopupWidget = ({ isOpen, onClose, context = null }) => {
  const navigate = useNavigate();
  const [messages, setMessages] = useState(() => chatService.getDefaultMessages());
  const [sessionId, setSessionId] = useState(null);
  const [followups, setFollowups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  if (!isOpen) return null;

  const sendText = async (userText) => {
    if (!userText.trim() || loading) return;

    const cleanText = userText.trim();
    const userMsg = { id: `${Date.now()}-u`, sender: 'user', text: cleanText };
    const streamMsgId = `${Date.now()}-ai`;
    const priorMessages = messages;
    setMessages([...priorMessages, userMsg, { id: streamMsgId, sender: 'ai', text: '' }]);
    setFollowups([]);
    setLoading(true);

    try {
      const aiReply = await chatService.streamMessage({
        message: cleanText,
        history: priorMessages,
        context,
        sessionId,
        onChunk: (partialText) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === streamMsgId ? { ...m, text: partialText } : m))
          );
        },
      });
      if (aiReply.sessionId) setSessionId(aiReply.sessionId);
      setMessages((prev) =>
        prev.map((m) => (m.id === streamMsgId ? { ...aiReply, id: streamMsgId } : m))
      );
      setFollowups(aiReply.suggestedFollowups || []);
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === streamMsgId
            ? {
                ...m,
                text: typeof err === 'string' ? err : "Sorry, I couldn't process your request right now.",
              }
            : m
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSend = (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const text = input;
    setInput('');
    sendText(text);
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '5.8rem',
        right: '2.5rem',
        width: '380px',
        maxWidth: 'calc(100vw - 3rem)',
        height: '500px',
        maxHeight: 'calc(100vh - 8rem)',
        background: '#ffffff',
        borderRadius: '16px',
        boxShadow: '0 12px 35px -4px rgba(15, 23, 42, 0.2), 0 4px 12px rgba(15, 23, 42, 0.08)',
        border: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 95,
        overflow: 'hidden',
        animation: 'fadeInUp 0.2s ease-out',
      }}
    >
      {/* Widget Header */}
      <div
        style={{
          padding: '0.85rem 1.15rem',
          background: 'linear-gradient(135deg, #0284c7, #0369a1)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.95rem' }}>
          <Sparkles size={18} />
          <span>CampusPilot AI</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <button
            onClick={() => {
              onClose();
              navigate('/chat');
            }}
            title="Open Full Chat"
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              borderRadius: '6px',
              color: '#ffffff',
              padding: '0.35rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Maximize2 size={15} />
          </button>
          <button
            onClick={onClose}
            title="Close"
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              borderRadius: '6px',
              color: '#ffffff',
              padding: '0.35rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '1rem',
          background: '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {messages.map((msg) => (
          <Message key={msg.id} message={msg} />
        ))}
        {followups.length > 0 && !loading && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.25rem' }}>
            {followups.map((item, i) => (
              <button
                key={i}
                type="button"
                onClick={() => sendText(item)}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.74rem', padding: '0.25rem 0.55rem' }}
              >
                {item}
              </button>
            ))}
          </div>
        )}
        {loading && <Loading text="CampusPilot AI is thinking..." />}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <form
        onSubmit={handleSend}
        style={{
          padding: '0.75rem 1rem',
          background: '#ffffff',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          gap: '0.5rem',
          alignItems: 'center',
        }}
      >
        <input
          type="text"
          className="input-field"
          style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}
          placeholder="Ask a quick question..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
          autoFocus
        />
        <button
          type="submit"
          className="btn btn-primary"
          style={{ padding: '0.5rem 0.75rem', borderRadius: '6px' }}
          disabled={loading || !input.trim()}
        >
          <Send size={15} />
        </button>
      </form>
    </div>
  );
};
