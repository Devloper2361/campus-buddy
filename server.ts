import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AdminDashboardPayload,
  AnnouncementItem,
  AssignmentItem,
  AuthUser,
  BriefingResponse,
  CampusEvent,
  DepartmentRecord,
  DirectoryUserRecord,
  FacultyClassSummary,
  FacultyDashboardPayload,
  GroupMessageSummary,
  InstitutionConfig,
  LostFoundItem,
  MarketplaceItem,
  NotificationItem,
  PlatformActivityPoint,
  StudentDashboardPayload,
  StudentPerformanceMetric,
  SubjectAttendance,
  TimetableSlot,
  UserRole,
} from './src/types/campus.ts';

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

// ---------------------------------------------------------------------------
// Seeded Institution & Demo Dataset (ITER, SOA University, Bhubaneswar)
// ---------------------------------------------------------------------------
const INSTITUTION: InstitutionConfig = {
  id: 'iter-soa-bbsr',
  name: 'Institute of Technical Education and Research (ITER)',
  shortName: 'ITER, SOA University',
  university: "Siksha 'O' Anusandhan (Deemed to be University)",
  city: 'Bhubaneswar, Odisha',
  academicTerm: 'Odd Semester 2026–27',
  domain: 'iter.soa.ac.in',
};

const VALID_DEPARTMENTS = new Set([
  'Computer Science & Engineering',
  'Computer Science & Information Technology',
  'Electronics & Communication Engineering',
  'Electrical & Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
]);

const VALID_SECTIONS = new Set(['A', 'B', 'C', 'D', 'E', 'F']);

const accountsByIdentifier = new Map<string, StoredAccount>();
const accountsByEmail = new Map<string, string>(); // lowercase email -> identifier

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

// Preconfigured Demo Mode Accounts (explicitly labelled DEMO MODE in UI)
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

// Additional directory records for Admin/Faculty realistic institution view
const directoryRecords: DirectoryUserRecord[] = [
  {
    id: 'usr-stu-2301011201',
    identifier: '2301011201',
    fullName: 'Aarav Patnaik',
    role: 'student',
    department: 'Computer Science & Engineering',
    semester: 5,
    section: 'B',
    email: 'aarav.patnaik@iter.soa.ac.in',
    status: 'Active',
  },
  {
    id: 'usr-stu-2301011214',
    identifier: '2301011214',
    fullName: 'Ananya Mishra',
    role: 'student',
    department: 'Computer Science & Engineering',
    semester: 5,
    section: 'B',
    email: 'ananya.mishra@iter.soa.ac.in',
    status: 'Active',
  },
  {
    id: 'usr-stu-2301020418',
    identifier: '2301020418',
    fullName: 'Rohan Sahoo',
    role: 'student',
    department: 'Electronics & Communication Engineering',
    semester: 5,
    section: 'A',
    email: 'rohan.sahoo@iter.soa.ac.in',
    status: 'Active',
  },
  {
    id: 'usr-stu-2201010892',
    identifier: '2201010892',
    fullName: 'Sneha Dash',
    role: 'student',
    department: 'Computer Science & Information Technology',
    semester: 7,
    section: 'C',
    email: 'sneha.dash@iter.soa.ac.in',
    status: 'Active',
  },
  {
    id: 'usr-stu-2401030119',
    identifier: '2401030119',
    fullName: 'Debashis Nayak',
    role: 'student',
    department: 'Mechanical Engineering',
    semester: 3,
    section: 'A',
    email: 'debashis.nayak@iter.soa.ac.in',
    status: 'Active',
  },
  {
    id: 'usr-fac-001',
    identifier: 'FAC001',
    role: 'faculty',
    fullName: 'Dr. Meera Mohanty',
    department: 'Computer Science & Engineering',
    designation: 'Associate Professor',
    email: 'meera.mohanty@iter.soa.ac.in',
    status: 'Active',
  },
  {
    id: 'usr-fac-014',
    identifier: 'FAC014',
    role: 'faculty',
    fullName: 'Prof. Subrat Kumar Jena',
    department: 'Computer Science & Engineering',
    designation: 'Professor & Course Coordinator',
    email: 'subrat.jena@iter.soa.ac.in',
    status: 'Active',
  },
  {
    id: 'usr-fac-027',
    identifier: 'FAC027',
    role: 'faculty',
    fullName: 'Dr. Lopamudra Panda',
    department: 'Electronics & Communication Engineering',
    designation: 'Assistant Professor',
    email: 'lopamudra.panda@iter.soa.ac.in',
    status: 'Active',
  },
  {
    id: 'usr-adm-001',
    identifier: 'ADMIN001',
    role: 'admin',
    fullName: 'Prof. Rajesh Subudhi',
    department: 'Academic Administration',
    designation: 'Dean of Academic Affairs',
    email: 'rajesh.subudhi@iter.soa.ac.in',
    status: 'Active',
  },
];

