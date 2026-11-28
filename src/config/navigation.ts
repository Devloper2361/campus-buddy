import type { UserRole } from '../types/campus';

export interface NavItemConfig {
  id: string;
  label: string;
  section: string;
  description: string;
  iconName:
    | 'LayoutDashboard'
    | 'BookOpen'
    | 'CalendarCheck'
    | 'Clock'
    | 'Users'
    | 'ShoppingBag'
    | 'CalendarDays'
    | 'SearchCheck'
    | 'BellRing'
    | 'Sparkles'
    | 'UserCircle'
    | 'Settings'
    | 'GraduationCap'
    | 'FileSpreadsheet'
    | 'BarChart3'
    | 'Megaphone'
    | 'Building2'
    | 'ShieldAlert'
    | 'LineChart'
    | 'MapPin';
}

export const ROLE_NAVIGATION: Record<UserRole, NavItemConfig[]> = {
  student: [
    {
      id: 'dashboard',
      label: 'Dashboard',
      section: 'Core',
      description: 'Daily campus overview, timetable, attendance, and AI briefing',
      iconName: 'LayoutDashboard',
    },
    {
      id: 'academics',
      label: 'Academics',
      section: 'Academic',
      description: 'Enrolled courses, syllabus progress, and assignments',
      iconName: 'BookOpen',
    },
    {
      id: 'attendance',
      label: 'Attendance',
      section: 'Academic',
      description: 'Subject-wise attendance tracking and 75% eligibility monitor',
      iconName: 'CalendarCheck',
    },
    {
      id: 'timetable',
      label: 'My Timetable',
      section: 'Academic',
      description: 'Weekly class schedule, lecture halls, and lab sessions',
      iconName: 'Clock',
    },
    {
      id: 'groups',
      label: 'Groups',
      section: 'Community',
      description: 'Class sections, club channels, and project study rooms',
      iconName: 'Users',
    },
    {
      id: 'marketplace',
      label: 'Marketplace',
      section: 'Campus Life',
      description: 'Peer-to-peer textbooks, lab equipment, and campus essentials',
      iconName: 'ShoppingBag',
    },
    {
      id: 'events',
      label: 'Campus Events',
      section: 'Campus Life',
      description: 'Symposiums, workshops, hackathons, and cultural registrations',
      iconName: 'CalendarDays',
    },
    {
      id: 'lost-found',
      label: 'Lost & Found',
      section: 'Campus Life',
      description: 'Report and recover misplaced campus items and ID cards',
      iconName: 'SearchCheck',
    },
    {
      id: 'campus-map',
      label: 'Campus Map',
      section: 'Campus Life',
      description: 'Interactive ITER campus map, walking navigation, and classroom finder',
      iconName: 'MapPin',
    },
    {
      id: 'noticeboard',
      label: 'Noticeboard',
      section: 'Community',
      description: 'Official examination circulars and institutional notices',
      iconName: 'BellRing',
    },
    {
      id: 'ai-assistant',
      label: 'AI Assistant',
      section: 'Intelligence',
      description: 'Gemini-powered academic companion for study plans and campus help',
      iconName: 'Sparkles',
    },
    {
      id: 'profile',
      label: 'My Profile',
      section: 'Account',
      description: 'Student registration record, department details, and session status',
      iconName: 'UserCircle',
    },
    {
      id: 'settings',
      label: 'Settings',
      section: 'Account',
      description: 'Notification preferences and workspace display options',
      iconName: 'Settings',
    },
  ],
  faculty: [
    {
      id: 'dashboard',
      label: 'Dashboard',
      section: 'Core',
      description: 'Teaching schedule, assigned batches, and class metrics',
      iconName: 'LayoutDashboard',
    },
    {
      id: 'my-classes',
      label: 'My Classes',
      section: 'Teaching',
      description: 'Assigned sections, enrolled rosters, and room allocations',
      iconName: 'GraduationCap',
    },
    {
      id: 'attendance-management',
      label: 'Attendance Management',
      section: 'Teaching',
      description: 'Record lecture attendance and flag students below 75%',
      iconName: 'CalendarCheck',
    },
    {
      id: 'assignments',
      label: 'Assignments',
      section: 'Teaching',
      description: 'Coursework deadlines, submission tracking, and evaluations',
      iconName: 'FileSpreadsheet',
    },
    {
      id: 'student-performance',
      label: 'Student Performance',
      section: 'Insights',
      description: 'Section-wise assessment averages and attendance correlation',
      iconName: 'BarChart3',
    },
    {
      id: 'official-groups',
      label: 'Official Groups',
      section: 'Communication',
      description: 'Verified faculty-moderated section and lab channels',
      iconName: 'Users',
    },
    {
      id: 'announcements',
      label: 'Announcements',
      section: 'Communication',
      description: 'Publish official class updates, quiz schedules, and lab notices',
      iconName: 'Megaphone',
    },
    {
      id: 'profile',
      label: 'My Profile',
      section: 'Account',
      description: 'Faculty ID, department affiliation, and session details',
      iconName: 'UserCircle',
    },
  ],
  admin: [
    {
      id: 'dashboard',
      label: 'Dashboard',
      section: 'Core',
      description: 'Institutional KPIs, platform health, and moderation overview',
      iconName: 'LayoutDashboard',
    },
    {
      id: 'students',
      label: 'Students',
      section: 'Directory',
      description: 'Registered student records, enrollment lookup, and verification',
      iconName: 'GraduationCap',
    },
    {
      id: 'faculty',
      label: 'Faculty',
      section: 'Directory',
      description: 'Provisioned faculty accounts and departmental assignments',
      iconName: 'Users',
    },
    {
      id: 'departments',
      label: 'Departments',
      section: 'Governance',
      description: 'Academic departments, heads of department, and capacity metrics',
      iconName: 'Building2',
    },
    {
      id: 'groups-management',
      label: 'Groups Management',
      section: 'Governance',
      description: 'Monitor official section groups and student club channels',
      iconName: 'Users',
    },
    {
      id: 'events-management',
      label: 'Events Management',
      section: 'Campus Operations',
      description: 'Approve campus events, auditorium bookings, and registrations',
      iconName: 'CalendarDays',
    },
    {
      id: 'marketplace-moderation',
      label: 'Marketplace Moderation',
      section: 'Campus Operations',
      description: 'Review peer listings, approve items, and resolve flags',
      iconName: 'ShoppingBag',
    },
    {
      id: 'lost-found-management',
      label: 'Lost & Found Management',
      section: 'Campus Operations',
      description: 'Track campus security desk claims and close resolved cases',
      iconName: 'ShieldAlert',
    },
    {
      id: 'announcements',
      label: 'Announcements',
      section: 'Communication',
      description: 'Broadcast university-wide circulars and academic notices',
      iconName: 'Megaphone',
    },
    {
      id: 'platform-analytics',
      label: 'Platform Analytics',
      section: 'Intelligence',
      description: 'Active usage trends, attendance logging, and department metrics',
      iconName: 'LineChart',
    },
    {
      id: 'settings',
      label: 'Settings',
      section: 'Governance',
      description: 'Institution profile, authentication mode, and platform policies',
      iconName: 'Settings',
    },
  ],
};

export function isRouteAllowedForRole(role: UserRole, routeId: string): boolean {
  return ROLE_NAVIGATION[role].some((item) => item.id === routeId);
}
