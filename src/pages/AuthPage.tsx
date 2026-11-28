import React, { useState } from 'react';
import { Eye, EyeOff, ArrowRight, ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';
import {
  CAMPUS_ASSETS,
  DEFAULT_INSTITUTION,
  ITER_DEPARTMENTS,
  ITER_SECTIONS,
} from '../config/institution';
import { BrandLogo } from '../components/ui/BrandLogo';
import { SafeImage } from '../components/ui/SafeImage';
import type { UserRole } from '../types/campus';

type StudentAuthMode = 'login' | 'register';

const DEMO_PRESETS: Record<UserRole, { identifier: string; password: string; name: string }> = {
  student: { identifier: '2301011201', password: 'Student@123', name: 'Aarav Patnaik (CSE · Sem 5)' },
  faculty: { identifier: 'FAC001', password: 'Faculty@123', name: 'Dr. Meera Mohanty (CSE)' },
  admin: { identifier: 'ADMIN001', password: 'Admin@123', name: 'Prof. Rajesh Subudhi (Dean)' },
};

export function AuthPage() {
  const { login, registerStudent } = useAuth();

  const [role, setRole] = useState<UserRole>('student');
  const [studentMode, setStudentMode] = useState<StudentAuthMode>('login');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [fullName, setFullName] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState<string>(ITER_DEPARTMENTS[0]);
  const [semester, setSemester] = useState<number>(5);
  const [section, setSection] = useState<string>('B');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Feedback states
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    setStudentMode('login');
    setIdentifier('');
    setPassword('');
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const applyDemoCredentials = (targetRole: UserRole) => {
    const preset = DEMO_PRESETS[targetRole];
    setRole(targetRole);
    setStudentMode('login');
    setIdentifier(preset.identifier);
    setPassword(preset.password);
    setErrorMessage(null);
    setSuccessMessage(`Demo credentials loaded for ${preset.name}. Click Sign In to continue.`);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!identifier.trim()) {
      setErrorMessage(
        role === 'student'
          ? 'Please enter your Registration Number.'
          : role === 'faculty'
            ? 'Please enter your Faculty ID.'
            : 'Please enter your Admin ID.'
      );
      return;
    }

    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(role, identifier.trim(), password);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to sign in. Please try again.';
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (fullName.trim().length < 3) {
      setErrorMessage('Full name must be at least 3 characters.');
      return;
    }
    if (!/^[A-Za-z0-9]{6,16}$/.test(regNumber.trim())) {
      setErrorMessage('Registration number must be 6–16 alphanumeric characters (e.g., 2301011205).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage('Please enter a valid college email address.');
      return;
    }
    if (regPassword.length < 8 || !/[A-Za-z]/.test(regPassword) || !/[0-9]/.test(regPassword)) {
      setErrorMessage('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (regPassword !== confirmPassword) {
      setErrorMessage('Password and confirm password do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await registerStudent({
        fullName: fullName.trim(),
        registrationNumber: regNumber.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
        department,
        semester,
        section,
        password: regPassword,
        confirmPassword,
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Registration failed. Please check your details.';
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const identifierLabel =
    role === 'student' ? 'Registration Number' : role === 'faculty' ? 'Faculty ID' : 'Admin ID';
  const identifierPlaceholder =
    role === 'student' ? 'e.g., 2301011201' : role === 'faculty' ? 'e.g., FAC001' : 'e.g., ADMIN001';

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      {/* Left Institutional Showcase Panel */}
      <aside className="relative hidden overflow-hidden bg-navy-900 lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:col-span-6">
        <SafeImage
          src={CAMPUS_ASSETS.campusHero}
          alt="ITER, SOA University campus courtyard in Bhubaneswar"
          className="absolute inset-0 h-full w-full object-cover"
          fallbackLabel="ITER SOA"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-navy-950/95 via-navy-900/75 to-navy-950/55"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between px-10 pt-10">
          <BrandLogo variant="dark" />
          <span className="text-xs font-medium text-slate-200 tracking-wide">
            {DEFAULT_INSTITUTION.shortName} · {DEFAULT_INSTITUTION.city}
          </span>
        </div>

        <div className="relative z-10 max-w-xl px-10 pb-12">
          <p className="text-xs font-medium text-blue-300">
            {DEFAULT_INSTITUTION.university} · {DEFAULT_INSTITUTION.academicTerm}
          </p>
          <h1 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            Your Campus. Your Community. Your Companion.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-200">
            A unified university ecosystem connecting academic timetables, 75% attendance
            monitoring, faculty announcements, campus events, peer marketplace, and Gemini-powered
            academic guidance.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/15 pt-6">
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">4,480+</p>
              <p className="mt-1 text-xs text-slate-300">Students across 6 departments</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">252</p>
              <p className="mt-1 text-xs text-slate-300">Provisioned faculty members</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold text-white tabular-nums">3 Roles</p>
              <p className="mt-1 text-xs text-slate-300">Separated RBAC portals</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="flex flex-col justify-center px-5 py-8 sm:px-10 lg:col-span-7 lg:px-12 xl:col-span-6 xl:px-16">
        <div className="mx-auto w-full max-w-lg">
          {/* Mobile Brand Header */}
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <BrandLogo variant="light" />
            <span className="text-xs font-medium text-slate-500">{DEFAULT_INSTITUTION.shortName}</span>
          </div>

          {/* Explicit Demo Mode Notice */}
          <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-navy-900">
                  Demo Mode Active · Local Server Authentication
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Firebase is not connected in this session. Accounts run against the local demo
                  backend with server-side password hashing and isolated role sessions (not
                  production Firebase Auth).
                </p>
              </div>
              <ShieldCheck className="h-4 w-4 shrink-0 text-electric-600 mt-0.5" aria-hidden="true" />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-500 mr-1">Quick fill demo account:</span>
              <button
                type="button"
                onClick={() => applyDemoCredentials('student')}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-navy-900 hover:border-electric-600 hover:bg-blue-50/50 transition-colors whitespace-nowrap"
              >
                Student · 2301011201
              </button>
              <button
                type="button"
                onClick={() => applyDemoCredentials('faculty')}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-navy-900 hover:border-electric-600 hover:bg-blue-50/50 transition-colors whitespace-nowrap"
              >
                Faculty · FAC001
              </button>
              <button
                type="button"
                onClick={() => applyDemoCredentials('admin')}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-navy-900 hover:border-electric-600 hover:bg-blue-50/50 transition-colors whitespace-nowrap"
              >
                Admin · ADMIN001
              </button>
            </div>
          </div>

          {/* Main Auth Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold tracking-tight text-navy-900">
                {role === 'student' && studentMode === 'register'
                  ? 'Create Student Account'
                  : 'Sign in to Campus Buddy'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {DEFAULT_INSTITUTION.name}
              </p>
            </div>

            {/* 3-Role Segmented Switcher */}
            <div className="mb-6">
              <label className="block text-xs font-medium text-slate-600 mb-2">
                Select Portal Role
              </label>
              <div
                className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
                role="tablist"
                aria-label="Account role"
              >
                {(['student', 'faculty', 'admin'] as UserRole[]).map((r) => {
                  const active = role === r;
                  const label = r === 'student' ? 'Student' : r === 'faculty' ? 'Faculty' : 'Admin';
                  return (
                    <button
                      key={r}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleRoleChange(r)}
                      className={`rounded-md py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-white text-navy-900 shadow-xs'
                          : 'text-slate-600 hover:text-navy-900'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Student Mode Toggle (Sign In / Register) */}
            {role === 'student' && (
              <div className="mb-6 flex items-center gap-6 border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setStudentMode('login');
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className={`pb-2.5 text-sm font-medium transition-colors whitespace-nowrap border-b-2 -mb-px ${
                    studentMode === 'login'
                      ? 'border-electric-600 text-navy-900'
                      : 'border-transparent text-slate-500 hover:text-navy-900'
                  }`}
                >
                  Student Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentMode('register');
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className={`pb-2.5 text-sm font-medium transition-colors whitespace-nowrap border-b-2 -mb-px ${
                    studentMode === 'register'
                      ? 'border-electric-600 text-navy-900'
                      : 'border-transparent text-slate-500 hover:text-navy-900'
                  }`}
                >
                  New Student Registration
                </button>
              </div>
            )}

            {/* Institutional Provisioning Notice for Faculty & Admin */}
            {role !== 'student' && (
              <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                {role === 'faculty'
                  ? 'Faculty accounts are provisioned by ITER Academic Administration. Public registration is disabled for faculty credentials.'
                  : 'Administrator accounts require authorized university provisioning. All admin sessions are isolated from student and faculty portals.'}
              </div>
            )}

            {/* Error / Success Feedback */}
            {errorMessage && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Login Form (Student, Faculty, or Admin) */}
            {(role !== 'student' || studentMode === 'login') && (
              <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="auth-identifier" className="block text-xs font-medium text-slate-700">
                    {identifierLabel}
                  </label>
                  <input
                    id="auth-identifier"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={identifierPlaceholder}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-navy-900 placeholder:font-sans placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-600 focus-visible:ring-offset-2"
                >
                  <span>
                    {submitting
                      ? 'Verifying credentials...'
                      : `Sign In as ${role === 'student' ? 'Student' : role === 'faculty' ? 'Faculty' : 'Admin'}`}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            )}

            {/* Student Registration Form */}
            {role === 'student' && studentMode === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="reg-fullname" className="block text-xs font-medium text-slate-700">
                      Full Name
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Subham Kumar Mohapatra"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-number" className="block text-xs font-medium text-slate-700">
                      Registration Number
                    </label>
                    <input
                      id="reg-number"
                      type="text"
                      value={regNumber}
                      onChange={(e) => setRegNumber(e.target.value)}
                      placeholder="e.g., 2301011299"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-navy-900 placeholder:font-sans placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700">
                      College Email
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={`name@${DEFAULT_INSTITUTION.domain}`}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="reg-dept" className="block text-xs font-medium text-slate-700">
                      Department
                    </label>
                    <select
                      id="reg-dept"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                    >
                      {ITER_DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="reg-sem" className="block text-xs font-medium text-slate-700">
                      Semester
                    </label>
                    <select
                      id="reg-sem"
                      value={semester}
                      onChange={(e) => setSemester(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                        <option key={sem} value={sem}>
                          Semester {sem}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="reg-sec" className="block text-xs font-medium text-slate-700">
                      Section
                    </label>
                    <select
                      id="reg-sec"
                      value={section}
                      onChange={(e) => setSection(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                    >
                      {ITER_SECTIONS.map((sec) => (
                        <option key={sec} value={sec}>
                          Section {sec}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="reg-password" className="block text-xs font-medium text-slate-700">
                      Password
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="reg-password"
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min. 8 chars + number"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3.5 pr-9 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((p) => !p)}
                        aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400 hover:text-slate-700"
                      >
                        {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-medium text-slate-700">
                      Confirm Password
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        id="reg-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3.5 pr-9 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((p) => !p)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400 hover:text-slate-700"
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500">
                  Account role is automatically assigned as <strong className="font-medium text-slate-700">Student</strong>. Registration numbers must be unique across {DEFAULT_INSTITUTION.shortName}.
                </p>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-600 focus-visible:ring-offset-2"
                >
                  <span>{submitting ? 'Creating student account...' : 'Register Student Account'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            )}
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            Campus Buddy Foundation · Designed for {DEFAULT_INSTITUTION.shortName} and multi-campus expansion.
          </p>
        </div>
      </main>
    </div>
  );
}