// Mutable Demo Campus State (shared across sessions in server memory)
const studentTimetable: TimetableSlot[] = [
  {
    id: 'tt-1',
    day: 'Today',
    startTime: '08:30',
    endTime: '09:30',
    courseCode: 'CSE 3101',
    courseName: 'Design & Analysis of Algorithms',
    facultyName: 'Dr. Meera Mohanty',
    room: 'Block C · Room 304',
    type: 'Lecture',
    section: 'CSE-5B',
    status: 'Completed',
  },
  {
    id: 'tt-2',
    day: 'Today',
    startTime: '09:45',
    endTime: '10:45',
    courseCode: 'CSE 3104',
    courseName: 'Operating Systems & Concurrency',
    facultyName: 'Prof. Subrat Kumar Jena',
    room: 'Block C · Room 308',
    type: 'Lecture',
    section: 'CSE-5B',
    status: 'Completed',
  },
  {
    id: 'tt-3',
    day: 'Today',
    startTime: '11:15',
    endTime: '12:15',
    courseCode: 'CSE 3108',
    courseName: 'Database Management Systems',
    facultyName: 'Dr. Sangram Keshari Swain',
    room: 'Block E · Room 202',
    type: 'Lecture',
    section: 'CSE-5B',
    status: 'In Progress',
  },
  {
    id: 'tt-4',
    day: 'Today',
    startTime: '14:00',
    endTime: '16:00',
    courseCode: 'CSE 3191',
    courseName: 'Algorithms & Systems Lab',
    facultyName: 'Dr. Meera Mohanty',
    room: 'Bansuri Guru Block · Lab 4',
    type: 'Lab',
    section: 'CSE-5B',
    status: 'Upcoming',
  },
  {
    id: 'tt-5',
    day: 'Today',
    startTime: '16:15',
    endTime: '17:15',
    courseCode: 'HSS 3002',
    courseName: 'Engineering Economics & Ethics',
    facultyName: 'Dr. Priyadarshini Tripathy',
    room: 'Block A · Room 109',
    type: 'Tutorial',
    section: 'CSE-5B',
    status: 'Upcoming',
  },
];

const studentAttendance: SubjectAttendance[] = [
  {
    courseCode: 'CSE 3101',
    courseName: 'Design & Analysis of Algorithms',
    attended: 29,
    total: 32,
    percentage: 90.6,
    facultyName: 'Dr. Meera Mohanty',
    status: 'Safe',
  },
  {
    courseCode: 'CSE 3104',
    courseName: 'Operating Systems & Concurrency',
    attended: 24,
    total: 30,
    percentage: 80.0,
    facultyName: 'Prof. Subrat Kumar Jena',
    status: 'Safe',
  },
  {
    courseCode: 'CSE 3108',
    courseName: 'Database Management Systems',
    attended: 21,
    total: 29,
    percentage: 72.4,
    facultyName: 'Dr. Sangram Keshari Swain',
    status: 'Shortage',
  },
  {
    courseCode: 'CSE 3191',
    courseName: 'Algorithms & Systems Lab',
    attended: 14,
    total: 15,
    percentage: 93.3,
    facultyName: 'Dr. Meera Mohanty',
    status: 'Safe',
  },
  {
    courseCode: 'CSE 3112',
    courseName: 'Computer Networks',
    attended: 22,
    total: 28,
    percentage: 78.6,
    facultyName: 'Prof. Bibhuti Bhusan Dash',
    status: 'Borderline',
  },
  {
    courseCode: 'HSS 3002',
    courseName: 'Engineering Economics & Ethics',
    attended: 18,
    total: 21,
    percentage: 85.7,
    facultyName: 'Dr. Priyadarshini Tripathy',
    status: 'Safe',
  },
];

const assignmentsList: AssignmentItem[] = [
  {
    id: 'asg-1',
    courseCode: 'CSE 3101',
    courseName: 'Design & Analysis of Algorithms',
    title: 'Dynamic Programming & Graph Shortest Paths Problem Set',
    dueDate: '2026-11-30',
    dueLabel: 'Due in 3 days',
    status: 'Pending',
    weightage: '10% Internal',
    section: 'CSE-5B',
    submissionsCount: 44,
    totalStudents: 64,
  },
  {
    id: 'asg-2',
    courseCode: 'CSE 3108',
    courseName: 'Database Management Systems',
    title: 'B+ Tree Indexing & Normalization ER Case Study',
    dueDate: '2026-12-02',
    dueLabel: 'Due in 5 days',
    status: 'Pending',
    weightage: '15% Lab Eval',
    section: 'CSE-5B',
    submissionsCount: 38,
    totalStudents: 64,
  },
  {
    id: 'asg-3',
    courseCode: 'CSE 3104',
    courseName: 'Operating Systems & Concurrency',
    title: 'POSIX Threads Producer-Consumer Synchronization Report',
    dueDate: '2026-12-05',
    dueLabel: 'Due next week',
    status: 'Pending',
    weightage: '10% Internal',
    section: 'CSE-5A',
    submissionsCount: 51,
    totalStudents: 62,
  },
  {
    id: 'asg-4',
    courseCode: 'CSE 3191',
    courseName: 'Algorithms & Systems Lab',
    title: 'Lab Record 06: Dijkstra & Kruskal Benchmarking',
    dueDate: '2026-11-24',
    dueLabel: 'Submitted',
    status: 'Submitted',
    weightage: '5% Weekly Lab',
    section: 'CSE-5B',
    submissionsCount: 62,
    totalStudents: 64,
  },
];

