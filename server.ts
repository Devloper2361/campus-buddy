import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AdminDashboardPayload,
  AiStudyPlanResponse,
  AnnouncementItem,
  AssignmentItem,
  AuthUser,
  BriefingResponse,
  CampusEvent,
  CampusGroup,
  DirectoryUserRecord,
  FacultyDashboardPayload,
  GroupChatMessage,
  GroupFileAttachment,
  GroupMessageSummary,
  LostFoundAiMatch,
  LostFoundCategory,
  LostFoundItem,
  MarketplaceCategory,
  MarketplaceItem,
  NoticeSummaryResponse,
  NotificationItem,
  PdfStudyResponse,
  QuizGenerateResponse,
  StudentDashboardPayload,
  StudyPlanItem,
  TimetableSlot,
  UserPreferences,
  UserRole,
} from './src/types/campus.ts';
import {
  getAttendanceStatus,
  getClassesNeededForTarget,
  getExactAttendancePercent,
  getMaxMissableClasses,
} from './src/utils/attendanceMath.ts';
import {
  CLASS_ROSTER,
  DEFAULT_PREFERENCES,
  DEFAULT_TIMETABLE,
  DEFAULT_WEEKLY_TIMETABLE,
  DEPARTMENTS_DATA,
  FACULTY_PERFORMANCE,
  FACULTY_SCHEDULE,
  INITIAL_DIRECTORY,
  INSTITUTION,
  PLATFORM_ACTIVITY,
  loadCampusState,
  saveCampusState,
} from './server/campusStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'cb_demo_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Password Hashing (Server-Side scrypt — never store or return plaintext)
// ---------------------------------------------------------------------------
interface StoredAccount {
  user: AuthUser;
  passwordSalt: string;
  passwordHash: string;
}

function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

const VALID_DEPARTMENTS = new Set([
  'Computer Science & Engineering',
  'Computer Science & Information Technology',
  'Electronics & Communication Engineering',
  'Electrical & Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
]);

const VALID_SECTIONS = new Set(['A', 'B', 'C', 'D', 'E', 'F']);
const VALID_MARKETPLACE_CATEGORIES = new Set<MarketplaceCategory>([
  'Textbooks',
  'Electronics',
  'Lab Equipment',
  'Stationery',
  'Hostel Essentials',
  'Furniture',
  'Other',
]);
const VALID_LOST_FOUND_CATEGORIES = new Set<LostFoundCategory>([
  'Electronics',
  'ID Card & Documents',
  'Bags & Accessories',
  'Books & Stationery',
  'Keys & Bottles',
  'Other',
]);

// ---------------------------------------------------------------------------
// Demo Auth Store (Preserved from Phase 1)
// ---------------------------------------------------------------------------
const accountsByIdentifier = new Map<string, StoredAccount>();
const accountsByEmail = new Map<string, string>();
const directoryRecords: DirectoryUserRecord[] = [...INITIAL_DIRECTORY];

function seedDemoAccount(user: AuthUser, plainPassword: string): void {
  const normalizedId = user.identifier.trim().toUpperCase();
  const { salt, hash } = hashPassword(plainPassword);
  accountsByIdentifier.set(normalizedId, {
    user: { ...user, identifier: normalizedId },
    passwordSalt: salt,
    passwordHash: hash,
  });
  accountsByEmail.set(user.email.trim().toLowerCase(), normalizedId);
}

seedDemoAccount(
  {
    id: 'usr-stu-2301011201',
    identifier: '2301011201',
    role: 'student',
    fullName: 'Aarav Patnaik',
    email: 'aarav.patnaik@iter.soa.ac.in',
    department: 'Computer Science & Engineering',
    semester: 5,
    section: 'B',
    avatarKey: 'student',
    joinedAt: '2023-08-14',
  },
  'Student@123'
);

seedDemoAccount(
  {
    id: 'usr-fac-001',
    identifier: 'FAC001',
    role: 'faculty',
    fullName: 'Dr. Meera Mohanty',
    email: 'meera.mohanty@iter.soa.ac.in',
    department: 'Computer Science & Engineering',
    designation: 'Associate Professor',
    avatarKey: 'faculty',
    joinedAt: '2018-07-02',
  },
  'Faculty@123'
);

seedDemoAccount(
  {
    id: 'usr-adm-001',
    identifier: 'ADMIN001',
    role: 'admin',
    fullName: 'Prof. Rajesh Subudhi',
    email: 'rajesh.subudhi@iter.soa.ac.in',
    department: 'Academic Administration',
    designation: 'Dean of Academic Affairs',
    avatarKey: 'admin',
    joinedAt: '2015-01-10',
  },
  'Admin@123'
);

// Load persisted prototype campus state (groups, attendance, marketplace, events, lost & found)
const campusState = loadCampusState();

// ---------------------------------------------------------------------------
// Session Store & Helpers (Preserved from Phase 1)
// ---------------------------------------------------------------------------
interface SessionEntry {
  token: string;
  identifier: string;
  role: UserRole;
  expiresAt: number;
}

const sessions = new Map<string, SessionEntry>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      result[key] = val;
    }
  }
  return result;
}

function createSession(user: AuthUser): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    token,
    identifier: user.identifier,
    role: user.role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function resolveSessionToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  sessionToken?: string;
}

function verifyMutationHeader(req: Request): boolean {
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'CampusBuddy') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = resolveSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in to Campus Buddy.' });
    return;
  }

  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !verifyMutationHeader(req)) {
    res.status(403).json({ error: 'Missing required request verification header.' });
    return;
  }

  const entry = sessions.get(token);
  if (!entry || entry.expiresAt < Date.now()) {
    if (entry) sessions.delete(token);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  const account = accountsByIdentifier.get(entry.identifier);
  if (!account) {
    sessions.delete(token);
    res.status(401).json({ error: 'Account no longer available.' });
    return;
  }

  req.authUser = account.user;
  req.sessionToken = token;
  next();
}

function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// Image & JSON Validation Helpers
// ---------------------------------------------------------------------------
function validateUploadedImageUrl(input: unknown): string | undefined {
  if (typeof input !== 'string' || !input.trim()) return undefined;
  const trimmed = input.trim();
  if (trimmed.startsWith('/src/assets/images/')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    if (trimmed.length > 4_200_000) {
      throw new Error('Uploaded image exceeds the 3MB limit.');
    }
    return trimmed;
  }
  throw new Error('Unsupported image format. Please upload a PNG, JPG, or WEBP image.');
}

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '');
}

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

function validateGroupAttachment(input: unknown): GroupFileAttachment | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Partial<GroupFileAttachment>;
  const name = typeof raw.name === 'string' ? raw.name.trim().replace(/[/\\<>:"|?*]/g, '_').slice(0, 120) : '';
  const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType.trim().toLowerCase() : '';
  const dataUrl = typeof raw.dataUrl === 'string' ? raw.dataUrl.trim() : '';

  if (!name) throw new Error('Attachment filename is required.');
  if (!ALLOWED_ATTACHMENT_MIMES.has(mimeType)) {
    throw new Error('Only PDF, PNG, JPG, WEBP, and TXT attachments are supported.');
  }
  const expectedPrefix = `data:${mimeType};base64,`;
  if (!dataUrl.toLowerCase().startsWith(expectedPrefix)) {
    throw new Error('Attachment data does not match its declared file type.');
  }
  const base64Body = dataUrl.slice(expectedPrefix.length);
  if (!/^[A-Za-z0-9+/=]+$/.test(base64Body) || base64Body.length < 4) {
    throw new Error('Attachment payload is malformed.');
  }
  if (base64Body.length > 4_800_000) {
    throw new Error('Attachment exceeds the 3.5MB limit.');
  }

  const approxBytes = Math.round((base64Body.length * 3) / 4);
  const sizeLabel =
    approxBytes >= 1024 * 1024
      ? `${(approxBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(approxBytes / 1024))} KB`;

  return { name, mimeType, sizeLabel, dataUrl };
}

function getUserPreferences(userId: string): UserPreferences {
  const stored = campusState.userPreferences[userId];
  return {
    ...DEFAULT_PREFERENCES,
    ...(stored ?? {}),
  };
}

function buildEventPassCode(eventId: string, identifier: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`ITER-CB-PASS:${eventId}:${identifier}`)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase();
  const cleanEvt = eventId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
  const cleanId = identifier.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4);
  return `CB-${cleanEvt}-${cleanId}-${digest}`;
}

// ---------------------------------------------------------------------------
// Gemini AI Client (Server-Side Only — gemini-4-hydrogen)
// ---------------------------------------------------------------------------
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function runWithRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    }
  }
  throw lastErr;
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  params: {
    contents: unknown;
    config?: Record<string, unknown>;
  }
): Promise<{ text: string; model: string }> {
  try {
    const response = await runWithRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: params.contents as never,
        config: {
          ...params.config,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        } as never,
      })
    );
    return { text: response.text ?? '', model: 'gemini-4-hydrogen' };
  } catch (primaryErr) {
    const errObj = primaryErr as { status?: number; message?: string } | null;
    const rawMsg = typeof errObj?.message === 'string' ? errObj.message : '';
    const status = typeof errObj?.status === 'number' ? errObj.status : 0;
    const shouldFallback =
      status === 429 ||
      status === 503 ||
      status === 404 ||
      rawMsg.includes('429') ||
      rawMsg.toLowerCase().includes('quota') ||
      rawMsg.toLowerCase().includes('resource_exhausted');

    if (!shouldFallback) {
      throw primaryErr;
    }

    const fallbackConfig = { ...(params.config ?? {}) };
    // Avoid nested schema quirks on flash-lite; rely on responseMimeType + explicit prompt schema + token cap
    if (fallbackConfig.responseMimeType === 'application/json') {
      delete fallbackConfig.responseSchema;
      fallbackConfig.maxOutputTokens = 2400;
    }

    const fallbackResponse = await runWithRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: params.contents as never,
        config: fallbackConfig as never,
      })
    );
    return { text: fallbackResponse.text ?? '', model: 'gemini-3.1-flash-lite' };
  }
}

