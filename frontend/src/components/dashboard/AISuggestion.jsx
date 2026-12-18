import React from 'react';
import { Sparkles } from 'lucide-react';

export const AISuggestion = ({ suggestion }) => (
  <div className="glass-card" style={{ background: '#f0f9ff', borderColor: '#bae6fd' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem', color: '#0284c7' }}>
      <Sparkles size={18} />
      <h4 style={{ fontSize: '0.9rem', fontWeight: 600 }}>Daily Study Brief</h4>
    </div>
    <p style={{ fontSize: '0.85rem', color: '#334155', lineHeight: '1.45' }}>{suggestion}</p>
  </div>
);