const campusEvents: CampusEvent[] = [
  {
    id: 'evt-1',
    title: 'SOA TechSymposium 2026: Applied AI & Systems Engineering',
    organizer: 'IEEE Student Branch · ITER',
    date: 'Dec 04, 2026',
    time: '09:30 AM – 04:30 PM',
    venue: 'Bansuri Guru Auditorium',
    category: 'Technical',
    registeredCount: 342,
    capacity: 450,
    featuredImage: true,
  },
  {
    id: 'evt-2',
    title: 'Pre-Placement Coding Readiness & Mock System Design',
    organizer: 'Training & Placement Cell',
    date: 'Dec 07, 2026',
    time: '02:00 PM – 05:00 PM',
    venue: 'Block E Seminar Hall 1',
    category: 'Placement',
    registeredCount: 186,
    capacity: 220,
  },
  {
    id: 'evt-3',
    title: 'Embedded Robotics & Autonomous Rover Workshop',
    organizer: 'ITER Robotics Society',
    date: 'Dec 10, 2026',
    time: '10:00 AM – 03:30 PM',
    venue: 'Central Innovation Lab',
    category: 'Workshop',
    registeredCount: 74,
    capacity: 90,
  },
  {
    id: 'evt-4',
    title: 'Inter-Department Winter Cricket & Athletics Meet',
    organizer: 'SOA Sports Council',
    date: 'Dec 14, 2026',
    time: '07:00 AM – 05:00 PM',
    venue: 'ITER Main Stadium Ground',
    category: 'Sports',
    registeredCount: 210,
    capacity: 300,
  },
];

// Track registered event IDs per student userId
const studentRegisteredEvents = new Map<string, Set<string>>([
  ['usr-stu-2301011201', new Set(['evt-1', 'evt-2'])],
]);

const campusGroups: GroupMessageSummary[] = [
  {
    id: 'grp-1',
    groupName: 'CSE 5th Sem · Section B (Official)',
    groupType: 'Official Class',
    lastSender: 'Dr. Meera Mohanty',
    lastMessage: 'Please carry your lab evaluation sheets for today’s 2:00 PM Algorithms Lab.',
    timestamp: '18m ago',
    unreadCount: 2,
    memberCount: 65,
  },
  {
    id: 'grp-2',
    groupName: 'ITER Codex & Competitive Programming',
    groupType: 'Club',
    lastSender: 'Ananya Mishra',
    lastMessage: 'Editorial for Saturday’s Div-2 practice round is pinned in resources.',
    timestamp: '1h ago',
    unreadCount: 4,
    memberCount: 318,
  },
  {
    id: 'grp-3',
    groupName: 'DBMS Mini-Project Team 09',
    groupType: 'Project',
    lastSender: 'Rohan Sahoo',
    lastMessage: 'Updated the ER diagram and schema scripts before Monday’s review.',
    timestamp: '3h ago',
    unreadCount: 1,
    memberCount: 5,
  },
  {
    id: 'grp-4',
    groupName: 'CSE Department Academic Notices',
    groupType: 'Department',
    lastSender: 'Prof. Subrat Kumar Jena',
    lastMessage: 'End-semester practical exam timetable draft uploaded for verification.',
    timestamp: 'Yesterday',
    unreadCount: 0,
    memberCount: 840,
  },
];

const announcements: AnnouncementItem[] = [
  {
    id: 'ann-1',
    title: 'End-Semester Practical Examination Schedule (Odd Sem 2026–27)',
    body: 'Departmental lab examinations for 3rd, 5th, and 7th semester B.Tech students commence December 16, 2026. Attendance clearance (minimum 75%) will be frozen on December 11.',
    authorName: 'Prof. Rajesh Subudhi',
    authorRole: 'Admin',
    audience: 'All B.Tech Departments',
    category: 'Examination',
    postedAt: 'Today · 09:10 AM',
    priority: 'Urgent',
  },
  {
    id: 'ann-2',
    title: 'CSE 3101 Algorithms Quiz-2 Syllabus & Seating Plan',
    body: 'Quiz-2 covers Greedy Algorithms, Dynamic Programming, and Graph Traversals. Section B students report to Block C Room 304 by 08:25 AM on Wednesday.',
    authorName: 'Dr. Meera Mohanty',
    authorRole: 'Faculty',
    audience: 'CSE 5th Sem · Sec A & B',
    category: 'Academic',
    postedAt: 'Today · 08:05 AM',
    priority: 'Standard',
  },
  {
    id: 'ann-3',
    title: 'Campus Library Extended Reading Hours During Exam Preparation',
    body: 'Central Library reading halls will remain open until 11:30 PM daily from December 1 through December 22. Carry your ITER Smart ID for evening entry.',
    authorName: 'Prof. Rajesh Subudhi',
    authorRole: 'Admin',
    audience: 'All Students & Faculty',
    category: 'Campus',
    postedAt: 'Yesterday · 04:40 PM',
    priority: 'Standard',
  },
  {
    id: 'ann-4',
    title: 'Summer Research & Industry Internship Portal Opening',
    body: 'Pre-final year students interested in SOA Research Labs and partner software internships can submit CVs through the Placement Cell starting December 8.',
    authorName: 'Training & Placement Cell',
    authorRole: 'Admin',
    audience: '5th & 7th Semester',
    category: 'Placement',
    postedAt: '2 days ago',
    priority: 'Standard',
  },
];

