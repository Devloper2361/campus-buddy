import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminDashboardPayload, AuthUser, UserRole } from '../../types/campus';
import { apiClient } from '../../services/api';
import { SectionPanel, StatCard } from '../../components/ui/Primitives';
import { AiBriefingCard } from '../../components/dashboard/AiBriefingCard';

interface AdminDashboardProps {
  user: AuthUser;
  data: AdminDashboardPayload;
  onNavigate: (routeId: string) => void;
  onRefresh: () => Promise<void>;
}

export function AdminDashboard({ user, data, onNavigate, onRefresh }: AdminDashboardProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [modFeedback, setModFeedback] = useState<string | null>(null);

  const filteredDirectory = useMemo(() => {
    const q = directoryQuery.trim().toLowerCase();
    return data.directory.filter((entry) => {
      if (roleFilter !== 'all' && entry.role !== roleFilter) return false;
      if (!q) return true;
      return (
        entry.fullName.toLowerCase().includes(q) ||
        entry.identifier.toLowerCase().includes(q) ||
        entry.department.toLowerCase().includes(q)
      );
    });
  }, [data.directory, roleFilter, directoryQuery]);

  const handleModeration = async (
    targetType: 'marketplace' | 'lost-found',
    itemId: string,
    action: 'approve' | 'flag' | 'resolve' | 'reopen'
  ) => {
    setBusyItemId(itemId);
    setModFeedback(null);
    try {
      await apiClient.resolveModeration({ targetType, itemId, action });
      setModFeedback(`Updated ${targetType === 'marketplace' ? 'marketplace listing' : 'Lost & Found case'} status.`);
      await onRefresh();
    } catch {
      setModFeedback('Unable to update item status right now.');
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Institutional Admin Header */}
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {data.institution.name} · Administrative Console
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
              Campus Operations Overview
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Signed in as {user.fullName} ({user.designation ?? 'Administrator'}) ·{' '}
              <span className="font-mono text-xs text-slate-700">{user.identifier}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('announcements')}
              className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors whitespace-nowrap"
            >
              Broadcast Notice
            </button>
            <button
              type="button"
              onClick={() => onNavigate('platform-analytics')}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Platform Analytics
            </button>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Registered Students"
          value={data.stats.totalStudents.toLocaleString('en-IN')}
          detail="Across 6 engineering departments"
          tone="positive"
          onClick={() => onNavigate('students')}
        />
        <StatCard
          label="Provisioned Faculty"
          value={data.stats.totalFaculty}
          detail="Verified academic staff accounts"
          onClick={() => onNavigate('faculty')}
        />
        <StatCard
          label="Academic Departments"
          value={data.stats.totalDepartments}
          detail="ITER, SOA University · Bhubaneswar"
          onClick={() => onNavigate('departments')}
        />
        <StatCard
          label="Active Campus Groups"
          value={data.stats.activeGroups}
          detail={`${data.stats.upcomingEvents} upcoming events · ${data.stats.marketplaceListings} listings`}
          tone="accent"
          onClick={() => onNavigate('groups-management')}
        />
      </div>

      {/* Secondary Operations Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Upcoming Campus Events"
          value={data.stats.upcomingEvents}
          detail="Bansuri Guru Auditorium & Seminar Halls"
          onClick={() => onNavigate('events-management')}
        />
        <StatCard
          label="Marketplace Activity"
          value={data.stats.marketplaceListings}
          detail={`${data.marketplace.filter((m) => m.status === 'Pending Review').length} pending review`}
          tone={data.marketplace.some((m) => m.status === 'Pending Review') ? 'warning' : 'default'}
          onClick={() => onNavigate('marketplace-moderation')}
        />
        <StatCard
          label="Open Lost & Found Reports"
          value={data.stats.openLostFound}
          detail="Tracked by Campus Security Desk"
          tone={data.stats.openLostFound > 0 ? 'warning' : 'positive'}
          onClick={() => onNavigate('lost-found-management')}
        />
      </div>

      {/* Main Content + Right Rail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Platform Activity Overview */}
          <SectionPanel
            title="Platform Activity Overview"
            subtitle="Daily active students, attendance logs, and group messages across campus"
            actionLabel="Full analytics"
            onAction={() => onNavigate('platform-analytics')}
            bodyClassName="p-5"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.platformActivity} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="attendanceLogs"
                    name="Attendance Logs"
                    stroke="#0B1F3A"
                    fill="#0B1F3A"
                    fillOpacity={0.08}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="activeStudents"
                    name="Active Students"
                    stroke="#2563EB"
                    fill="#2563EB"
                    fillOpacity={0.1}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Departments Table */}
          <SectionPanel
            title="Departmental Summary"
            subtitle="Enrollment, faculty strength, and attendance benchmark by department"
            actionLabel="Manage departments"
            onAction={() => onNavigate('departments')}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Head of Dept.</th>
                    <th className="px-4 py-3 font-medium text-right">Students</th>
                    <th className="px-4 py-3 font-medium text-right">Faculty</th>
                    <th className="px-5 py-3 font-medium text-right">Avg Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.departments.map((dept) => (
                    <tr key={dept.code} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <span className="font-mono font-semibold text-navy-900">{dept.code}</span>
                        <span className="ml-2 text-slate-600">{dept.name}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{dept.hod}</td>
                      <td className="px-4 py-3 text-right font-mono text-navy-900 tabular-nums">
                        {dept.studentsCount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {dept.facultyCount}
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        {dept.avgAttendance.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionPanel>

          {/* User Management Quick Directory */}
          <SectionPanel
            title="User Management Directory"
            subtitle="Active student, faculty, and administrator accounts (includes newly registered demo accounts)"
            actionLabel="All students"
            onAction={() => onNavigate('students')}
          >
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(['all', 'student', 'faculty', 'admin'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                      roleFilter === r
                        ? 'bg-white text-navy-900 shadow-xs'
                        : 'text-slate-600 hover:text-navy-900'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={directoryQuery}
                onChange={(e) => setDirectoryQuery(e.target.value)}
                placeholder="Filter by ID, name, or dept..."
                aria-label="Filter directory users"
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none sm:w-56"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Name & Email</th>
                    <th className="px-4 py-3 font-medium">Role</th>
                    <th className="px-5 py-3 font-medium">Department</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDirectory.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-medium text-navy-900">
                        {entry.identifier}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-navy-900">{entry.fullName}</p>
                        <p className="text-[11px] text-slate-500">{entry.email}</p>
                      </td>
                      <td className="px-4 py-3 capitalize font-medium text-slate-700">
                        {entry.role}
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {entry.department}
                        {entry.semester ? ` · Sem ${entry.semester}${entry.section ?? ''}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionPanel>
        </div>

        {/* Right Rail */}
        <div className="space-y-6 lg:col-span-4">
          <AiBriefingCard />

          {modFeedback && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-navy-900">
              {modFeedback}
            </div>
          )}

          {/* Marketplace Moderation Queue */}
          <SectionPanel
            title="Marketplace Moderation"
            subtitle="Review peer campus listings"
            actionLabel="Manage all"
            onAction={() => onNavigate('marketplace-moderation')}
            bodyClassName="divide-y divide-slate-100"
          >
            {data.marketplace.map((item) => (
              <div key={item.id} className="px-5 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-navy-900">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.sellerName} · ₹{item.priceInr.toLocaleString('en-IN')} ·{' '}
                      <span
                        className={
                          item.status === 'Pending Review'
                            ? 'font-semibold text-amber-700'
                            : item.status === 'Flagged'
                              ? 'font-semibold text-red-700'
                              : 'font-semibold text-emerald-700'
                        }
                      >
                        {item.status}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  {item.status !== 'Active' && (
                    <button
                      type="button"
                      disabled={busyItemId === item.id}
                      onClick={() => void handleModeration('marketplace', item.id, 'approve')}
                      className="rounded-md bg-navy-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-navy-800"
                    >
                      Approve
                    </button>
                  )}
                  {item.status !== 'Flagged' && (
                    <button
                      type="button"
                      disabled={busyItemId === item.id}
                      onClick={() => void handleModeration('marketplace', item.id, 'flag')}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-red-300 hover:text-red-700"
                    >
                      Flag
                    </button>
                  )}
                </div>
              </div>
            ))}
          </SectionPanel>

          {/* Lost & Found Desk */}
          <SectionPanel
            title="Lost & Found Reports"
            subtitle="Campus security desk queue"
            actionLabel="Manage all"
            onAction={() => onNavigate('lost-found-management')}
            bodyClassName="divide-y divide-slate-100"
          >
            {data.lostAndFound.map((lf) => (
              <div key={lf.id} className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="font-mono font-medium text-navy-900">{lf.referenceCode}</span>
                  <span
                    className={
                      lf.status === 'Open'
                        ? 'font-semibold text-amber-700'
                        : 'font-semibold text-emerald-700'
                    }
                  >
                    {lf.type} · {lf.status}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-navy-900">{lf.itemName}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{lf.location}</p>
                {lf.status === 'Open' && (
                  <button
                    type="button"
                    disabled={busyItemId === lf.id}
                    onClick={() => void handleModeration('lost-found', lf.id, 'resolve')}
                    className="mt-2 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-slate-50"
                  >
                    Mark Resolved
                  </button>
                )}
              </div>
            ))}
          </SectionPanel>
        </div>
      </div>
    </div>
  );
}
