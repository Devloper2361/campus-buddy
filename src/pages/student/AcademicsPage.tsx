import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  GraduationCap,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AiStudyPlanResponse,
  StudentDashboardPayload,
  StudyPlanItem,
} from '../../types/campus';
import { apiClient } from '../../services/api';
import { SectionPanel, StatCard } from '../../components/ui/Primitives';
import { resolveTimetableRoom, resolveVenueToLocation } from '../../data/campusLocations';

interface AcademicsPageProps {
  data: StudentDashboardPayload;
  onRefresh: () => Promise<void>;
  onNavigateToLocation?: (locationId: string, label?: string) => void;
  onOpenAiPrompt?: (payload: { tab: 'tutor' | 'assignment'; subject?: string; prompt: string }) => void;
}

type AcademicsTab = 'assignments' | 'syllabus' | 'planner' | 'exams';

function formatCountdown(dateStr: string): { label: string; urgent: boolean } {
  const target = new Date(`${dateStr}T23:59:59`);
  if (Number.isNaN(target.getTime())) return { label: dateStr, urgent: false };
  // Reference date aligned with campus semester timeline or live clock
  const today = new Date();
  const refTime = today.getFullYear() === 2026 ? today.getTime() : new Date('2026-11-27T09:00:00').getTime();
  const diffDays = Math.ceil((target.getTime() - refTime) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: `${Math.abs(diffDays)}d overdue`, urgent: true };
  if (diffDays === 0) return { label: 'Due today', urgent: true };
  if (diffDays === 1) return { label: 'Due tomorrow', urgent: true };
  if (diffDays <= 4) return { label: `In ${diffDays} days`, urgent: true };
  return { label: `In ${diffDays} days`, urgent: false };
}