const marketplaceItems: MarketplaceItem[] = [
  {
    id: 'mkt-1',
    title: 'CLRS Introduction to Algorithms (4th Ed.) + Casio fx-991CW',
    category: 'Textbooks',
    priceInr: 1450,
    condition: 'Like New',
    sellerName: 'Sneha Dash',
    sellerDept: 'CSIT · Sem 7',
    listedAt: '2h ago',
    status: 'Active',
    featuredImage: true,
  },
  {
    id: 'mkt-2',
    title: 'Arduino Uno R4 WiFi Starter Kit with Breadboard & Sensors',
    category: 'Electronics',
    priceInr: 1200,
    condition: 'Good',
    sellerName: 'Rohan Sahoo',
    sellerDept: 'ECE · Sem 5',
    listedAt: '5h ago',
    status: 'Active',
  },
  {
    id: 'mkt-3',
    title: 'Engineering Drawing Drafter + Container Tube (Omega)',
    category: 'Lab Gear',
    priceInr: 380,
    condition: 'Like New',
    sellerName: 'Debashis Nayak',
    sellerDept: 'ME · Sem 3',
    listedAt: '1d ago',
    status: 'Pending Review',
  },
  {
    id: 'mkt-4',
    title: 'Operating System Concepts (Silberschatz) Annotated Copy',
    category: 'Textbooks',
    priceInr: 420,
    condition: 'Good',
    sellerName: 'Ananya Mishra',
    sellerDept: 'CSE · Sem 5',
    listedAt: '2d ago',
    status: 'Active',
  },
];

const lostFoundItems: LostFoundItem[] = [
  {
    id: 'lf-1',
    type: 'Found',
    itemName: 'ITER Student ID Card (Lanyard · Blue)',
    location: 'Block C Ground Floor Cafeteria',
    reportedBy: 'Campus Security Desk',
    reportedAt: 'Today · 10:15 AM',
    status: 'Open',
    referenceCode: 'LF-2026-104',
  },
  {
    id: 'lf-2',
    type: 'Lost',
    itemName: 'Silver USB-C Hub & 64GB SanDisk Drive',
    location: 'Bansuri Guru Block · Lab 4',
    reportedBy: 'Aarav Patnaik (2301011201)',
    reportedAt: 'Yesterday · 04:20 PM',
    status: 'Open',
    referenceCode: 'LF-2026-103',
  },
  {
    id: 'lf-3',
    type: 'Found',
    itemName: 'Black Insulated Water Bottle (Milton)',
    location: 'Central Library 2nd Floor Reading Bay',
    reportedBy: 'Library Front Desk',
    reportedAt: '2 days ago',
    status: 'Claimed',
    referenceCode: 'LF-2026-099',
  },
];

const facultyClasses: FacultyClassSummary[] = [
  {
    id: 'cls-1',
    courseCode: 'CSE 3101',
    courseName: 'Design & Analysis of Algorithms',
    section: 'CSE-5B',
    semester: 5,
    enrolledCount: 64,
    averageAttendance: 86.4,
    averageScore: 79.2,
    room: 'Block C · Room 304',
    nextSession: 'Today · 08:30 AM',
    attendanceMarkedToday: true,
  },
  {
    id: 'cls-2',
    courseCode: 'CSE 3101',
    courseName: 'Design & Analysis of Algorithms',
    section: 'CSE-5A',
    semester: 5,
    enrolledCount: 62,
    averageAttendance: 82.1,
    averageScore: 76.8,
    room: 'Block C · Room 302',
    nextSession: 'Today · 11:15 AM',
    attendanceMarkedToday: false,
  },
  {
    id: 'cls-3',
    courseCode: 'CSE 3191',
    courseName: 'Algorithms & Systems Lab',
    section: 'CSE-5B',
    semester: 5,
    enrolledCount: 64,
    averageAttendance: 91.8,
    averageScore: 84.5,
    room: 'Bansuri Guru Block · Lab 4',
    nextSession: 'Today · 02:00 PM',
    attendanceMarkedToday: false,
  },
  {
    id: 'cls-4',
    courseCode: 'CSE 4105',
    courseName: 'Advanced Algorithmic Paradigms',
    section: 'CSE-7A',
    semester: 7,
    enrolledCount: 48,
    averageAttendance: 78.5,
    averageScore: 81.0,
    room: 'Block E · Room 405',
    nextSession: 'Tomorrow · 09:45 AM',
    attendanceMarkedToday: false,
  },
];

