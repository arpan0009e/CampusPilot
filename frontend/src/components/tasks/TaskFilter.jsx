import React from 'react';

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
];

export const TaskFilter = ({ filter, setFilter }) => (
  <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
    {TABS.map((tab) => (
      <button
        key={tab.key}
        className={`btn btn-sm ${filter === tab.key ? 'btn-primary' : 'btn-secondary'}`}
        onClick={() => setFilter(tab.key)}
      >
        {tab.label}
      </button>
    ))}
  </div>
);
