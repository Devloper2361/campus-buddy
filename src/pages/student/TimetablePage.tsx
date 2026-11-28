import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { StudentDashboardPayload, TimetableSlot } from '../../types/campus';
import { apiClient } from '../../services/api';
import { resolveTimetableRoom, resolveVenueToLocation } from '../../data/campusLocations';
import { SectionPanel } from '../../components/ui/Primitives';

interface TimetablePageProps {
  data: StudentDashboardPayload;
  onRefresh: () => Promise<void>;
  onNavigateToLocation?: (locationId: string, label?: string) => void;
}

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

interface TimetableConflict {
  day: string;
  slotA: TimetableSlot;
  slotB: TimetableSlot;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function detectTimetableConflicts(slots: TimetableSlot[]): {
  conflicts: TimetableConflict[];
  conflictingIds: Set<string>;
} {
  const conflicts: TimetableConflict[] = [];
  const conflictingIds = new Set<string>();
  const byDay = new Map<string, TimetableSlot[]>();

  for (const slot of slots) {
    const list = byDay.get(slot.day) ?? [];
    list.push(slot);
    byDay.set(slot.day, list);
  }

  for (const [day, daySlots] of byDay.entries()) {
    const sorted = [...daySlots].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const a = sorted[i];
        const b = sorted[j];
        if (toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime)) {
          conflicts.push({ day, slotA: a, slotB: b });
          conflictingIds.add(a.id);
          conflictingIds.add(b.id);
        }
      }
    }
  }

  return { conflicts, conflictingIds };
}

