import type {
  AnnouncementItem,
  AuthUser,
  BriefingResponse,
  RoleDashboardPayload,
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

  getDashboardOverview(): Promise<RoleDashboardPayload> {
    return requestJson<RoleDashboardPayload>('/api/campus/overview');
  },

  toggleEventRegistration(
    eventId: string
  ): Promise<{ eventId: string; isRegistered: boolean; registeredCount: number }> {
    return requestJson('/api/campus/events/toggle', {
      method: 'POST',
      body: JSON.stringify({ eventId }),
    });
  },

  markClassAttendance(
    classId: string,
    presentCount: number
  ): Promise<{ message: string; updatedClass: { id: string; averageAttendance: number; attendanceMarkedToday: boolean } }> {
    return requestJson('/api/campus/attendance/mark', {
      method: 'POST',
      body: JSON.stringify({ classId, presentCount }),
    });
  },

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

  fetchDailyBriefing(): Promise<BriefingResponse> {
    return requestJson<BriefingResponse>('/api/ai/briefing', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  sendAiChatMessage(
    message: string,
    history: Array<{ sender: 'user' | 'assistant'; text: string }>
  ): Promise<{ reply: string; model: string; timestamp: string }> {
    return requestJson('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    });
  },
};
