import React, { useState } from 'react';
import { CheckCircle2, LogOut, Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_INSTITUTION, getUserAvatarSrc } from '../../config/institution';
import { SafeImage } from '../../components/ui/SafeImage';
import { SectionPanel } from '../../components/ui/Primitives';

interface ProfileSettingsPageProps {
  mode: 'profile' | 'settings';
}

export function ProfileSettingsPage({ mode }: ProfileSettingsPageProps) {
  const { user, logout, firebaseConnected } = useAuth();
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [attendanceAlerts, setAttendanceAlerts] = useState(true);
  const [eventReminders, setEventReminders] = useState(true);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!user) return null;

  const avatarSrc = getUserAvatarSrc(user.avatarKey);

  const handleSavePrefs = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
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
                ? [{ label: 'Academic Batch', value: `Semester ${user.semester} · Section ${user.section ?? 'B'}`, mono: false }]
                : []),
              ...(user.designation
                ? [{ label: 'Designation', value: user.designation, mono: false }]
                : []),
              { label: 'Campus', value: `${DEFAULT_INSTITUTION.name}, ${DEFAULT_INSTITUTION.city}`, mono: false },
              { label: 'Account Joined', value: user.joinedAt, mono: true },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs">
                <span className="text-slate-500">{row.label}</span>
                <span className={`font-medium text-navy-900 text-right ${row.mono ? 'font-mono tabular-nums' : ''}`}>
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
                  with isolated role-based session tokens.
                </p>
              </div>
            </div>
            <p className="leading-relaxed">
              When Firebase is enabled in a future stage, your registration number maps cleanly to
              Firebase Auth without changing the student login experience.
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
          Manage your notification preferences and view institutional platform configuration.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionPanel
          title="Notification Preferences"
          subtitle="Control campus alerts during your active session"
          className="lg:col-span-7"
          bodyClassName="p-5 space-y-4"
        >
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
              desc: 'Receive institutional examination circulars and department updates.',
              checked: emailAlerts,
              onChange: () => setEmailAlerts((v) => !v),
            },
            {
              id: 'pref-evt',
              title: 'Registered event reminders',
              desc: 'Send schedule reminders 24 hours before registered campus events.',
              checked: eventReminders,
              onChange: () => setEventReminders((v) => !v),
            },
          ].map((pref) => (
            <label
              key={pref.id}
              htmlFor={pref.id}
              className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 last:border-b-0 last:pb-0 cursor-pointer"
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

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Preferences updated for this session.
              </span>
            ) : (
              <span className="text-xs text-slate-400">Stored in current session state</span>
            )}
            <button
              type="button"
              onClick={handleSavePrefs}
              className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors"
            >
              Save Preferences
            </button>
          </div>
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
            { label: 'Data Layer', value: 'Demo Mode Server (In-Memory)' },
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