export function TimetablePage({ data, onRefresh, onNavigateToLocation }: TimetablePageProps) {
  const [selectedDay, setSelectedDay] = useState<(typeof WEEK_DAYS)[number] | 'All'>('Friday');
  const [showAddModal, setShowAddModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add personal / extra session form
  const [day, setDay] = useState<(typeof WEEK_DAYS)[number]>('Friday');
  const [startTime, setStartTime] = useState('17:30');
  const [endTime, setEndTime] = useState('18:30');
  const [courseCode, setCourseCode] = useState('STUDY');
  const [courseName, setCourseName] = useState('');
  const [room, setRoom] = useState('Central Library · 2nd Floor Reading Zone');
  const [type, setType] = useState<TimetableSlot['type']>('Study');
  const [submitting, setSubmitting] = useState(false);

  const slots = data.weeklyTimetable ?? [];
  const { conflicts, conflictingIds } = useMemo(() => detectTimetableConflicts(slots), [slots]);

  const visibleDays = selectedDay === 'All' ? WEEK_DAYS : [selectedDay];

  const slotsByDay = useMemo(() => {
    const map = new Map<string, TimetableSlot[]>();
    for (const d of WEEK_DAYS) {
      const filtered = slots
        .filter((s) => s.day === d)
        .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
      map.set(d, filtered);
    }
    return map;
  }, [slots]);

  const handleLocateSlot = (slot: TimetableSlot) => {
    if (!onNavigateToLocation) return;
    const roomMatch = resolveTimetableRoom(slot.room);
    if (roomMatch) {
      onNavigateToLocation(roomMatch.location.id, `${slot.courseCode} · ${roomMatch.roomLabel}`);
      return;
    }
    const venueMatch = resolveVenueToLocation(slot.room);
    if (venueMatch) {
      onNavigateToLocation(venueMatch.id, `${slot.courseCode} · ${slot.room}`);
    }
  };

  const handleAddSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (courseName.trim().length < 3) {
      setFeedback({ type: 'err', text: 'Please enter a session name (at least 3 characters).' });
      return;
    }
    if (startTime >= endTime) {
      setFeedback({ type: 'err', text: 'End time must be after start time.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiClient.addCustomTimetableSlot({
        day,
        startTime,
        endTime,
        courseCode: courseCode.trim() || type.toUpperCase(),
        courseName: courseName.trim(),
        room: room.trim() || 'Central Library',
        type,
      });
      await onRefresh();
      setCourseName('');
      setShowAddModal(false);
      setSelectedDay(day);
      setFeedback({
        type: 'ok',
        text: `Added "${courseName.trim()}" on ${day} (${startTime}–${endTime}). Conflict checker updated automatically.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not add custom timetable session.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCustom = async (slotId: string) => {
    setBusyId(slotId);
    setFeedback(null);
    try {
      await apiClient.deleteCustomTimetableSlot(slotId);
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Custom session removed from your timetable.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete session.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-navy-900">
            Weekly Timetable & Conflict Checker
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            CSE 5th Semester Section B academic schedule paired with personal study blocks, overlap detection, and classroom routing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-electric-700 transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Add Study / Club Session
        </button>
      </div>

      {/* Live Conflict Detection Panel */}
      {conflicts.length > 0 ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-semibold text-amber-950">
                {conflicts.length} Schedule {conflicts.length === 1 ? 'Conflict' : 'Conflicts'} Detected
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                Overlapping sessions were found in your weekly timetable. Remove or reschedule custom sessions to avoid missing mandatory lectures.
              </p>
              <ul className="mt-2.5 space-y-1.5">
                {conflicts.map((c, idx) => (
                  <li key={idx} className="text-xs font-medium text-amber-950">
                    <span className="font-semibold">{c.day}:</span> {c.slotA.courseCode} ({c.slotA.startTime}–{c.slotA.endTime}) overlaps with{' '}
                    {c.slotB.courseCode} — {c.slotB.courseName} ({c.slotB.startTime}–{c.slotB.endTime})
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-800">
          <span className="font-medium">
            Schedule Conflict Check Passed — All {slots.length} weekly sessions across Monday–Saturday are conflict-free.
          </span>
          <span className="font-mono text-[11px] text-emerald-700">Live Sync</span>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Day Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedDay('All')}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            selectedDay === 'All'
              ? 'bg-navy-900 text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          Full Week (Mon–Sat)
        </button>
        {WEEK_DAYS.map((d) => {
          const dayCount = slotsByDay.get(d)?.length ?? 0;
          const hasDayConflict = conflicts.some((c) => c.day === d);
          const active = selectedDay === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDay(d)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-electric-600 text-white'
                  : hasDayConflict
                    ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>{d === 'Friday' ? 'Friday (Today)' : d}</span>
              <span className={`font-mono text-[11px] ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                {dayCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Timetable Day Sections */}
      <div className="space-y-5">
        {visibleDays.map((dayName) => {
          const daySlots = slotsByDay.get(dayName) ?? [];
          return (
            <SectionPanel
              key={dayName}
              title={dayName === 'Friday' ? `${dayName} · Today’s Schedule` : dayName}
              subtitle={`${daySlots.length} scheduled ${daySlots.length === 1 ? 'session' : 'sessions'}`}
            >
              {daySlots.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-slate-500">
                  No sessions scheduled for {dayName}.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {daySlots.map((slot) => {
                    const hasConflict = conflictingIds.has(slot.id);
                    const hasMapMatch = Boolean(
                      resolveTimetableRoom(slot.room) || resolveVenueToLocation(slot.room)
                    );
                    return (
                      <div
                        key={slot.id}
                        className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                          hasConflict ? 'bg-amber-50/70' : ''
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          <div className="w-28 shrink-0 font-mono text-xs font-semibold text-navy-900 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              {slot.startTime}–{slot.endTime}
                            </span>
                            <p className="mt-1 text-[11px] font-medium text-slate-500">
                              {slot.type}
                              {slot.isCustom ? ' · Personal' : ''}
                            </p>
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-electric-600">
                                {slot.courseCode}
                              </span>
                              {hasConflict && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Time Overlap
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-sm font-semibold text-navy-900">
                              {slot.courseName}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {slot.room} · {slot.facultyName}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {onNavigateToLocation && hasMapMatch && (
                            <button
                              type="button"
                              onClick={() => handleLocateSlot(slot)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
                            >
                              <MapPin className="h-3.5 w-3.5 text-electric-600" />
                              Navigate to Room
                            </button>
                          )}
                          {slot.isCustom && (
                            <button
                              type="button"
                              disabled={busyId === slot.id}
                              onClick={() => handleDeleteCustom(slot.id)}
                              aria-label="Remove custom session"
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
                            >
                              {busyId === slot.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionPanel>
          );
        })}
      </div>

      {/* Add Personal / Club Session Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Add Timetable Session"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-electric-600" />
                <h2 className="font-display text-base font-semibold text-navy-900">
                  Add Personal / Extra Session
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddSession} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Day
                  <select
                    value={day}
                    onChange={(e) => setDay(e.target.value as (typeof WEEK_DAYS)[number])}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    {WEEK_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Session Type
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as TimetableSlot['type'])}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    <option value="Study">Study Block</option>
                    <option value="Club">Club / Society</option>
                    <option value="Lab">Extra Lab</option>
                    <option value="Tutorial">Remedial Tutorial</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Start Time
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  End Time
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-slate-700">
                Course / Tag Code
                <input
                  type="text"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="e.g., CSE 3108 or CODEX"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Session Title
                <input
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g., DBMS B+ Tree Group Study or Robotics Club Meet"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Campus Room / Venue
                <input
                  type="text"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="e.g., Central Library · Reading Hall"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-electric-600 px-4 py-2 text-xs font-semibold text-white hover:bg-electric-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
