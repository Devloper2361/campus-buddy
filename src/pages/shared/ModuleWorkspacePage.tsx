import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, MapPin, Send } from 'lucide-react';
import type {
  AnnouncementItem,
  AuthUser,
  CampusEvent,
  RoleDashboardPayload,
} from '../../types/campus';
import { ROLE_NAVIGATION } from '../../config/navigation';
import { CAMPUS_ASSETS } from '../../config/institution';
import { apiClient, ApiError } from '../../services/api';
import { EmptyState, SectionPanel } from '../../components/ui/Primitives';
import { SafeImage } from '../../components/ui/SafeImage';

interface ModuleWorkspacePageProps {
  routeId: string;
  user: AuthUser;
  data: RoleDashboardPayload;
  onNavigate: (routeId: string) => void;
  onRefresh: () => Promise<void>;
}

export function ModuleWorkspacePage({
  routeId,
  user,
  data,
  onNavigate,
  onRefresh,
}: ModuleWorkspacePageProps) {
  const [filterText, setFilterText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Announcement composer state (for Faculty / Admin Announcements page)
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState(
    user.role === 'admin' ? 'All B.Tech Departments' : 'CSE 5th Sem · Sec A & B'
  );
  const [annCategory, setAnnCategory] = useState<AnnouncementItem['category']>('Academic');
  const [annPriority, setAnnPriority] = useState<AnnouncementItem['priority']>('Standard');

  // Admin Event creation state
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDesc, setEvtDesc] = useState('');
  const [evtOrganizer, setEvtOrganizer] = useState('ITER Academic Council');
  const [evtDate, setEvtDate] = useState('28 Nov 2026');
  const [evtTime, setEvtTime] = useState('10:00 AM – 01:00 PM');
  const [evtVenue, setEvtVenue] = useState('Bansuri Guru Auditorium, ITER');
  const [evtCategory, setEvtCategory] = useState<CampusEvent['category']>('Technical');
  const [evtCapacity, setEvtCapacity] = useState('150');

  // Faculty Assignment creation state
  const [asgCourseCode, setAsgCourseCode] = useState('CSE 3101');
  const [asgCourseName, setAsgCourseName] = useState('Design & Analysis of Algorithms');
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDueDate, setAsgDueDate] = useState('2026-12-08');
  const [asgWeightage, setAsgWeightage] = useState('10 Marks');
  const [asgSection, setAsgSection] = useState('CSE 5B');
  const [asgDescription, setAsgDescription] = useState('');

  const navMeta = useMemo(
    () => ROLE_NAVIGATION[user.role].find((item) => item.id === routeId),
    [user.role, routeId]
  );

  const handleToggleEvent = async (eventId: string) => {
    setBusyId(eventId);
    setNotice(null);
    try {
      const res = await apiClient.toggleEventRegistration(eventId);
      setNotice(res.isRegistered ? 'Registered for campus event.' : 'Removed event registration.');
      await onRefresh();
    } catch {
      setNotice('Unable to update registration.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (annTitle.trim().length < 5 || annBody.trim().length < 10) {
      setNotice('Please provide a title (5+ chars) and full announcement message (10+ chars).');
      return;
    }
    setBusyId('publish-ann');
    try {
      await apiClient.publishAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
        audience: annAudience,
        category: annCategory,
        priority: annPriority,
      });
      setAnnTitle('');
      setAnnBody('');
      setNotice('Announcement published across authorized dashboards.');
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to publish announcement.');
    } finally {
      setBusyId(null);
    }
  };

  const handleModeration = async (
    targetType: 'marketplace' | 'lost-found',
    itemId: string,
    action: 'approve' | 'flag' | 'resolve' | 'reopen'
  ) => {
    setBusyId(itemId);
    setNotice(null);
    try {
      await apiClient.resolveModeration({ targetType, itemId, action });
      setNotice('Moderation status updated.');
      await onRefresh();
    } catch {
      setNotice('Unable to update moderation status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const cap = Number(evtCapacity);
    if (evtTitle.trim().length < 4 || evtDesc.trim().length < 10) {
      setNotice('Provide an event title (4+ chars) and description (10+ chars).');
      return;
    }
    if (!Number.isFinite(cap) || cap < 10 || cap > 2000) {
      setNotice('Event capacity must be between 10 and 2000 seats.');
      return;
    }
    setBusyId('create-evt');
    try {
      await apiClient.createCampusEvent({
        title: evtTitle.trim(),
        description: evtDesc.trim(),
        organizer: evtOrganizer.trim(),
        date: evtDate.trim(),
        time: evtTime.trim(),
        venue: evtVenue.trim(),
        category: evtCategory,
        capacity: Math.round(cap),
      });
      setEvtTitle('');
      setEvtDesc('');
      setNotice('Campus event published and immediately open for student registration.');
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to create event.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (asgTitle.trim().length < 4) {
      setNotice('Please provide an assignment title (at least 4 characters).');
      return;
    }
    setBusyId('create-asg');
    try {
      await apiClient.createAssignment({
        courseCode: asgCourseCode.trim(),
        courseName: asgCourseName.trim(),
        title: asgTitle.trim(),
        dueDate: asgDueDate.trim(),
        weightage: asgWeightage.trim(),
        section: asgSection.trim(),
        description: asgDescription.trim() || undefined,
      });
      setAsgTitle('');
      setAsgDescription('');
      setNotice('Assignment published. Students in this section now see it in Academics & Dashboard.');
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to publish assignment.');
    } finally {
      setBusyId(null);
    }
  };

  const renderModuleBody = () => {
    // -----------------------------------------------------------------------
    // STUDENT MODULES
    // -----------------------------------------------------------------------
    if (data.role === 'student') {
      if (routeId === 'academics') {
        return (
          <SectionPanel
            title="Enrolled Courses & Assignments"
            subtitle="Odd Semester 2026–27 · CSE Section B coursework"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.assignments.map((asg) => (
              <div key={asg.id} className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-navy-900">{asg.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className="font-mono text-slate-700">{asg.courseCode}</span> · {asg.courseName} ·{' '}
                    {asg.weightage}
                  </p>
                </div>
                <div className="text-left sm:text-right text-xs">
                  <p className={asg.status === 'Submitted' ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                    {asg.status} · {asg.dueLabel}
                  </p>
                  <p className="font-mono text-slate-500 tabular-nums">Due {asg.dueDate}</p>
                </div>
              </div>
            ))}
          </SectionPanel>
        );
      }

      if (routeId === 'attendance') {
        return (
          <SectionPanel
            title="Subject-Wise Attendance Ledger"
            subtitle="ITER requires a minimum of 75% attendance per course for end-semester examinations"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">Course</th>
                    <th className="px-4 py-3 font-medium">Faculty</th>
                    <th className="px-4 py-3 font-medium text-right">Attended / Total</th>
                    <th className="px-4 py-3 font-medium text-right">Percentage</th>
                    <th className="px-5 py-3 font-medium text-right">Eligibility Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.attendance.map((sub) => {
                    const neededFor75 =
                      sub.percentage < 75 ? Math.ceil((0.75 * sub.total - sub.attended) / 0.25) : 0;
                    return (
                      <tr key={sub.courseCode} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-mono font-semibold text-navy-900">{sub.courseCode}</p>
                          <p className="text-slate-600">{sub.courseName}</p>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">{sub.facultyName}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-navy-900">
                          {sub.attended} / {sub.total}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-navy-900">
                          {sub.percentage.toFixed(1)}%
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold">
                          {sub.status === 'Shortage' ? (
                            <span className="text-red-700">Shortage (Attend next {neededFor75})</span>
                          ) : sub.status === 'Borderline' ? (
                            <span className="text-amber-700">Borderline</span>
                          ) : (
                            <span className="text-emerald-700">Eligible</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionPanel>
        );
      }

      if (routeId === 'timetable') {
        return (
          <SectionPanel
            title="Daily Academic Timetable"
            subtitle={`Section ${user.section ?? 'B'} · Semester ${user.semester ?? 5} · ${user.department}`}
            bodyClassName="divide-y divide-slate-100"
          >
            {data.timetable.map((slot) => (
              <div key={slot.id} className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-5">
                  <span className="w-24 shrink-0 font-mono text-xs font-semibold text-navy-900 tabular-nums pt-0.5">
                    {slot.startTime}–{slot.endTime}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-navy-900">{slot.courseName}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono text-slate-700">{slot.courseCode}</span> · {slot.type} ·{' '}
                      {slot.facultyName} · {slot.room}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-electric-600">{slot.status}</span>
              </div>
            ))}
          </SectionPanel>
        );
      }

      if (routeId === 'groups') {
        return (
          <SectionPanel
            title="Campus Groups & Channels"
            subtitle="Official section rooms, club channels, and project study groups (Real-time chat expands in Stage 2)"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.groups.map((grp) => (
              <div key={grp.id} className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-navy-900">{grp.groupName}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">{grp.lastSender}:</span> {grp.lastMessage}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {grp.groupType} · <span className="tabular-nums">{grp.memberCount} members</span>
                  </p>
                </div>
                <div className="text-left sm:text-right text-xs">
                  <p className="font-mono text-slate-500 tabular-nums">{grp.timestamp}</p>
                  {grp.unreadCount > 0 && (
                    <p className="mt-0.5 font-semibold text-electric-600 tabular-nums">
                      {grp.unreadCount} unread messages
                    </p>
                  )}
                </div>
              </div>
            ))}
          </SectionPanel>
        );
      }

      if (routeId === 'marketplace') {
        const categories = ['All', 'Textbooks', 'Electronics', 'Lab Gear'];
        const filtered = data.marketplace.filter((item) => {
          if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
          if (!filterText.trim()) return true;
          return item.title.toLowerCase().includes(filterText.trim().toLowerCase());
        });

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      categoryFilter === cat ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600 hover:text-navy-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Search textbooks, kits..."
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white">
                <EmptyState
                  title="No marketplace listings match your filter"
                  description="Try clearing your category filter or search term to browse active ITER listings."
                  actionLabel="Reset filters"
                  onAction={() => {
                    setCategoryFilter('All');
                    setFilterText('');
                  }}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filtered.map((item) => (
                  <div key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {item.featuredImage && (
                      <SafeImage
                        src={CAMPUS_ASSETS.marketplaceFeatured}
                        alt={item.title}
                        className="h-40 w-full object-cover"
                        fallbackLabel={item.category}
                      />
                    )}
                    <div className="p-5">
                      <p className="text-[11px] font-medium text-slate-500">
                        {item.category} · {item.condition} · {item.listedAt}
                      </p>
                      <h3 className="mt-1 font-display text-sm font-semibold text-navy-900">
                        {item.title}
                      </h3>
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-xs text-slate-600">
                          {item.sellerName} · {item.sellerDept}
                        </span>
                        <span className="font-mono text-sm font-bold text-navy-900 tabular-nums">
                          ₹{item.priceInr.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      if (routeId === 'events') {
        return (
          <SectionPanel
            title="ITER Campus Events & Symposiums"
            subtitle="Toggle your seat reservation in Demo Mode"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.events.map((evt) => (
              <div key={evt.id} className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">
                    {evt.category} · {evt.organizer}
                  </p>
                  <h3 className="mt-1 font-display text-base font-semibold text-navy-900">
                    {evt.title}
                  </h3>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {evt.venue} · {evt.date} · {evt.time}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {evt.registeredCount}/{evt.capacity}
                  </span>
                  <button
                    type="button"
                    disabled={busyId === evt.id}
                    onClick={() => void handleToggleEvent(evt.id)}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      evt.isRegistered
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-navy-900 text-white hover:bg-navy-800'
                    }`}
                  >
                    {busyId === evt.id ? 'Updating...' : evt.isRegistered ? 'Registered' : 'Register'}
                  </button>
                </div>
              </div>
            ))}
          </SectionPanel>
        );
      }

      if (routeId === 'lost-found') {
        return (
          <SectionPanel
            title="Campus Lost & Found Desk"
            subtitle="Active reports coordinated with ITER Campus Security & Library Front Desk"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.lostAndFound.map((lf) => (
              <div key={lf.id} className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {lf.referenceCode} · {lf.type} · {lf.reportedAt}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-navy-900">{lf.itemName}</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {lf.location} · Reported by {lf.reportedBy}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    lf.status === 'Open' ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {lf.status}
                </span>
              </div>
            ))}
          </SectionPanel>
        );
      }

      if (routeId === 'noticeboard') {
        return (
          <SectionPanel
            title="Official University Noticeboard"
            subtitle="Verified circulars from ITER Administration and Faculty"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.announcements.map((ann) => (
              <article key={ann.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className={ann.priority === 'Urgent' ? 'font-semibold text-red-700' : 'font-medium text-navy-900'}>
                    {ann.priority === 'Urgent' ? 'Urgent · ' : ''}
                    {ann.category} · {ann.audience}
                  </span>
                  <span className="font-mono tabular-nums">{ann.postedAt}</span>
                </div>
                <h3 className="mt-1.5 font-display text-base font-semibold text-navy-900">
                  {ann.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{ann.body}</p>
                <p className="mt-2 text-xs text-slate-500">
                  Published by {ann.authorName} ({ann.authorRole})
                </p>
              </article>
            ))}
          </SectionPanel>
        );
      }
    }

    // -----------------------------------------------------------------------
    // FACULTY MODULES
    // -----------------------------------------------------------------------
    if (data.role === 'faculty') {
      if (routeId === 'my-classes' || routeId === 'attendance-management') {
        return (
          <SectionPanel
            title={routeId === 'my-classes' ? 'Assigned Academic Classes' : 'Attendance Management Ledger'}
            subtitle="Active sections for Odd Semester 2026–27"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">Course</th>
                    <th className="px-4 py-3 font-medium">Section</th>
                    <th className="px-4 py-3 font-medium">Room & Next Session</th>
                    <th className="px-4 py-3 font-medium text-right">Students</th>
                    <th className="px-4 py-3 font-medium text-right">Avg Attendance</th>
                    <th className="px-5 py-3 font-medium text-right">Today’s Roll</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.assignedClasses.map((cls) => (
                    <tr key={cls.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-mono font-semibold text-navy-900">{cls.courseCode}</p>
                        <p className="text-slate-600">{cls.courseName}</p>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-navy-900">{cls.section}</td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {cls.room} · {cls.nextSession}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">{cls.enrolledCount}</td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-navy-900 tabular-nums">
                        {cls.averageAttendance.toFixed(1)}%
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold">
                        <span className={cls.attendanceMarkedToday ? 'text-emerald-700' : 'text-amber-700'}>
                          {cls.attendanceMarkedToday ? 'Recorded' : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionPanel>
        );
      }

      if (routeId === 'student-performance') {
        return (
          <SectionPanel
            title="Section Performance Breakdown"
            subtitle="Mid-semester evaluations, attendance average, and students requiring academic mentoring"
            bodyClassName="p-5 space-y-6"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.performance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="section" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="avgMidSem" name="Mid-Sem Avg %" fill="#0B1F3A" radius={[5, 5, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="avgAttendance" name="Attendance %" fill="#2563EB" radius={[5, 5, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {data.performance.map((row) => (
                <div key={`${row.section}-${row.courseCode}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                  <span className="font-semibold text-navy-900">
                    {row.section} ({row.courseCode})
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    Avg Score: {row.avgMidSem}% · Top Performers: {row.topPerformers} ·{' '}
                    <span className="text-amber-700 font-semibold">{row.atRiskCount} At-Risk</span>
                  </span>
                </div>
              ))}
            </div>
          </SectionPanel>
        );
      }

      if (routeId === 'assignments') {
        const courseMap: Record<string, string> = {
          'CSE 3101': 'Design & Analysis of Algorithms',
          'CSE 3104': 'Operating Systems',
          'CSE 3108': 'Database Management Systems',
          'CSE 3112': 'Computer Networks',
          'CSE 3115': 'Software Engineering',
        };
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <SectionPanel
              title="Publish New Assignment"
              subtitle="Syncs immediately to Student Dashboard, Academics, and Gemini AI"
              className="lg:col-span-5"
              bodyClassName="p-5"
            >
              <form onSubmit={handleCreateAssignment} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="fac-asg-course" className="block text-xs font-medium text-slate-700">
                      Course
                    </label>
                    <select
                      id="fac-asg-course"
                      value={asgCourseCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setAsgCourseCode(code);
                        setAsgCourseName(courseMap[code] ?? code);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-navy-900"
                    >
                      {Object.entries(courseMap).map(([code, name]) => (
                        <option key={code} value={code}>
                          {code} · {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="fac-asg-sec" className="block text-xs font-medium text-slate-700">
                      Section
                    </label>
                    <input
                      id="fac-asg-sec"
                      type="text"
                      required
                      value={asgSection}
                      onChange={(e) => setAsgSection(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="fac-asg-title" className="block text-xs font-medium text-slate-700">
                    Assignment Title
                  </label>
                  <input
                    id="fac-asg-title"
                    type="text"
                    required
                    value={asgTitle}
                    onChange={(e) => setAsgTitle(e.target.value)}
                    placeholder="e.g., Graph Shortest Path Lab Exercise"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="fac-asg-due" className="block text-xs font-medium text-slate-700">
                      Due Date
                    </label>
                    <input
                      id="fac-asg-due"
                      type="date"
                      required
                      value={asgDueDate}
                      onChange={(e) => setAsgDueDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-navy-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="fac-asg-wt" className="block text-xs font-medium text-slate-700">
                      Weightage
                    </label>
                    <input
                      id="fac-asg-wt"
                      type="text"
                      required
                      value={asgWeightage}
                      onChange={(e) => setAsgWeightage(e.target.value)}
                      placeholder="10 Marks"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="fac-asg-desc" className="block text-xs font-medium text-slate-700">
                    Submission Instructions (Optional)
                  </label>
                  <textarea
                    id="fac-asg-desc"
                    rows={3}
                    value={asgDescription}
                    onChange={(e) => setAsgDescription(e.target.value)}
                    placeholder="Deliverables, rubric notes, or lab guidelines..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyId === 'create-asg'}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{busyId === 'create-asg' ? 'Publishing...' : 'Publish Assignment'}</span>
                </button>
              </form>
            </SectionPanel>

            <SectionPanel
              title="Coursework & Assignment Evaluations"
              subtitle="Live assignment feed synced across student dashboards"
              className="lg:col-span-7"
              bodyClassName="divide-y divide-slate-100"
            >
              {data.assignments.map((asg) => (
                <div key={asg.id} className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-sm font-semibold text-navy-900">{asg.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono text-slate-700">{asg.courseCode}</span> · {asg.section} ·{' '}
                      {asg.weightage}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-navy-900 tabular-nums">
                    {asg.submissionsCount}/{asg.totalStudents} submitted · Due {asg.dueDate}
                  </span>
                </div>
              ))}
            </SectionPanel>
          </div>
        );
      }

      if (routeId === 'official-groups') {
        return (
          <SectionPanel
            title="Official Faculty-Moderated Groups"
            subtitle="Verified section channels for class announcements and lab coordination"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.groups.map((grp) => (
              <div key={grp.id} className="px-5 py-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-navy-900">{grp.groupName}</p>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {grp.memberCount} members
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{grp.lastMessage}</p>
              </div>
            ))}
          </SectionPanel>
        );
      }
    }

    // -----------------------------------------------------------------------
    // SHARED FACULTY & ADMIN ANNOUNCEMENTS PUBLISHER
    // -----------------------------------------------------------------------
    if (routeId === 'announcements' && (data.role === 'faculty' || data.role === 'admin')) {
      return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SectionPanel
            title="Publish New Announcement"
            subtitle="Immediately visible to target students and faculty"
            className="lg:col-span-5"
            bodyClassName="p-5"
          >
            <form onSubmit={handlePublishAnnouncement} className="space-y-3.5">
              <div>
                <label htmlFor="mod-ann-title" className="block text-xs font-medium text-slate-700">
                  Headline
                </label>
                <input
                  id="mod-ann-title"
                  type="text"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Enter official circular or class headline"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mod-ann-cat" className="block text-xs font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    id="mod-ann-cat"
                    value={annCategory}
                    onChange={(e) => setAnnCategory(e.target.value as AnnouncementItem['category'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-navy-900"
                  >
                    <option value="Academic">Academic</option>
                    <option value="Examination">Examination</option>
                    <option value="Campus">Campus</option>
                    <option value="Placement">Placement</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="mod-ann-pri" className="block text-xs font-medium text-slate-700">
                    Priority
                  </label>
                  <select
                    id="mod-ann-pri"
                    value={annPriority}
                    onChange={(e) => setAnnPriority(e.target.value as AnnouncementItem['priority'])}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-navy-900"
                  >
                    <option value="Standard">Standard</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="mod-ann-aud" className="block text-xs font-medium text-slate-700">
                  Target Audience
                </label>
                <input
                  id="mod-ann-aud"
                  type="text"
                  value={annAudience}
                  onChange={(e) => setAnnAudience(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900"
                />
              </div>
              <div>
                <label htmlFor="mod-ann-body" className="block text-xs font-medium text-slate-700">
                  Details
                </label>
                <textarea
                  id="mod-ann-body"
                  rows={4}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Write clear instructions, dates, and venues..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'publish-ann'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{busyId === 'publish-ann' ? 'Publishing...' : 'Publish Announcement'}</span>
              </button>
            </form>
          </SectionPanel>

          <SectionPanel
            title="Published Announcements"
            subtitle="Recent notices active across Campus Buddy"
            className="lg:col-span-7"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.announcements.map((ann) => (
              <div key={ann.id} className="p-5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className={ann.priority === 'Urgent' ? 'font-semibold text-red-700' : 'font-medium text-navy-900'}>
                    {ann.priority === 'Urgent' ? 'Urgent · ' : ''}
                    {ann.category} · {ann.audience}
                  </span>
                  <span className="font-mono tabular-nums">{ann.postedAt}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-navy-900">{ann.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{ann.body}</p>
              </div>
            ))}
          </SectionPanel>
        </div>
      );
    }

    // -----------------------------------------------------------------------
    // ADMIN MODULES
    // -----------------------------------------------------------------------
    if (data.role === 'admin') {
      if (routeId === 'students' || routeId === 'faculty') {
        const targetRole = routeId === 'students' ? 'student' : 'faculty';
        const rows = data.directory.filter((u) => u.role === targetRole);
        return (
          <SectionPanel
            title={routeId === 'students' ? 'Registered Students Directory' : 'Provisioned Faculty Directory'}
            subtitle={`${rows.length} accounts shown in Demo Mode directory`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Full Name</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-5 py-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono font-semibold text-navy-900">{u.identifier}</td>
                      <td className="px-4 py-3.5 font-semibold text-navy-900">{u.fullName}</td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {u.department}
                        {u.semester ? ` · Sem ${u.semester}${u.section ?? ''}` : ''}
                        {u.designation ? ` · ${u.designation}` : ''}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{u.email}</td>
                      <td className="px-5 py-3.5 text-right font-semibold text-emerald-700">{u.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionPanel>
        );
      }

      if (routeId === 'departments') {
        return (
          <SectionPanel title="Academic Departments" subtitle="ITER, SOA University · Bhubaneswar">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Head of Department</th>
                    <th className="px-4 py-3 font-medium text-right">Students</th>
                    <th className="px-4 py-3 font-medium text-right">Faculty</th>
                    <th className="px-4 py-3 font-medium text-right">Groups</th>
                    <th className="px-5 py-3 font-medium text-right">Avg Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.departments.map((d) => (
                    <tr key={d.code} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-semibold text-navy-900">
                        <span className="font-mono mr-2">{d.code}</span>
                        {d.name}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{d.hod}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">{d.studentsCount.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">{d.facultyCount}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums">{d.activeGroups}</td>
                      <td className="px-5 py-3.5 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {d.avgAttendance.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionPanel>
        );
      }

      if (routeId === 'groups-management') {
        return (
          <SectionPanel
            title="Campus Groups Governance"
            subtitle="Active official class sections, department boards, and student clubs"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.groups.map((grp) => (
              <div key={grp.id} className="flex items-center justify-between gap-4 px-5 py-4 text-xs">
                <div>
                  <p className="text-sm font-semibold text-navy-900">{grp.groupName}</p>
                  <p className="mt-0.5 text-slate-500">
                    {grp.groupType} · Last active {grp.timestamp}
                  </p>
                </div>
                <span className="font-mono font-semibold text-navy-900 tabular-nums">
                  {grp.memberCount} members
                </span>
              </div>
            ))}
          </SectionPanel>
        );
      }

      if (routeId === 'events-management') {
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <SectionPanel
              title="Publish New Campus Event"
              subtitle="Students can immediately discover and reserve seats"
              className="lg:col-span-5"
              bodyClassName="p-5"
            >
              <form onSubmit={handleCreateEvent} className="space-y-3">
                <div>
                  <label htmlFor="adm-evt-title" className="block text-xs font-medium text-slate-700">
                    Event Title
                  </label>
                  <input
                    id="adm-evt-title"
                    type="text"
                    required
                    value={evtTitle}
                    onChange={(e) => setEvtTitle(e.target.value)}
                    placeholder="e.g., Cloud Native Systems Workshop"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="adm-evt-cat" className="block text-xs font-medium text-slate-700">
                      Category
                    </label>
                    <select
                      id="adm-evt-cat"
                      value={evtCategory}
                      onChange={(e) => setEvtCategory(e.target.value as CampusEvent['category'])}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-navy-900"
                    >
                      <option value="Technical">Technical</option>
                      <option value="Workshop">Workshop</option>
                      <option value="Placement">Placement</option>
                      <option value="Cultural">Cultural</option>
                      <option value="Sports">Sports</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="adm-evt-cap" className="block text-xs font-medium text-slate-700">
                      Seat Capacity
                    </label>
                    <input
                      id="adm-evt-cap"
                      type="number"
                      min={10}
                      max={2000}
                      required
                      value={evtCapacity}
                      onChange={(e) => setEvtCapacity(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-navy-900 tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="adm-evt-date" className="block text-xs font-medium text-slate-700">
                      Date
                    </label>
                    <input
                      id="adm-evt-date"
                      type="text"
                      required
                      value={evtDate}
                      onChange={(e) => setEvtDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="adm-evt-time" className="block text-xs font-medium text-slate-700">
                      Time
                    </label>
                    <input
                      id="adm-evt-time"
                      type="text"
                      required
                      value={evtTime}
                      onChange={(e) => setEvtTime(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="adm-evt-org" className="block text-xs font-medium text-slate-700">
                    Organizer / Club
                  </label>
                  <input
                    id="adm-evt-org"
                    type="text"
                    required
                    value={evtOrganizer}
                    onChange={(e) => setEvtOrganizer(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900"
                  />
                </div>
                <div>
                  <label htmlFor="adm-evt-venue" className="block text-xs font-medium text-slate-700">
                    Venue
                  </label>
                  <input
                    id="adm-evt-venue"
                    type="text"
                    required
                    value={evtVenue}
                    onChange={(e) => setEvtVenue(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900"
                  />
                </div>
                <div>
                  <label htmlFor="adm-evt-desc" className="block text-xs font-medium text-slate-700">
                    Description
                  </label>
                  <textarea
                    id="adm-evt-desc"
                    rows={3}
                    required
                    value={evtDesc}
                    onChange={(e) => setEvtDesc(e.target.value)}
                    placeholder="Agenda, eligibility, and prerequisites..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyId === 'create-evt'}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{busyId === 'create-evt' ? 'Publishing...' : 'Publish Campus Event'}</span>
                </button>
              </form>
            </SectionPanel>

            <SectionPanel
              title="Campus Events & Auditorium Schedule"
              subtitle="Approved institutional events across ITER venues"
              className="lg:col-span-7"
              bodyClassName="divide-y divide-slate-100"
            >
              {data.events.map((evt) => (
                <div key={evt.id} className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs font-medium text-electric-600">{evt.category}</p>
                    <p className="text-sm font-semibold text-navy-900">{evt.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {evt.organizer} · {evt.venue} · {evt.date} ({evt.time})
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-navy-900 tabular-nums shrink-0">
                    {evt.registeredCount}/{evt.capacity} registered
                  </span>
                </div>
              ))}
            </SectionPanel>
          </div>
        );
      }

      if (routeId === 'marketplace-moderation') {
        return (
          <SectionPanel
            title="Marketplace Moderation Queue"
            subtitle="Approve verified student listings or flag policy violations"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.marketplace.map((item) => (
              <div key={item.id} className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-navy-900">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.category} · ₹{item.priceInr.toLocaleString('en-IN')} · {item.sellerName} ({item.sellerDept}) ·{' '}
                    <span className="font-semibold text-navy-900">{item.status}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleModeration('marketplace', item.id, 'approve')}
                    className="rounded-md bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleModeration('marketplace', item.id, 'flag')}
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Flag
                  </button>
                </div>
              </div>
            ))}
          </SectionPanel>
        );
      }

      if (routeId === 'lost-found-management') {
        return (
          <SectionPanel
            title="Lost & Found Management"
            subtitle="Coordinate item verification and closure with Campus Security"
            bodyClassName="divide-y divide-slate-100"
          >
            {data.lostAndFound.map((lf) => (
              <div key={lf.id} className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-mono text-xs text-slate-500">
                    {lf.referenceCode} · {lf.type} · {lf.status}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-navy-900">{lf.itemName}</p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {lf.location} · {lf.reportedBy}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === lf.id}
                  onClick={() =>
                    void handleModeration('lost-found', lf.id, lf.status === 'Open' ? 'resolve' : 'reopen')
                  }
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50 shrink-0"
                >
                  {lf.status === 'Open' ? 'Mark Resolved' : 'Reopen Case'}
                </button>
              </div>
            ))}
          </SectionPanel>
        );
      }

      if (routeId === 'platform-analytics') {
        return (
          <SectionPanel
            title="Weekly Platform Engagement Analytics"
            subtitle="Active student logins, attendance submissions, and group messaging volume"
            bodyClassName="p-5"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.platformActivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="attendanceLogs" name="Attendance Logs" stroke="#0B1F3A" fill="#0B1F3A" fillOpacity={0.08} strokeWidth={2} />
                  <Area type="monotone" dataKey="activeStudents" name="Active Students" stroke="#2563EB" fill="#2563EB" fillOpacity={0.1} strokeWidth={2} />
                  <Area type="monotone" dataKey="groupMessages" name="Group Messages" stroke="#5B50D6" fill="#5B50D6" fillOpacity={0.08} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>
        );
      }
    }

    return (
      <div className="rounded-xl border border-slate-200 bg-white">
        <EmptyState
          title={navMeta?.label ?? 'Campus Module'}
          description="This module is provisioned in the Campus Buddy foundation architecture and ready for full Stage 2 workflow expansion."
          actionLabel="Return to Dashboard"
          onAction={() => onNavigate('dashboard')}
        />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-6 py-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {navMeta?.section ?? 'Workspace'} · Demo Mode Preview
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
            {navMeta?.label ?? 'Module'}
          </h1>
          {navMeta?.description && (
            <p className="mt-1 text-sm text-slate-600">{navMeta.description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Dashboard</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-navy-900"
        >
          {notice}
        </div>
      )}

      {renderModuleBody()}
    </div>
  );
}