function formatGeminiError(err: unknown, fallbackMessage: string): { status: number; error: string } {
  const errObj = err as { status?: number; message?: string } | null;
  const rawMsg = typeof errObj?.message === 'string' ? errObj.message : '';
  const status = typeof errObj?.status === 'number' ? errObj.status : 502;
  if (status === 429 || rawMsg.includes('429') || rawMsg.toLowerCase().includes('quota')) {
    return {
      status: 429,
      error: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  if (status === 401 || status === 403 || rawMsg.toLowerCase().includes('api key')) {
    return {
      status: 502,
      error: 'Gemini API authentication failed on the server. Verify GEMINI_API_KEY configuration.',
    };
  }
  const safeSnippet = rawMsg
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
    .slice(0, 180);
  return {
    status: 502,
    error: safeSnippet ? `${fallbackMessage} (${safeSnippet})` : fallbackMessage,
  };
}

// ---------------------------------------------------------------------------
// Group & Summary Helpers
// ---------------------------------------------------------------------------
function formatGroupsForUser(user: AuthUser): CampusGroup[] {
  const userReads = campusState.groupReadMap[user.id] ?? {};
  return campusState.groups.map((grp) => {
    const isMember =
      grp.members.some((m) => m.id === user.id) ||
      (user.role === 'admin' && grp.isOfficial) ||
      (user.role === 'faculty' && grp.isOfficial);
    const readCount = userReads[grp.id] ?? 0;
    const unreadCount = isMember ? Math.max(0, grp.messages.length - readCount) : 0;
    return {
      ...grp,
      isMember,
      unreadCount,
    };
  });
}

function buildGroupSummariesForUser(user: AuthUser): GroupMessageSummary[] {
  return formatGroupsForUser(user)
    .filter((g) => g.isMember)
    .map((g) => {
      const lastMsg = g.messages[g.messages.length - 1];
      const groupType: GroupMessageSummary['groupType'] = g.isOfficial
        ? 'Official Class'
        : g.category === 'Hackathon'
          ? 'Project'
          : 'Club';
      return {
        id: g.id,
        groupName: g.name,
        groupType,
        lastSender: lastMsg?.senderName ?? g.createdBy,
        lastMessage: lastMsg?.text ?? g.description,
        timestamp: lastMsg?.timestamp ?? 'New',
        unreadCount: g.unreadCount,
        memberCount: g.members.length,
      };
    });
}

// ---------------------------------------------------------------------------
// Role-Isolated Dashboard Payload Builders
// ---------------------------------------------------------------------------
function buildStudentPayload(user: AuthUser): StudentDashboardPayload {
  const registeredIds = new Set(campusState.eventRegistrations[user.id] ?? []);
  const userCheckins = campusState.eventCheckins[user.id] ?? {};
  const eventsWithState = campusState.events.map((evt) => {
    const isRegistered = registeredIds.has(evt.id);
    const checkedInAt = userCheckins[evt.id];
    return {
      ...evt,
      isRegistered,
      checkedIn: Boolean(checkedInAt),
      checkedInAt,
      passCode: isRegistered ? buildEventPassCode(evt.id, user.identifier) : undefined,
    };
  });

  const totalAttended = campusState.studentAttendance.reduce((sum, s) => sum + s.attended, 0);
  const totalClasses = campusState.studentAttendance.reduce((sum, s) => sum + s.total, 0);
  const overallAttendance = Number(getExactAttendancePercent(totalAttended, totalClasses).toFixed(2));
  const upcomingAssignments = campusState.assignments.filter((a) => a.status === 'Pending').length;
  const groupSummaries = buildGroupSummariesForUser(user);
  const unreadMessages = groupSummaries.reduce((sum, g) => sum + g.unreadCount, 0);

  const readSet = new Set(campusState.readNotifications[user.id] ?? []);
  const lowSubjects = campusState.studentAttendance.filter((s) => s.percentage < 75);
  const nextPendingAsg = campusState.assignments.find((a) => a.status === 'Pending');
  const urgentNotice = campusState.announcements.find((a) => a.priority === 'Urgent');

  const rawNotifications: NotificationItem[] = [
    ...(lowSubjects.length > 0
      ? [
          {
            id: `ntf-low-att-${lowSubjects[0].courseCode.replace(/\s+/g, '')}`,
            title: `Attendance alert in ${lowSubjects[0].courseCode} (${lowSubjects[0].percentage.toFixed(2)}%)`,
            detail: `Attend the next ${getClassesNeededForTarget(
              lowSubjects[0].attended,
              lowSubjects[0].total
            )} consecutive classes to cross the 75% requirement.`,
            time: 'Active',
            category: 'Attendance' as const,
            read: false,
            targetRoute: 'attendance',
          },
        ]
      : []),
    ...(nextPendingAsg
      ? [
          {
            id: `ntf-asg-${nextPendingAsg.id}`,
            title: `${nextPendingAsg.courseCode}: ${nextPendingAsg.title.slice(0, 48)}`,
            detail: `${nextPendingAsg.dueLabel} · ${nextPendingAsg.weightage}`,
            time: 'Upcoming',
            category: 'Assignment' as const,
            read: false,
            targetRoute: 'academics',
          },
        ]
      : []),
    ...(urgentNotice
      ? [
          {
            id: `ntf-ann-${urgentNotice.id}`,
            title: urgentNotice.title.slice(0, 62),
            detail: `${urgentNotice.authorName} · ${urgentNotice.category} Circular`,
            time: urgentNotice.postedAt,
            category: 'System' as const,
            read: false,
            targetRoute: 'noticeboard',
          },
        ]
      : []),
    {
      id: 'ntf-evt-pass',
      title: 'SOA TechSymposium 2026 QR Pass Ready',
      detail: 'Bansuri Guru Auditorium check-in opens Dec 04 at 09:00 AM.',
      time: 'Yesterday',
      category: 'Event',
      read: true,
      targetRoute: 'events',
    },
  ];

  const notifications = rawNotifications.map((n) => ({
    ...n,
    read: n.read || readSet.has(n.id),
  }));

  const customSlots = campusState.customTimetableSlots[user.id] ?? [];
  const weeklyTimetable: TimetableSlot[] = [...DEFAULT_WEEKLY_TIMETABLE, ...customSlots];
  const userStudyPlan = campusState.studyPlan[user.id] ?? [];

  return {
    role: 'student',
    institution: INSTITUTION,
    authMode: 'demo',
    firebaseConnected: false,
    stats: {
      overallAttendance,
      upcomingAssignments,
      registeredEvents: registeredIds.size,
      unreadMessages,
      cgpaEstimate: 8.64,
    },
    timetable: DEFAULT_TIMETABLE,
    weeklyTimetable,
    attendance: campusState.studentAttendance,
    attendanceTrend: campusState.attendanceTrend,
    attendanceHistory: campusState.attendanceHistory,
    assignments: campusState.assignments,
    syllabus: campusState.syllabus,
    studyPlan: userStudyPlan,
    exams: campusState.exams,
    events: eventsWithState,
    groups: groupSummaries,
    announcements: campusState.announcements,
    marketplace: campusState.marketplace.filter((m) => m.status === 'Active' || m.sellerId === user.id),
    lostAndFound: campusState.lostAndFound,
    notifications,
    preferences: getUserPreferences(user.id),
  };
}

function buildFacultyPayload(user: AuthUser): FacultyDashboardPayload {
  const avgAttendance = Number(
    (
      campusState.facultyClasses.reduce((s, c) => s + c.averageAttendance, 0) /
      Math.max(1, campusState.facultyClasses.length)
    ).toFixed(1)
  );
  const readSet = new Set(campusState.readNotifications[user.id] ?? []);
  const notifications: NotificationItem[] = [
    {
      id: 'fntf-1',
      title: 'CSE-5B DBMS Attendance Pending',
      detail: 'Record today’s roll call to sync updated student attendance records.',
      time: '15m ago',
      category: 'Attendance',
      read: readSet.has('fntf-1'),
      targetRoute: 'attendance-mgmt',
    },
    {
      id: 'fntf-2',
      title: '44 / 64 submissions received for CSE 3101',
      detail: 'Dynamic Programming Problem Set closes Nov 30.',
      time: '1h ago',
      category: 'Assignment',
      read: readSet.has('fntf-2'),
      targetRoute: 'assignments',
    },
  ];

  return {
    role: 'faculty',
    institution: INSTITUTION,
    authMode: 'demo',
    firebaseConnected: false,
    stats: {
      assignedClasses: campusState.facultyClasses.length,
      todayLectures: FACULTY_SCHEDULE.length,
      pendingReviews: 26,
      activeClassGroups: campusState.groups.filter((g) => g.isOfficial).length,
      averageAttendance: avgAttendance,
    },
    assignedClasses: campusState.facultyClasses,
    classRoster: CLASS_ROSTER,
    teachingSchedule: FACULTY_SCHEDULE,
    assignments: campusState.assignments,
    performance: FACULTY_PERFORMANCE,
    groups: buildGroupSummariesForUser(user),
    announcements: campusState.announcements,
    notifications,
    preferences: getUserPreferences(user.id),
  };
}

function buildAdminPayload(user: AuthUser): AdminDashboardPayload {
  const totalStudents =
    DEPARTMENTS_DATA.reduce((s, d) => s + d.studentsCount, 0) +
    Math.max(0, directoryRecords.filter((u) => u.role === 'student').length - 5);
  const totalFaculty = DEPARTMENTS_DATA.reduce((s, d) => s + d.facultyCount, 0);
  const activeGroups = DEPARTMENTS_DATA.reduce((s, d) => s + d.activeGroups, 0) + campusState.groups.length;
  const readSet = new Set(campusState.readNotifications[user.id] ?? []);
  const notifications: NotificationItem[] = [
    {
      id: 'antf-1',
      title: `${campusState.marketplace.filter((m) => m.status === 'Pending Review').length} Marketplace listing awaiting moderation`,
      detail: 'Review newly submitted student listings in Marketplace Moderation.',
      time: '25m ago',
      category: 'System',
      read: readSet.has('antf-1'),
      targetRoute: 'marketplace-mod',
    },
    {
      id: 'antf-2',
      title: `${campusState.lostAndFound.filter((i) => i.status === 'Open').length} Open Lost & Found reports`,
      detail: 'Use AI matching or Campus Security desk verification to resolve cases.',
      time: '1h ago',
      category: 'System',
      read: readSet.has('antf-2'),
      targetRoute: 'lost-found-mod',
    },
  ];

  return {
    role: 'admin',
    institution: INSTITUTION,
    authMode: 'demo',
    firebaseConnected: false,
    stats: {
      totalStudents,
      totalFaculty,
      totalDepartments: DEPARTMENTS_DATA.length,
      activeGroups,
      upcomingEvents: campusState.events.length,
      marketplaceListings: campusState.marketplace.length,
      openLostFound: campusState.lostAndFound.filter((i) => i.status === 'Open').length,
    },
    departments: DEPARTMENTS_DATA,
    directory: directoryRecords,
    platformActivity: PLATFORM_ACTIVITY,
    events: campusState.events,
    groups: buildGroupSummariesForUser(user),
    marketplace: campusState.marketplace,
    lostAndFound: campusState.lostAndFound,
    announcements: campusState.announcements,
    notifications,
    preferences: getUserPreferences(user.id),
  };
}

// ---------------------------------------------------------------------------
// Express Application Setup
// ---------------------------------------------------------------------------
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      institution: INSTITUTION.shortName,
      authMode: 'demo',
      firebaseConnected: false,
      geminiConfigured: Boolean(getGeminiClient()),
    });
  });

  // -------------------------------------------------------------------------
  // Auth Routes (Preserved)
  // -------------------------------------------------------------------------
  app.get('/api/auth/session', (req: Request, res: Response) => {
    const { token } = resolveSessionToken(req);
    if (!token) {
      res.json({ authenticated: false, user: null, authMode: 'demo', firebaseConnected: false });
      return;
    }
    const entry = sessions.get(token);
    if (!entry || entry.expiresAt < Date.now()) {
      if (entry) sessions.delete(token);
      res.json({ authenticated: false, user: null, authMode: 'demo', firebaseConnected: false });
      return;
    }
    const account = accountsByIdentifier.get(entry.identifier);
    if (!account) {
      sessions.delete(token);
      res.json({ authenticated: false, user: null, authMode: 'demo', firebaseConnected: false });
      return;
    }
    res.json({
      authenticated: true,
      user: account.user,
      sessionToken: token,
      authMode: 'demo',
      firebaseConnected: false,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { role, identifier, password } = req.body ?? {};
    if (role !== 'student' && role !== 'faculty' && role !== 'admin') {
      res.status(400).json({ error: 'Please select a valid account role.' });
      return;
    }
    if (typeof identifier !== 'string' || !identifier.trim()) {
      res.status(400).json({ error: 'Please enter your institutional ID.' });
      return;
    }
    if (typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Please enter your password.' });
      return;
    }

    const normalizedId = identifier.trim().toUpperCase();
    const stored = accountsByIdentifier.get(normalizedId);

    if (!stored || !verifyPassword(password, stored.passwordSalt, stored.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials. Please verify your ID and password.' });
      return;
    }

    if (stored.user.role !== role) {
      res.status(403).json({
        error: `This account is registered under the ${stored.user.role} portal. Switch to the ${stored.user.role} tab to sign in.`,
      });
      return;
    }

    const token = createSession(stored.user);
    setSessionCookie(req, res, token);

    res.json({
      message: `Signed in as ${stored.user.fullName}`,
      user: stored.user,
      sessionToken: token,
      authMode: 'demo',
      firebaseConnected: false,
    });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { fullName, registrationNumber, email, department, semester, section, password, confirmPassword } =
      req.body ?? {};

    if (typeof fullName !== 'string' || fullName.trim().length < 3 || fullName.trim().length > 80) {
      res.status(400).json({ error: 'Full name must be between 3 and 80 characters.' });
      return;
    }
    const normalizedReg = typeof registrationNumber === 'string' ? registrationNumber.trim().toUpperCase() : '';
    if (!/^[A-Z0-9]{6,16}$/.test(normalizedReg)) {
      res.status(400).json({
        error: 'Registration number must be 6–16 alphanumeric characters (e.g., 2301011205).',
      });
      return;
    }
    if (accountsByIdentifier.has(normalizedReg)) {
      res.status(409).json({
        error: `Registration number ${normalizedReg} is already registered. Please sign in instead.`,
      });
      return;
    }
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please provide a valid college email address.' });
      return;
    }
    if (accountsByEmail.has(normalizedEmail)) {
      res.status(409).json({ error: 'This college email is already linked to an existing account.' });
      return;
    }
    if (typeof department !== 'string' || !VALID_DEPARTMENTS.has(department)) {
      res.status(400).json({ error: 'Please select a valid academic department.' });
      return;
    }
    const semNumber = Number(semester);
    if (!Number.isInteger(semNumber) || semNumber < 1 || semNumber > 8) {
      res.status(400).json({ error: 'Semester must be between 1 and 8.' });
      return;
    }
    const normalizedSection = typeof section === 'string' ? section.trim().toUpperCase() : '';
    if (!VALID_SECTIONS.has(normalizedSection)) {
      res.status(400).json({ error: 'Please select a valid section (A–F).' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      res.status(400).json({
        error: 'Password must be at least 8 characters and include both letters and numbers.',
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Password and confirm password do not match.' });
      return;
    }

    const newStudent: AuthUser = {
      id: `usr-stu-${normalizedReg.toLowerCase()}`,
      identifier: normalizedReg,
      role: 'student',
      fullName: fullName.trim(),
      email: normalizedEmail,
      department,
      semester: semNumber,
      section: normalizedSection,
      avatarKey: 'default',
      joinedAt: new Date().toISOString().slice(0, 10),
    };

    const { salt, hash } = hashPassword(password);
    accountsByIdentifier.set(normalizedReg, {
      user: newStudent,
      passwordSalt: salt,
      passwordHash: hash,
    });
    accountsByEmail.set(normalizedEmail, normalizedReg);

    directoryRecords.unshift({
      id: newStudent.id,
      identifier: newStudent.identifier,
      fullName: newStudent.fullName,
      role: 'student',
      department: newStudent.department,
      semester: newStudent.semester,
      section: newStudent.section,
      email: newStudent.email,
      status: 'Active',
    });

    campusState.eventRegistrations[newStudent.id] = ['evt-1'];
    // Auto-enroll new student into official batch group
    const officialGrp = campusState.groups.find((g) => g.isOfficial);
    if (officialGrp && !officialGrp.members.some((m) => m.id === newStudent.id)) {
      officialGrp.members.push({
        id: newStudent.id,
        identifier: newStudent.identifier,
        fullName: newStudent.fullName,
        role: 'student',
        department: `${newStudent.department.split(' ')[0]} · Sem ${newStudent.semester}${newStudent.section}`,
      });
    }
    saveCampusState(campusState);

    const token = createSession(newStudent);
    setSessionCookie(req, res, token);

    res.status(201).json({
      message: 'Student account registered in Demo Mode.',
      user: newStudent,
      sessionToken: token,
      authMode: 'demo',
      firebaseConnected: false,
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const { token } = resolveSessionToken(req);
    if (token) sessions.delete(token);
    clearSessionCookie(req, res);
    res.json({ message: 'Signed out successfully.' });
  });

  // -------------------------------------------------------------------------
  // Role-Authorized Overview & Attendance Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/campus/overview', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (user.role === 'student') {
      res.json(buildStudentPayload(user));
      return;
    }
    if (user.role === 'faculty') {
      res.json(buildFacultyPayload(user));
      return;
    }
    res.json(buildAdminPayload(user));
  });

  // -------------------------------------------------------------------------
  // User Preferences & Persistent Notification Read State
  // -------------------------------------------------------------------------
  app.get('/api/user/preferences', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ preferences: getUserPreferences(req.authUser!.id) });
  });

  app.put('/api/user/preferences', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const current = getUserPreferences(userId);
    const body = req.body ?? {};
    const studyGoal = Number(body.studyGoalHoursPerDay);
    const updated: UserPreferences = {
      attendanceAlerts:
        typeof body.attendanceAlerts === 'boolean' ? body.attendanceAlerts : current.attendanceAlerts,
      emailAlerts: typeof body.emailAlerts === 'boolean' ? body.emailAlerts : current.emailAlerts,
      eventReminders:
        typeof body.eventReminders === 'boolean' ? body.eventReminders : current.eventReminders,
      defaultStartLocationId:
        typeof body.defaultStartLocationId === 'string' && body.defaultStartLocationId.trim().length > 0
          ? body.defaultStartLocationId.trim().slice(0, 60)
          : current.defaultStartLocationId,
      studyGoalHoursPerDay:
        Number.isFinite(studyGoal) && studyGoal >= 1 && studyGoal <= 10
          ? Math.round(studyGoal)
          : current.studyGoalHoursPerDay,
    };
    campusState.userPreferences[userId] = updated;
    saveCampusState(campusState);
    res.json({ preferences: updated });
  });

  app.post('/api/notifications/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUser!.id;
    const rawIds = Array.isArray(req.body?.ids)
      ? req.body.ids
      : typeof req.body?.id === 'string'
        ? [req.body.id]
        : [];
    const existing = new Set(campusState.readNotifications[userId] ?? []);
    for (const id of rawIds) {
      if (typeof id === 'string' && id.trim()) {
        existing.add(id.trim().slice(0, 80));
      }
    }
    campusState.readNotifications[userId] = Array.from(existing);
    saveCampusState(campusState);
    res.json({ readIds: campusState.readNotifications[userId] });
  });

  // -------------------------------------------------------------------------
  // Academic Intelligence Routes (Assignments, Syllabus, Study Planner, Timetable)
  // -------------------------------------------------------------------------
  app.post(
    '/api/academics/assignments',
    requireAuth,
    requireRole('faculty', 'admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const { courseCode, courseName, title, dueDate, weightage, section, description } = req.body ?? {};
      if (typeof courseCode !== 'string' || courseCode.trim().length < 3 || courseCode.trim().length > 20) {
        res.status(400).json({ error: 'Please specify a valid course code (e.g., CSE 3101).' });
        return;
      }
      if (typeof title !== 'string' || title.trim().length < 5 || title.trim().length > 140) {
        res.status(400).json({ error: 'Assignment title must be between 5 and 140 characters.' });
        return;
      }
      if (typeof dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())) {
        res.status(400).json({ error: 'Please select a valid due date (YYYY-MM-DD).' });
        return;
      }

      const matchingClass = campusState.facultyClasses.find(
        (c) => c.courseCode.toLowerCase() === courseCode.trim().toLowerCase()
      );
      const resolvedCourseName =
        typeof courseName === 'string' && courseName.trim().length >= 3
          ? courseName.trim().slice(0, 100)
          : matchingClass?.courseName ?? courseCode.trim();

      const created: AssignmentItem = {
        id: `asg-${Date.now()}`,
        courseCode: courseCode.trim().toUpperCase(),
        courseName: resolvedCourseName,
        title: title.trim(),
        dueDate: dueDate.trim(),
        dueLabel: `Due ${dueDate.trim()}`,
        status: 'Pending',
        weightage:
          typeof weightage === 'string' && weightage.trim() ? weightage.trim().slice(0, 30) : '10% Internal',
        section: typeof section === 'string' && section.trim() ? section.trim().slice(0, 20) : 'CSE-5B',
        submissionsCount: 0,
        totalStudents: matchingClass?.enrolledCount ?? 64,
        description:
          typeof description === 'string' && description.trim() ? description.trim().slice(0, 500) : undefined,
      };

      campusState.assignments.unshift(created);
      saveCampusState(campusState);
      res.status(201).json({ assignment: created });
    }
  );

  app.post(
    '/api/academics/assignments/:assignmentId/status',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const assignment = campusState.assignments.find((a) => a.id === req.params.assignmentId);
      if (!assignment) {
        res.status(404).json({ error: 'Assignment not found.' });
        return;
      }
      const nextStatus = req.body?.status === 'Submitted' ? 'Submitted' : 'Pending';
      const wasSubmitted = assignment.status === 'Submitted';
      assignment.status = nextStatus;
      assignment.dueLabel = nextStatus === 'Submitted' ? 'Submitted' : `Due ${assignment.dueDate}`;
      if (typeof assignment.submissionsCount === 'number') {
        if (nextStatus === 'Submitted' && !wasSubmitted) {
          assignment.submissionsCount = Math.min(
            assignment.totalStudents ?? 64,
            assignment.submissionsCount + 1
          );
        } else if (nextStatus === 'Pending' && wasSubmitted) {
          assignment.submissionsCount = Math.max(0, assignment.submissionsCount - 1);
        }
      }
      saveCampusState(campusState);
      res.json({ assignment });
    }
  );

  app.post(
    '/api/academics/syllabus/toggle',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const { courseCode, unitId } = req.body ?? {};
      const subject = campusState.syllabus.find((s) => s.courseCode === courseCode);
      if (!subject) {
        res.status(404).json({ error: 'Course syllabus not found.' });
        return;
      }
      const unit = subject.units.find((u) => u.id === unitId);
      if (!unit) {
        res.status(404).json({ error: 'Syllabus unit not found.' });
        return;
      }
      unit.completed = !unit.completed;
      saveCampusState(campusState);
      res.json({ syllabus: campusState.syllabus });
    }
  );

  app.post(
    '/api/academics/study-plan',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const { title, courseCode, targetDate, durationMinutes, priority, source } = req.body ?? {};
      if (typeof title !== 'string' || title.trim().length < 4 || title.trim().length > 160) {
        res.status(400).json({ error: 'Study task title must be between 4 and 160 characters.' });
        return;
      }
      const dur = Number(durationMinutes);
      if (!Number.isFinite(dur) || dur < 15 || dur > 360) {
        res.status(400).json({ error: 'Duration must be between 15 and 360 minutes.' });
        return;
      }
      const safePriority: StudyPlanItem['priority'] =
        priority === 'High' || priority === 'Low' ? priority : 'Medium';

      const task: StudyPlanItem = {
        id: `sp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        title: title.trim(),
        courseCode:
          typeof courseCode === 'string' && courseCode.trim() ? courseCode.trim().toUpperCase().slice(0, 16) : 'GENERAL',
        targetDate:
          typeof targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim())
            ? targetDate.trim()
            : new Date().toISOString().slice(0, 10),
        durationMinutes: Math.round(dur),
        priority: safePriority,
        completed: false,
        source: source === 'AI' ? 'AI' : 'Manual',
      };

      if (!campusState.studyPlan[userId]) campusState.studyPlan[userId] = [];
      campusState.studyPlan[userId].unshift(task);
      saveCampusState(campusState);
      res.status(201).json({ task, studyPlan: campusState.studyPlan[userId] });
    }
  );

  app.patch(
    '/api/academics/study-plan/:taskId',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const tasks = campusState.studyPlan[userId] ?? [];
      const task = tasks.find((t) => t.id === req.params.taskId);
      if (!task) {
        res.status(404).json({ error: 'Study task not found.' });
        return;
      }
      task.completed = typeof req.body?.completed === 'boolean' ? req.body.completed : !task.completed;
      saveCampusState(campusState);
      res.json({ task, studyPlan: tasks });
    }
  );

  app.delete(
    '/api/academics/study-plan/:taskId',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const tasks = campusState.studyPlan[userId] ?? [];
      const idx = tasks.findIndex((t) => t.id === req.params.taskId);
      if (idx === -1) {
        res.status(404).json({ error: 'Study task not found.' });
        return;
      }
      tasks.splice(idx, 1);
      saveCampusState(campusState);
      res.json({ deletedId: req.params.taskId, studyPlan: tasks });
    }
  );

  app.post(
    '/api/academics/timetable/custom',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const { day, startTime, endTime, courseCode, courseName, room, type } = req.body ?? {};
      const validDays = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
      if (typeof day !== 'string' || !validDays.has(day)) {
        res.status(400).json({ error: 'Please select a day from Monday to Saturday.' });
        return;
      }
      const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (typeof startTime !== 'string' || !timeRe.test(startTime) || typeof endTime !== 'string' || !timeRe.test(endTime)) {
        res.status(400).json({ error: 'Please provide valid start and end times (HH:MM).' });
        return;
      }
      if (startTime >= endTime) {
        res.status(400).json({ error: 'End time must be after start time.' });
        return;
      }
      if (typeof courseName !== 'string' || courseName.trim().length < 3 || courseName.trim().length > 100) {
        res.status(400).json({ error: 'Session title must be between 3 and 100 characters.' });
        return;
      }
      const allowedTypes = new Set(['Lecture', 'Lab', 'Tutorial', 'Study', 'Club']);
      const safeType = allowedTypes.has(type) ? (type as TimetableSlot['type']) : 'Study';

      const slot: TimetableSlot = {
        id: `ctt-${Date.now()}`,
        day,
        startTime,
        endTime,
        courseCode:
          typeof courseCode === 'string' && courseCode.trim()
            ? courseCode.trim().toUpperCase().slice(0, 16)
            : safeType.toUpperCase(),
        courseName: courseName.trim(),
        facultyName: req.authUser!.fullName,
        room:
          typeof room === 'string' && room.trim()
            ? room.trim().slice(0, 80)
            : 'Central Library · Reading Hall',
        type: safeType,
        section: req.authUser!.section ? `CSE-5${req.authUser!.section}` : 'Personal',
        status: 'Upcoming',
        isCustom: true,
      };

      if (!campusState.customTimetableSlots[userId]) campusState.customTimetableSlots[userId] = [];
      campusState.customTimetableSlots[userId].push(slot);
      saveCampusState(campusState);
      res.status(201).json({
        slot,
        weeklyTimetable: [...DEFAULT_WEEKLY_TIMETABLE, ...campusState.customTimetableSlots[userId]],
      });
    }
  );

  app.delete(
    '/api/academics/timetable/custom/:slotId',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUser!.id;
      const slots = campusState.customTimetableSlots[userId] ?? [];
      const idx = slots.findIndex((s) => s.id === req.params.slotId);
      if (idx === -1) {
        res.status(404).json({ error: 'Custom timetable slot not found.' });
        return;
      }
      slots.splice(idx, 1);
      saveCampusState(campusState);
      res.json({
        deletedId: req.params.slotId,
        weeklyTimetable: [...DEFAULT_WEEKLY_TIMETABLE, ...slots],
      });
    }
  );

  app.post(
    '/api/campus/attendance/mark',
    requireAuth,
    requireRole('faculty'),
    (req: AuthenticatedRequest, res: Response) => {
      const { classId, presentCount, studentRecords } = req.body ?? {};
      const target = campusState.facultyClasses.find((c) => c.id === classId);
      if (!target) {
        res.status(404).json({ error: 'Assigned class not found.' });
        return;
      }

      let sessionPercent = 0;
      let summaryCountText = '';

      if (Array.isArray(studentRecords) && studentRecords.length > 0) {
        const presentStudents = studentRecords.filter((r) => r && r.present === true);
        sessionPercent = (presentStudents.length / studentRecords.length) * 100;
        summaryCountText = `${presentStudents.length}/${studentRecords.length} roster students present`;

        // Sync live update to Student 2301011201's attendance ledger if included in roll call
        const aaravEntry = studentRecords.find(
          (r) => r && typeof r.identifier === 'string' && r.identifier.toUpperCase() === '2301011201'
        );
        if (aaravEntry) {
          const subjectRecord = campusState.studentAttendance.find(
            (s) => s.courseCode === target.courseCode
          );
          if (subjectRecord) {
            subjectRecord.total += 1;
            if (aaravEntry.present) {
              subjectRecord.attended += 1;
            }
            subjectRecord.percentage = Number(
              getExactAttendancePercent(subjectRecord.attended, subjectRecord.total).toFixed(2)
            );
            subjectRecord.status = getAttendanceStatus(subjectRecord.attended, subjectRecord.total);
            subjectRecord.lastUpdated = `Just now · ${req.authUser!.fullName}`;

            campusState.attendanceHistory.unshift({
              id: `ah-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              courseCode: target.courseCode,
              courseName: target.courseName,
              status: aaravEntry.present ? 'Present' : 'Absent',
              markedBy: req.authUser!.fullName,
              sessionType: target.courseName.toLowerCase().includes('lab') ? 'Lab' : 'Lecture',
            });
          }
        }
      } else {
        const numericPresent = Number(presentCount);
        if (!Number.isInteger(numericPresent) || numericPresent < 0 || numericPresent > target.enrolledCount) {
          res.status(400).json({ error: `Present count must be between 0 and ${target.enrolledCount}.` });
          return;
        }
        sessionPercent = (numericPresent / target.enrolledCount) * 100;
        summaryCountText = `${numericPresent}/${target.enrolledCount} present`;

        // Also update the matching student subject record proportionally for live demo sync
        const subjectRecord = campusState.studentAttendance.find((s) => s.courseCode === target.courseCode);
        if (subjectRecord) {
          const markedPresent = sessionPercent >= 50;
          subjectRecord.total += 1;
          if (markedPresent) subjectRecord.attended += 1;
          subjectRecord.percentage = Number(
            getExactAttendancePercent(subjectRecord.attended, subjectRecord.total).toFixed(2)
          );
          subjectRecord.status = getAttendanceStatus(subjectRecord.attended, subjectRecord.total);
          subjectRecord.lastUpdated = `Just now · ${req.authUser!.fullName}`;

          campusState.attendanceHistory.unshift({
            id: `ah-${Date.now()}`,
            date: new Date().toISOString().slice(0, 10),
            courseCode: target.courseCode,
            courseName: target.courseName,
            status: markedPresent ? 'Present' : 'Absent',
            markedBy: req.authUser!.fullName,
            sessionType: target.courseName.toLowerCase().includes('lab') ? 'Lab' : 'Lecture',
          });
        }
      }

      target.attendanceMarkedToday = true;
      target.averageAttendance = Number(((target.averageAttendance * 4 + sessionPercent) / 5).toFixed(1));
      saveCampusState(campusState);

      res.json({
        message: `Attendance saved for ${target.courseCode} (${target.section}): ${summaryCountText}. Student records updated.`,
        updatedClass: target,
      });
    }
  );

  // -------------------------------------------------------------------------
  // Interactive Groups & Messaging Routes
  // -------------------------------------------------------------------------
  app.get('/api/groups', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ groups: formatGroupsForUser(req.authUser!) });
  });

  app.post('/api/groups', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const { name, description, category, isOfficial } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length < 3 || name.trim().length > 60) {
      res.status(400).json({ error: 'Group name must be between 3 and 60 characters.' });
      return;
    }
    if (typeof description !== 'string' || description.trim().length < 5 || description.trim().length > 240) {
      res.status(400).json({ error: 'Group description must be between 5 and 240 characters.' });
      return;
    }

    // Students can only create Unofficial groups; Faculty/Admin can create Official groups
    const allowOfficial = (user.role === 'faculty' || user.role === 'admin') && Boolean(isOfficial);
    const allowedCategories = new Set(['Official Class', 'Department', 'Discussion', 'Hostel', 'Hackathon']);
    const safeCategory: CampusGroup['category'] = allowOfficial
      ? 'Official Class'
      : allowedCategories.has(category)
        ? (category as CampusGroup['category'])
        : 'Discussion';

    const createdAtIso = new Date().toISOString();
    const timestamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const newGroup: CampusGroup = {
      id: `grp-${Date.now()}`,
      name: name.trim(),
      description: description.trim(),
      isOfficial: allowOfficial,
      category: safeCategory,
      createdBy: user.fullName,
      members: [
        {
          id: user.id,
          identifier: user.identifier,
          fullName: user.fullName,
          role: user.role,
          department: user.semester
            ? `${user.department.split(' ')[0]} · Sem ${user.semester}${user.section ?? ''}`
            : user.department,
        },
      ],
      messages: [
        {
          id: `msg-${Date.now()}`,
          senderId: user.id,
          senderName: user.fullName,
          senderRole: user.role,
          text: `Created ${allowOfficial ? 'official' : 'student'} group "${name.trim()}". Welcome everyone!`,
          timestamp,
          createdAtIso,
        },
      ],
      unreadCount: 0,
      isMember: true,
    };

    campusState.groups.unshift(newGroup);
    if (!campusState.groupReadMap[user.id]) campusState.groupReadMap[user.id] = {};
    campusState.groupReadMap[user.id][newGroup.id] = newGroup.messages.length;
    saveCampusState(campusState);

    res.status(201).json({ group: newGroup });
  });

  app.post('/api/groups/:groupId/join', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const group = campusState.groups.find((g) => g.id === req.params.groupId);
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }

    const action = req.body?.action === 'leave' ? 'leave' : 'join';
    const existingIdx = group.members.findIndex((m) => m.id === user.id);

    if (action === 'leave') {
      if (group.isOfficial && user.role === 'student') {
        res.status(403).json({ error: 'You cannot leave an official assigned class group.' });
        return;
      }
      if (existingIdx >= 0) {
        group.members.splice(existingIdx, 1);
      }
    } else if (existingIdx === -1) {
      group.members.push({
        id: user.id,
        identifier: user.identifier,
        fullName: user.fullName,
        role: user.role,
        department: user.semester
          ? `${user.department.split(' ')[0]} · Sem ${user.semester}${user.section ?? ''}`
          : user.department,
      });
      if (!campusState.groupReadMap[user.id]) campusState.groupReadMap[user.id] = {};
      campusState.groupReadMap[user.id][group.id] = group.messages.length;
    }

    saveCampusState(campusState);
    res.json({ groups: formatGroupsForUser(user) });
  });

  app.post('/api/groups/:groupId/messages', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const group = campusState.groups.find((g) => g.id === req.params.groupId);
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }

    const isMember =
      group.members.some((m) => m.id === user.id) ||
      ((user.role === 'faculty' || user.role === 'admin') && group.isOfficial);

    if (!isMember) {
      res.status(403).json({ error: 'Join this group before posting messages.' });
      return;
    }

    if (group.isOfficial && user.role === 'student') {
      res.status(403).json({
        error: 'Official groups are faculty and admin announcement channels. Use an unofficial batch group for student replies.',
      });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    let attachment: GroupFileAttachment | undefined;
    if (req.body?.attachment) {
      try {
        attachment = validateGroupAttachment(req.body.attachment);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid file attachment.' });
        return;
      }
    }

    const text = rawText || (attachment ? `Shared file: ${attachment.name}` : '');
    if (!text || text.length > 1000) {
      res.status(400).json({ error: 'Message must be between 1 and 1000 characters (or include a valid attachment).' });
      return;
    }

    const msg: GroupChatMessage = {
      id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      senderId: user.id,
      senderName: user.fullName,
      senderRole: user.role,
      text,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      createdAtIso: new Date().toISOString(),
      attachment,
    };

    group.messages.push(msg);
    if (!campusState.groupReadMap[user.id]) campusState.groupReadMap[user.id] = {};
    campusState.groupReadMap[user.id][group.id] = group.messages.length;
    saveCampusState(campusState);

    res.status(201).json({ message: msg, groups: formatGroupsForUser(user) });
  });

  app.post('/api/groups/:groupId/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const group = campusState.groups.find((g) => g.id === req.params.groupId);
    if (!group) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    if (!campusState.groupReadMap[user.id]) campusState.groupReadMap[user.id] = {};
    campusState.groupReadMap[user.id][group.id] = group.messages.length;
    saveCampusState(campusState);
    res.json({ ok: true });
  });

  app.post('/api/groups/direct-contact', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const { itemId, sellerId, sellerName, itemTitle } = req.body ?? {};
    if (typeof sellerName !== 'string' || typeof itemTitle !== 'string') {
      res.status(400).json({ error: 'Invalid seller inquiry details.' });
      return;
    }

    const threadId = `grp-mkt-${String(itemId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '')}-${user.identifier}`;
    let existing = campusState.groups.find((g) => g.id === threadId);
    if (!existing) {
      const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      existing = {
        id: threadId,
        name: `Marketplace · ${sellerName}`,
        description: `Direct inquiry regarding "${itemTitle.slice(0, 80)}"`,
        isOfficial: false,
        category: 'Direct',
        createdBy: user.fullName,
        members: [
          {
            id: user.id,
            identifier: user.identifier,
            fullName: user.fullName,
            role: user.role,
            department: user.department,
          },
          {
            id: typeof sellerId === 'string' ? sellerId : `seller-${Date.now()}`,
            identifier: 'SELLER',
            fullName: sellerName,
            role: 'student',
            department: 'ITER Campus Seller',
          },
        ],
        messages: [
          {
            id: `msg-${Date.now()}`,
            senderId: user.id,
            senderName: user.fullName,
            senderRole: user.role,
            text: `Hi ${sellerName.split(' ')[0]}, is "${itemTitle}" still available on campus?`,
            timestamp: nowTime,
            createdAtIso: new Date().toISOString(),
          },
        ],
        unreadCount: 0,
        isMember: true,
      };
      campusState.groups.unshift(existing);
      if (!campusState.groupReadMap[user.id]) campusState.groupReadMap[user.id] = {};
      campusState.groupReadMap[user.id][existing.id] = existing.messages.length;
      saveCampusState(campusState);
    }

    res.json({ groupId: existing.id, groups: formatGroupsForUser(user) });
  });

  // -------------------------------------------------------------------------
  // Marketplace Routes
  // -------------------------------------------------------------------------
  app.get('/api/marketplace', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const items =
      user.role === 'admin'
        ? campusState.marketplace
        : campusState.marketplace.filter((m) => m.status === 'Active' || m.sellerId === user.id);
    res.json({
      items,
      wishlistIds: campusState.wishlists[user.id] ?? [],
    });
  });

  app.post('/api/marketplace', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const { title, description, category, priceInr, condition, imageUrl, sellerContact } = req.body ?? {};

    if (typeof title !== 'string' || title.trim().length < 4 || title.trim().length > 100) {
      res.status(400).json({ error: 'Product name must be between 4 and 100 characters.' });
      return;
    }
    if (typeof description !== 'string' || description.trim().length < 10 || description.trim().length > 600) {
      res.status(400).json({ error: 'Product description must be between 10 and 600 characters.' });
      return;
    }
    if (!VALID_MARKETPLACE_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Please select a valid product category.' });
      return;
    }
    const numericPrice = Number(priceInr);
    if (!Number.isFinite(numericPrice) || numericPrice < 10 || numericPrice > 100000) {
      res.status(400).json({ error: 'Price must be between ₹10 and ₹1,00,000.' });
      return;
    }
    const safeCondition: MarketplaceItem['condition'] =
      condition === 'Like New' || condition === 'Good' || condition === 'Used' ? condition : 'Good';

    let safeImage: string | undefined;
    try {
      safeImage = validateUploadedImageUrl(imageUrl);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid product image.' });
      return;
    }

    const newItem: MarketplaceItem = {
      id: `mkt-${Date.now()}`,
      title: title.trim(),
      description: description.trim(),
      category: category as MarketplaceCategory,
      priceInr: Math.round(numericPrice),
      condition: safeCondition,
      sellerId: user.id,
      sellerName: user.fullName,
      sellerDept: user.semester
        ? `${user.department.split(' ')[0]} · Sem ${user.semester}`
        : user.department,
      sellerContact:
        typeof sellerContact === 'string' && sellerContact.trim().length > 3
          ? sellerContact.trim().slice(0, 100)
          : user.email,
      listedAt: 'Just now',
      createdAtMs: Date.now(),
      status: 'Active',
      imageUrl: safeImage,
    };

    campusState.marketplace.unshift(newItem);
    saveCampusState(campusState);
    res.status(201).json({ item: newItem });
  });

  app.post('/api/marketplace/:itemId/wishlist', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const itemId = req.params.itemId;
    if (!campusState.marketplace.some((m) => m.id === itemId)) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const current = new Set(campusState.wishlists[user.id] ?? []);
    if (current.has(itemId)) {
      current.delete(itemId);
    } else {
      current.add(itemId);
    }
    const updated = Array.from(current);
    campusState.wishlists[user.id] = updated;
    saveCampusState(campusState);
    res.json({ wishlistIds: updated });
  });

  app.delete('/api/marketplace/:itemId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const idx = campusState.marketplace.findIndex((m) => m.id === req.params.itemId);
    if (idx === -1) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    const item = campusState.marketplace[idx];
    if (item.sellerId !== user.id && user.role !== 'admin') {
      res.status(403).json({ error: 'You can only remove your own marketplace listings.' });
      return;
    }
    campusState.marketplace.splice(idx, 1);
    saveCampusState(campusState);
    res.json({ deletedId: req.params.itemId });
  });

  // -------------------------------------------------------------------------
  // Campus Events Routes
  // -------------------------------------------------------------------------
  app.post(
    '/api/campus/events/toggle',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const { eventId } = req.body ?? {};
      const targetEvent = campusState.events.find((e) => e.id === eventId);
      if (!targetEvent) {
        res.status(404).json({ error: 'Campus event not found.' });
        return;
      }

      const userId = req.authUser!.id;
      const currentSet = new Set(campusState.eventRegistrations[userId] ?? []);
      let isRegistered: boolean;

      if (currentSet.has(targetEvent.id)) {
        currentSet.delete(targetEvent.id);
        targetEvent.registeredCount = Math.max(0, targetEvent.registeredCount - 1);
        isRegistered = false;
      } else {
        if (targetEvent.registeredCount >= targetEvent.capacity) {
          res.status(409).json({ error: 'This event has reached full capacity.' });
          return;
        }
        currentSet.add(targetEvent.id);
        targetEvent.registeredCount += 1;
        isRegistered = true;
      }

      campusState.eventRegistrations[userId] = Array.from(currentSet);
      if (!isRegistered && campusState.eventCheckins[userId]?.[targetEvent.id]) {
        delete campusState.eventCheckins[userId][targetEvent.id];
      }
      saveCampusState(campusState);

      res.json({
        eventId: targetEvent.id,
        isRegistered,
        registeredCount: targetEvent.registeredCount,
        passCode: isRegistered ? buildEventPassCode(targetEvent.id, req.authUser!.identifier) : undefined,
      });
    }
  );

  app.post(
    '/api/campus/events/checkin',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const { eventId, passCode } = req.body ?? {};
      const targetEvent = campusState.events.find((e) => e.id === eventId);
      if (!targetEvent) {
        res.status(404).json({ error: 'Campus event not found.' });
        return;
      }

      const registered = new Set(campusState.eventRegistrations[user.id] ?? []);
      if (user.role === 'student' && !registered.has(targetEvent.id)) {
        res.status(403).json({ error: 'You must register for this event before checking in.' });
        return;
      }

      const expectedCode = buildEventPassCode(targetEvent.id, user.identifier);
      const providedCode = typeof passCode === 'string' ? passCode.trim().toUpperCase() : '';
      if (providedCode !== expectedCode) {
        res.status(400).json({ error: 'Invalid event QR pass code. Please verify your pass and retry.' });
        return;
      }

      const checkedInAt = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      if (!campusState.eventCheckins[user.id]) campusState.eventCheckins[user.id] = {};
      campusState.eventCheckins[user.id][targetEvent.id] = checkedInAt;
      saveCampusState(campusState);

      res.json({
        eventId: targetEvent.id,
        checkedIn: true,
        checkedInAt,
        message: `Verified QR attendance pass for ${targetEvent.title}.`,
      });
    }
  );

  app.post(
    '/api/campus/events',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const { title, description, organizer, date, time, venue, category, capacity } = req.body ?? {};
      if (typeof title !== 'string' || title.trim().length < 5) {
        res.status(400).json({ error: 'Event title must be at least 5 characters.' });
        return;
      }
      const cap = Number(capacity);
      if (!Number.isInteger(cap) || cap < 10 || cap > 2000) {
        res.status(400).json({ error: 'Capacity must be between 10 and 2000.' });
        return;
      }

      const allowedCategories = new Set(['Technical', 'Cultural', 'Workshop', 'Placement', 'Sports']);
      const safeCat = allowedCategories.has(category)
        ? (category as CampusEvent['category'])
        : 'Technical';

      const newEvt: CampusEvent = {
        id: `evt-${Date.now()}`,
        title: title.trim(),
        description:
          typeof description === 'string' && description.trim().length >= 10
            ? description.trim()
            : 'Official ITER, SOA University campus event.',
        organizer: typeof organizer === 'string' && organizer.trim() ? organizer.trim() : 'ITER Administration',
        date: typeof date === 'string' && date.trim() ? date.trim() : 'Dec 18, 2026',
        time: typeof time === 'string' && time.trim() ? time.trim() : '10:00 AM – 01:00 PM',
        venue: typeof venue === 'string' && venue.trim() ? venue.trim() : 'Bansuri Guru Auditorium',
        category: safeCat,
        registeredCount: 0,
        capacity: cap,
        imageKey: safeCat === 'Workshop' ? 'robotics' : safeCat === 'Placement' ? 'hackathon' : 'symposium',
      };

      campusState.events.unshift(newEvt);
      saveCampusState(campusState);
      res.status(201).json({ event: newEvt });
    }
  );

  // -------------------------------------------------------------------------
  // Lost & Found + AI Matching Routes
  // -------------------------------------------------------------------------
  app.get('/api/lost-found', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ items: campusState.lostAndFound });
  });

  app.post('/api/lost-found', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const { type, itemName, description, category, location, incidentDate, contactDetails, imageUrl } =
      req.body ?? {};

    if (type !== 'Lost' && type !== 'Found') {
      res.status(400).json({ error: 'Report type must be Lost or Found.' });
      return;
    }
    if (typeof itemName !== 'string' || itemName.trim().length < 3 || itemName.trim().length > 90) {
      res.status(400).json({ error: 'Item title must be between 3 and 90 characters.' });
      return;
    }
    if (typeof description !== 'string' || description.trim().length < 10 || description.trim().length > 600) {
      res.status(400).json({ error: 'Description must be between 10 and 600 characters.' });
      return;
    }
    if (!VALID_LOST_FOUND_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Please select a valid item category.' });
      return;
    }
    if (typeof location !== 'string' || location.trim().length < 3) {
      res.status(400).json({ error: 'Please specify the campus location.' });
      return;
    }

    let safeImage: string | undefined;
    try {
      safeImage = validateUploadedImageUrl(imageUrl);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid photo upload.' });
      return;
    }

    const refNum = 108 + campusState.lostAndFound.length;
    const created: LostFoundItem = {
      id: `lf-${Date.now()}`,
      type,
      itemName: itemName.trim(),
      description: description.trim(),
      category: category as LostFoundCategory,
      location: location.trim(),
      incidentDate:
        typeof incidentDate === 'string' && incidentDate.trim()
          ? incidentDate.trim()
          : new Date().toISOString().slice(0, 10),
      reportedBy: `${user.fullName} (${user.identifier})`,
      reporterId: user.id,
      contactDetails:
        typeof contactDetails === 'string' && contactDetails.trim().length >= 4
          ? contactDetails.trim().slice(0, 120)
          : user.email,
      reportedAt: 'Just now',
      status: 'Open',
      referenceCode: `LF-2026-${refNum}`,
      imageUrl: safeImage,
    };

    campusState.lostAndFound.unshift(created);
    saveCampusState(campusState);
    res.status(201).json({ item: created });
  });

  app.post('/api/lost-found/:itemId/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const item = campusState.lostAndFound.find((i) => i.id === req.params.itemId);
    if (!item) {
      res.status(404).json({ error: 'Lost & Found report not found.' });
      return;
    }

    const isOwner = item.reporterId === user.id || item.reportedBy.includes(user.identifier);
    if (!isOwner && user.role !== 'admin') {
      res.status(403).json({ error: 'Only the original reporter or campus admin can update this report status.' });
      return;
    }

    const nextStatus = req.body?.status;
    if (nextStatus !== 'Open' && nextStatus !== 'Claimed' && nextStatus !== 'Resolved') {
      res.status(400).json({ error: 'Status must be Open, Claimed, or Resolved.' });
      return;
    }

    item.status = nextStatus;
    saveCampusState(campusState);
    res.json({ item });
  });

  app.post('/api/lost-found/match', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const focusItemId = typeof req.body?.itemId === 'string' ? req.body.itemId : null;
    const openLost = campusState.lostAndFound.filter((i) => i.type === 'Lost' && i.status === 'Open');
    const openFound = campusState.lostAndFound.filter((i) => i.type === 'Found' && i.status === 'Open');

    if (openLost.length === 0 || openFound.length === 0) {
      res.json({ matches: [], note: 'No open Lost and Found pairs available to compare right now.' });
      return;
    }

    const prompt = `Compare these campus Lost item reports and Found item reports based ONLY on their text descriptions, categories, locations, and dates. Identify genuine potential matches.
${focusItemId ? `Prioritize matches involving item ID: ${focusItemId}.` : ''}

LOST REPORTS:
${openLost
  .map(
    (l) =>
      `- ID: ${l.id} | Title: ${l.itemName} | Category: ${l.category} | Location: ${l.location} | Date: ${l.incidentDate} | Description: ${l.description}`
  )
  .join('\n')}

FOUND REPORTS:
${openFound
  .map(
    (f) =>
      `- ID: ${f.id} | Title: ${f.itemName} | Category: ${f.category} | Location: ${f.location} | Date: ${f.incidentDate} | Description: ${f.description}`
  )
  .join('\n')}

Return ONLY genuine matches (never pair unrelated items). Keep each explanation clear and under 28 words.
Return strict JSON in this exact format:
{"matches":[{"lostItemId":"...","foundItemId":"...","confidence":"High","explanation":"..."}]}`;

    try {
      const { text: rawText, model: modelUsed } = await generateWithModelFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You compare text descriptions of campus Lost and Found reports. Return ONLY a JSON object with a "matches" array containing { lostItemId, foundItemId, confidence ("High"|"Medium"|"Low"), explanation }. Only include plausible matches.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    lostItemId: { type: Type.STRING },
                    foundItemId: { type: Type.STRING },
                    confidence: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse(stripJsonFences(rawText || '{}')) as {
        matches?: Array<{
          lostItemId?: string;
          foundItemId?: string;
          confidence?: string;
          explanation?: string;
        }>;
      };

      const validMatches: LostFoundAiMatch[] = [];
      for (const m of parsed.matches ?? []) {
        const lostObj = openLost.find((l) => l.id === m.lostItemId);
        const foundObj = openFound.find((f) => f.id === m.foundItemId);
        if (lostObj && foundObj) {
          const normConf = (m.confidence ?? '').trim().toLowerCase();
          const safeConf: LostFoundAiMatch['confidence'] =
            normConf === 'high' ? 'High' : normConf === 'medium' ? 'Medium' : 'Low';
          validMatches.push({
            lostItemId: lostObj.id,
            foundItemId: foundObj.id,
            lostItemName: lostObj.itemName,
            foundItemName: foundObj.itemName,
            confidence: safeConf,
            explanation: m.explanation?.trim() || 'Description, category, and location strongly align.',
          });
        }
      }

      res.json({
        matches: validMatches,
        model: modelUsed,
        methodNote: 'Matched using Gemini text-description analysis (does not perform photo recognition).',
      });
    } catch (err) {
      console.error('Gemini lost-found match error:', err);
      const formatted = formatGeminiError(
        err,
        'Gemini AI could not compare Lost & Found reports right now.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // -------------------------------------------------------------------------
  // Announcements & Admin Moderation (Preserved + Persisted)
  // -------------------------------------------------------------------------
  app.post(
    '/api/campus/announcements',
    requireAuth,
    requireRole('faculty', 'admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const { title, body, audience, category, priority } = req.body ?? {};
      if (typeof title !== 'string' || title.trim().length < 5 || title.trim().length > 120) {
        res.status(400).json({ error: 'Announcement title must be 5–120 characters.' });
        return;
      }
      if (typeof body !== 'string' || body.trim().length < 10 || body.trim().length > 600) {
        res.status(400).json({ error: 'Announcement details must be 10–600 characters.' });
        return;
      }

      const allowedCategories = new Set(['Academic', 'Examination', 'Campus', 'Placement']);
      const safeCategory = allowedCategories.has(category)
        ? (category as AnnouncementItem['category'])
        : 'Academic';
      const safePriority: AnnouncementItem['priority'] = priority === 'Urgent' ? 'Urgent' : 'Standard';
      const safeAudience =
        typeof audience === 'string' && audience.trim().length > 0 ? audience.trim().slice(0, 60) : 'CSE 5th Sem';

      const created: AnnouncementItem = {
        id: `ann-${Date.now()}`,
        title: title.trim(),
        body: body.trim(),
        authorName: req.authUser!.fullName,
        authorRole: req.authUser!.role === 'admin' ? 'Admin' : 'Faculty',
        audience: safeAudience,
        category: safeCategory,
        postedAt: 'Just now',
        priority: safePriority,
      };

      campusState.announcements.unshift(created);
      saveCampusState(campusState);
      res.status(201).json({ announcement: created });
    }
  );

  app.post(
    '/api/campus/moderation/resolve',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const { targetType, itemId, action } = req.body ?? {};

      if (targetType === 'marketplace') {
        const listing = campusState.marketplace.find((m) => m.id === itemId);
        if (!listing) {
          res.status(404).json({ error: 'Marketplace listing not found.' });
          return;
        }
        listing.status = action === 'flag' ? 'Flagged' : 'Active';
        saveCampusState(campusState);
        res.json({ listing });
        return;
      }

      if (targetType === 'lost-found') {
        const report = campusState.lostAndFound.find((i) => i.id === itemId);
        if (!report) {
          res.status(404).json({ error: 'Lost & Found report not found.' });
          return;
        }
        report.status = action === 'reopen' ? 'Open' : 'Resolved';
        saveCampusState(campusState);
        res.json({ report });
        return;
      }

      res.status(400).json({ error: 'Unsupported moderation target type.' });
    }
  );

  // -------------------------------------------------------------------------
  // Gemini AI Academic Suite (Server-Side Only — gemini-4-hydrogen)
  // -------------------------------------------------------------------------
  function buildLiveStudentAcademicContext(user: AuthUser): string {
    const totalAttended = campusState.studentAttendance.reduce((s, r) => s + r.attended, 0);
    const totalConducted = campusState.studentAttendance.reduce((s, r) => s + r.total, 0);
    const overallPct = getExactAttendancePercent(totalAttended, totalConducted).toFixed(2);

    const subjectLines = campusState.studentAttendance
      .map((s) => {
        const exactPct = getExactAttendancePercent(s.attended, s.total).toFixed(2);
        const needed = getClassesNeededForTarget(s.attended, s.total);
        const canMiss = getMaxMissableClasses(s.attended, s.total);
        const ruleNote =
          needed > 0
            ? `BELOW 75% — must attend next ${needed} consecutive classes to reach 75%`
            : `Safe — can miss up to ${canMiss} classes while staying >= 75%`;
        return `  * ${s.courseCode} (${s.courseName}): ${s.attended}/${s.total} attended (${exactPct}%), missed ${s.total - s.attended}, ${ruleNote}`;
      })
      .join('\n');

    const syllabusLines = campusState.syllabus
      .map((sub) => {
        const done = sub.units.filter((u) => u.completed).length;
        const pct = Math.round((done / Math.max(1, sub.units.length)) * 100);
        const remaining = sub.units
          .filter((u) => !u.completed)
          .map((u) => u.title)
          .join('; ');
        return `  * ${sub.courseCode} (${sub.courseName}): ${done}/${sub.units.length} units (${pct}%). Remaining: ${remaining || 'All units completed'}`;
      })
      .join('\n');

    const pendingAssignments = campusState.assignments
      .filter((a) => a.status === 'Pending')
      .map((a) => `  * [Pending] ${a.courseCode}: ${a.title} — ${a.dueLabel} (Due ${a.dueDate}, ${a.weightage})`)
      .join('\n');

    const submittedAssignments = campusState.assignments
      .filter((a) => a.status !== 'Pending')
      .map((a) => `  * [${a.status}] ${a.courseCode}: ${a.title}`)
      .join('\n');

    const examLines = campusState.exams
      .map((ex) => `  * ${ex.date} (${ex.time}): ${ex.courseCode} ${ex.examType} at ${ex.venue} — Scope: ${ex.syllabusScope}`)
      .join('\n');

    const customSlots = campusState.customTimetableSlots[user.id] ?? [];
    const timetableLines = [...DEFAULT_TIMETABLE, ...customSlots]
      .map(
        (t) => `  * [${t.day}] ${t.startTime}-${t.endTime}: ${t.courseCode} ${t.courseName} (${t.type}, ${t.room}, ${t.status})`
      )
      .join('\n');

    const noticeLines = campusState.announcements
      .slice(0, 6)
      .map((n) => `  * [${n.priority} · ${n.category}] ${n.title}: ${n.body.slice(0, 220)}`)
      .join('\n');

    const registeredIds = new Set(campusState.eventRegistrations[user.id] ?? []);
    const eventLines = campusState.events
      .map(
        (e) =>
          `  * ${e.title} (${e.date}, ${e.time}, ${e.venue}, ${e.category}) — ${registeredIds.has(e.id) ? 'REGISTERED' : 'Open'}`
      )
      .join('\n');

    const studyPlanLines = (campusState.studyPlan[user.id] ?? [])
      .map(
        (sp) =>
          `  * [${sp.completed ? 'Done' : sp.priority}] ${sp.courseCode}: ${sp.title} (Target: ${sp.targetDate}, ${sp.durationMinutes} min)`
      )
      .join('\n');

    const prefs = getUserPreferences(user.id);

    return `LIVE STUDENT PORTAL RECORDS (${INSTITUTION.shortName}, ${INSTITUTION.academicTerm}):
- Student: ${user.fullName} (Reg: ${user.identifier}, ${user.department}, Semester ${user.semester ?? 5}, Section ${user.section ?? 'B'})
- Overall Attendance: ${totalAttended}/${totalConducted} classes (${overallPct}%)
- Estimated CGPA: 8.64 / 10.0 | Daily Study Goal: ${prefs.studyGoalHoursPerDay} hrs/day
- Subject-wise Attendance (exact calculation, 75% minimum institutional requirement):
${subjectLines}
- Subject-wise Syllabus Completion:
${syllabusLines}
- Pending Assignments:
${pendingAssignments || '  * None'}
- Submitted Assignments:
${submittedAssignments || '  * None'}
- Upcoming Examinations:
${examLines}
- Today's Classes & Custom Timetable Slots:
${timetableLines}
- Personal Study Planner Tasks:
${studyPlanLines || '  * No tasks scheduled yet'}
- Active University Notices & Circulars:
${noticeLines}
- Campus Events:
${eventLines}

GROUNDING & HONESTY POLICY:
- Always distinguish verified live portal data above from your AI-generated recommendations.
- Never fabricate attendance records, grades, circulars, room numbers, or official dates that are not present in the context above. If asked for institutional data not present here, say it is not currently in the portal records.`;
  }

  app.post('/api/ai/briefing', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable live AI daily briefings.',
      });
      return;
    }

    const user = req.authUser!;
    let contextPrompt = '';

    if (user.role === 'student') {
      contextPrompt = `${buildLiveStudentAcademicContext(user)}\n\nGenerate a crisp 1-sentence daily briefing summary and 3 concise actionable academic insights for today.`;
    } else if (user.role === 'faculty') {
      const pendingAttendance = campusState.facultyClasses.filter((c) => !c.attendanceMarkedToday);
      contextPrompt = `Faculty: ${user.fullName} (${user.designation}, ${user.department}) at ${INSTITUTION.shortName}.
Classes needing attendance today: ${pendingAttendance.map((c) => `${c.courseCode} ${c.section}`).join(', ') || 'All marked'}.
Student performance snapshot: ${FACULTY_PERFORMANCE.map((p) => `${p.section} avg ${p.avgMidSem}%, ${p.atRiskCount} at-risk`).join('; ')}.
Generate a concise 1-sentence teaching day summary and 3 actionable academic insights.`;
    } else {
      contextPrompt = `Admin: ${user.fullName} (${user.designation}) at ${INSTITUTION.shortName}.
Pending marketplace reviews: ${campusState.marketplace.filter((m) => m.status === 'Pending Review').length}.
Open Lost & Found cases: ${campusState.lostAndFound.filter((l) => l.status === 'Open').length}.
Departments tracked: ${DEPARTMENTS_DATA.map((d) => `${d.code} (${d.avgAttendance}% avg attendance)`).join(', ')}.
Generate a concise 1-sentence campus operations summary and 3 actionable administrative insights.`;
    }

    const jsonPrompt = `${contextPrompt}\n\nReturn ONLY a strict JSON object with this exact shape:\n{"summary":"1 concise sentence under 28 words","insights":[{"title":"Short title","detail":"Actionable 1-sentence detail under 22 words","priority":"High"},{"title":"...","detail":"...","priority":"Medium"},{"title":"...","detail":"...","priority":"Info"}]}`;

    try {
      const { text: rawText, model: modelUsed } = await generateWithModelFallback(ai, {
        contents: jsonPrompt,
        config: {
          systemInstruction:
            'Return ONLY a JSON object with a "summary" string (under 28 words) and an "insights" array of exactly 3 objects, each with "title", "detail" (under 22 words), and "priority" ("High", "Medium", or "Info"). Ground strictly in provided live data.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              insights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                    priority: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse(stripJsonFences(rawText || '{}')) as {
        summary?: string;
        insights?: Array<{ title?: string; detail?: string; priority?: string }>;
      };

      const payload: BriefingResponse = {
        summary: parsed.summary || 'Focus on upcoming sessions and high-priority academic deadlines today.',
        insights: (parsed.insights ?? []).slice(0, 3).map((item) => {
          const normPri = (item.priority ?? '').trim().toLowerCase();
          return {
            title: item.title || 'Academic Update',
            detail: item.detail || 'Review your schedule for upcoming sessions.',
            priority: normPri === 'high' ? 'High' : normPri === 'medium' ? 'Medium' : 'Info',
          };
        }),
        generatedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        model: modelUsed,
      };

      res.json(payload);
    } catch (err) {
      console.error('Gemini briefing error:', err);
      const formatted = formatGeminiError(
        err,
        'Gemini AI could not generate your briefing right now.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/ai/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to use the AI Assistant.',
      });
      return;
    }

    const { message, history, mode, subject } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim() || message.trim().length > 3000) {
      res.status(400).json({ error: 'Please enter a message between 1 and 3000 characters.' });
      return;
    }

    const user = req.authUser!;
    const safeMode = mode === 'assignment' || mode === 'personal' ? mode : 'qa';
    const safeSubject = typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 80) : '';

    const safeHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .filter(
            (h): h is { sender: 'user' | 'assistant'; text: string } =>
              h && (h.sender === 'user' || h.sender === 'assistant') && typeof h.text === 'string'
          )
          .map((h) => `${h.sender === 'user' ? 'Student' : 'Campus Buddy AI'}: ${h.text.slice(0, 1200)}`)
          .join('\n')
      : '';

    const modeDirectives =
      safeMode === 'assignment'
        ? `MODE: ASSIGNMENT SOLVER${safeSubject ? ` (${safeSubject})` : ''}.
Provide a structured, step-by-step solution:
1. Core Concept & Formula/Algorithm
2. Step-by-Step Walkthrough (show work clearly, include clean code or mathematical steps where relevant)
3. Final Answer & Complexity / Verification
4. Brief Study Tip for exams.`
        : safeMode === 'personal'
          ? `MODE: PERSONAL ACADEMIC ADVISOR.
Use the exact live attendance numbers, classes required for 75%, pending assignments, and exam dates below. Never approximate or contradict the exact figures.`
          : `MODE: ACADEMIC TUTOR${safeSubject ? ` (${safeSubject})` : ''}.
Give clear, accurate engineering explanations with concise examples, code snippets when helpful, and structured bullet points. If the student asks about their personal attendance, assignments, or timetable, use the live record below.`;

    const systemInstruction = `You are Campus Buddy Academic AI for ${INSTITUTION.name} (${INSTITUTION.city}).
${modeDirectives}

${buildLiveStudentAcademicContext(user)}

Formatting guidelines: Use clear section headings, numbered steps, concise bullet points, and fenced code blocks for code when useful. Keep tone scholarly, encouraging, and direct.`;

    const prompt = safeHistory ? `${safeHistory}\nStudent: ${message.trim()}` : message.trim();

    try {
      const { text: rawText, model: modelUsed } = await generateWithModelFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      const replyText = rawText.trim();
      if (!replyText) {
        res.status(502).json({
          error: 'Gemini AI returned an empty response. Please try phrasing your question again.',
        });
        return;
      }

      res.json({
        reply: replyText,
        model: modelUsed,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      console.error('Gemini chat error:', err);
      const formatted = formatGeminiError(
        err,
        'Gemini AI encountered an error while answering your question.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/ai/pdf-study', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { fileName, base64Data, focusPrompt } = req.body ?? {};
    if (typeof fileName !== 'string' || !fileName.trim()) {
      res.status(400).json({ error: 'Please upload a valid PDF file.' });
      return;
    }
    if (typeof base64Data !== 'string' || base64Data.length < 32) {
      res.status(400).json({ error: 'PDF content is missing or unreadable.' });
      return;
    }
    if (base64Data.length > 8_500_000) {
      res.status(400).json({ error: 'PDF file is too large. Please upload a PDF under 6MB.' });
      return;
    }

    const cleanBase64 = base64Data.replace(/^data:application\/pdf;base64,/i, '').trim();
    const userFocus =
      typeof focusPrompt === 'string' && focusPrompt.trim()
        ? `Student focus request: ${focusPrompt.trim().slice(0, 300)}`
        : 'Generate a concise academic summary, extract the most important exam topics, and produce clean revision notes.';

    try {
      const { text: rawText, model: modelUsed } = await generateWithModelFallback(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: cleanBase64,
              },
            },
            {
              text: `Analyze this uploaded university study PDF ("${fileName.trim()}"). ${userFocus}
Return ONLY a concise JSON object matching this exact structure (no markdown fences):
{"summary":"3 concise sentences summarizing the document","keyTopics":["Topic 1","Topic 2","Topic 3","Topic 4"],"revisionNotes":[{"heading":"Section Heading","points":["Concise point 1","Concise point 2","Concise point 3"]}],"examTips":["Tip 1","Tip 2","Tip 3"]}`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are an engineering university study assistant. Summarize ONLY what is actually present in the provided PDF document. Return clean structured JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              keyTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
              revisionNotes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    points: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
              examTips: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const parsed = JSON.parse(stripJsonFences(rawText || '{}')) as Partial<PdfStudyResponse>;
      const payload: PdfStudyResponse = {
        fileName: fileName.trim(),
        summary: parsed.summary?.trim() || 'Summary generated from uploaded study material.',
        keyTopics: Array.isArray(parsed.keyTopics) ? parsed.keyTopics.filter(Boolean).slice(0, 10) : [],
        revisionNotes: Array.isArray(parsed.revisionNotes)
          ? parsed.revisionNotes
              .filter((n) => n && typeof n.heading === 'string')
              .map((n) => ({
                heading: n.heading,
                points: Array.isArray(n.points) ? n.points.filter(Boolean) : [],
              }))
          : [],
        examTips: Array.isArray(parsed.examTips) ? parsed.examTips.filter(Boolean).slice(0, 5) : [],
        model: modelUsed,
      };

      res.json(payload);
    } catch (err) {
      console.error('Gemini PDF study error:', err);
      const formatted = formatGeminiError(
        err,
        'Gemini AI could not process that PDF. Ensure it is readable and under 6MB.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/ai/quiz-generate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { topicOrContent, pdfBase64, questionCount } = req.body ?? {};
    const hasText = typeof topicOrContent === 'string' && topicOrContent.trim().length >= 4;
    const hasPdf = typeof pdfBase64 === 'string' && pdfBase64.length >= 32;

    if (!hasText && !hasPdf) {
      res.status(400).json({ error: 'Provide a topic, study notes, or an uploaded PDF to generate a quiz.' });
      return;
    }

    const count = Math.max(3, Math.min(8, Number(questionCount) || 5));

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (hasPdf) {
      if (pdfBase64.length > 8_500_000) {
        res.status(400).json({ error: 'PDF file exceeds 6MB limit.' });
        return;
      }
      parts.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: pdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim(),
        },
      });
    }

    parts.push({
      text: `Generate a university-level multiple-choice quiz with exactly ${count} questions based on the ${
        hasPdf ? 'attached PDF document' : 'following study topic / notes'
      }.
${hasText ? `Material / Topic:\n${topicOrContent.trim().slice(0, 4000)}` : ''}

Return ONLY a strict JSON object in this exact shape (no markdown fences, do not prefix options with A/B/C/D):
{"title":"Quiz Title","questions":[{"question":"Question text?","options":["Option 1","Option 2","Option 3","Option 4"],"correctIndex":0,"explanation":"1-2 sentence explanation of why this option is correct."}]}
Ensure there are exactly ${count} objects in "questions", each with exactly 4 options and an integer "correctIndex" from 0 to 3.`,
    });

    try {
      const { text: rawText, model: modelUsed } = await generateWithModelFallback(ai, {
        contents: { parts },
        config: {
          systemInstruction:
            'You are a university exam question author. Return strict JSON with "title" and "questions" array. Ensure every question has exactly 4 options and a valid correctIndex between 0 and 3.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse(stripJsonFences(rawText || '{}')) as {
        title?: string;
        questions?: Array<{
          question?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
        }>;
      };

      const sanitizedQuestions = (parsed.questions ?? [])
        .filter((q) => q && typeof q.question === 'string' && Array.isArray(q.options) && q.options.length >= 4)
        .slice(0, count)
        .map((q, idx) => ({
          id: `q-${Date.now()}-${idx}`,
          question: q.question!.trim(),
          options: q.options!.slice(0, 4).map((o) => String(o).trim()),
          correctIndex:
            typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3
              ? q.correctIndex
              : 0,
          explanation: q.explanation?.trim() || 'Review this concept in your course notes.',
        }));

      if (sanitizedQuestions.length === 0) {
        res.status(502).json({ error: 'Gemini AI could not generate valid quiz questions. Please retry.' });
        return;
      }

      const payload: QuizGenerateResponse = {
        title: parsed.title?.trim() || 'Campus Buddy Practice Quiz',
        questions: sanitizedQuestions,
        model: modelUsed,
      };

      res.json(payload);
    } catch (err) {
      console.error('Gemini quiz generation error:', err);
      const formatted = formatGeminiError(
        err,
        'Gemini AI could not generate a quiz right now.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/ai/summarize-notice', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { announcementId, title, body } = req.body ?? {};
    const existingNotice =
      typeof announcementId === 'string'
        ? campusState.announcements.find((a) => a.id === announcementId)
        : undefined;

    const noticeTitle = existingNotice?.title ?? (typeof title === 'string' ? title.trim() : '');
    const noticeBody = existingNotice?.body ?? (typeof body === 'string' ? body.trim() : '');
    const audienceHint = existingNotice?.audience ?? 'ITER Students';

    if (!noticeTitle || noticeBody.length < 15) {
      res.status(400).json({ error: 'Please select a valid university notice to summarize.' });
      return;
    }

    const prompt = `Summarize this official ${INSTITUTION.shortName} university notice strictly using ONLY the facts stated in the notice text. Do not invent any dates, policies, or requirements.

NOTICE TITLE: ${noticeTitle}
AUDIENCE: ${audienceHint}
NOTICE TEXT:
${noticeBody}

Return ONLY a strict JSON object with this exact shape:
{"summary":"2 concise sentences summarizing the notice","keyDates":["Date / Deadline 1","Date / Deadline 2"],"actionItems":["Clear action student must take 1","Clear action 2"],"affectedAudience":"Short description of who this applies to"}`;

    try {
      const { text: rawText, model: modelUsed } = await generateWithModelFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You summarize university administrative notices accurately. Never invent facts not present in the notice. Return strict JSON with keys: summary, keyDates, actionItems, affectedAudience.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              keyDates: { type: Type.ARRAY, items: { type: Type.STRING } },
              actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
              affectedAudience: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse(stripJsonFences(rawText || '{}')) as Partial<NoticeSummaryResponse>;
      const payload: NoticeSummaryResponse = {
        announcementId: existingNotice?.id ?? 'custom',
        summary: parsed.summary?.trim() || noticeBody.slice(0, 180),
        keyDates: Array.isArray(parsed.keyDates) ? parsed.keyDates.filter(Boolean).slice(0, 5) : [],
        actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.filter(Boolean).slice(0, 5) : [],
        affectedAudience: parsed.affectedAudience?.trim() || audienceHint,
        model: modelUsed,
      };
      res.json(payload);
    } catch (err) {
      console.error('Gemini notice summary error:', err);
      const formatted = formatGeminiError(
        err,
        'Gemini AI could not summarize this university notice right now.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post(
    '/api/ai/study-plan',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const user = req.authUser!;
      const focusNotes =
        typeof req.body?.focusNotes === 'string' ? req.body.focusNotes.trim().slice(0, 300) : '';
      const autoSave = Boolean(req.body?.autoSave);

      const prompt = `${buildLiveStudentAcademicContext(user)}

${focusNotes ? `Student custom study focus: ${focusNotes}` : 'Generate a balanced 5-task personalized study plan prioritizing urgent assignment deadlines, upcoming Quiz-2 / Practical exams, and incomplete syllabus units.'}

Return ONLY a strict JSON object with this exact shape:
{"strategySummary":"2 concise sentences explaining how this plan balances attendance recovery, deadlines, and exam preparation","recommendedTasks":[{"title":"Concrete study task","courseCode":"CSE 3101","targetDate":"2026-11-29","durationMinutes":75,"priority":"High"}]}
Generate between 4 and 5 concrete tasks using valid course codes from the student's courses above and realistic dates between 2026-11-28 and 2026-12-15.`;

      try {
        const { text: rawText, model: modelUsed } = await generateWithModelFallback(ai, {
          contents: prompt,
          config: {
            systemInstruction:
              'You are an academic study planner for ITER, SOA University. Build actionable study tasks strictly aligned with the student’s actual pending assignments, incomplete syllabus units, and upcoming exams. Return strict JSON.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                strategySummary: { type: Type.STRING },
                recommendedTasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      courseCode: { type: Type.STRING },
                      targetDate: { type: Type.STRING },
                      durationMinutes: { type: Type.INTEGER },
                      priority: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });

        const parsed = JSON.parse(stripJsonFences(rawText || '{}')) as {
          strategySummary?: string;
          recommendedTasks?: Array<{
            title?: string;
            courseCode?: string;
            targetDate?: string;
            durationMinutes?: number;
            priority?: string;
          }>;
        };

        const sanitizedTasks = (parsed.recommendedTasks ?? [])
          .filter((t) => t && typeof t.title === 'string' && t.title.trim().length >= 4)
          .slice(0, 5)
          .map((t) => {
            const p = (t.priority ?? '').trim().toLowerCase();
            return {
              title: t.title!.trim().slice(0, 150),
              courseCode: (t.courseCode ?? 'CSE 3101').trim().toUpperCase().slice(0, 16),
              targetDate:
                typeof t.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.targetDate.trim())
                  ? t.targetDate.trim()
                  : '2026-11-30',
              durationMinutes: Math.max(30, Math.min(180, Number(t.durationMinutes) || 60)),
              priority: (p === 'high' ? 'High' : p === 'low' ? 'Low' : 'Medium') as 'High' | 'Medium' | 'Low',
            };
          });

        if (autoSave && sanitizedTasks.length > 0) {
          if (!campusState.studyPlan[user.id]) campusState.studyPlan[user.id] = [];
          for (const st of sanitizedTasks) {
            campusState.studyPlan[user.id].unshift({
              id: `sp-ai-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
              ...st,
              completed: false,
              source: 'AI',
            });
          }
          saveCampusState(campusState);
        }

        const payload: AiStudyPlanResponse = {
          strategySummary:
            parsed.strategySummary?.trim() ||
            'Prioritizes upcoming assignment deadlines, CSE 3101 Quiz-2 readiness, and incomplete DBMS/OS syllabus units.',
          recommendedTasks: sanitizedTasks,
          model: modelUsed,
        };
        res.json({
          ...payload,
          studyPlan: autoSave ? campusState.studyPlan[user.id] : undefined,
        });
      } catch (err) {
        console.error('Gemini study plan error:', err);
        const formatted = formatGeminiError(
          err,
          'Gemini AI could not generate your personalized study plan right now.'
        );
        res.status(formatted.status).json({ error: formatted.error });
      }
    }
  );

  // -------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Dist Serving (Prod)
  // -------------------------------------------------------------------------
  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Campus Buddy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Campus Buddy server:', err);
  process.exit(1);
});