const facultySchedule: TimetableSlot[] = [
  {
    id: 'ftt-1',
    day: 'Today',
    startTime: '08:30',
    endTime: '09:30',
    courseCode: 'CSE 3101',
    courseName: 'Design & Analysis of Algorithms',
    facultyName: 'Dr. Meera Mohanty',
    room: 'Block C · Room 304',
    type: 'Lecture',
    section: 'CSE-5B',
    status: 'Completed',
  },
  {
    id: 'ftt-2',
    day: 'Today',
    startTime: '11:15',
    endTime: '12:15',
    courseCode: 'CSE 3101',
    courseName: 'Design & Analysis of Algorithms',
    facultyName: 'Dr. Meera Mohanty',
    room: 'Block C · Room 302',
    type: 'Lecture',
    section: 'CSE-5A',
    status: 'In Progress',
  },
  {
    id: 'ftt-3',
    day: 'Today',
    startTime: '14:00',
    endTime: '16:00',
    courseCode: 'CSE 3191',
    courseName: 'Algorithms & Systems Lab',
    facultyName: 'Dr. Meera Mohanty',
    room: 'Bansuri Guru Block · Lab 4',
    type: 'Lab',
    section: 'CSE-5B',
    status: 'Upcoming',
  },
];

const facultyPerformance: StudentPerformanceMetric[] = [
  { section: 'CSE-5B', courseCode: 'CSE 3101', avgMidSem: 79, avgAttendance: 86, atRiskCount: 5, topPerformers: 19 },
  { section: 'CSE-5A', courseCode: 'CSE 3101', avgMidSem: 77, avgAttendance: 82, atRiskCount: 8, topPerformers: 15 },
  { section: 'CSE-5B Lab', courseCode: 'CSE 3191', avgMidSem: 85, avgAttendance: 92, atRiskCount: 2, topPerformers: 26 },
  { section: 'CSE-7A', courseCode: 'CSE 4105', avgMidSem: 81, avgAttendance: 79, atRiskCount: 6, topPerformers: 14 },
];

const departmentsData: DepartmentRecord[] = [
  {
    code: 'CSE',
    name: 'Computer Science & Engineering',
    hod: 'Prof. Ajit Kumar Nayak',
    studentsCount: 1680,
    facultyCount: 84,
    activeGroups: 42,
    avgAttendance: 84.2,
  },
  {
    code: 'CSIT',
    name: 'Computer Science & Information Technology',
    hod: 'Prof. Debahuti Mishra',
    studentsCount: 920,
    facultyCount: 46,
    activeGroups: 24,
    avgAttendance: 82.8,
  },
  {
    code: 'ECE',
    name: 'Electronics & Communication Engineering',
    hod: 'Prof. Bibhu Prasad Mohanty',
    studentsCount: 640,
    facultyCount: 38,
    activeGroups: 19,
    avgAttendance: 81.4,
  },
  {
    code: 'EEE',
    name: 'Electrical & Electronics Engineering',
    hod: 'Prof. Renu Sharma',
    studentsCount: 480,
    facultyCount: 31,
    activeGroups: 14,
    avgAttendance: 79.9,
  },
  {
    code: 'ME',
    name: 'Mechanical Engineering',
    hod: 'Prof. Dhirendra Nath Thatoi',
    studentsCount: 420,
    facultyCount: 29,
    activeGroups: 12,
    avgAttendance: 78.6,
  },
  {
    code: 'CE',
    name: 'Civil Engineering',
    hod: 'Prof. Manas Ranjan Das',
    studentsCount: 340,
    facultyCount: 24,
    activeGroups: 10,
    avgAttendance: 80.5,
  },
];

const platformActivity: PlatformActivityPoint[] = [
  { day: 'Mon', activeStudents: 3120, attendanceLogs: 4820, groupMessages: 1640 },
  { day: 'Tue', activeStudents: 3390, attendanceLogs: 5190, groupMessages: 1910 },
  { day: 'Wed', activeStudents: 3480, attendanceLogs: 5340, groupMessages: 2150 },
  { day: 'Thu', activeStudents: 3290, attendanceLogs: 4980, groupMessages: 1840 },
  { day: 'Fri', activeStudents: 3560, attendanceLogs: 5410, groupMessages: 2290 },
  { day: 'Sat', activeStudents: 1940, attendanceLogs: 2180, groupMessages: 1420 },
];

// ---------------------------------------------------------------------------
// Session Store & Helpers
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
// Gemini AI Client (Server-Side Only)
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

