import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider, useApp } from './context/AppContext';
import { ProtectedRoute } from './routes/ProtectedRoute';

import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Dashboard } from './pages/Dashboard';
import { Tasks } from './pages/Tasks';
import { Notes } from './pages/Notes';
import { Reminders } from './pages/Reminders';
import { Subjects } from './pages/Subjects';
import { Chat } from './pages/Chat';
import { ProfileModal } from './components/profile/ProfileModal';
import { Modal } from './components/common/Modal';
import { taskService } from './services/taskService';
import { noteService } from './services/noteService';
import { reminderService } from './services/reminderService';
import { subjectService } from './services/subjectService';

import {
  GraduationCap,
  LayoutDashboard,
  CheckSquare,
  BookOpen,
  Bell,
  BookMarked,
  MessageSquare,
  LogOut,
  Search,
  Sun,
  Moon,
  Timer,
} from 'lucide-react';

const Layout = ({ children }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, timerRunning, secondsLeft } = useApp();
  const navigate = useNavigate();
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Command Palette state (Ctrl+K)
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchData, setSearchData] = useState({ tasks: [], notes: [], reminders: [], subjects: [] });

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isSearchOpen) return;
    setSearchQuery('');
    Promise.allSettled([
      taskService.getTasks(),
      noteService.getNotes(),
      reminderService.getReminders(),
      subjectService.getSubjects(),
    ]).then(([t, n, r, s]) => {
      setSearchData({
        tasks: t.status === 'fulfilled' ? t.value : [],
        notes: n.status === 'fulfilled' ? n.value : [],
        reminders: r.status === 'fulfilled' ? r.value : [],
        subjects: s.status === 'fulfilled' ? s.value : [],
      });
    });
  }, [isSearchOpen]);

  const q = searchQuery.trim().toLowerCase();
  const matchedResults = [
    ...searchData.tasks
      .filter((t) => !q || t.title.toLowerCase().includes(q))
      .slice(0, 4)
      .map((t) => ({ type: 'Task', label: t.title, path: '/tasks' })),
    ...searchData.notes
      .filter((n) => !q || n.title.toLowerCase().includes(q) || (n.topic || '').toLowerCase().includes(q))
      .slice(0, 4)
      .map((n) => ({ type: 'Note', label: n.title, path: '/notes' })),
    ...searchData.reminders
      .filter((r) => !q || r.title.toLowerCase().includes(q))
      .slice(0, 4)
      .map((r) => ({ type: 'Reminder', label: r.title, path: '/reminders' })),
    ...searchData.subjects
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q))
      .slice(0, 4)
      .map((s) => ({ type: 'Subject', label: `${s.code} - ${s.name}`, path: '/subjects' })),
  ];

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="brand">
          <GraduationCap size={28} />
          <span>CampusPilot</span>
        </div>

        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="nav-item"
          style={{
            width: '100%',
            background: 'var(--bg-subtle)',
            border: '1px solid var(--border-color)',
            cursor: 'pointer',
            marginBottom: '0.85rem',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Search size={15} />
            <span>Quick Search</span>
          </span>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Ctrl+K</span>
        </button>

        <nav className="nav-menu">
          <NavLink to="/dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/tasks" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <CheckSquare size={20} />
            <span>Tasks</span>
          </NavLink>
          <NavLink to="/notes" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <BookOpen size={20} />
            <span>Notes</span>
          </NavLink>
          <NavLink to="/reminders" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <Bell size={20} />
            <span>Reminders</span>
          </NavLink>
          <NavLink to="/subjects" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <BookMarked size={20} />
            <span>Subjects</span>
          </NavLink>
          <NavLink to="/chat" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <MessageSquare size={20} />
            <span>AI Assistant</span>
          </NavLink>
        </nav>

        {timerRunning && (
          <div
            onClick={() => navigate('/dashboard')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.45rem 0.7rem',
              marginBottom: '0.65rem',
              borderRadius: '6px',
              background: 'rgba(2, 132, 199, 0.1)',
              color: 'var(--accent-blue)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Timer size={14} /> Focus
            </span>
            <span>{mins}:{secs}</span>
          </div>
        )}

        {/* Theme, User Info & Logout */}
        <div style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border-color)' }}>
          <button
            type="button"
            onClick={toggleTheme}
            className="nav-item"
            style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', marginBottom: '0.35rem' }}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>

          <div
            onClick={() => setIsProfileOpen(true)}
            title="Click to view and edit profile"
            className="nav-item"
            style={{
              cursor: 'pointer',
              marginBottom: '0.35rem',
              padding: '0.5rem',
            }}
          >
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user?.name || 'Student'}
                style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0, border: '2px solid var(--accent-blue)' }}
              />
            ) : (
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #e0f2fe, #bae6fd)',
                  color: '#0284c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  flexShrink: 0,
                }}
              >
                {user?.name ? user.name.charAt(0).toUpperCase() : 'S'}
              </div>
            )}
            <div style={{ overflow: 'hidden', flex: 1 }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', color: 'var(--text-primary)' }}>
                {user?.name || 'Student'}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                {user?.email || 'student@university.edu'}
              </div>
            </div>
          </div>

          <button
            onClick={logout}
            className="nav-item"
            style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', color: '#f43f5e' }}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Profile Edit Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />

      {/* Quick Search Modal (Ctrl+K) */}
      <Modal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} title="Quick Search">
        <input
          type="text"
          className="input-field"
          placeholder="Search tasks, notes, reminders, or subjects..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          autoFocus
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.85rem', maxHeight: '280px', overflowY: 'auto' }}>
          {matchedResults.length === 0 ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', padding: '0.5rem 0' }}>
              No matching items found.
            </div>
          ) : (
            matchedResults.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setIsSearchOpen(false);
                  navigate(item.path);
                }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-subtle)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontSize: '0.85rem',
                }}
              >
                <span>{item.label}</span>
                <span className="badge badge-info">{item.type}</span>
              </button>
            ))
          )}
        </div>
      </Modal>

      {/* Main Page Area */}
      <main className="main-content">
        {children}
      </main>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            {/* Protected Routes inside App Layout */}
            <Route path="/dashboard" element={<ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>} />
            <Route path="/tasks" element={<ProtectedRoute><Layout><Tasks /></Layout></ProtectedRoute>} />
            <Route path="/notes" element={<ProtectedRoute><Layout><Notes /></Layout></ProtectedRoute>} />
            <Route path="/reminders" element={<ProtectedRoute><Layout><Reminders /></Layout></ProtectedRoute>} />
            <Route path="/subjects" element={<ProtectedRoute><Layout><Subjects /></Layout></ProtectedRoute>} />
            <Route path="/chat" element={<ProtectedRoute><Layout><Chat /></Layout></ProtectedRoute>} />

            {/* Default Route */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </AuthProvider>
  );
}
