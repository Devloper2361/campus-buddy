import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  MessageSquare,
  Navigation,
  Sparkles,
} from 'lucide-react';
import type { AuthUser, StudentDashboardPayload } from '../../types/campus';
import { CAMPUS_ASSETS, getEventImageSrc } from '../../config/institution';
import { apiClient } from '../../services/api';
import { getClassesNeededForTarget } from '../../utils/attendanceMath';
import { resolveTimetableRoom, resolveVenueToLocation } from '../../data/campusLocations';
import { SectionPanel, StatCard } from '../../components/ui/Primitives';
import { SafeImage } from '../../components/ui/SafeImage';
import { AiBriefingCard } from '../../components/dashboard/AiBriefingCard';

interface StudentDashboardProps {
  user: AuthUser;
  data: StudentDashboardPayload;
  onNavigate: (routeId: string) => void;
  onRefresh: () => Promise<void>;
  onNavigateToLocation?: (locationId: string, label?: string) => void;
  onOpenGroup?: (groupId: string) => void;
  onOpenAiPrompt?: (payload: { tab: 'tutor' | 'assignment'; subject?: string; prompt: string }) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function StudentDashboard({
  user,
  data,
  onNavigate,
  onRefresh,
  onNavigateToLocation,
  onOpenGroup,
  onOpenAiPrompt,
}: StudentDashboardProps) {
  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const lowAttendanceSubjects = data.attendance.filter((s) => s.percentage < 75);
  const pendingAssignments = data.assignments.filter((a) => a.status === 'Pending');
  const nextExam = data.exams[0] ?? null;
  const activeStudyTasks = data.studyPlan.filter((t) => !t.completed);

  // Determine the next/in-progress class for the Next Class Spotlight
  const nextClassSlot = useMemo(() => {
    const inProgress = data.timetable.find((s) => s.status === 'In Progress');
    if (inProgress) return inProgress;
    const upcoming = data.timetable.find((s) => s.status === 'Upcoming');
    return upcoming ?? data.timetable[0] ?? null;
  }, [data.timetable]);

  // Personalized event recommendations: prioritize relevant technical/placement/workshop events
  const recommendedEvents = useMemo(() => {
    const deptKey = user.department.toLowerCase();
    const isTechDept = deptKey.includes('computer') || deptKey.includes('electronics');
    const scoreEvent = (evt: StudentDashboardPayload['events'][number]) => {
      let score = 0;
      if (!evt.isRegistered) score += 2;
      if (isTechDept && (evt.category === 'Technical' || evt.category === 'Placement' || evt.category === 'Workshop')) {
        score += 3;
      }
      if (evt.featuredImage) score += 1;
      return score;
    };
    return [...data.events].sort((a, b) => scoreEvent(b) - scoreEvent(a)).slice(0, 3);
  }, [data.events, user.department]);

  // Dynamic Daily Student Priority List built from live records across modules
  const dailyPriorities = useMemo(() => {
    const items: Array<{
      id: string;
      tag: string;
      title: string;
      detail: string;
      tone: 'danger' | 'warning' | 'accent' | 'default';
      route: string;
    }> = [];

    if (lowAttendanceSubjects.length > 0) {
      const sub = lowAttendanceSubjects[0];
      const needed = getClassesNeededForTarget(sub.attended, sub.total);
      items.push({
        id: 'pri-att',
        tag: 'Attendance Risk',
        title: `Recover ${sub.courseCode} (${sub.percentage.toFixed(1)}%)`,
        detail: `Attend the next ${needed} consecutive classes to clear the 75% freeze on Dec 11.`,
        tone: 'danger',
        route: 'attendance',
      });
    }

    if (pendingAssignments.length > 0) {
      const asg = pendingAssignments[0];
      items.push({
        id: 'pri-asg',
        tag: 'Assignment Due',
        title: `${asg.courseCode}: ${asg.title}`,
        detail: `${asg.dueLabel} · ${asg.weightage}`,
        tone: 'warning',
        route: 'academics',
      });
    }

    if (nextExam) {
      items.push({
        id: 'pri-exam',
        tag: `Upcoming ${nextExam.examType}`,
        title: `${nextExam.courseCode} — ${nextExam.date}`,
        detail: `${nextExam.venue} · ${nextExam.time}`,
        tone: 'accent',
        route: 'academics',
      });
    }

    const urgentNotice = data.announcements.find((a) => a.priority === 'Urgent');
    if (urgentNotice) {
      items.push({
        id: 'pri-notice',
        tag: 'Urgent Circular',
        title: urgentNotice.title,
        detail: `${urgentNotice.authorName} · Read or summarize with Gemini`,
        tone: 'warning',
        route: 'noticeboard',
      });
    }

    if (activeStudyTasks.length > 0) {
      const task = activeStudyTasks[0];
      items.push({
        id: 'pri-study',
        tag: 'Study Queue',
        title: task.title,
        detail: `${task.courseCode} · ${task.durationMinutes} min · Target ${task.targetDate}`,
        tone: 'default',
        route: 'academics',
      });
    }

    return items.slice(0, 5);
  }, [lowAttendanceSubjects, pendingAssignments, nextExam, data.announcements, activeStudyTasks]);

  const handleToggleEvent = async (eventId: string) => {
    setBusyEventId(eventId);
    setActionFeedback(null);
    try {
      const res = await apiClient.toggleEventRegistration(eventId);
      setActionFeedback(
        res.isRegistered
          ? 'Event registration confirmed. Your QR pass is ready in Campus Events.'
          : 'Event registration cancelled.'
      );
      await onRefresh();
    } catch {
      setActionFeedback('Unable to update event registration right now.');
    } finally {
      setBusyEventId(null);
    }
  };

  const handleLocateRoom = (roomStr: string, label: string) => {
    if (!onNavigateToLocation) return;
    const match = resolveTimetableRoom(roomStr);
    if (match) {
      onNavigateToLocation(match.location.id, `${label} · ${match.roomLabel}`);
      return;
    }
    const venueMatch = resolveVenueToLocation(roomStr);
    if (venueMatch) {
      onNavigateToLocation(venueMatch.id, `${label} · ${roomStr}`);
    }
  };

  const chartData = data.attendance.map((item) => ({
    code: item.courseCode.replace(' ', ''),
    name: item.courseName,
    percentage: item.percentage,
    attended: item.attended,
    total: item.total,
  }));

  return (
    <div className="space-y-6">
      {/* Welcome Banner + Next Class Spotlight */}
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {data.institution.shortName} · {data.institution.academicTerm}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
              {getTimeGreeting()}, {user.fullName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {user.department} · Semester {user.semester ?? 5} · Section {user.section ?? 'B'} ·{' '}
              <span className="font-mono text-xs text-slate-700">{user.identifier}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('ai-assistant')}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-300" />
              <span>Ask AI Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('academics')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5 text-electric-600" />
              <span>Study Planner</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('campus-map')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <MapPin className="h-3.5 w-3.5 text-electric-600" />
              <span>Campus Map</span>
            </button>
          </div>
        </div>

        {/* Next Class & Classroom Navigation Bar */}
        {nextClassSlot && (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-electric-700">
                  {nextClassSlot.status === 'In Progress' ? 'Class In Progress' : 'Next Scheduled Class'}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-mono font-semibold text-navy-900 tabular-nums">
                  {nextClassSlot.startTime}–{nextClassSlot.endTime}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-slate-700">{nextClassSlot.courseCode}</span>
              </div>
              <p className="mt-0.5 text-sm font-semibold text-navy-900">
                {nextClassSlot.courseName}
              </p>
              <p className="text-xs text-slate-600">
                {nextClassSlot.room} · {nextClassSlot.facultyName}
              </p>
            </div>
            {onNavigateToLocation && (
              <button
                type="button"
                onClick={() => handleLocateRoom(nextClassSlot.room, nextClassSlot.courseCode)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-electric-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-electric-700 transition-colors whitespace-nowrap"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Navigate to Classroom</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Attendance Shortage Alert Banner */}
      {lowAttendanceSubjects.length > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-5 py-3.5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div className="text-xs leading-relaxed text-amber-950">
              <span className="font-semibold">
                Attendance Warning ({lowAttendanceSubjects[0].courseCode}):
              </span>{' '}
              Currently at{' '}
              <span className="font-mono font-bold tabular-nums">
                {lowAttendanceSubjects[0].percentage.toFixed(2)}%
              </span>
              . Attend the next{' '}
              <strong className="font-mono">
                {getClassesNeededForTarget(
                  lowAttendanceSubjects[0].attended,
                  lowAttendanceSubjects[0].total
                )}
              </strong>{' '}
              consecutive classes to reach the 75% examination minimum.
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {onOpenAiPrompt && (
              <button
                type="button"
                onClick={() =>
                  onOpenAiPrompt({
                    tab: 'tutor',
                    subject: lowAttendanceSubjects[0].courseCode,
                    prompt: `Build a step-by-step attendance recovery plan for ${lowAttendanceSubjects[0].courseCode} (${lowAttendanceSubjects[0].attended}/${lowAttendanceSubjects[0].total}) before the Dec 11 attendance freeze.`,
                  })
                }
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors whitespace-nowrap"
              >
                AI Recovery Plan
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 transition-colors whitespace-nowrap"
            >
              Open Predictor
            </button>
          </div>
        </div>
      )}

      {actionFeedback && (
        <div
          role="status"
          className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-navy-900"
        >
          {actionFeedback}
        </div>
      )}

      {/* 4 Core KPI Statistics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Overall Attendance"
          value={`${data.stats.overallAttendance.toFixed(2)}%`}
          detail={
            lowAttendanceSubjects.length > 0
              ? `${lowAttendanceSubjects.length} subject below 75% minimum`
              : 'All subjects above 75% minimum'
          }
          tone={lowAttendanceSubjects.length > 0 ? 'warning' : 'positive'}
          onClick={() => onNavigate('attendance')}
        />
        <StatCard
          label="Upcoming Assignments"
          value={data.stats.upcomingAssignments}
          detail={
            pendingAssignments[0]
              ? `${pendingAssignments[0].dueLabel} · ${pendingAssignments[0].courseCode}`
              : 'All current assignments submitted'
          }
          tone={pendingAssignments.length > 0 ? 'accent' : 'positive'}
          onClick={() => onNavigate('academics')}
        />
        <StatCard
          label="Registered Events"
          value={data.stats.registeredEvents}
          detail={`${data.events.length} campus events · QR passes ready`}
          tone="default"
          onClick={() => onNavigate('events')}
        />
        <StatCard
          label="Unread Group Messages"
          value={data.stats.unreadMessages}
          detail={`Across ${data.groups.length} active campus groups`}
          tone="default"
          onClick={() => onNavigate('groups')}
        />
      </div>

      {/* Main Content (8 cols) + Right Rail (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left / Main Column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Today's Timetable */}
          <SectionPanel
            title="Today's Timetable"
            subtitle={`${data.timetable.length} scheduled sessions · Click Route on any class for campus directions`}
            actionLabel="Full weekly timetable"
            onAction={() => onNavigate('timetable')}
          >
            <div className="divide-y divide-slate-100">
              {data.timetable.map((slot) => {
                const statusColor =
                  slot.status === 'In Progress'
                    ? 'text-electric-600'
                    : slot.status === 'Completed'
                      ? 'text-emerald-700'
                      : 'text-slate-500';
                return (
                  <div
                    key={slot.id}
                    className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="w-24 shrink-0 font-mono text-xs font-medium text-navy-900 tabular-nums pt-0.5">
                        {slot.startTime}–{slot.endTime}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-navy-900">
                          {slot.courseName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          <span className="font-mono text-slate-700">{slot.courseCode}</span> ·{' '}
                          {slot.type} · {slot.facultyName} · {slot.room}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className={`text-xs font-semibold ${statusColor}`}>{slot.status}</span>
                      {onNavigateToLocation && (
                        <button
                          type="button"
                          onClick={() => handleLocateRoom(slot.room, slot.courseCode)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:border-electric-600 hover:text-electric-600 transition-colors"
                        >
                          <MapPin className="h-3 w-3" />
                          Route
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionPanel>

          {/* Attendance Overview Chart & Subject Summary */}
          <SectionPanel
            title="Attendance Overview"
            subtitle="Subject-wise percentage vs. 75% ITER examination eligibility threshold"
            actionLabel="Attendance predictor"
            onAction={() => onNavigate('attendance')}
            bodyClassName="p-5"
          >
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="code"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [`${value}%`, 'Attendance']}
                  />
                  <ReferenceLine
                    y={75}
                    stroke="#DC2626"
                    strokeDasharray="4 4"
                    label={{ value: '75% Min', position: 'insideTopRight', fill: '#DC2626', fontSize: 11 }}
                  />
                  <Bar dataKey="percentage" radius={[6, 6, 0, 0]} maxBarSize={42}>
                    {chartData.map((entry) => {
                      const fill =
                        entry.percentage < 75
                          ? '#DC2626'
                          : entry.percentage < 80
                            ? '#D97706'
                            : '#0B1F3A';
                      return <Cell key={entry.code} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 border-t border-slate-100 pt-4 sm:grid-cols-2">
              {data.attendance.map((sub) => (
                <div key={sub.courseCode} className="flex items-center justify-between py-1 text-xs">
                  <div className="min-w-0 pr-3">
                    <span className="font-mono font-medium text-navy-900">{sub.courseCode}</span>
                    <span className="ml-2 truncate text-slate-600">{sub.courseName}</span>
                  </div>
                  <div className="shrink-0 font-mono tabular-nums">
                    <span
                      className={
                        sub.status === 'Shortage'
                          ? 'font-semibold text-red-700'
                          : sub.status === 'Borderline'
                            ? 'font-semibold text-amber-700'
                            : 'font-semibold text-emerald-700'
                      }
                    >
                      {sub.percentage.toFixed(2)}%
                    </span>
                    <span className="ml-1.5 text-slate-400">
                      ({sub.attended}/{sub.total})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </SectionPanel>

          {/* Personalized Event Recommendations */}
          <SectionPanel
            title="Recommended Campus Events"
            subtitle={`Matched to ${user.department} · Semester ${user.semester ?? 5} interests`}
            actionLabel="All events & QR passes"
            onAction={() => onNavigate('events')}
            bodyClassName="divide-y divide-slate-100"
          >
            {recommendedEvents.map((evt) => {
              const venueLoc = resolveVenueToLocation(evt.venue);
              return (
                <div key={evt.id} className="p-5">
                  {evt.featuredImage && (
                    <div className="relative mb-4 h-40 overflow-hidden rounded-lg">
                      <SafeImage
                        src={getEventImageSrc(evt.imageKey)}
                        alt={evt.title}
                        className="h-full w-full object-cover"
                        fallbackLabel="SOA TechSymposium"
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-navy-950/80 via-navy-900/20 to-transparent"
                        aria-hidden="true"
                      />
                      <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
                        <div>
                          <p className="text-[11px] font-medium text-blue-200">
                            Recommended for CSE · {evt.category}
                          </p>
                          <p className="font-display text-sm font-semibold">{evt.title}</p>
                        </div>
                        <span className="font-mono text-xs text-slate-200 tabular-nums shrink-0">
                          {evt.registeredCount}/{evt.capacity}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      {!evt.featuredImage && (
                        <h3 className="text-sm font-semibold text-navy-900">{evt.title}</h3>
                      )}
                      <p className="mt-0.5 text-xs text-slate-500">
                        {evt.organizer} · {evt.date} · {evt.time}
                      </p>
                      <p className="mt-1 inline-flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>{evt.venue}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {evt.registeredCount}/{evt.capacity} seats
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {venueLoc && onNavigateToLocation && (
                        <button
                          type="button"
                          onClick={() => onNavigateToLocation(venueLoc.id, evt.venue)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
                        >
                          Map Venue
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyEventId === evt.id}
                        onClick={() => void handleToggleEvent(evt.id)}
                        className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          evt.isRegistered
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-navy-900 text-white hover:bg-navy-800'
                        }`}
                      >
                        {busyEventId === evt.id
                          ? 'Updating...'
                          : evt.isRegistered
                            ? 'Registered'
                            : 'Register'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </SectionPanel>

          {/* Announcements + Recent Group Activity Split */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <SectionPanel
              title="University Announcements"
              subtitle="Official circulars with AI summarization"
              actionLabel="Noticeboard"
              onAction={() => onNavigate('noticeboard')}
              bodyClassName="divide-y divide-slate-100"
            >
              {data.announcements.slice(0, 3).map((ann) => (
                <button
                  key={ann.id}
                  type="button"
                  onClick={() => onNavigate('noticeboard')}
                  className="block w-full px-5 py-3.5 text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span
                      className={
                        ann.priority === 'Urgent'
                          ? 'font-semibold text-red-700'
                          : 'font-medium text-slate-600'
                      }
                    >
                      {ann.priority === 'Urgent' ? 'Urgent · ' : ''}
                      {ann.category}
                    </span>
                    <span className="tabular-nums">{ann.postedAt}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-navy-900">{ann.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {ann.body}
                  </p>
                </button>
              ))}
            </SectionPanel>

            <SectionPanel
              title="Recent Group Activity"
              subtitle="Jump straight into your active channels"
              actionLabel="All groups"
              onAction={() => onNavigate('groups')}
              bodyClassName="divide-y divide-slate-100"
            >
              {data.groups.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => (onOpenGroup ? onOpenGroup(grp.id) : onNavigate('groups'))}
                  className="block w-full px-5 py-3.5 text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-navy-900">{grp.groupName}</p>
                    <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                      {grp.timestamp}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">{grp.lastSender}:</span>{' '}
                    {grp.lastMessage}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {grp.groupType} · <span className="tabular-nums">{grp.memberCount} members</span>
                    {grp.unreadCount > 0 && (
                      <span className="ml-2 font-semibold text-electric-600 tabular-nums">
                        · {grp.unreadCount} unread
                      </span>
                    )}
                  </p>
                </button>
              ))}
            </SectionPanel>
          </div>
        </div>

        {/* Right Rail (4 cols) */}
        <div className="space-y-6 lg:col-span-4">
          {/* Gemini AI Daily Briefing */}
          <AiBriefingCard onOpenAssistant={() => onNavigate('ai-assistant')} />

          {/* Dynamic Daily Student Priority List */}
          <SectionPanel
            title="Today’s Priority Queue"
            subtitle="Live action items synced across modules"
            bodyClassName="divide-y divide-slate-100"
          >
            {dailyPriorities.length === 0 ? (
              <div className="flex items-center gap-2 px-5 py-6 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>All caught up — no urgent academic risks today.</span>
              </div>
            ) : (
              dailyPriorities.map((item) => {
                const tagColor =
                  item.tone === 'danger'
                    ? 'text-red-700'
                    : item.tone === 'warning'
                      ? 'text-amber-700'
                      : item.tone === 'accent'
                        ? 'text-electric-600'
                        : 'text-slate-500';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.route)}
                    className="flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className={`text-[11px] font-semibold ${tagColor}`}>{item.tag}</span>
                      <p className="mt-0.5 line-clamp-1 text-xs font-semibold text-navy-900">
                        {item.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                        {item.detail}
                      </p>
                    </div>
                    <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })
            )}
          </SectionPanel>

          {/* Upcoming Exam Countdown Card */}
          {nextExam && (
            <SectionPanel
              title="Next Exam Reminder"
              subtitle="Linked to your syllabus tracker"
              actionLabel="All exams"
              onAction={() => onNavigate('academics')}
              bodyClassName="p-5"
            >
              <div className="flex items-center gap-2 text-xs">
                <GraduationCap className="h-4 w-4 text-electric-600" />
                <span className="font-mono font-semibold text-electric-600">
                  {nextExam.courseCode}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-semibold text-navy-900">{nextExam.examType}</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-navy-900">{nextExam.courseName}</p>
              <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                {nextExam.date} · {nextExam.time}
              </p>
              <p className="mt-1 text-xs text-slate-500">{nextExam.venue}</p>
              {onNavigateToLocation && (
                <button
                  type="button"
                  onClick={() => handleLocateRoom(nextExam.venue, `${nextExam.courseCode} Exam`)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy-900 hover:border-electric-600 hover:bg-slate-50 transition-colors"
                >
                  <MapPin className="h-3.5 w-3.5 text-electric-600" />
                  Locate Exam Hall on Map
                </button>
              )}
            </SectionPanel>
          )}

          {/* Quick Actions */}
          <SectionPanel title="Quick Actions" subtitle="Jump straight into daily tools" bodyClassName="p-4">
            <div className="grid grid-cols-1 gap-2">
              {[
                { label: 'Check Attendance Predictor', route: 'attendance', icon: CalendarCheck },
                { label: 'Weekly Timetable & Conflicts', route: 'timetable', icon: Clock },
                { label: 'Message Section B Group', route: 'groups', icon: MessageSquare },
                { label: 'Ask Campus Buddy AI', route: 'ai-assistant', icon: Sparkles },
              ].map((action) => (
                <button
                  key={action.route}
                  type="button"
                  onClick={() => onNavigate(action.route)}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-xs font-semibold text-navy-900 hover:border-electric-600 hover:bg-slate-50 transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <action.icon className="h-4 w-4 text-electric-600" aria-hidden="true" />
                    <span>{action.label}</span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </button>
              ))}
            </div>
          </SectionPanel>

          {/* Marketplace Recommendations */}
          <SectionPanel
            title="Marketplace Picks"
            subtitle="Verified peer listings on campus"
            actionLabel="Browse all"
            onAction={() => onNavigate('marketplace')}
            bodyClassName="divide-y divide-slate-100"
          >
            {data.marketplace.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate('marketplace')}
                className="block w-full p-4 text-left hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-100">
                    <SafeImage
                      src={item.imageUrl ?? CAMPUS_ASSETS.marketplaceFeatured}
                      alt={item.title}
                      className="h-full w-full object-cover"
                      fallbackLabel={item.category}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-xs font-semibold text-navy-900">{item.title}</p>
                      <span className="shrink-0 font-mono text-xs font-bold text-navy-900 tabular-nums">
                        ₹{item.priceInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {item.condition} · {item.sellerName} ({item.sellerDept})
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </SectionPanel>
        </div>
      </div>
    </div>
  );
}