// ---------------------------------------------------------------------------
// Payload Builders (Strict Role Isolation)
// ---------------------------------------------------------------------------
function buildStudentPayload(user: AuthUser): StudentDashboardPayload {
  const registeredSet = studentRegisteredEvents.get(user.id) ?? new Set<string>();
  const eventsWithState = campusEvents.map((evt) => ({
    ...evt,
    isRegistered: registeredSet.has(evt.id),
  }));

  const totalAttended = studentAttendance.reduce((sum, s) => sum + s.attended, 0);
  const totalClasses = studentAttendance.reduce((sum, s) => sum + s.total, 0);
  const overallAttendance = totalClasses > 0 ? Number(((totalAttended / totalClasses) * 100).toFixed(1)) : 0;
  const upcomingAssignments = assignmentsList.filter((a) => a.status === 'Pending').length;
  const unreadMessages = campusGroups.reduce((sum, g) => sum + g.unreadCount, 0);

  const notifications: NotificationItem[] = [
    {
      id: 'ntf-1',
      title: 'Attendance alert in CSE 3108 (DBMS)',
      detail: 'Current attendance is 72.4%. Attend the next 3 classes to cross the 75% requirement.',
      time: '35m ago',
      category: 'Attendance',
      read: false,
    },
    {
      id: 'ntf-2',
      title: 'Algorithms Problem Set due in 3 days',
      detail: 'Dr. Meera Mohanty posted submission guidelines for CSE 3101.',
      time: '2h ago',
      category: 'Assignment',
      read: false,
    },
    {
      id: 'ntf-3',
      title: 'SOA TechSymposium 2026 Pass Confirmed',
      detail: 'Bansuri Guru Auditorium check-in opens Dec 04 at 09:00 AM.',
      time: 'Yesterday',
      category: 'Event',
      read: true,
    },
  ];

  return {
    role: 'student',
    institution: INSTITUTION,
    authMode: 'demo',
    firebaseConnected: false,
    stats: {
      overallAttendance,
      upcomingAssignments,
      registeredEvents: registeredSet.size,
      unreadMessages,
      cgpaEstimate: 8.64,
    },
    timetable: studentTimetable,
    attendance: studentAttendance,
    assignments: assignmentsList,
    events: eventsWithState,
    groups: campusGroups,
    announcements,
    marketplace: marketplaceItems.filter((m) => m.status === 'Active'),
    lostAndFound: lostFoundItems,
    notifications,
  };
}

function buildFacultyPayload(): FacultyDashboardPayload {
  const avgAttendance = Number(
    (facultyClasses.reduce((s, c) => s + c.averageAttendance, 0) / facultyClasses.length).toFixed(1)
  );
  const notifications: NotificationItem[] = [
    {
      id: 'fntf-1',
      title: 'CSE-5A Attendance Pending for 11:15 AM Lecture',
      detail: 'Submit today’s roll call before 05:00 PM to sync with academic records.',
      time: '15m ago',
      category: 'Attendance',
      read: false,
    },
    {
      id: 'fntf-2',
      title: '44 / 64 submissions received for CSE 3101',
      detail: 'Dynamic Programming Problem Set closes Nov 30.',
      time: '1h ago',
      category: 'Assignment',
      read: false,
    },
  ];

  return {
    role: 'faculty',
    institution: INSTITUTION,
    authMode: 'demo',
    firebaseConnected: false,
    stats: {
      assignedClasses: facultyClasses.length,
      todayLectures: facultySchedule.length,
      pendingReviews: 26,
      activeClassGroups: campusGroups.filter((g) => g.groupType === 'Official Class' || g.groupType === 'Department')
        .length,
      averageAttendance: avgAttendance,
    },
    assignedClasses: facultyClasses,
    teachingSchedule: facultySchedule,
    assignments: assignmentsList,
    performance: facultyPerformance,
    groups: campusGroups.filter((g) => g.groupType === 'Official Class' || g.groupType === 'Department'),
    announcements,
    notifications,
  };
}

function buildAdminPayload(): AdminDashboardPayload {
  const totalStudents =
    departmentsData.reduce((s, d) => s + d.studentsCount, 0) +
    Math.max(0, directoryRecords.filter((u) => u.role === 'student').length - 5);
  const totalFaculty = departmentsData.reduce((s, d) => s + d.facultyCount, 0);
  const activeGroups = departmentsData.reduce((s, d) => s + d.activeGroups, 0);
  const notifications: NotificationItem[] = [
    {
      id: 'antf-1',
      title: '1 Marketplace listing awaiting moderation',
      detail: 'Engineering Drawing Drafter listed by Debashis Nayak (ME · Sem 3).',
      time: '25m ago',
      category: 'System',
      read: false,
    },
    {
      id: 'antf-2',
      title: '2 Open Lost & Found reports',
      detail: 'ITER Student ID Card held at Block C Security Desk.',
      time: '1h ago',
      category: 'System',
      read: false,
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
      totalDepartments: departmentsData.length,
      activeGroups,
      upcomingEvents: campusEvents.length,
      marketplaceListings: marketplaceItems.length,
      openLostFound: lostFoundItems.filter((i) => i.status === 'Open').length,
    },
    departments: departmentsData,
    directory: directoryRecords,
    platformActivity,
    events: campusEvents,
    groups: campusGroups,
    marketplace: marketplaceItems,
    lostAndFound: lostFoundItems,
    announcements,
    notifications,
  };
}

