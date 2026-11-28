import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2, LogOut, MapPin, Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_INSTITUTION, getUserAvatarSrc } from '../../config/institution';
import { CAMPUS_LOCATIONS } from '../../data/campusLocations';
import { apiClient, ApiError } from '../../services/api';
import { SafeImage } from '../../components/ui/SafeImage';
import { SectionPanel } from '../../components/ui/Primitives';

interface ProfileSettingsPageProps {
  mode: 'profile' | 'settings';
  onPreferencesUpdated?: () => Promise<void>;
}

export function ProfileSettingsPage({ mode, onPreferencesUpdated }: ProfileSettingsPageProps) {
  const { user, logout, firebaseConnected } = useAuth();
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [attendanceAlerts, setAttendanceAlerts] = useState(true);
  const [eventReminders, setEventReminders] = useState(true);
  const [defaultStartLocationId, setDefaultStartLocationId] = useState('iter-main-gate');
  const [studyGoalHoursPerDay, setStudyGoalHoursPerDay] = useState(3);
  const [loadingPrefs, setLoadingPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefError, setPrefError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (mode !== 'settings' || !user) return;
    let active = true;
    setLoadingPrefs(true);
    setPrefError(null);
    void apiClient
      .getPreferences()
      .then((res) => {
        if (!active) return;
        setEmailAlerts(res.preferences.emailAlerts);
        setAttendanceAlerts(res.preferences.attendanceAlerts);
        setEventReminders(res.preferences.eventReminders);
        setDefaultStartLocationId(res.preferences.defaultStartLocationId || 'iter-main-gate');
        setStudyGoalHoursPerDay(res.preferences.studyGoalHoursPerDay || 3);
      })
      .catch((err) => {
        if (!active) return;
        setPrefError(
          err instanceof ApiError ? err.message : 'Unable to load saved preferences.'
        );
      })
      .finally(() => {
        if (active) setLoadingPrefs(false);
      });
    return () => {
      active = false;
    };
  }, [mode, user]);

  if (!user) return null;

  const avatarSrc = getUserAvatarSrc(user.avatarKey);

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    setPrefError(null);
    setSavedNotice(false);
    try {
      await apiClient.updatePreferences({
        emailAlerts,
        attendanceAlerts,
        eventReminders,
        defaultStartLocationId,
        studyGoalHoursPerDay,
      });
      await onPreferencesUpdated?.();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      setPrefError(
        err instanceof ApiError ? err.message : 'Unable to save preferences right now.'
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  if (mode === 'profile') {
    return (
      <div className="space-y-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <SafeImage
                src={avatarSrc}
                alt={user.fullName}
                fallbackLabel={user.fullName}
                className="h-16 w-16 rounded-xl object-cover ring-1 ring-slate-200"
              />
              <div>
                <p className="text-xs font-medium text-electric-600 uppercase tracking-wide">
                  {user.role} Account · Demo Mode
                </p>
                <h1 className="mt-0.5 font-display text-2xl font-bold text-navy-900">
                  {user.fullName}
                </h1>
                <p className="mt-0.5 text-sm text-slate-600">
                  {user.department} · {DEFAULT_INSTITUTION.shortName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SectionPanel
            title="Institutional Identity"
            subtitle="Verified Campus Buddy account attributes"
            bodyClassName="divide-y divide-slate-100"
          >
            {[
              {
                label:
                  user.role === 'student'
                    ? 'Registration Number'
                    : user.role === 'faculty'
                      ? 'Faculty ID'
                      : 'Admin ID',
                value: user.identifier,
                mono: true,
              },
              { label: 'Institutional Email', value: user.email, mono: false },
              { label: 'Department', value: user.department, mono: false },
              ...(user.semester
                ? [
                    {
                      label: 'Academic Batch',
                      value: `Semester ${user.semester} · Section ${user.section ?? 'B'}`,
                      mono: false,
                    },
                  ]
                : []),
              ...(user.designation
                ? [{ label: 'Designation', value: user.designation, mono: false }]
                : []),
              {
                label: 'Campus',
                value: `${DEFAULT_INSTITUTION.name}, ${DEFAULT_INSTITUTION.city}`,
                mono: false,
              },
              { label: 'Account Joined', value: user.joinedAt, mono: true },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs"
              >
                <span className="text-slate-500">{row.label}</span>
                <span
                  className={`font-medium text-navy-900 text-right ${
                    row.mono ? 'font-mono tabular-nums' : ''
                  }`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </SectionPanel>

          <SectionPanel
            title="Authentication & Environment Status"
            subtitle="Transparent backend and persistence configuration"
            bodyClassName="p-5 space-y-4 text-xs text-slate-600"
          >
            <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <Shield className="h-4 w-4 shrink-0 text-navy-900 mt-0.5" />
              <div>
                <p className="font-semibold text-navy-900">Demo Mode Session Active</p>
                <p className="mt-1 leading-relaxed">
                  Cloud Firestore / Firebase Authentication status:{' '}
                  <strong className="font-semibold text-navy-900">
                    {firebaseConnected ? 'Connected' : 'Not Connected (Demo Mode)'}
                  </strong>
                  . Credentials are verified on the local Express server using salted scrypt hashes,
                  with isolated role-based session tokens and persisted server state.
                </p>
              </div>
            </div>
            <p className="leading-relaxed">
              Your study plan, syllabus progress, custom timetable slots, event check-ins, and
              workspace preferences are synced across Campus Buddy modules and persisted on the
              backend server.
            </p>
          </SectionPanel>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <p className="text-xs font-medium text-slate-500">{DEFAULT_INSTITUTION.shortName}</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-navy-900">Workspace Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Customize your campus alerts, default map starting point, and daily study target.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionPanel
          title="Personal & Campus Preferences"
          subtitle="Saved on the Campus Buddy server and synced to Campus Map & AI Study Planner"
          className="lg:col-span-7"
          bodyClassName="p-5 space-y-5"
        >
          {prefError && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{prefError}</span>
            </div>
          )}

          {loadingPrefs ? (
            <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-electric-600" />
              <span>Loading saved preferences...</span>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {[
                  {
                    id: 'pref-att',
                    title: 'Attendance threshold alerts',
                    desc: 'Warn immediately when any course drops below 75% attendance eligibility.',
                    checked: attendanceAlerts,
                    onChange: () => setAttendanceAlerts((v) => !v),
                  },
                  {
                    id: 'pref-mail',
                    title: 'Official noticeboard summaries',
                    desc: 'Highlight institutional examination circulars and department updates.',
                    checked: emailAlerts,
                    onChange: () => setEmailAlerts((v) => !v),
                  },
                  {
                    id: 'pref-evt',
                    title: 'Registered event reminders',
                    desc: 'Show schedule reminders and quick QR pass access before campus events.',
                    checked: eventReminders,
                    onChange: () => setEventReminders((v) => !v),
                  },
                ].map((pref) => (
                  <label
                    key={pref.id}
                    htmlFor={pref.id}
                    className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-semibold text-navy-900">{pref.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{pref.desc}</p>
                    </div>
                    <input
                      id={pref.id}
                      type="checkbox"
                      checked={pref.checked}
                      onChange={pref.onChange}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-electric-600 focus:ring-electric-600"
                    />
                  </label>
                ))}
              </div>

              {/* Cross-module Map & Study Preferences */}
              <div className="grid grid-cols-1 gap-4 border-b border-slate-100 pb-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pref-start-loc"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900"
                  >
                    <MapPin className="h-3.5 w-3.5 text-electric-600" />
                    <span>Default Campus Map Start</span>
                  </label>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Used as your default origin when routing to classrooms or venues.
                  </p>
                  <select
                    id="pref-start-loc"
                    value={defaultStartLocationId}
                    onChange={(e) => setDefaultStartLocationId(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    {CAMPUS_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.shortCode} — {loc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pref-study-goal"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900"
                  >
                    <Clock className="h-3.5 w-3.5 text-electric-600" />
                    <span>Daily Study Target (Hours)</span>
                  </label>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Guides Gemini AI study schedules and revision pacing.
                  </p>
                  <select
                    id="pref-study-goal"
                    value={studyGoalHoursPerDay}
                    onChange={(e) => setStudyGoalHoursPerDay(Number(e.target.value))}
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-medium text-navy-900 tabular-nums focus:border-electric-600 focus:outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6, 8].map((hrs) => (
                      <option key={hrs} value={hrs}>
                        {hrs} {hrs === 1 ? 'hour / day' : 'hours / day'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {savedNotice ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Saved to your Campus Buddy profile (persists across reloads).
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">
                    Synced with Campus Buddy server storage
                  </span>
                )}
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={() => void handleSavePrefs()}
                  className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors disabled:opacity-60"
                >
                  {savingPrefs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{savingPrefs ? 'Saving...' : 'Save Preferences'}</span>
                </button>
              </div>
            </>
          )}
        </SectionPanel>

        <SectionPanel
          title="Institution Configuration"
          subtitle="Multi-campus ready architecture"
          className="lg:col-span-5"
          bodyClassName="divide-y divide-slate-100 text-xs"
        >
          {[
            { label: 'Active Institution', value: DEFAULT_INSTITUTION.shortName },
            { label: 'University', value: DEFAULT_INSTITUTION.university },
            { label: 'Academic Term', value: DEFAULT_INSTITUTION.academicTerm },
            { label: 'Email Domain', value: DEFAULT_INSTITUTION.domain },
            { label: 'Data Layer', value: 'Persisted Server Store (Demo Mode)' },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-4 px-5 py-3.5">
              <span className="text-slate-500">{item.label}</span>
              <span className="font-medium text-navy-900 text-right">{item.value}</span>
            </div>
          ))}
        </SectionPanel>
      </div>
    </div>
  );
}
