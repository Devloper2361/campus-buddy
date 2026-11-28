import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Calculator, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import type { StudentDashboardPayload } from '../../types/campus';
import {
  formatAttendancePercent,
  getAttendanceStatus,
  getClassesNeededForTarget,
  getExactAttendancePercent,
  getMaxMissableClasses,
  predictAttendanceAfterDelta,
} from '../../utils/attendanceMath';
import { SectionPanel, StatCard } from '../../components/ui/Primitives';

interface AttendancePageProps {
  data: StudentDashboardPayload;
  onOpenAiPrompt?: (payload: { tab: 'tutor' | 'assignment'; subject?: string; prompt: string }) => void;
}

export function AttendancePage({ data, onOpenAiPrompt }: AttendancePageProps) {
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>(
    data.attendance.find((s) => s.percentage < 75)?.courseCode ?? data.attendance[0]?.courseCode ?? 'CUSTOM'
  );
  const [customAttended, setCustomAttended] = useState(21);
  const [customTotal, setCustomTotal] = useState(29);
  const [simAttendMore, setSimAttendMore] = useState(3);
  const [simMissMore, setSimMissMore] = useState(0);

  const totals = useMemo(() => {
    const attended = data.attendance.reduce((sum, s) => sum + s.attended, 0);
    const total = data.attendance.reduce((sum, s) => sum + s.total, 0);
    const missed = Math.max(0, total - attended);
    const below75 = data.attendance.filter((s) => getExactAttendancePercent(s.attended, s.total) < 75);
    return {
      attended,
      total,
      missed,
      exactPercent: getExactAttendancePercent(attended, total),
      below75,
    };
  }, [data.attendance]);

  const activeSubject = useMemo(
    () => data.attendance.find((s) => s.courseCode === selectedCourseCode) ?? null,
    [data.attendance, selectedCourseCode]
  );

  const calcAttended = selectedCourseCode === 'CUSTOM' ? customAttended : activeSubject?.attended ?? 0;
  const calcTotal = selectedCourseCode === 'CUSTOM' ? customTotal : activeSubject?.total ?? 0;

  const exactCurrentPct = getExactAttendancePercent(calcAttended, calcTotal);
  const neededFor75 = getClassesNeededForTarget(calcAttended, calcTotal);
  const canMissSafely = getMaxMissableClasses(calcAttended, calcTotal);
  const currentStatus = getAttendanceStatus(calcAttended, calcTotal);
  const prediction = predictAttendanceAfterDelta(calcAttended, calcTotal, simAttendMore, simMissMore);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <p className="text-xs font-medium text-electric-600">
          Academic Attendance Analytics · 75.00% ITER Examination Threshold
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
          Attendance Management & Eligibility Calculator
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Exact formula calculations across all enrolled courses, low-attendance recovery targets, and live roll-call history synced with faculty records.
        </p>
      </section>

      {/* Low Attendance Alert Banner */}
      {totals.below75.length > 0 && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-red-50/80 px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-900">
                Low Attendance Alert — {totals.below75.length} Subject Below 75% Requirement
              </p>
              <p className="mt-0.5 text-xs text-red-800">
                {totals.below75
                  .map((s) => {
                    const need = getClassesNeededForTarget(s.attended, s.total);
                    return `${s.courseCode} (${formatAttendancePercent(s.attended, s.total)}) needs ${need} consecutive ${need === 1 ? 'class' : 'classes'} to cross 75%`;
                  })
                  .join(' · ')}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onOpenAiPrompt && (
              <button
                type="button"
                onClick={() =>
                  onOpenAiPrompt({
                    tab: 'tutor',
                    subject: totals.below75[0].courseCode,
                    prompt: `Create an attendance recovery plan for ${totals.below75[0].courseCode} (${totals.below75[0].attended}/${totals.below75[0].total}, currently ${formatAttendancePercent(totals.below75[0].attended, totals.below75[0].total)}) before the Dec 11 attendance freeze.`,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask AI Recovery Plan
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedCourseCode(totals.below75[0].courseCode);
                setSimAttendMore(getClassesNeededForTarget(totals.below75[0].attended, totals.below75[0].total));
                setSimMissMore(0);
              }}
              className="rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap"
            >
              Simulate Recovery
            </button>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Exact Overall Attendance"
          value={`${totals.exactPercent.toFixed(2)}%`}
          detail={`${totals.attended} attended out of ${totals.total} conducted`}
          tone={totals.exactPercent >= 75 ? 'positive' : 'danger'}
        />
        <StatCard
          label="Total Classes Conducted"
          value={totals.total}
          detail={`Across ${data.attendance.length} registered subjects`}
        />
        <StatCard
          label="Total Classes Missed"
          value={totals.missed}
          detail="Attendance freezes Dec 11, 2026"
          tone={totals.missed > 20 ? 'warning' : 'default'}
        />
        <StatCard
          label="Eligibility Standing"
          value={`${data.attendance.length - totals.below75.length} / ${data.attendance.length}`}
          detail={
            totals.below75.length === 0
              ? 'All courses meet 75% threshold'
              : `${totals.below75.length} course requires immediate recovery`
          }
          tone={totals.below75.length === 0 ? 'positive' : 'danger'}
        />
      </div>

      {/* Interactive Attendance Calculator + Trend Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-6">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-electric-600" />
              <h2 className="font-display text-base font-semibold text-navy-900">
                Interactive Attendance Calculator
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-500">Exact unrounded math</span>
          </div>

          <div className="p-5 space-y-5">
            <div>
              <label htmlFor="calc-subject" className="block text-xs font-medium text-slate-700">
                Select Subject or Enter Custom Counts
              </label>
              <select
                id="calc-subject"
                value={selectedCourseCode}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedCourseCode(val);
                  const found = data.attendance.find((s) => s.courseCode === val);
                  if (found) {
                    setSimAttendMore(Math.max(1, getClassesNeededForTarget(found.attended, found.total)));
                    setSimMissMore(0);
                  }
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900 focus:border-electric-600 focus:outline-none"
              >
                {data.attendance.map((sub) => (
                  <option key={sub.courseCode} value={sub.courseCode}>
                    {sub.courseCode} · {sub.courseName} ({sub.attended}/{sub.total})
                  </option>
                ))}
                <option value="CUSTOM">Custom Calculation (Manual Input)</option>
              </select>
            </div>

            {selectedCourseCode === 'CUSTOM' && (
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <label htmlFor="custom-att" className="block text-[11px] font-medium text-slate-600">
                    Classes Attended
                  </label>
                  <input
                    id="custom-att"
                    type="number"
                    min={0}
                    max={Math.max(0, customTotal)}
                    value={customAttended}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      setCustomAttended(Math.min(v, customTotal));
                    }}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-navy-900 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="custom-tot" className="block text-[11px] font-medium text-slate-600">
                    Total Classes Conducted
                  </label>
                  <input
                    id="custom-tot"
                    type="number"
                    min={0}
                    max={500}
                    value={customTotal}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      setCustomTotal(v);
                      if (customAttended > v) setCustomAttended(v);
                    }}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-navy-900 tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* Exact Calculated Metrics */}
            <div className="grid grid-cols-3 gap-3 border-y border-slate-100 py-4">
              <div>
                <p className="text-[11px] text-slate-500">Current Exact %</p>
                <p
                  className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                    currentStatus === 'Shortage'
                      ? 'text-red-700'
                      : currentStatus === 'Borderline'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {calcTotal > 0 ? `${exactCurrentPct.toFixed(2)}%` : '0.00%'}
                </p>
                <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {calcAttended}/{calcTotal} classes
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Needed for 75%</p>
                <p className="mt-1 font-mono text-xl font-bold text-navy-900 tabular-nums">
                  {neededFor75}
                </p>
                <p className="text-[11px] text-slate-500">
                  {neededFor75 > 0 ? 'Consecutive classes' : 'Already ≥ 75%'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Can Miss Safely</p>
                <p className="mt-1 font-mono text-xl font-bold text-navy-900 tabular-nums">
                  {canMissSafely}
                </p>
                <p className="text-[11px] text-slate-500">
                  {canMissSafely > 0 ? 'While staying ≥ 75%' : 'No miss buffer'}
                </p>
              </div>
            </div>

            {/* What-If Predictor */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-navy-900">Predict Future Attendance</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sim-attend" className="block text-[11px] text-slate-600">
                    Next classes you attend
                  </label>
                  <input
                    id="sim-attend"
                    type="number"
                    min={0}
                    max={50}
                    value={simAttendMore}
                    onChange={(e) => setSimAttendMore(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm text-navy-900 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="sim-miss" className="block text-[11px] text-slate-600">
                    Next classes you miss
                  </label>
                  <input
                    id="sim-miss"
                    type="number"
                    min={0}
                    max={50}
                    value={simMissMore}
                    onChange={(e) => setSimMissMore(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm text-navy-900 tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-xs font-medium text-slate-600">Projected Attendance</p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums">
                    {prediction.newAttended} / {prediction.newTotal} classes
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`font-mono text-lg font-bold tabular-nums ${
                      prediction.status === 'Shortage'
                        ? 'text-red-700'
                        : prediction.status === 'Borderline'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {prediction.formatted}
                  </p>
                  <p className="text-[11px] font-medium text-slate-600">{prediction.status}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Weekly Attendance Trend Chart */}
        <SectionPanel
          title="Weekly Attendance Trend"
          subtitle="Progression across Overall, DBMS (shortage watch), and Algorithms"
          className="lg:col-span-6"
          bodyClassName="p-5"
        >
          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.attendanceTrend} margin={{ top: 10, right: 16, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} tickLine={false} />
                <YAxis
                  domain={[60, 100]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <ReferenceLine
                  y={75}
                  stroke="#DC2626"
                  strokeDasharray="4 4"
                  label={{ value: '75% Min', position: 'insideTopRight', fill: '#DC2626', fontSize: 11 }}
                />
                <Line type="monotone" dataKey="overall" name="Overall %" stroke="#0B1F3A" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="algorithms" name="CSE 3101 Algo" stroke="#2563EB" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="dbms" name="CSE 3108 DBMS" stroke="#DC2626" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionPanel>
      </div>

      {/* Subject-Wise Attendance Cards */}
      <div>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-display text-base font-semibold text-navy-900">
            Subject-Wise Breakdown
          </h2>
          <span className="text-xs text-slate-500">Click any card to load in calculator</span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.attendance.map((sub) => {
            const pct = getExactAttendancePercent(sub.attended, sub.total);
            const missed = Math.max(0, sub.total - sub.attended);
            const need = getClassesNeededForTarget(sub.attended, sub.total);
            const missBuffer = getMaxMissableClasses(sub.attended, sub.total);
            const status = getAttendanceStatus(sub.attended, sub.total);
            const barColor =
              status === 'Shortage'
                ? 'bg-red-600'
                : status === 'Borderline'
                  ? 'bg-amber-500'
                  : 'bg-emerald-600';
            const statusColor =
              status === 'Shortage'
                ? 'text-red-700'
                : status === 'Borderline'
                  ? 'text-amber-700'
                  : 'text-emerald-700';

            return (
              <button
                key={sub.courseCode}
                type="button"
                onClick={() => {
                  setSelectedCourseCode(sub.courseCode);
                  setSimAttendMore(Math.max(1, need));
                  setSimMissMore(0);
                }}
                className={`rounded-xl border bg-white p-5 text-left transition-colors hover:border-electric-600 ${
                  selectedCourseCode === sub.courseCode ? 'border-electric-600 ring-1 ring-electric-600/20' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-electric-600">{sub.courseCode}</p>
                    <h3 className="mt-0.5 truncate font-display text-sm font-semibold text-navy-900">
                      {sub.courseName}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">{sub.facultyName}</p>
                  </div>
                  <span className={`font-mono text-lg font-bold tabular-nums shrink-0 ${statusColor}`}>
                    {pct.toFixed(2)}%
                  </span>
                </div>

                {/* Progress Bar with 75% Marker */}
                <div className="relative mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-navy-900/50"
                    style={{ left: '75%' }}
                    title="75% Eligibility Threshold"
                  />
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs">
                  <div>
                    <p className="text-[11px] text-slate-500">Conducted</p>
                    <p className="font-mono font-semibold text-navy-900 tabular-nums">{sub.total}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Attended</p>
                    <p className="font-mono font-semibold text-emerald-700 tabular-nums">{sub.attended}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Missed</p>
                    <p className="font-mono font-semibold text-slate-700 tabular-nums">{missed}</p>
                  </div>
                </div>

                <p className={`mt-3 text-xs font-medium ${statusColor}`}>
                  {need > 0
                    ? `Shortage · Attend next ${need} consecutive ${need === 1 ? 'class' : 'classes'} for 75%`
                    : `${status} · Can miss up to ${missBuffer} ${missBuffer === 1 ? 'class' : 'classes'}`}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Attendance Session History */}
      <SectionPanel
        title="Attendance History Ledger"
        subtitle="Chronological roll-call log (updates immediately when faculty submit attendance)"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Course</th>
                <th className="px-4 py-3 font-medium">Session Type</th>
                <th className="px-4 py-3 font-medium">Recorded By</th>
                <th className="px-5 py-3 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.attendanceHistory.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-mono text-slate-600 tabular-nums">{entry.date}</td>
                  <td className="px-4 py-3">
                    <span className="font-mono font-semibold text-navy-900">{entry.courseCode}</span>
                    <span className="ml-2 text-slate-600">{entry.courseName}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{entry.sessionType}</td>
                  <td className="px-4 py-3 text-slate-600">{entry.markedBy}</td>
                  <td className="px-5 py-3 text-right font-semibold">
                    {entry.status === 'Present' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Present
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700">
                        <Clock className="h-3.5 w-3.5" />
                        Absent
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionPanel>
    </div>
  );
}