// ---------------------------------------------------------------------------
// Express Application Setup
// ---------------------------------------------------------------------------
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health & Config Status (no secrets)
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
  // Auth Routes (Demo Mode Server-Backed Registration-Number Mapping)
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

    // Student role is enforced server-side — cannot be escalated by client payload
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

    studentRegisteredEvents.set(newStudent.id, new Set(['evt-1']));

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
    if (token) {
      sessions.delete(token);
    }
    clearSessionCookie(req, res);
    res.json({ message: 'Signed out successfully.' });
  });

  // -------------------------------------------------------------------------
  // Role-Authorized Campus Data Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/campus/overview', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (user.role === 'student') {
      res.json(buildStudentPayload(user));
      return;
    }
    if (user.role === 'faculty') {
      res.json(buildFacultyPayload());
      return;
    }
    res.json(buildAdminPayload());
  });

  app.post(
    '/api/campus/events/toggle',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res: Response) => {
      const { eventId } = req.body ?? {};
      const targetEvent = campusEvents.find((e) => e.id === eventId);
      if (!targetEvent) {
        res.status(404).json({ error: 'Campus event not found.' });
        return;
      }

      const userId = req.authUser!.id;
      let userSet = studentRegisteredEvents.get(userId);
      if (!userSet) {
        userSet = new Set<string>();
        studentRegisteredEvents.set(userId, userSet);
      }

      let isRegistered: boolean;
      if (userSet.has(targetEvent.id)) {
        userSet.delete(targetEvent.id);
        targetEvent.registeredCount = Math.max(0, targetEvent.registeredCount - 1);
        isRegistered = false;
      } else {
        if (targetEvent.registeredCount >= targetEvent.capacity) {
          res.status(409).json({ error: 'This event has reached full capacity.' });
          return;
        }
        userSet.add(targetEvent.id);
        targetEvent.registeredCount += 1;
        isRegistered = true;
      }

      res.json({
        eventId: targetEvent.id,
        isRegistered,
        registeredCount: targetEvent.registeredCount,
      });
    }
  );

  app.post(
    '/api/campus/attendance/mark',
    requireAuth,
    requireRole('faculty'),
    (req: AuthenticatedRequest, res: Response) => {
      const { classId, presentCount } = req.body ?? {};
      const target = facultyClasses.find((c) => c.id === classId);
      if (!target) {
        res.status(404).json({ error: 'Assigned class not found.' });
        return;
      }

      const numericPresent = Number(presentCount);
      if (!Number.isInteger(numericPresent) || numericPresent < 0 || numericPresent > target.enrolledCount) {
        res.status(400).json({ error: `Present count must be between 0 and ${target.enrolledCount}.` });
        return;
      }

      const sessionPercent = (numericPresent / target.enrolledCount) * 100;
      target.attendanceMarkedToday = true;
      target.averageAttendance = Number(((target.averageAttendance * 4 + sessionPercent) / 5).toFixed(1));

      res.json({
        message: `Attendance recorded for ${target.courseCode} (${target.section}): ${numericPresent}/${target.enrolledCount} present.`,
        updatedClass: target,
      });
    }
  );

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

      announcements.unshift(created);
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
        const listing = marketplaceItems.find((m) => m.id === itemId);
        if (!listing) {
          res.status(404).json({ error: 'Marketplace listing not found.' });
          return;
        }
        listing.status = action === 'flag' ? 'Flagged' : 'Active';
        res.json({ listing });
        return;
      }

      if (targetType === 'lost-found') {
        const report = lostFoundItems.find((i) => i.id === itemId);
        if (!report) {
          res.status(404).json({ error: 'Lost & Found report not found.' });
          return;
        }
        report.status = action === 'reopen' ? 'Open' : 'Resolved';
        res.json({ report });
        return;
      }

      res.status(400).json({ error: 'Unsupported moderation target type.' });
    }
  );

  // -------------------------------------------------------------------------
  // Gemini AI Routes (Server-Side Only — gemini-4-hydrogen)
  // -------------------------------------------------------------------------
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
      const lowAttendance = studentAttendance.filter((s) => s.percentage < 75);
      const pendingAssignments = assignmentsList.filter((a) => a.status === 'Pending');
      contextPrompt = `You are Campus Buddy AI for ${INSTITUTION.shortName} (${INSTITUTION.city}).
Student: ${user.fullName} (Reg: ${user.identifier}, ${user.department}, Semester ${user.semester}, Section ${user.section}).
Subjects below 75% attendance: ${lowAttendance.map((s) => `${s.courseCode} ${s.courseName} (${s.percentage}%)`).join(', ') || 'None'}.
Upcoming classes today: ${studentTimetable.filter((t) => t.status !== 'Completed').map((t) => `${t.startTime} ${t.courseCode} ${t.courseName} in ${t.room}`).join('; ')}.
Pending assignments: ${pendingAssignments.map((a) => `${a.courseCode}: ${a.title} (${a.dueLabel})`).join('; ')}.
Generate a crisp, executive 1-sentence daily briefing summary and exactly 3 concise actionable academic insights.`;
    } else if (user.role === 'faculty') {
      const pendingAttendance = facultyClasses.filter((c) => !c.attendanceMarkedToday);
      contextPrompt = `You are Campus Buddy AI assisting Faculty at ${INSTITUTION.shortName}.
Faculty: ${user.fullName} (${user.designation}, ${user.department}).
Classes needing attendance today: ${pendingAttendance.map((c) => `${c.courseCode} ${c.section}`).join(', ') || 'All marked'}.
Student performance snapshot: ${facultyPerformance.map((p) => `${p.section} avg ${p.avgMidSem}%, ${p.atRiskCount} at-risk`).join('; ')}.
Generate a concise 1-sentence teaching day summary and exactly 3 actionable academic insights.`;
    } else {
      contextPrompt = `You are Campus Buddy AI assisting Academic Administration at ${INSTITUTION.shortName}.
Admin: ${user.fullName} (${user.designation}).
Pending marketplace reviews: ${marketplaceItems.filter((m) => m.status === 'Pending Review').length}.
Open Lost & Found cases: ${lostFoundItems.filter((l) => l.status === 'Open').length}.
Departments tracked: ${departmentsData.map((d) => `${d.code} (${d.avgAttendance}% avg attendance)`).join(', ')}.
Generate a concise 1-sentence campus operations summary and exactly 3 actionable administrative insights.`;
    }

    const callBriefingWithRetry = async () => {
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          return await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: contextPrompt,
            config: {
              systemInstruction:
                'Return a JSON object with a "summary" string (under 28 words) and an "insights" array of 3 objects, each having "title", "detail" (under 22 words), and "priority" ("High", "Medium", or "Info"). Be concise, scholarly, and grounded strictly in the provided context.',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
        } catch (err) {
          lastErr = err;
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 900));
          }
        }
      }
      throw lastErr;
    };

    try {
      const response = await callBriefingWithRetry();

      const raw = (response.text ?? '{}')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/, '');
      const parsed = JSON.parse(raw) as {
        summary?: string;
        insights?: Array<{ title?: string; detail?: string; priority?: string }>;
      };

      const payload: BriefingResponse = {
        summary: parsed.summary || 'Focus on upcoming sessions and high-priority academic deadlines today.',
        insights: (parsed.insights ?? []).slice(0, 3).map((item) => ({
          title: item.title || 'Academic Update',
          detail: item.detail || 'Review your schedule for upcoming sessions.',
          priority: item.priority === 'High' || item.priority === 'Medium' ? item.priority : 'Info',
        })),
        generatedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        model: 'gemini-4-hydrogen',
      };

      res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate AI briefing.';
      console.error('Gemini briefing error:', message);
      res.status(502).json({
        error: 'Gemini AI could not generate your briefing right now. Please try again in a moment.',
      });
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

    const { message, history } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim() || message.trim().length > 1500) {
      res.status(400).json({ error: 'Please enter a message between 1 and 1500 characters.' });
      return;
    }

    const user = req.authUser!;
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .filter(
            (h): h is { sender: 'user' | 'assistant'; text: string } =>
              h && (h.sender === 'user' || h.sender === 'assistant') && typeof h.text === 'string'
          )
          .map((h) => `${h.sender === 'user' ? 'User' : 'Campus Buddy AI'}: ${h.text.slice(0, 600)}`)
          .join('\n')
      : '';

    const systemInstruction = `You are Campus Buddy AI, the official academic companion for ${INSTITUTION.name} (${INSTITUTION.city}).
Current authenticated user: ${user.fullName}, Role: ${user.role}, Department: ${user.department}${
      user.semester ? `, Semester ${user.semester}, Section ${user.section}` : ''
    }.
Known context:
- Today's classes for CSE-5B: Algorithms (08:30), Operating Systems (09:45), DBMS (11:15), Algorithms Lab (14:00), Engineering Economics (16:15).
- Current attendance highlights: DBMS is at 72.4% (21/29 classes, below 75% threshold — needs next 3 consecutive classes), Computer Networks is at 78.6% (22/28), Algorithms is 90.6% (29/32).
- Upcoming major event: SOA TechSymposium 2026 on Dec 04 at Bansuri Guru Auditorium (09:30 AM – 04:30 PM).
- End-semester practical exams begin Dec 16; attendance freezes Dec 11.
Answer clearly, accurately, and concisely in plain structured text without unnecessary fluff.`;

    const prompt = safeHistory ? `${safeHistory}\nUser: ${message.trim()}` : message.trim();

    const callChatWithRetry = async () => {
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          return await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
        } catch (err) {
          lastErr = err;
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 750));
          }
        }
      }
      throw lastErr;
    };

    try {
      const response = await callChatWithRetry();
      const replyText = response.text?.trim();
      if (!replyText) {
        res.status(502).json({
          error: 'Gemini AI returned an empty response. Please try phrasing your question again.',
        });
        return;
      }

      res.json({
        reply: replyText,
        model: 'gemini-4-hydrogen',
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI request failed.';
      console.error('Gemini chat error:', errMsg);
      res.status(502).json({
        error: 'Gemini AI encountered an error while answering your question. Please retry.',
      });
    }
  });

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
