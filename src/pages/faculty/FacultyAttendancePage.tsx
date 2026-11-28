import React, { useMemo, useState } from 'react';
import { CheckCircle2, Users, ClipboardList } from 'lucide-react';
import type { FacultyDashboardPayload } from '../../types/campus';
import { apiClient, ApiError } from '../../services/api';
import { SectionPanel } from '../../components/ui/Primitives';

interface FacultyAttendancePageProps {
  data: FacultyDashboardPayload;
  onRefresh: () => Promise<void>;
}

export function FacultyAttendancePage({ data, onRefresh }: FacultyAttendancePageProps) {
  const [selectedClassId, setSelectedClassId] = useState(
    data.assignedClasses.find((c) => !c.attendanceMarkedToday)?.id ?? data.assignedClasses[0]?.id ?? ''
  );
  const [attendanceMap, setAttendanceMap] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const st of data.classRoster) {
      initial[st.identifier] = true;
    }
    return initial;
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedClass = useMemo(
    () => data.assignedClasses.find((c) => c.id === selectedClassId) ?? data.assignedClasses[0],
    [data.assignedClasses, selectedClassId]
  );

  const presentCount = useMemo(
    () => data.classRoster.filter((s) => attendanceMap[s.identifier]).length,
    [data.classRoster, attendanceMap]
  );

  const handleSubmitRollCall = async () => {
    if (!selectedClass) return;
    setSaving(true);
    setFeedback(null);
    setError(null);

    try {
      const studentRecords = data.classRoster.map((st) => ({
        identifier: st.identifier,
        present: Boolean(attendanceMap[st.identifier]),
      }));
      const res = await apiClient.markClassAttendance(
        selectedClass.id,
        presentCount,
        studentRecords
      );
      setFeedback(res.message);
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save attendance roll call.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <p className="text-xs font-medium text-electric-600">
          Faculty Attendance Register · Live Student Sync
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
          Record Class Attendance
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Select an assigned course section and record individual student presence. Saved entries immediately update student attendance dashboards and eligibility alerts.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Class Selector Rail */}
        <SectionPanel
          title="Assigned Sections"
          subtitle="Choose a lecture or lab session"
          className="lg:col-span-4 h-fit"
          bodyClassName="divide-y divide-slate-100"
        >
          {data.assignedClasses.map((cls) => {
            const active = cls.id === selectedClass?.id;
            return (
              <button
                key={cls.id}
                type="button"
                onClick={() => {
                  setSelectedClassId(cls.id);
                  setFeedback(null);
                  setError(null);
                }}
                className={`block w-full px-5 py-4 text-left transition-colors ${
                  active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-electric-600">
                    {cls.courseCode} · {cls.section}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      cls.attendanceMarkedToday ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {cls.attendanceMarkedToday ? 'Marked Today' : 'Pending'}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-navy-900">{cls.courseName}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {cls.room} · Avg <span className="font-mono tabular-nums">{cls.averageAttendance.toFixed(1)}%</span>
                </p>
              </button>
            );
          })}
        </SectionPanel>

        {/* Student Roster Marking Panel */}
        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-navy-900">
                {selectedClass?.courseCode} — {selectedClass?.courseName} ({selectedClass?.section})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                <Users className="mr-1 inline h-3.5 w-3.5" />
                Roster preview ({presentCount}/{data.classRoster.length} marked present)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  for (const st of data.classRoster) next[st.identifier] = true;
                  setAttendanceMap(next);
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Mark All Present
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSubmitRollCall()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-electric-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving Roll...' : 'Save Roll Call'}</span>
              </button>
            </div>
          </div>

          {feedback && (
            <div className="mx-5 mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{feedback}</span>
            </div>
          )}

          {error && (
            <div className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
              {error}
            </div>
          )}

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-5 py-3 font-medium">Registration No.</th>
                  <th className="px-4 py-3 font-medium">Student Name</th>
                  <th className="px-4 py-3 font-medium text-right">Overall %</th>
                  <th className="px-5 py-3 font-medium text-right">Today’s Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.classRoster.map((student) => {
                  const isPresent = Boolean(attendanceMap[student.identifier]);
                  return (
                    <tr key={student.identifier} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono font-semibold text-navy-900">
                        {student.identifier}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-semibold text-navy-900">{student.fullName}</span>
                        {student.identifier === '2301011201' && (
                          <span className="ml-2 text-[11px] font-medium text-electric-600">
                            · Synced Student Demo Account
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-slate-600 tabular-nums">
                        {student.overallAttendance.toFixed(1)}%
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setAttendanceMap((prev) => ({ ...prev, [student.identifier]: true }))
                            }
                            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                              isPresent
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-600 hover:text-navy-900'
                            }`}
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAttendanceMap((prev) => ({ ...prev, [student.identifier]: false }))
                            }
                            className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                              !isPresent
                                ? 'bg-red-600 text-white'
                                : 'text-slate-600 hover:text-navy-900'
                            }`}
                          >
                            Absent
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
