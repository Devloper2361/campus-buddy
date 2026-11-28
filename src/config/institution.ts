import type { AuthUser, CampusEvent, InstitutionConfig } from '../types/campus';

export const DEFAULT_INSTITUTION: InstitutionConfig = {
  id: 'iter-soa-bbsr',
  name: 'Institute of Technical Education and Research (ITER)',
  shortName: 'ITER, SOA University',
  university: "Siksha 'O' Anusandhan (Deemed to be University)",
  city: 'Bhubaneswar, Odisha',
  academicTerm: 'Odd Semester 2026–27',
  domain: 'iter.soa.ac.in',
};

export const ITER_DEPARTMENTS = [
  'Computer Science & Engineering',
  'Computer Science & Information Technology',
  'Electronics & Communication Engineering',
  'Electrical & Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
] as const;

export const ITER_SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export const CAMPUS_ASSETS = {
  campusHero: '/src/assets/images/campus_iter_hero_1795836905289.jpg',
  avatars: {
    student: '/src/assets/images/avatar_student_aarav_1795836904808.jpg',
    faculty: '/src/assets/images/avatar_faculty_meera_1795836905164.jpg',
    admin: '/src/assets/images/avatar_admin_rajesh_1795836907119.jpg',
  },
  marketplaceFeatured: '/src/assets/images/marketplace_textbook_calc_1795836906921.jpg',
  marketplace: {
    textbookCalc: '/src/assets/images/marketplace_textbook_calc_1795836906921.jpg',
    arduinoKit: '/src/assets/images/mkt_arduino_kit_1795838394484.jpg',
    deskLamp: '/src/assets/images/mkt_study_desk_lamp_1795838394933.jpg',
    osTextbook: '/src/assets/images/mkt_os_textbook_notes_1795838396179.jpg',
    labCoatDrafter: '/src/assets/images/mkt_lab_coat_drafter_1795838396413.jpg',
  },
  eventFeatured: '/src/assets/images/event_tech_symposium_1795836908066.jpg',
  events: {
    symposium: '/src/assets/images/event_tech_symposium_1795836908066.jpg',
    hackathon: '/src/assets/images/evt_hackathon_coding_1795838395846.jpg',
    robotics: '/src/assets/images/evt_robotics_workshop_1795838397885.jpg',
    campus: '/src/assets/images/campus_iter_hero_1795836905289.jpg',
  },
} as const;

export function getUserAvatarSrc(avatarKey: AuthUser['avatarKey']): string | null {
  if (avatarKey === 'student') return CAMPUS_ASSETS.avatars.student;
  if (avatarKey === 'faculty') return CAMPUS_ASSETS.avatars.faculty;
  if (avatarKey === 'admin') return CAMPUS_ASSETS.avatars.admin;
  return null;
}

export function getEventImageSrc(imageKey?: CampusEvent['imageKey']): string {
  if (imageKey === 'hackathon') return CAMPUS_ASSETS.events.hackathon;
  if (imageKey === 'robotics') return CAMPUS_ASSETS.events.robotics;
  if (imageKey === 'campus') return CAMPUS_ASSETS.events.campus;
  return CAMPUS_ASSETS.events.symposium;
}