export function AcademicsPage({
  data,
  onRefresh,
  onNavigateToLocation,
  onOpenAiPrompt,
}: AcademicsPageProps) {
  const [activeTab, setActiveTab] = useState<AcademicsTab>('assignments');
  const [asgFilter, setAsgFilter] = useState<'All' | 'Pending' | 'Submitted'>('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Study Planner Form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCourse, setTaskCourse] = useState(data.syllabus[0]?.courseCode ?? 'CSE 3101');
  const [taskDate, setTaskDate] = useState('2026-11-29');
  const [taskDuration, setTaskDuration] = useState('60');
  const [taskPriority, setTaskPriority] = useState<StudyPlanItem['priority']>('High');
  const [addingTask, setAddingTask] = useState(false);

  // AI Study Planner
  const [aiFocusNotes, setAiFocusNotes] = useState('');
  const [aiPlanLoading, setAiPlanLoading] = useState(false);
  const [aiPlanResult, setAiPlanResult] = useState<AiStudyPlanResponse | null>(null);
  const [savingAiTasks, setSavingAiTasks] = useState(false);

  const pendingAssignments = useMemo(
    () => data.assignments.filter((a) => a.status === 'Pending'),
    [data.assignments]
  );

  const filteredAssignments = useMemo(() => {
    if (asgFilter === 'All') return data.assignments;
    return data.assignments.filter((a) => a.status === asgFilter);
  }, [data.assignments, asgFilter]);

  const syllabusMetrics = useMemo(() => {
    const totalUnits = data.syllabus.reduce((sum, s) => sum + s.units.length, 0);
    const doneUnits = data.syllabus.reduce(
      (sum, s) => sum + s.units.filter((u) => u.completed).length,
      0
    );
    const pct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;
    return { totalUnits, doneUnits, pct };
  }, [data.syllabus]);

  const studyMetrics = useMemo(() => {
    const pending = data.studyPlan.filter((t) => !t.completed);
    const completed = data.studyPlan.filter((t) => t.completed);
    const pendingMins = pending.reduce((sum, t) => sum + t.durationMinutes, 0);
    return {
      pendingCount: pending.length,
      completedCount: completed.length,
      pendingHours: (pendingMins / 60).toFixed(1),
    };
  }, [data.studyPlan]);

  const syllabusCompletionByCourse = useMemo(() => {
    const map = new Map<string, number>();
    for (const sub of data.syllabus) {
      const done = sub.units.filter((u) => u.completed).length;
      map.set(sub.courseCode, Math.round((done / Math.max(1, sub.units.length)) * 100));
    }
    return map;
  }, [data.syllabus]);

  const handleToggleAssignment = async (assignmentId: string, currentStatus: string) => {
    setBusyId(assignmentId);
    setFeedback(null);
    try {
      const next = currentStatus === 'Submitted' ? 'Pending' : 'Submitted';
      await apiClient.toggleAssignmentStatus(assignmentId, next);
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: next === 'Submitted' ? 'Assignment marked as submitted.' : 'Assignment reopened as pending.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update assignment status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSyllabus = async (courseCode: string, unitId: string) => {
    setBusyId(unitId);
    setFeedback(null);
    try {
      await apiClient.toggleSyllabusUnit(courseCode, unitId);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update syllabus progress.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAddStudyTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (taskTitle.trim().length < 4) {
      setFeedback({ type: 'err', text: 'Enter a study task description (at least 4 characters).' });
      return;
    }
    setAddingTask(true);
    setFeedback(null);
    try {
      await apiClient.addStudyPlanItem({
        title: taskTitle.trim(),
        courseCode: taskCourse,
        targetDate: taskDate,
        durationMinutes: Number(taskDuration) || 60,
        priority: taskPriority,
      });
      setTaskTitle('');
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Study session added to your planner.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not add study task.',
      });
    } finally {
      setAddingTask(false);
    }
  };

  const handleToggleStudyTask = async (taskId: string, completed: boolean) => {
    setBusyId(taskId);
    try {
      await apiClient.toggleStudyPlanItem(taskId, !completed);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update study task.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteStudyTask = async (taskId: string) => {
    setBusyId(taskId);
    try {
      await apiClient.deleteStudyPlanItem(taskId);
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete study task.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateAiPlan = async () => {
    setAiPlanLoading(true);
    setFeedback(null);
    try {
      const result = await apiClient.generateAiStudyPlan({
        focusNotes: aiFocusNotes.trim() || undefined,
        autoSave: false,
      });
      setAiPlanResult(result);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gemini AI could not generate a study plan right now.',
      });
    } finally {
      setAiPlanLoading(false);
    }
  };

  const handleImportAiTasks = async () => {
    if (!aiPlanResult || aiPlanResult.recommendedTasks.length === 0) return;
    setSavingAiTasks(true);
    setFeedback(null);
    try {
      for (const task of aiPlanResult.recommendedTasks) {
        await apiClient.addStudyPlanItem({
          ...task,
          source: 'AI',
        });
      }
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `Added ${aiPlanResult.recommendedTasks.length} AI-recommended study tasks to your planner.`,
      });
      setAiPlanResult(null);
      setAiFocusNotes('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save AI study tasks.',
      });
    } finally {
      setSavingAiTasks(false);
    }
  };

  const handleLocateExamVenue = (venue: string, label: string) => {
    if (!onNavigateToLocation) return;
    const roomMatch = resolveTimetableRoom(venue);
    if (roomMatch) {
      onNavigateToLocation(roomMatch.location.id, `${label} · ${roomMatch.roomLabel}`);
      return;
    }
    const venueMatch = resolveVenueToLocation(venue);
    if (venueMatch) {
      onNavigateToLocation(venueMatch.id, `${label} · ${venue}`);
    }
  };

  const tabs: Array<{ id: AcademicsTab; label: string; count: number }> = [
    { id: 'assignments', label: 'Assignments & Deadlines', count: pendingAssignments.length },
    { id: 'syllabus', label: 'Syllabus Tracker', count: data.syllabus.length },
    { id: 'planner', label: 'Study Planner', count: studyMetrics.pendingCount },
    { id: 'exams', label: 'Exam Prep Schedule', count: data.exams.length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-navy-900">
            Academic Intelligence Hub
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track assignment deadlines, subject syllabus coverage, personal study plans, and upcoming ITER exams.
          </p>
        </div>
        <div className="text-xs text-slate-500">
          Daily Study Target:{' '}
          <span className="font-semibold text-navy-900 tabular-nums">
            {data.preferences.studyGoalHoursPerDay} hrs/day
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Pending Assignments"
          value={pendingAssignments.length}
          detail={`${data.assignments.length - pendingAssignments.length} of ${data.assignments.length} completed`}
          tone={pendingAssignments.length > 0 ? 'warning' : 'positive'}
          onClick={() => setActiveTab('assignments')}
        />
        <StatCard
          label="Syllabus Coverage"
          value={`${syllabusMetrics.pct}%`}
          detail={`${syllabusMetrics.doneUnits} / ${syllabusMetrics.totalUnits} course units completed`}
          tone={syllabusMetrics.pct >= 65 ? 'positive' : 'accent'}
          onClick={() => setActiveTab('syllabus')}
        />
        <StatCard
          label="Planned Study Queue"
          value={`${studyMetrics.pendingHours}h`}
          detail={`${studyMetrics.pendingCount} active · ${studyMetrics.completedCount} completed tasks`}
          tone="accent"
          onClick={() => setActiveTab('planner')}
        />
        <StatCard
          label="Upcoming Exams"
          value={data.exams.length}
          detail={
            data.exams[0]
              ? `Next: ${data.exams[0].courseCode} ${data.exams[0].examType} (${data.exams[0].date})`
              : 'No exams scheduled'
          }
          tone="default"
          onClick={() => setActiveTab('exams')}
        />
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Module Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-navy-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? 'text-slate-300' : 'text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ASSIGNMENTS & DEADLINES */}
      {activeTab === 'assignments' && (
        <SectionPanel
          title="Assignments & Submission Deadlines"
          subtitle="Live deliverables synced from your ITER CSE faculty courses"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
            <div className="flex items-center gap-2">
              {(['All', 'Pending', 'Submitted'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setAsgFilter(status)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    asgFilter === status
                      ? 'bg-electric-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Showing {filteredAssignments.length} of {data.assignments.length} assignments
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredAssignments.map((asg) => {
              const isSubmitted = asg.status === 'Submitted' || asg.status === 'Graded';
              const countdown = formatCountdown(asg.dueDate);
              return (
                <div
                  key={asg.id}
                  className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-electric-600">
                        {asg.courseCode}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">{asg.courseName}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-medium text-slate-500">{asg.weightage}</span>
                    </div>
                    <p
                      className={`mt-1 text-sm font-semibold ${
                        isSubmitted ? 'text-slate-500 line-through' : 'text-navy-900'
                      }`}
                    >
                      {asg.title}
                    </p>
                    {asg.description && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {asg.description}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1 font-mono text-slate-500 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        Due {asg.dueDate}
                      </span>
                      {!isSubmitted && (
                        <span
                          className={`font-semibold ${
                            countdown.urgent ? 'text-amber-700' : 'text-slate-600'
                          }`}
                        >
                          {countdown.label}
                        </span>
                      )}
                      {typeof asg.submissionsCount === 'number' && typeof asg.totalStudents === 'number' && (
                        <span className="text-slate-400 tabular-nums">
                          Class submissions: {asg.submissionsCount}/{asg.totalStudents}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {!isSubmitted && onOpenAiPrompt && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenAiPrompt({
                            tab: 'assignment',
                            subject: `${asg.courseCode} ${asg.courseName}`,
                            prompt: `Help me understand and structure my solution for this ${asg.courseCode} assignment: "${asg.title}". Break down the core concepts, approach, and key steps.`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-electric-600" />
                        Solve with AI
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === asg.id}
                      onClick={() => handleToggleAssignment(asg.id, asg.status)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                        isSubmitted
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-electric-600 text-white hover:bg-electric-700'
                      }`}
                    >
                      {busyId === asg.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isSubmitted ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Circle className="h-3.5 w-3.5" />
                      )}
                      {isSubmitted ? 'Submitted' : 'Mark Submitted'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionPanel>
      )}

      {/* TAB 2: SYLLABUS TRACKER */}
      {activeTab === 'syllabus' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {data.syllabus.map((subject) => {
            const doneCount = subject.units.filter((u) => u.completed).length;
            const pct = Math.round((doneCount / Math.max(1, subject.units.length)) * 100);
            return (
              <div
                key={subject.courseCode}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-electric-600">
                        {subject.courseCode}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">{subject.credits} Credits</span>
                    </div>
                    <h3 className="mt-1 font-display text-sm font-semibold text-navy-900">
                      {subject.courseName}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">{subject.facultyName}</p>
                  </div>
                  <span className="font-mono text-sm font-bold text-navy-900 tabular-nums">
                    {pct}%
                  </span>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      pct >= 80 ? 'bg-emerald-600' : pct >= 50 ? 'bg-electric-600' : 'bg-amber-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <ul className="mt-4 divide-y divide-slate-100">
                  {subject.units.map((unit) => (
                    <li key={unit.id} className="py-2.5">
                      <button
                        type="button"
                        disabled={busyId === unit.id}
                        onClick={() => handleToggleSyllabus(subject.courseCode, unit.id)}
                        className="flex w-full items-start gap-2.5 text-left group disabled:opacity-60"
                      >
                        {busyId === unit.id ? (
                          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-electric-600" />
                        ) : unit.completed ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 group-hover:text-electric-600" />
                        )}
                        <span
                          className={`text-xs leading-relaxed ${
                            unit.completed
                              ? 'text-slate-500 line-through'
                              : 'font-medium text-slate-800 group-hover:text-navy-900'
                          }`}
                        >
                          {unit.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: PERSONAL STUDY PLANNER + GEMINI AI GENERATOR */}
      {activeTab === 'planner' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <SectionPanel
              title="Personal Study Queue"
              subtitle="Persisted across sessions and synced with Gemini AI recommendations"
            >
              <form
                onSubmit={handleAddStudyTask}
                className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-12"
              >
                <div className="sm:col-span-12">
                  <input
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Add a concrete study goal (e.g., Revise BCNF decomposition & solve 4 SQL joins)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <select
                    value={taskCourse}
                    onChange={(e) => setTaskCourse(e.target.value)}
                    aria-label="Course code"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    {data.syllabus.map((s) => (
                      <option key={s.courseCode} value={s.courseCode}>
                        {s.courseCode}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="date"
                    value={taskDate}
                    onChange={(e) => setTaskDate(e.target.value)}
                    aria-label="Target date"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <select
                    value={taskDuration}
                    onChange={(e) => setTaskDuration(e.target.value)}
                    aria-label="Duration minutes"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    <option value="30">30m</option>
                    <option value="45">45m</option>
                    <option value="60">60m</option>
                    <option value="90">90m</option>
                    <option value="120">120m</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={addingTask}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60 transition-colors"
                  >
                    {addingTask ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Add Task
                  </button>
                </div>
                <div className="flex items-center gap-2 sm:col-span-12">
                  <span className="text-[11px] text-slate-500">Priority:</span>
                  {(['High', 'Medium', 'Low'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setTaskPriority(p)}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        taskPriority === p
                          ? 'bg-electric-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </form>

              <div className="divide-y divide-slate-100">
                {data.studyPlan.length === 0 ? (
                  <div className="px-5 py-10 text-center text-xs text-slate-500">
                    No study tasks yet. Add one above or generate a tailored plan with Gemini AI.
                  </div>
                ) : (
                  data.studyPlan.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 px-5 py-3.5"
                    >
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleToggleStudyTask(item.id, item.completed)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      >
                        {item.completed ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 hover:text-electric-600" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              item.completed ? 'text-slate-400 line-through' : 'text-navy-900'
                            }`}
                          >
                            {item.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-electric-600">
                              {item.courseCode}
                            </span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{item.targetDate}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="h-3 w-3" />
                              {item.durationMinutes} min
                            </span>
                            <span>·</span>
                            <span
                              className={
                                item.priority === 'High'
                                  ? 'font-semibold text-red-700'
                                  : item.priority === 'Medium'
                                    ? 'font-medium text-amber-700'
                                    : 'text-slate-500'
                              }
                            >
                              {item.priority}
                            </span>
                            {item.source === 'AI' && (
                              <>
                                <span>·</span>
                                <span className="font-medium text-violet-700">AI Suggested</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStudyTask(item.id)}
                        disabled={busyId === item.id}
                        aria-label="Delete study task"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </SectionPanel>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-electric-600" />
                <h2 className="font-display text-base font-semibold text-navy-900">
                  Gemini Personalized Study Planner
                </h2>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Generates a focused study schedule using your live pending assignments, incomplete syllabus units, attendance shortages, and upcoming exam dates.
              </p>

              <div className="mt-4 space-y-3">
                <label className="block text-xs font-medium text-slate-700">
                  Optional focus notes
                  <textarea
                    rows={3}
                    value={aiFocusNotes}
                    onChange={(e) => setAiFocusNotes(e.target.value)}
                    placeholder="e.g., Focus heavily on CSE 3101 Quiz-2 DP problems and DBMS B+ trees before Dec 2..."
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:bg-white focus:outline-none"
                  />
                </label>

                <button
                  type="button"
                  disabled={aiPlanLoading}
                  onClick={handleGenerateAiPlan}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-electric-700 disabled:opacity-60 transition-colors"
                >
                  {aiPlanLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Building Personalized Study Plan...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate Study Plan with Gemini
                    </>
                  )}
                </button>
              </div>

              {aiPlanResult && (
                <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50/50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-navy-900">
                      Recommended Strategy
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      AI Recommendation
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                    {aiPlanResult.strategySummary}
                  </p>

                  <div className="mt-3 space-y-2">
                    {aiPlanResult.recommendedTasks.map((t, idx) => (
                      <div
                        key={`${t.courseCode}-${idx}`}
                        className="rounded-lg border border-slate-200 bg-white p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-semibold text-electric-600">
                            {t.courseCode}
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {t.targetDate} · {t.durationMinutes}m
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-navy-900">{t.title}</p>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={savingAiTasks}
                    onClick={handleImportAiTasks}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-60 transition-colors"
                  >
                    {savingAiTasks ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Save All {aiPlanResult.recommendedTasks.length} Tasks to My Planner
                  </button>
                </div>
              )}

              <p className="mt-4 flex items-start gap-1.5 text-[11px] text-slate-500">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                AI study recommendations are advisory and generated from your current Campus Buddy portal records.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EXAM PREP SCHEDULE */}
      {activeTab === 'exams' && (
        <SectionPanel
          title="Examination Preparation Schedule"
          subtitle="Odd Semester 2026–27 quizzes, practicals, and end-semester exam dates with room navigation"
        >
          <div className="divide-y divide-slate-100">
            {data.exams.map((exam) => {
              const readiness = syllabusCompletionByCourse.get(exam.courseCode) ?? 0;
              const countdown = formatCountdown(exam.date);
              return (
                <div
                  key={exam.id}
                  className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-electric-600">
                        {exam.courseCode}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span
                        className={`font-semibold ${
                          exam.examType === 'Quiz'
                            ? 'text-amber-700'
                            : exam.examType === 'Practical'
                              ? 'text-violet-700'
                              : 'text-navy-900'
                        }`}
                      >
                        {exam.examType}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {exam.date} · {exam.time}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-sm font-semibold text-navy-900">
                      {exam.courseName}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      <BookOpen className="mr-1 inline h-3.5 w-3.5 text-slate-400" />
                      Scope: {exam.syllabusScope}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {exam.venue}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-navy-900 tabular-nums">
                        <GraduationCap className="h-3.5 w-3.5 text-electric-600" />
                        Syllabus readiness: {readiness}%
                      </span>
                      <span className={countdown.urgent ? 'font-semibold text-amber-700' : 'text-slate-500'}>
                        {countdown.label}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {onOpenAiPrompt && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenAiPrompt({
                            tab: 'tutor',
                            subject: `${exam.courseCode} ${exam.courseName}`,
                            prompt: `Create a concise high-yield revision checklist for my upcoming ${exam.courseCode} ${exam.examType} covering: ${exam.syllabusScope}.`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-electric-600" />
                        AI Revision Guide
                      </button>
                    )}
                    {onNavigateToLocation && (
                      <button
                        type="button"
                        onClick={() => handleLocateExamVenue(exam.venue, `${exam.courseCode} Exam`)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors whitespace-nowrap"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Locate Exam Hall
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionPanel>
      )}
    </div>
  );
}
