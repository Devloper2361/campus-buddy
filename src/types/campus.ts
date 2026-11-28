export type UserRole = 'student' | 'faculty' | 'admin';

export interface InstitutionConfig {
  id: string;
  name: string;
  shortName: string;
  university: string;
  city: string;
  academicTerm: string;
  domain: string;
}

export interface AuthUser {
  id: string;
  identifier: string; // Registration Number, Faculty ID, or Admin ID
  role: UserRole;
  fullName: string;
  email: string;
  department: string;
  semester?: number;
  section?: string;
  designation?: string;
  avatarKey: 'student' | 'faculty' | 'admin' | 'default';
  joinedAt: string;
}

export interface TimetableSlot {
  id: string;
  day: string;
  startTime: string;
  endTime: string;
  courseCode: string;
  courseName: string;
  facultyName: string;
  room: string;
  type: 'Lecture' | 'Lab' | 'Tutorial';
  section?: string;
  status: 'Completed' | 'In Progress' | 'Upcoming';
}

export interface SubjectAttendance {
  courseCode: string;
  courseName: string;
  attended: number;
  total: number;
  percentage: number;
  facultyName: string;
  status: 'Safe' | 'Borderline' | 'Shortage';
}

export interface AssignmentItem {
  id: string;
  courseCode: string;
  courseName: string;
  title: string;
  dueDate: string;
  dueLabel: string;
  status: 'Pending' | 'Submitted' | 'Graded';
  weightage: string;
  section?: string;
  submissionsCount?: number;
  totalStudents?: number;
}

export interface CampusEvent {
  id: string;
  title: string;
  organizer: string;
  date: string;
  time: string;
  venue: string;
  category: 'Technical' | 'Cultural' | 'Workshop' | 'Placement' | 'Sports';
  registeredCount: number;
  capacity: number;
  isRegistered?: boolean;
  featuredImage?: boolean;
}

export interface GroupMessageSummary {
  id: string;
  groupName: string;
  groupType: 'Official Class' | 'Department' | 'Club' | 'Project';
  lastSender: string;
  lastMessage: string;
  timestamp: string;
  unreadCount: number;
  memberCount: number;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  authorName: string;
  authorRole: 'Faculty' | 'Admin';
  audience: string;
  category: 'Academic' | 'Examination' | 'Campus' | 'Placement';
  postedAt: string;
  priority: 'Urgent' | 'Standard';
}

export interface MarketplaceItem {
  id: string;
  title: string;
  category: 'Textbooks' | 'Electronics' | 'Lab Gear' | 'Hostel Essentials';
  priceInr: number;
  condition: 'Like New' | 'Good' | 'Used';
  sellerName: string;
  sellerDept: string;
  listedAt: string;
  status: 'Active' | 'Pending Review' | 'Flagged';
  featuredImage?: boolean;
}

export interface LostFoundItem {
  id: string;
  type: 'Lost' | 'Found';
  itemName: string;
  location: string;
  reportedBy: string;
  reportedAt: string;
  status: 'Open' | 'Claimed' | 'Resolved';
  referenceCode: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  category: 'Attendance' | 'Assignment' | 'Event' | 'System';
  read: boolean;
}

export interface FacultyClassSummary {
  id: string;
  courseCode: string;
  courseName: string;
  section: string;
  semester: number;
  enrolledCount: number;
  averageAttendance: number;
  averageScore: number;
  room: string;
  nextSession: string;
  attendanceMarkedToday: boolean;
}

export interface StudentPerformanceMetric {
  section: string;
  courseCode: string;
  avgMidSem: number;
  avgAttendance: number;
  atRiskCount: number;
  topPerformers: number;
}

export interface DepartmentRecord {
  code: string;
  name: string;
  hod: string;
  studentsCount: number;
  facultyCount: number;
  activeGroups: number;
  avgAttendance: number;
}

export interface DirectoryUserRecord {
  id: string;
  identifier: string;
  fullName: string;
  role: UserRole;
  department: string;
  semester?: number;
  section?: string;
  designation?: string;
  email: string;
  status: 'Active' | 'Pending';
}

export interface PlatformActivityPoint {
  day: string;
  activeStudents: number;
  attendanceLogs: number;
  groupMessages: number;
}

export interface StudentDashboardPayload {
  role: 'student';
  institution: InstitutionConfig;
  authMode: 'demo';
  firebaseConnected: boolean;
  stats: {
    overallAttendance: number;
    upcomingAssignments: number;
    registeredEvents: number;
    unreadMessages: number;
    cgpaEstimate: number;
  };
  timetable: TimetableSlot[];
  attendance: SubjectAttendance[];
  assignments: AssignmentItem[];
  events: CampusEvent[];
  groups: GroupMessageSummary[];
  announcements: AnnouncementItem[];
  marketplace: MarketplaceItem[];
  lostAndFound: LostFoundItem[];
  notifications: NotificationItem[];
}

export interface FacultyDashboardPayload {
  role: 'faculty';
  institution: InstitutionConfig;
  authMode: 'demo';
  firebaseConnected: boolean;
  stats: {
    assignedClasses: number;
    todayLectures: number;
    pendingReviews: number;
    activeClassGroups: number;
    averageAttendance: number;
  };
  assignedClasses: FacultyClassSummary[];
  teachingSchedule: TimetableSlot[];
  assignments: AssignmentItem[];
  performance: StudentPerformanceMetric[];
  groups: GroupMessageSummary[];
  announcements: AnnouncementItem[];
  notifications: NotificationItem[];
}

export interface AdminDashboardPayload {
  role: 'admin';
  institution: InstitutionConfig;
  authMode: 'demo';
  firebaseConnected: boolean;
  stats: {
    totalStudents: number;
    totalFaculty: number;
    totalDepartments: number;
    activeGroups: number;
    upcomingEvents: number;
    marketplaceListings: number;
    openLostFound: number;
  };
  departments: DepartmentRecord[];
  directory: DirectoryUserRecord[];
  platformActivity: PlatformActivityPoint[];
  events: CampusEvent[];
  groups: GroupMessageSummary[];
  marketplace: MarketplaceItem[];
  lostAndFound: LostFoundItem[];
  announcements: AnnouncementItem[];
  notifications: NotificationItem[];
}

export type RoleDashboardPayload =
  | StudentDashboardPayload
  | FacultyDashboardPayload
  | AdminDashboardPayload;

export interface BriefingResponse {
  summary: string;
  insights: Array<{
    title: string;
    detail: string;
    priority: 'High' | 'Medium' | 'Info';
  }>;
  generatedAt: string;
  model: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}
