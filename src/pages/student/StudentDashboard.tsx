import React, { useState } from 'react';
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
import { ArrowRight, CalendarCheck, Clock, MapPin, MessageSquare, Sparkles } from 'lucide-react';
import type { AuthUser, StudentDashboardPayload } from '../../types/campus';
import { CAMPUS_ASSETS, getEventImageSrc } from '../../config/institution';
import { apiClient } from '../../services/api';
import { SectionPanel, StatCard } from '../../components/ui/Primitives';
import { SafeImage } from '../../components/ui/SafeImage';
import { AiBriefingCard } from '../../components/dashboard/AiBriefingCard';

interface StudentDashboardProps {
  user: AuthUser;
  data: StudentDashboardPayload;
  onNavigate: (routeId: string) => void;
  onRefresh: () => Promise<void>;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function StudentDashboard({ user, data, onNavigate, onRefresh }: StudentDashboardProps) {
  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const lowAttendanceSubjects = data.attendance.filter((s) => s.percentage < 75);
  const pendingAssignments = data.assignments.filter((a) => a.status === 'Pending');

  const handleToggleEvent = async (eventId: string) => {
    setBusyEventId(eventId);
    setActionFeedback(null);
    try {
      const res = await apiClient.toggleEventRegistration(eventId);
      setActionFeedback(
        res.isRegistered
          ? 'Event registration confirmed in Demo Mode.'
          : 'Event registration cancelled.'
      );
      await onRefresh();
    } catch {
      setActionFeedback('Unable to update event registration right now.');
    } finally {
      setBusyEventId(null);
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
      {/* Welcome Banner */}
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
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
          <div className="flex flex-wrap items-center gap-3">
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
              onClick={() => onNavigate('timetable')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>Full Timetable</span>
            </button>
          </div>
        </div>
      </section>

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
          detail="Next deadline in 3 days · CSE 3101"
          tone="accent"
          onClick={() => onNavigate('academics')}
        />
        <StatCard
          label="Registered Events"
          value={data.stats.registeredEvents}
          detail={`${data.events.length} campus events scheduled`}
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
            subtitle={`${data.timetable.length} scheduled sessions · Block C, Block E & Bansuri Guru Block`}
            actionLabel="View weekly schedule"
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
                    <span className={`shrink-0 text-xs font-semibold sm:text-right ${statusColor}`}>
                      {slot.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </SectionPanel>

          {/* Attendance Overview Chart & Subject Summary */}
          <SectionPanel
            title="Attendance Overview"
            subtitle="Subject-wise percentage vs. 75% ITER examination eligibility threshold"
            actionLabel="Detailed attendance log"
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
                <div
                  key={sub.courseCode}
                  className="flex items-center justify-between py-1 text-xs"
                >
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

          {/* Upcoming Campus Events */}
          <SectionPanel
            title="Upcoming Campus Events"
            subtitle="Register directly for ITER symposiums, placement workshops, and technical sessions"
            actionLabel="All events"
            onAction={() => onNavigate('events')}
            bodyClassName="divide-y divide-slate-100"
          >
            {data.events.slice(0, 3).map((evt) => (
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
                          Featured Event · {evt.category}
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
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>{evt.venue}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {evt.registeredCount}/{evt.capacity} seats
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyEventId === evt.id}
                    onClick={() => void handleToggleEvent(evt.id)}
                    className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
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
            ))}
          </SectionPanel>

          {/* Announcements + Recent Group Activity Split */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <SectionPanel
              title="Important Announcements"
              subtitle="Official circulars & faculty notices"
              actionLabel="Noticeboard"
              onAction={() => onNavigate('noticeboard')}
              bodyClassName="divide-y divide-slate-100"
            >
              {data.announcements.slice(0, 3).map((ann) => (
                <div key={ann.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className={ann.priority === 'Urgent' ? 'font-semibold text-red-700' : 'font-medium text-slate-600'}>
                      {ann.priority === 'Urgent' ? 'Urgent · ' : ''}
                      {ann.category}
                    </span>
                    <span className="tabular-nums">{ann.postedAt}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-navy-900">{ann.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {ann.body}
                  </p>
                </div>
              ))}
            </SectionPanel>

            <SectionPanel
              title="Recent Group Activity"
              subtitle="Class sections & club messages"
              actionLabel="Open groups"
              onAction={() => onNavigate('groups')}
              bodyClassName="divide-y divide-slate-100"
            >
              {data.groups.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => onNavigate('groups')}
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

          {/* Upcoming Deadlines */}
          <SectionPanel
            title="Upcoming Deadlines"
            subtitle="Active coursework submissions"
            actionLabel="All academics"
            onAction={() => onNavigate('academics')}
            bodyClassName="divide-y divide-slate-100"
          >
            {pendingAssignments.map((asg) => (
              <div key={asg.id} className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-navy-900">{asg.courseCode}</span>
                  <span className="font-medium text-amber-700">{asg.dueLabel}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-slate-900">{asg.title}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {asg.weightage} · Due <span className="font-mono tabular-nums">{asg.dueDate}</span>
                </p>
              </div>
            ))}
          </SectionPanel>

          {/* Quick Actions */}
          <SectionPanel title="Quick Actions" subtitle="Jump straight into daily tools" bodyClassName="p-4">
            <div className="grid grid-cols-1 gap-2">
              {[
                { label: 'Check Attendance Eligibility', route: 'attendance', icon: CalendarCheck },
                { label: 'View Weekly Timetable', route: 'timetable', icon: Clock },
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
              <div key={item.id} className="p-4">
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
              </div>
            ))}
          </SectionPanel>
        </div>
      </div>
    </div>
  );
}
