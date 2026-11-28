import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Send } from 'lucide-react';
import type { AnnouncementItem, AuthUser, FacultyDashboardPayload } from '../../types/campus';
import { apiClient, ApiError } from '../../services/api';
import { SectionPanel, StatCard } from '../../components/ui/Primitives';
import { AiBriefingCard } from '../../components/dashboard/AiBriefingCard';

interface FacultyDashboardProps {
  user: AuthUser;
  data: FacultyDashboardPayload;
  onNavigate: (routeId: string) => void;
  onRefresh: () => Promise<void>;
}

export function FacultyDashboard({ user, data, onNavigate, onRefresh }: FacultyDashboardProps) {
  const [markingClassId, setMarkingClassId] = useState<string | null>(null);
  const [presentCounts, setPresentCounts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const cls of data.assignedClasses) {
      initial[cls.id] = Math.round(cls.enrolledCount * 0.88);
    }
    return initial;
  });
  const [attendanceNotice, setAttendanceNotice] = useState<string | null>(null);

  // Quick official announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState('CSE 5th Sem · Sec A & B');
  const [annCategory, setAnnCategory] = useState<AnnouncementItem['category']>('Academic');
  const [postingAnn, setPostingAnn] = useState(false);
  const [annFeedback, setAnnFeedback] = useState<string | null>(null);

  const handleMarkAttendance = async (classId: string) => {
    const presentCount = presentCounts[classId] ?? 50;
    setMarkingClassId(classId);
    setAttendanceNotice(null);
    try {
      const res = await apiClient.markClassAttendance(classId, presentCount);
      setAttendanceNotice(res.message);
      await onRefresh();
    } catch (err) {
      setAttendanceNotice(err instanceof ApiError ? err.message : 'Unable to save attendance.');
    } finally {
      setMarkingClassId(null);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnFeedback(null);
    if (annTitle.trim().length < 5 || annBody.trim().length < 10) {
      setAnnFeedback('Enter a clear title (5+ chars) and message body (10+ chars).');
      return;
    }
    setPostingAnn(true);
    try {
      await apiClient.publishAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
        audience: annAudience,
        category: annCategory,
        priority: 'Standard',
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnFeedback('Official class announcement published to students.');
      await onRefresh();
    } catch (err) {
      setAnnFeedback(err instanceof ApiError ? err.message : 'Could not publish announcement.');
    } finally {
      setPostingAnn(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Faculty Header */}
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {data.institution.shortName} · Faculty Workspace · {data.institution.academicTerm}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
              Welcome back, {user.fullName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {user.designation ?? 'Faculty Member'} · {user.department} ·{' '}
              <span className="font-mono text-xs text-slate-700">{user.identifier}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('attendance-management')}
              className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors whitespace-nowrap"
            >
              Attendance Register
            </button>
            <button
              type="button"
              onClick={() => onNavigate('student-performance')}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Performance Analytics
            </button>
          </div>
        </div>
      </section>

      {/* Faculty KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Assigned Classes"
          value={data.stats.assignedClasses}
          detail="238 total enrolled students"
          onClick={() => onNavigate('my-classes')}
        />
        <StatCard
          label="Today's Teaching Sessions"
          value={data.stats.todayLectures}
          detail="2 Lectures · 1 Lab session"
          tone="accent"
          onClick={() => onNavigate('my-classes')}
        />
        <StatCard
          label="Average Batch Attendance"
          value={`${data.stats.averageAttendance}%`}
          detail="Across all assigned sections"
          tone="positive"
          onClick={() => onNavigate('attendance-management')}
        />
        <StatCard
          label="Pending Evaluations"
          value={data.stats.pendingReviews}
          detail="CSE 3101 & Lab 06 submissions"
          tone="warning"
          onClick={() => onNavigate('assignments')}
        />
      </div>

      {/* Main 8-col + Right 4-col Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Today's Teaching Schedule */}
          <SectionPanel
            title="Today's Teaching Schedule"
            subtitle="Lectures and laboratory sessions assigned for today"
            actionLabel="All classes"
            onAction={() => onNavigate('my-classes')}
            bodyClassName="divide-y divide-slate-100"
          >
            {data.teachingSchedule.map((slot) => (
              <div
                key={slot.id}
                className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <span className="w-24 shrink-0 font-mono text-xs font-medium text-navy-900 tabular-nums pt-0.5">
                    {slot.startTime}–{slot.endTime}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900">
                      {slot.courseName} ({slot.section})
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono text-slate-700">{slot.courseCode}</span> ·{' '}
                      {slot.type} · {slot.room}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    slot.status === 'In Progress'
                      ? 'text-electric-600'
                      : slot.status === 'Completed'
                        ? 'text-emerald-700'
                        : 'text-slate-500'
                  }`}
                >
                  {slot.status}
                </span>
              </div>
            ))}
          </SectionPanel>

          {/* Attendance Management Quick Register */}
          <SectionPanel
            title="Attendance Management"
            subtitle="Record today’s roll call for your assigned sections (Demo Mode)"
            actionLabel="Full register"
            onAction={() => onNavigate('attendance-management')}
          >
            {attendanceNotice && (
              <div className="mx-5 mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{attendanceNotice}</span>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">Course & Section</th>
                    <th className="px-4 py-3 font-medium text-right">Avg %</th>
                    <th className="px-4 py-3 font-medium text-right">Present Today</th>
                    <th className="px-5 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.assignedClasses.map((cls) => (
                    <tr key={cls.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-navy-900">
                          {cls.courseCode} · {cls.section}
                        </p>
                        <p className="text-slate-500">
                          {cls.courseName} · {cls.room}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-navy-900 tabular-nums">
                        {cls.averageAttendance.toFixed(1)}%
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                          <input
                            type="number"
                            min={0}
                            max={cls.enrolledCount}
                            aria-label={`Present count for ${cls.section}`}
                            value={presentCounts[cls.id] ?? cls.enrolledCount}
                            onChange={(e) =>
                              setPresentCounts((prev) => ({
                                ...prev,
                                [cls.id]: Math.max(0, Math.min(cls.enrolledCount, Number(e.target.value))),
                              }))
                            }
                            className="w-16 rounded-md border border-slate-300 px-2 py-1 text-right text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                          />
                          <span className="text-slate-400">/ {cls.enrolledCount}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={markingClassId === cls.id}
                          onClick={() => void handleMarkAttendance(cls.id)}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            cls.attendanceMarkedToday
                              ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'bg-navy-900 text-white hover:bg-navy-800'
                          }`}
                        >
                          {markingClassId === cls.id
                            ? 'Saving...'
                            : cls.attendanceMarkedToday
                              ? 'Update'
                              : 'Mark Roll'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionPanel>

          {/* Student Performance Overview Chart */}
          <SectionPanel
            title="Student Performance Overview"
            subtitle="Mid-semester score average vs. section attendance percentage"
            actionLabel="Full analytics"
            onAction={() => onNavigate('student-performance')}
            bodyClassName="p-5"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.performance} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="section" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="avgMidSem" name="Mid-Sem Avg (%)" fill="#0B1F3A" radius={[5, 5, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="avgAttendance" name="Attendance (%)" fill="#2563EB" radius={[5, 5, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Assignment Management */}
          <SectionPanel
            title="Assignment Management"
            subtitle="Active coursework submission progress across sections"
            actionLabel="Manage all"
            onAction={() => onNavigate('assignments')}
            bodyClassName="divide-y divide-slate-100"
          >
            {data.assignments.map((asg) => {
              const submitted = asg.submissionsCount ?? 0;
              const total = asg.totalStudents ?? 60;
              const ratio = Math.round((submitted / total) * 100);
              return (
                <div key={asg.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-navy-900">{asg.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono text-slate-700">{asg.courseCode}</span> ·{' '}
                        {asg.section ?? 'CSE-5B'} · Due{' '}
                        <span className="font-mono tabular-nums">{asg.dueDate}</span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-navy-900 tabular-nums">
                      {submitted}/{total} submitted ({ratio}%)
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-electric-600"
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </SectionPanel>
        </div>

        {/* Right Rail */}
        <div className="space-y-6 lg:col-span-4">
          <AiBriefingCard />

          {/* Publish Official Announcement */}
          <SectionPanel
            title="Post Class Announcement"
            subtitle="Broadcast directly to assigned student noticeboards"
            bodyClassName="p-5"
          >
            <form onSubmit={handlePostAnnouncement} className="space-y-3">
              <div>
                <label htmlFor="fac-ann-title" className="block text-xs font-medium text-slate-700">
                  Announcement Title
                </label>
                <input
                  id="fac-ann-title"
                  type="text"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="e.g., CSE 3101 Lab Viva Rescheduled"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="fac-ann-aud" className="block text-xs font-medium text-slate-700">
                    Audience
                  </label>
                  <input
                    id="fac-ann-aud"
                    type="text"
                    value={annAudience}
                    onChange={(e) => setAnnAudience(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="fac-ann-cat" className="block text-xs font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    id="fac-ann-cat"
                    value={annCategory}
                    onChange={(e) => setAnnCategory(e.target.value as AnnouncementItem['category'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    <option value="Academic">Academic</option>
                    <option value="Examination">Examination</option>
                    <option value="Campus">Campus</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="fac-ann-body" className="block text-xs font-medium text-slate-700">
                  Message
                </label>
                <textarea
                  id="fac-ann-body"
                  rows={3}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Share schedule updates, syllabus instructions, or lab requirements..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>
              {annFeedback && <p className="text-xs font-medium text-electric-600">{annFeedback}</p>}
              <button
                type="submit"
                disabled={postingAnn}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{postingAnn ? 'Publishing...' : 'Publish Announcement'}</span>
              </button>
            </form>
          </SectionPanel>

          {/* Official Class Groups */}
          <SectionPanel
            title="Official Class Groups"
            subtitle="Moderated academic communication channels"
            actionLabel="Open groups"
            onAction={() => onNavigate('official-groups')}
            bodyClassName="divide-y divide-slate-100"
          >
            {data.groups.map((grp) => (
              <div key={grp.id} className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-navy-900">{grp.groupName}</p>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                    {grp.memberCount} members
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">{grp.lastMessage}</p>
              </div>
            ))}
          </SectionPanel>
        </div>
      </div>
    </div>
  );
}
