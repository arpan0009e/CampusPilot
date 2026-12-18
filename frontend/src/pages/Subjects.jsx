import React, { useState, useEffect } from 'react';
import { subjectService } from '../services/subjectService';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Loading } from '../components/common/Loading';
import { ErrorMessage } from '../components/common/ErrorMessage';
import { EmptyState } from '../components/common/EmptyState';
import { Plus, Pencil, Trash2, Calendar } from 'lucide-react';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function computeAttendanceStatus(attended, total, target) {
  if (total === 0) return { pct: 100, text: 'No classes recorded yet', ok: true };
  const pct = Math.round((attended / total) * 100);
  const ratio = target / 100;
  if (pct >= target) {
    const canMiss = Math.floor(attended / ratio - total);
    return {
      pct,
      text: canMiss > 0 ? `Can miss ${canMiss} class${canMiss > 1 ? 'es' : ''}` : 'On target threshold',
      ok: true,
    };
  }
  const needed = Math.ceil((ratio * total - attended) / (1 - ratio));
  return {
    pct,
    text: `Attend next ${needed} class${needed > 1 ? 'es' : ''} for ${target}%`,
    ok: false,
  };
}

export const Subjects = () => {
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState('courses'); // 'courses' | 'timetable'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);

  // Form state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [credits, setCredits] = useState('');
  const [attended, setAttended] = useState(0);
  const [total, setTotal] = useState(0);
  const [target, setTarget] = useState(75);
  const [slotDay, setSlotDay] = useState('Mon');
  const [slotStart, setSlotStart] = useState('09:00');
  const [slotEnd, setSlotEnd] = useState('10:00');
  const [slotRoom, setSlotRoom] = useState('');
  const [schedule, setSchedule] = useState([]);

  const fetchSubjects = async () => {
    try {
      setError('');
      const data = await subjectService.getSubjects();
      setSubjects(data);
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to load subjects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubjects();
  }, []);

  const openModal = (subject = null) => {
    setEditingSubject(subject);
    if (subject) {
      setCode(subject.code || '');
      setName(subject.name || '');
      setInstructor(subject.instructor || '');
      setCredits(subject.credits ?? '');
      setAttended(subject.attended_classes || 0);
      setTotal(subject.total_classes || 0);
      setTarget(subject.target_attendance || 75);
      setSchedule(subject.schedule || []);
    } else {
      setCode('');
      setName('');
      setInstructor('');
      setCredits('');
      setAttended(0);
      setTotal(0);
      setTarget(75);
      setSchedule([]);
    }
    setIsModalOpen(true);
  };

  const handleAddSlot = () => {
    if (!slotStart || !slotEnd) return;
    setSchedule((prev) => [
      ...prev,
      { day: slotDay, start_time: slotStart, end_time: slotEnd, room: slotRoom.trim() || null },
    ]);
    setSlotRoom('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    const payload = {
      code: code.trim(),
      name: name.trim(),
      instructor: instructor.trim() || null,
      credits: credits !== '' ? Number(credits) : null,
      attended_classes: Number(attended) || 0,
      total_classes: Math.max(Number(total) || 0, Number(attended) || 0),
      target_attendance: Number(target) || 75,
      schedule,
    };

    try {
      setError('');
      if (editingSubject) {
        await subjectService.updateSubject(editingSubject.id, payload);
      } else {
        await subjectService.createSubject(payload);
      }
      setIsModalOpen(false);
      fetchSubjects();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to save subject');
    }
  };

  const handleMarkAttendance = async (subject, present) => {
    try {
      await subjectService.updateSubject(subject.id, {
        attended_classes: subject.attended_classes + (present ? 1 : 0),
        total_classes: subject.total_classes + 1,
      });
      fetchSubjects();
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Failed to update attendance');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this subject?')) {
      try {
        await subjectService.deleteSubject(id);
        fetchSubjects();
      } catch (err) {
        setError(typeof err === 'string' ? err : 'Failed to delete subject');
      }
    }
  };

  return (
    <div>
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h1 className="page-title">Subjects & Timetable</h1>
          <p className="page-subtitle">Manage courses, class schedules, and attendance targets.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button
            variant={viewMode === 'courses' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('courses')}
          >
            Courses
          </Button>
          <Button
            variant={viewMode === 'timetable' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('timetable')}
          >
            <Calendar size={14} /> Timetable
          </Button>
          <Button onClick={() => openModal(null)}>
            <Plus size={16} /> Add Subject
          </Button>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={fetchSubjects} />}

      {loading ? (
        <Loading text="Loading subjects..." />
      ) : subjects.length === 0 ? (
        <EmptyState title="No subjects added" description="Add your semester courses to track attendance and weekly schedule." />
      ) : viewMode === 'courses' ? (
        <div className="grid-2">
          {subjects.map((sub) => {
            const info = computeAttendanceStatus(
              sub.attended_classes,
              sub.total_classes,
              sub.target_attendance
            );
            return (
              <div key={sub.id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-info">{sub.code}</span>
                      {sub.credits != null && (
                        <span className="badge badge-neutral">{sub.credits} cr</span>
                      )}
                    </div>
                    <h4 style={{ fontWeight: 600, fontSize: '1rem', marginTop: '0.35rem' }}>{sub.name}</h4>
                    {sub.instructor && (
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{sub.instructor}</p>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <button onClick={() => openModal(sub)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }} title="Edit subject">
                      <Pencil size={15} />
                    </button>
                    <button onClick={() => handleDelete(sub.id)} style={{ background: 'none', border: 'none', color: '#e11d48', cursor: 'pointer' }} title="Delete subject">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.3rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Attendance: {sub.attended_classes}/{sub.total_classes}
                    </span>
                    <span style={{ fontWeight: 700, color: info.ok ? '#059669' : '#e11d48' }}>
                      {info.pct}%
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.min(info.pct, 100)}%`,
                        background: info.ok ? '#059669' : '#e11d48',
                      }}
                    />
                  </div>
                  <div style={{ fontSize: '0.75rem', color: info.ok ? 'var(--text-muted)' : '#e11d48', marginTop: '0.3rem' }}>
                    {info.text}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.4rem', borderTop: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <Button size="sm" variant="secondary" onClick={() => handleMarkAttendance(sub, true)}>
                      +1 Present
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleMarkAttendance(sub, false)}>
                      +1 Missed
                    </Button>
                  </div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {(sub.schedule || []).length} slot{(sub.schedule || []).length === 1 ? '' : 's'}/wk
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid-2">
          {DAYS.map((day) => {
            const slots = subjects
              .flatMap((sub) =>
                (sub.schedule || [])
                  .filter((s) => s.day === day)
                  .map((s) => ({ ...s, code: sub.code, name: sub.name }))
              )
              .sort((a, b) => a.start_time.localeCompare(b.start_time));

            return (
              <div key={day} className="glass-card">
                <h4 style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: '0.65rem', color: 'var(--accent-blue)' }}>
                  {day}
                </h4>
                {slots.length === 0 ? (
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No classes scheduled</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {slots.map((slot, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '6px',
                          background: 'var(--bg-subtle)',
                          border: '1px solid var(--border-color)',
                          fontSize: '0.82rem',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{slot.code} - {slot.name}</div>
                          {slot.room && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Room {slot.room}</div>}
                        </div>
                        <span style={{ fontWeight: 600, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {slot.start_time} - {slot.end_time}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingSubject ? 'Edit Subject' : 'Add Subject'}
        wide
      >
        <form onSubmit={handleSave}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
            <Input label="Course Code" value={code} onChange={(e) => setCode(e.target.value)} required placeholder="CS301" />
            <Input label="Course Name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Operating Systems" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
            <Input label="Instructor (Optional)" value={instructor} onChange={(e) => setInstructor(e.target.value)} placeholder="Dr. Mehta" />
            <Input label="Credits" type="number" step="0.5" min="0" value={credits} onChange={(e) => setCredits(e.target.value)} placeholder="4" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <Input label="Attended" type="number" min="0" value={attended} onChange={(e) => setAttended(e.target.value)} />
            <Input label="Total Classes" type="number" min="0" value={total} onChange={(e) => setTotal(e.target.value)} />
            <Input label="Target %" type="number" min="1" max="100" value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>

          <div style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)', marginTop: '0.25rem' }}>
            <label className="input-label" style={{ display: 'block', marginBottom: '0.5rem' }}>Weekly Class Slots</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr auto', gap: '0.45rem', alignItems: 'center', marginBottom: '0.6rem' }}>
              <select className="input-field" value={slotDay} onChange={(e) => setSlotDay(e.target.value)}>
                {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <input type="time" className="input-field" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} />
              <input type="time" className="input-field" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} />
              <input type="text" className="input-field" placeholder="Room" value={slotRoom} onChange={(e) => setSlotRoom(e.target.value)} />
              <Button type="button" variant="secondary" size="sm" onClick={handleAddSlot}>Add</Button>
            </div>

            {schedule.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
                {schedule.map((s, idx) => (
                  <span key={idx} className="badge badge-neutral" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    {s.day} {s.start_time}-{s.end_time}{s.room ? ` (${s.room})` : ''}
                    <button
                      type="button"
                      onClick={() => setSchedule((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#e11d48', fontWeight: 700 }}
                    >
                      x
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editingSubject ? 'Save Changes' : 'Add Subject'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
