import type {
  AiStudyPlanResponse,
  AnnouncementItem,
  AssignmentItem,
  AuthUser,
  BriefingResponse,
  CampusEvent,
  CampusGroup,
  GroupChatMessage,
  GroupFileAttachment,
  LostFoundAiMatch,
  LostFoundCategory,
  LostFoundItem,
  MarketplaceCategory,
  MarketplaceItem,
  NoticeSummaryResponse,
  PdfStudyResponse,
  QuizGenerateResponse,
  RoleDashboardPayload,
  StudyPlanItem,
  SubjectSyllabus,
  TimetableSlot,
  UserPreferences,
  UserRole,
} from '../types/campus';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Held strictly in JS memory (never localStorage/sessionStorage)
let inMemorySessionToken: string | null = null;

export function setInMemorySessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-Requested-With', 'CampusBuddy');

  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (inMemorySessionToken) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${response.status}`;
    throw new ApiError(errMsg, response.status);
  }

  if (data === null || typeof data !== 'object') {
    throw new ApiError('Unexpected response from server. Please retry in a moment.', response.status || 502);
  }

  return data as T;
}

export interface SessionResponse {
  authenticated: boolean;
  user: AuthUser | null;
  sessionToken?: string;
  authMode: 'demo';
  firebaseConnected: boolean;
}

export interface AuthSuccessResponse {
  message: string;
  user: AuthUser;
  sessionToken: string;
  authMode: 'demo';
  firebaseConnected: boolean;
}

export interface StudentRegistrationInput {
  fullName: string;
  registrationNumber: string;
  email: string;
  department: string;
  semester: number;
  section: string;
  password: string;
  confirmPassword: string;
}

export const apiClient = {
  // Auth
  getSession(): Promise<SessionResponse> {
    return requestJson<SessionResponse>('/api/auth/session');
  },

  login(payload: { role: UserRole; identifier: string; password: string }): Promise<AuthSuccessResponse> {
    return requestJson<AuthSuccessResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  registerStudent(payload: StudentRegistrationInput): Promise<AuthSuccessResponse> {
    return requestJson<AuthSuccessResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ message: string }> {
    return requestJson<{ message: string }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  // Overview & Attendance
  getDashboardOverview(): Promise<RoleDashboardPayload> {
    return requestJson<RoleDashboardPayload>('/api/campus/overview');
  },

  markClassAttendance(
    classId: string,
    presentCount: number,
    studentRecords?: Array<{ identifier: string; present: boolean }>
  ): Promise<{
    message: string;
    updatedClass: { id: string; averageAttendance: number; attendanceMarkedToday: boolean };
  }> {
    return requestJson('/api/campus/attendance/mark', {
      method: 'POST',
      body: JSON.stringify({ classId, presentCount, studentRecords }),
    });
  },

  // Preferences & Notifications
  getPreferences(): Promise<{ preferences: UserPreferences }> {
    return requestJson('/api/user/preferences');
  },

  updatePreferences(payload: Partial<UserPreferences>): Promise<{ preferences: UserPreferences }> {
    return requestJson('/api/user/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  markNotificationsRead(ids: string[]): Promise<{ readIds: string[] }> {
    return requestJson('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  // Academics: Assignments, Syllabus, Study Plan & Timetable
  createAssignment(payload: {
    courseCode: string;
    courseName?: string;
    title: string;
    dueDate: string;
    weightage?: string;
    section?: string;
    description?: string;
  }): Promise<{ assignment: AssignmentItem }> {
    return requestJson('/api/academics/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  toggleAssignmentStatus(
    assignmentId: string,
    status: 'Pending' | 'Submitted'
  ): Promise<{ assignment: AssignmentItem }> {
    return requestJson(`/api/academics/assignments/${encodeURIComponent(assignmentId)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  },

  toggleSyllabusUnit(courseCode: string, unitId: string): Promise<{ syllabus: SubjectSyllabus[] }> {
    return requestJson('/api/academics/syllabus/toggle', {
      method: 'POST',
      body: JSON.stringify({ courseCode, unitId }),
    });
  },

  addStudyPlanItem(payload: {
    title: string;
    courseCode: string;
    targetDate: string;
    durationMinutes: number;
    priority: StudyPlanItem['priority'];
    source?: 'Manual' | 'AI';
  }): Promise<{ task: StudyPlanItem; studyPlan: StudyPlanItem[] }> {
    return requestJson('/api/academics/study-plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  toggleStudyPlanItem(
    taskId: string,
    completed?: boolean
  ): Promise<{ task: StudyPlanItem; studyPlan: StudyPlanItem[] }> {
    return requestJson(`/api/academics/study-plan/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    });
  },

  deleteStudyPlanItem(taskId: string): Promise<{ deletedId: string; studyPlan: StudyPlanItem[] }> {
    return requestJson(`/api/academics/study-plan/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    });
  },

  addCustomTimetableSlot(payload: {
    day: string;
    startTime: string;
    endTime: string;
    courseCode?: string;
    courseName: string;
    room?: string;
    type?: TimetableSlot['type'];
  }): Promise<{ slot: TimetableSlot; weeklyTimetable: TimetableSlot[] }> {
    return requestJson('/api/academics/timetable/custom', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteCustomTimetableSlot(
    slotId: string
  ): Promise<{ deletedId: string; weeklyTimetable: TimetableSlot[] }> {
    return requestJson(`/api/academics/timetable/custom/${encodeURIComponent(slotId)}`, {
      method: 'DELETE',
    });
  },

  // Groups & Messaging
  getGroups(): Promise<{ groups: CampusGroup[] }> {
    return requestJson('/api/groups');
  },

  createGroup(payload: {
    name: string;
    description: string;
    category?: CampusGroup['category'];
    isOfficial?: boolean;
  }): Promise<{ group: CampusGroup }> {
    return requestJson('/api/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  toggleGroupMembership(groupId: string, action: 'join' | 'leave'): Promise<{ groups: CampusGroup[] }> {
    return requestJson(`/api/groups/${encodeURIComponent(groupId)}/join`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  sendGroupMessage(
    groupId: string,
    text: string,
    attachment?: GroupFileAttachment
  ): Promise<{ message: GroupChatMessage; groups: CampusGroup[] }> {
    return requestJson(`/api/groups/${encodeURIComponent(groupId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text, attachment }),
    });
  },

  markGroupRead(groupId: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/groups/${encodeURIComponent(groupId)}/read`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  startSellerChat(payload: {
    itemId: string;
    sellerId: string;
    sellerName: string;
    itemTitle: string;
  }): Promise<{ groupId: string; groups: CampusGroup[] }> {
    return requestJson('/api/groups/direct-contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Marketplace
  getMarketplace(): Promise<{ items: MarketplaceItem[]; wishlistIds: string[] }> {
    return requestJson('/api/marketplace');
  },

  createMarketplaceItem(payload: {
    title: string;
    description: string;
    category: MarketplaceCategory;
    priceInr: number;
    condition: MarketplaceItem['condition'];
    imageUrl?: string;
    sellerContact: string;
  }): Promise<{ item: MarketplaceItem }> {
    return requestJson('/api/marketplace', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  toggleWishlist(itemId: string): Promise<{ wishlistIds: string[] }> {
    return requestJson(`/api/marketplace/${encodeURIComponent(itemId)}/wishlist`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  deleteMarketplaceItem(itemId: string): Promise<{ deletedId: string }> {
    return requestJson(`/api/marketplace/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    });
  },

  // Events
  toggleEventRegistration(
    eventId: string
  ): Promise<{ eventId: string; isRegistered: boolean; registeredCount: number; passCode?: string }> {
    return requestJson('/api/campus/events/toggle', {
      method: 'POST',
      body: JSON.stringify({ eventId }),
    });
  },

  checkInCampusEvent(
    eventId: string,
    passCode: string
  ): Promise<{ eventId: string; checkedIn: boolean; checkedInAt: string; message: string }> {
    return requestJson('/api/campus/events/checkin', {
      method: 'POST',
      body: JSON.stringify({ eventId, passCode }),
    });
  },

  createCampusEvent(payload: {
    title: string;
    description: string;
    organizer: string;
    date: string;
    time: string;
    venue: string;
    category: CampusEvent['category'];
    capacity: number;
  }): Promise<{ event: CampusEvent }> {
    return requestJson('/api/campus/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Lost & Found
  getLostFound(): Promise<{ items: LostFoundItem[] }> {
    return requestJson('/api/lost-found');
  },

  createLostFoundReport(payload: {
    type: 'Lost' | 'Found';
    itemName: string;
    description: string;
    category: LostFoundCategory;
    location: string;
    incidentDate: string;
    contactDetails: string;
    imageUrl?: string;
  }): Promise<{ item: LostFoundItem }> {
    return requestJson('/api/lost-found', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateLostFoundStatus(
    itemId: string,
    status: LostFoundItem['status']
  ): Promise<{ item: LostFoundItem }> {
    return requestJson(`/api/lost-found/${encodeURIComponent(itemId)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  },

  findLostFoundMatches(itemId?: string): Promise<{
    matches: LostFoundAiMatch[];
    model?: string;
    methodNote?: string;
    note?: string;
  }> {
    return requestJson('/api/lost-found/match', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    });
  },

  // Announcements & Admin Moderation
  publishAnnouncement(payload: {
    title: string;
    body: string;
    audience: string;
    category: AnnouncementItem['category'];
    priority: AnnouncementItem['priority'];
  }): Promise<{ announcement: AnnouncementItem }> {
    return requestJson('/api/campus/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resolveModeration(payload: {
    targetType: 'marketplace' | 'lost-found';
    itemId: string;
    action: 'approve' | 'flag' | 'resolve' | 'reopen';
  }): Promise<unknown> {
    return requestJson('/api/campus/moderation/resolve', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Academic AI
  fetchDailyBriefing(): Promise<BriefingResponse> {
    return requestJson<BriefingResponse>('/api/ai/briefing', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  sendAiChatMessage(
    message: string,
    history: Array<{ sender: 'user' | 'assistant'; text: string }>,
    options?: { mode?: 'qa' | 'assignment' | 'personal'; subject?: string }
  ): Promise<{ reply: string; model: string; timestamp: string }> {
    return requestJson('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        message,
        history,
        mode: options?.mode ?? 'qa',
        subject: options?.subject,
      }),
    });
  },

  analyzePdfStudyMaterial(payload: {
    fileName: string;
    base64Data: string;
    focusPrompt?: string;
  }): Promise<PdfStudyResponse> {
    return requestJson('/api/ai/pdf-study', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  generatePracticeQuiz(payload: {
    topicOrContent?: string;
    pdfBase64?: string;
    questionCount?: number;
  }): Promise<QuizGenerateResponse> {
    return requestJson('/api/ai/quiz-generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  summarizeNotice(payload: {
    announcementId?: string;
    title?: string;
    body?: string;
  }): Promise<NoticeSummaryResponse> {
    return requestJson<NoticeSummaryResponse>('/api/ai/summarize-notice', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  generateAiStudyPlan(payload: {
    focusNotes?: string;
    autoSave?: boolean;
  }): Promise<AiStudyPlanResponse & { studyPlan?: StudyPlanItem[] }> {
    return requestJson('/api/ai/study-plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
