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
  identifier: string;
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
  type: 'Lecture' | 'Lab' | 'Tutorial' | 'Study' | 'Club';
  section?: string;
  status: 'Completed' | 'In Progress' | 'Upcoming';
  isCustom?: boolean;
}

export interface SyllabusUnit {
  id: string;
  title: string;
  completed: boolean;
}

export interface SubjectSyllabus {
  courseCode: string;
  courseName: string;
  facultyName: string;
  credits: number;
  units: SyllabusUnit[];
}

export interface StudyPlanItem {
  id: string;
  title: string;
  courseCode: string;
  targetDate: string;
  durationMinutes: number;
  priority: 'High' | 'Medium' | 'Low';
  completed: boolean;
  source?: 'Manual' | 'AI';
}

export interface ExamScheduleItem {
  id: string;
  courseCode: string;
  courseName: string;
  examType: 'Quiz' | 'Practical' | 'End-Semester';
  date: string;
  time: string;
  venue: string;
  syllabusScope: string;
}

export interface UserPreferences {
  attendanceAlerts: boolean;
  emailAlerts: boolean;
  eventReminders: boolean;
  defaultStartLocationId: string;
  studyGoalHoursPerDay: number;
}

export interface SubjectAttendance {
  courseCode: string;
  courseName: string;
  attended: number;
  total: number;
  percentage: number;
  facultyName: string;
  status: 'Safe' | 'Borderline' | 'Shortage';
  lastUpdated?: string;
}

export interface AttendanceTrendPoint {
  week: string;
  overall: number;
  dbms: number;
  algorithms: number;
}

export interface AttendanceHistoryEntry {
  id: string;
  date: string;
  courseCode: string;
  courseName: string;
  status: 'Present' | 'Absent';
  markedBy: string;
  sessionType: 'Lecture' | 'Lab';
}

export interface ClassRosterStudent {
  identifier: string;
  fullName: string;
  section: string;
  overallAttendance: number;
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
  description?: string;
}

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  organizer: string;
  date: string;
  time: string;
  venue: string;
  category: 'Technical' | 'Cultural' | 'Workshop' | 'Placement' | 'Sports';
  registeredCount: number;
  capacity: number;
  isRegistered?: boolean;
  checkedIn?: boolean;
  checkedInAt?: string;
  passCode?: string;
  imageKey?: 'symposium' | 'hackathon' | 'robotics' | 'campus';
  featuredImage?: boolean;
  highlights?: string[];
}

export interface GroupMember {
  id: string;
  identifier: string;
  fullName: string;
  role: UserRole;
  department: string;
}

export interface GroupFileAttachment {
  name: string;
  mimeType: string;
  sizeLabel: string;
  dataUrl: string;
}

export interface GroupChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  timestamp: string;
  createdAtIso: string;
  attachment?: GroupFileAttachment;
}

export interface CampusGroup {
  id: string;
  name: string;
  description: string;
  isOfficial: boolean;
  category: 'Official Class' | 'Department' | 'Discussion' | 'Hostel' | 'Hackathon' | 'Direct';
  createdBy: string;
  members: GroupMember[];
  messages: GroupChatMessage[];
  unreadCount: number;
  isMember: boolean;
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

export type MarketplaceCategory =
  | 'Textbooks'
  | 'Electronics'
  | 'Lab Equipment'
  | 'Stationery'
  | 'Hostel Essentials'
  | 'Furniture'
  | 'Other';

export interface MarketplaceItem {
  id: string;
  title: string;
  description: string;
  category: MarketplaceCategory;
  priceInr: number;
  condition: 'Like New' | 'Good' | 'Used';
  sellerId: string;
  sellerName: string;
  sellerDept: string;
  sellerContact: string;
  listedAt: string;
  createdAtMs: number;
  status: 'Active' | 'Pending Review' | 'Flagged';
  imageUrl?: string;
  featuredImage?: boolean;
}

export type LostFoundCategory =
  | 'Electronics'
  | 'ID Card & Documents'
  | 'Bags & Accessories'
  | 'Books & Stationery'
  | 'Keys & Bottles'
  | 'Other';

export interface LostFoundItem {
  id: string;
  type: 'Lost' | 'Found';
  itemName: string;
  description: string;
  category: LostFoundCategory;
  location: string;
  incidentDate: string;
  reportedBy: string;
  reporterId?: string;
  contactDetails: string;
  reportedAt: string;
  status: 'Open' | 'Claimed' | 'Resolved';
  referenceCode: string;
  imageUrl?: string;
}

export interface LostFoundAiMatch {
  lostItemId: string;
  foundItemId: string;
  lostItemName: string;
  foundItemName: string;
  confidence: 'High' | 'Medium' | 'Low';
  explanation: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  category: 'Attendance' | 'Assignment' | 'Event' | 'System';
  read: boolean;
  targetRoute?: string;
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
  weeklyTimetable: TimetableSlot[];
  attendance: SubjectAttendance[];
  attendanceTrend: AttendanceTrendPoint[];
  attendanceHistory: AttendanceHistoryEntry[];
  assignments: AssignmentItem[];
  syllabus: SubjectSyllabus[];
  studyPlan: StudyPlanItem[];
  exams: ExamScheduleItem[];
  events: CampusEvent[];
  groups: GroupMessageSummary[];
  announcements: AnnouncementItem[];
  marketplace: MarketplaceItem[];
  lostAndFound: LostFoundItem[];
  notifications: NotificationItem[];
  preferences: UserPreferences;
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
  classRoster: ClassRosterStudent[];
  teachingSchedule: TimetableSlot[];
  assignments: AssignmentItem[];
  performance: StudentPerformanceMetric[];
  groups: GroupMessageSummary[];
  announcements: AnnouncementItem[];
  notifications: NotificationItem[];
  preferences: UserPreferences;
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
  preferences: UserPreferences;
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

export interface NoticeSummaryResponse {
  announcementId: string;
  summary: string;
  keyDates: string[];
  actionItems: string[];
  affectedAudience: string;
  model: string;
}

export interface AiStudyPlanResponse {
  strategySummary: string;
  recommendedTasks: Array<{
    title: string;
    courseCode: string;
    targetDate: string;
    durationMinutes: number;
    priority: 'High' | 'Medium' | 'Low';
  }>;
  model: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  modeLabel?: string;
}

export interface PdfStudyResponse {
  fileName: string;
  summary: string;
  keyTopics: string[];
  revisionNotes: Array<{
    heading: string;
    points: string[];
  }>;
  examTips: string[];
  model: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizGenerateResponse {
  title: string;
  questions: QuizQuestion[];
  model: string;
}
