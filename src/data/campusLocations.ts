export type CampusLocationCategory =
  | 'Academic'
  | 'Library & Admin'
  | 'Auditorium & Events'
  | 'Labs'
  | 'Hostels'
  | 'Food & Canteen'
  | 'Sports'
  | 'Medical'
  | 'Parking';

export interface CampusLocation {
  id: string;
  name: string;
  shortCode: string;
  category: CampusLocationCategory;
  lat: number;
  lng: number;
  /**
   * 'verified': Coordinates verified against OpenStreetMap / Mapcarta records for ITER, SOA University.
   * 'demonstration': Marker placed proportionally within the ITER Jagamara campus perimeter for prototype navigation.
   */
  coordinateSource: 'verified' | 'demonstration';
  buildingName: string;
  description: string;
  hours: string;
  rooms?: string[];
  popular?: boolean;
  venueAliases: string[];
}

export const ITER_CAMPUS_CENTER: [number, number] = [20.25035, 85.80005];
export const ITER_DEFAULT_ZOOM = 17;

export const CATEGORY_META: Record<
  CampusLocationCategory,
  { color: string; bgLight: string; textDark: string; shortLabel: string }
> = {
  Academic: {
    color: '#2563EB',
    bgLight: '#EFF6FF',
    textDark: '#1D4ED8',
    shortLabel: 'Academic Blocks',
  },
  'Library & Admin': {
    color: '#0B1F3A',
    bgLight: '#F1F5F9',
    textDark: '#0B1F3A',
    shortLabel: 'Library & Admin',
  },
  'Auditorium & Events': {
    color: '#5B50D6',
    bgLight: '#F5F3FF',
    textDark: '#4C1D95',
    shortLabel: 'Auditorium & Events',
  },
  Labs: {
    color: '#0891B2',
    bgLight: '#ECFEFF',
    textDark: '#0E7490',
    shortLabel: 'Laboratories',
  },
  Hostels: {
    color: '#D97706',
    bgLight: '#FFFBEB',
    textDark: '#B45309',
    shortLabel: 'Hostels',
  },
  'Food & Canteen': {
    color: '#EA580C',
    bgLight: '#FFF7ED',
    textDark: '#C2410C',
    shortLabel: 'Canteens',
  },
  Sports: {
    color: '#059669',
    bgLight: '#ECFDF5',
    textDark: '#047857',
    shortLabel: 'Sports Ground',
  },
  Medical: {
    color: '#DC2626',
    bgLight: '#FEF2F2',
    textDark: '#B91C1C',
    shortLabel: 'Medical',
  },
  Parking: {
    color: '#475569',
    bgLight: '#F8FAFC',
    textDark: '#334155',
    shortLabel: 'Parking',
  },
};

/**
 * Centralized, editable directory of ITER, SOA University (Jagamara, Bhubaneswar) locations.
 * Verified anchor: ITER / Bansuri Guru Auditorium at 20.2503° N, 85.80003° E (OSM / Mapcarta).
 * Internal building markers are placed within the campus footprint and explicitly flagged as 'demonstration'.
 */
export const CAMPUS_LOCATIONS: CampusLocation[] = [
  {
    id: 'loc-bansuri-auditorium',
    name: 'Bansuri Guru Auditorium',
    shortCode: 'BGA',
    category: 'Auditorium & Events',
    lat: 20.2503,
    lng: 85.80003,
    coordinateSource: 'verified',
    buildingName: 'Bansuri Guru Block',
    description:
      'Flagship ITER university auditorium and innovation wing hosting TechSymposiums, hackathons, and Systems Lab 4.',
    hours: '08:00 AM – 09:00 PM',
    rooms: ['Main Auditorium Hall', 'Bansuri Guru Innovation Floor', 'Lab 4', 'Seminar Wing 2'],
    popular: true,
    venueAliases: [
      'bansuri guru auditorium',
      'bansuri guru block',
      'bansuri guru innovation floor',
      'bansuri guru',
      'auditorium',
    ],
  },
  {
    id: 'loc-admin-building',
    name: 'Administrative Building & Main Gate',
    shortCode: 'ADM',
    category: 'Library & Admin',
    lat: 20.24962,
    lng: 85.80078,
    coordinateSource: 'verified',
    buildingName: 'Administrative Block',
    description:
      'ITER main entry gate off Jagamara Road, Dean’s Office, Examination Cell, Student Affairs, and Accounts Counter.',
    hours: '09:00 AM – 05:30 PM (Mon–Sat)',
    rooms: ['Exam Cell 102', 'Student Affairs Desk', 'Accounts Office', 'Dean Office'],
    popular: true,
    venueAliases: ['administrative building', 'admin block', 'main gate', 'jagamara gate'],
  },
  {
    id: 'loc-central-library',
    name: 'Central Library (ITER Knowledge Centre)',
    shortCode: 'LIB',
    category: 'Library & Admin',
    lat: 20.25018,
    lng: 85.79958,
    coordinateSource: 'demonstration',
    buildingName: 'Central Library',
    description:
      'Multi-floor engineering library with quiet reading zones, IEEE/Springer digital journals, and book issue counters.',
    hours: '08:00 AM – 10:00 PM',
    rooms: ['Ground Reference Desk', '2nd Floor Reading Zone', 'Digital E-Library'],
    popular: true,
    venueAliases: ['central library', 'library', 'knowledge centre'],
  },
  {
    id: 'loc-block-a',
    name: 'Block A — Humanities & First-Year Wing',
    shortCode: 'BLK-A',
    category: 'Academic',
    lat: 20.25005,
    lng: 85.80045,
    coordinateSource: 'demonstration',
    buildingName: 'Block A',
    description:
      'Houses Humanities & Social Sciences, Engineering Mathematics, Physics lecture halls, and tutorial classrooms.',
    hours: '08:00 AM – 06:30 PM',
    rooms: ['Room 101', 'Room 109', 'Room 204', 'Room 305'],
    venueAliases: ['block a', 'hss block'],
  },
  {
    id: 'loc-block-b',
    name: 'Block B — Mechanical & Civil Engineering',
    shortCode: 'BLK-B',
    category: 'Academic',
    lat: 20.25048,
    lng: 85.80052,
    coordinateSource: 'demonstration',
    buildingName: 'Block B',
    description:
      'Department of Mechanical Engineering, Civil Engineering drafting halls, CAD studios, and workshop bays.',
    hours: '08:00 AM – 06:30 PM',
    rooms: ['Room 104', 'Room 208', 'CAD Hall B-301', 'Workshop Annex'],
    venueAliases: ['block b', 'mechanical block', 'civil block'],
  },
  {
    id: 'loc-block-c',
    name: 'Block C — Computer Science & Engineering',
    shortCode: 'BLK-C',
    category: 'Academic',
    lat: 20.25085,
    lng: 85.80015,
    coordinateSource: 'demonstration',
    buildingName: 'Block C',
    description:
      'Primary CSE department academic block with smart lecture rooms, faculty cabins, and department seminar space.',
    hours: '08:00 AM – 07:00 PM',
    rooms: ['Room 204', 'Room 304', 'Room 308', 'Room 402', 'CSE HOD Office'],
    popular: true,
    venueAliases: ['block c', 'cse block', 'computer science block'],
  },
  {
    id: 'loc-block-d',
    name: 'Block D — Electronics & Electrical Wing',
    shortCode: 'BLK-D',
    category: 'Academic',
    lat: 20.25115,
    lng: 85.79972,
    coordinateSource: 'demonstration',
    buildingName: 'Block D',
    description:
      'ECE and EEE classrooms, VLSI & Embedded Systems faculty rooms, and digital signal processing studios.',
    hours: '08:00 AM – 06:30 PM',
    rooms: ['Room 112', 'Room 210', 'VLSI Studio D-302'],
    venueAliases: ['block d', 'ece block', 'eee block'],
  },
  {
    id: 'loc-block-e',
    name: 'Block E — CSIT & Seminar Complex',
    shortCode: 'BLK-E',
    category: 'Academic',
    lat: 20.25072,
    lng: 85.79935,
    coordinateSource: 'demonstration',
    buildingName: 'Block E',
    description:
      'CSIT classrooms, DBMS lecture rooms, Training & Placement Seminar Hall 1, and interview briefing rooms.',
    hours: '08:00 AM – 07:00 PM',
    rooms: ['Room 202', 'Room 306', 'Room 405', 'Seminar Hall 1'],
    popular: true,
    venueAliases: ['block e', 'block e seminar hall 1', 'seminar hall 1', 'csit block'],
  },
  {
    id: 'loc-innovation-labs',
    name: 'Central Innovation & Robotics Laboratories',
    shortCode: 'LAB',
    category: 'Labs',
    lat: 20.25055,
    lng: 85.79968,
    coordinateSource: 'demonstration',
    buildingName: 'Central Laboratories',
    description:
      'Central Innovation Lab, IoT & Robotics bay, High-Performance Computing cluster, and hardware prototyping benches.',
    hours: '08:30 AM – 08:00 PM',
    rooms: ['Central Innovation Lab', 'Robotics Lab 2', 'Systems Lab 4', 'Networking Lab'],
    popular: true,
    venueAliases: ['central innovation lab', 'laboratories', 'innovation lab', 'robotics lab'],
  },
  {
    id: 'loc-boys-hostel',
    name: 'Boys Hostel Complex (BH-1 to BH-6)',
    shortCode: 'BH',
    category: 'Hostels',
    lat: 20.25168,
    lng: 85.7991,
    coordinateSource: 'demonstration',
    buildingName: 'Boys Hostel Zone',
    description:
      'Residential hostels BH-1 through BH-6 with student mess halls, common study rooms, and warden office.',
    hours: '24 Hours (Entry gate curfew applies)',
    venueAliases: ['boys hostel', 'bh-1', 'bh-2', 'bh-3', 'bh-4', 'hostel'],
  },
  {
    id: 'loc-girls-hostel',
    name: 'Girls Hostel Complex (GH-1 to GH-3)',
    shortCode: 'GH',
    category: 'Hostels',
    lat: 20.24942,
    lng: 85.79928,
    coordinateSource: 'demonstration',
    buildingName: 'Girls Hostel Zone',
    description:
      'Residential hostels GH-1 through GH-3 with dedicated dining hall, indoor recreation area, and 24/7 security.',
    hours: '24 Hours (Entry gate curfew applies)',
    venueAliases: ['girls hostel', 'gh-1', 'gh-2', 'gh-3'],
  },
  {
    id: 'loc-main-canteen',
    name: 'ITER Main Canteen & Campus Food Court',
    shortCode: 'CAF',
    category: 'Food & Canteen',
    lat: 20.2504,
    lng: 85.79915,
    coordinateSource: 'demonstration',
    buildingName: 'Campus Food Court',
    description:
      'Central student dining plaza serving South & North Indian meals, snacks, tea/coffee kiosks, and cold beverages.',
    hours: '07:30 AM – 09:30 PM',
    popular: true,
    venueAliases: ['canteen', 'main canteen', 'food court', 'cafeteria'],
  },
  {
    id: 'loc-sports-ground',
    name: 'ITER Main Stadium & Sports Ground',
    shortCode: 'SPT',
    category: 'Sports',
    lat: 20.25152,
    lng: 85.80055,
    coordinateSource: 'demonstration',
    buildingName: 'Sports Complex',
    description:
      'Outdoor cricket & football ground, 200m athletics track, basketball court, and outdoor volleyball courts.',
    hours: '06:00 AM – 08:30 PM',
    venueAliases: ['iter main stadium ground', 'sports ground', 'stadium', 'cricket ground'],
  },
  {
    id: 'loc-amphitheatre',
    name: 'ITER Central Amphitheatre',
    shortCode: 'AMP',
    category: 'Auditorium & Events',
    lat: 20.25095,
    lng: 85.80065,
    coordinateSource: 'demonstration',
    buildingName: 'Open-Air Amphitheatre',
    description:
      'Open-air student cultural plaza used for acoustic evenings, club showcases, and evening assemblies.',
    hours: '07:00 AM – 09:30 PM',
    venueAliases: ['iter central amphitheatre', 'amphitheatre', 'open air theatre'],
  },
  {
    id: 'loc-medical-centre',
    name: 'SOA Campus Medical & First-Aid Centre',
    shortCode: 'MED',
    category: 'Medical',
    lat: 20.24982,
    lng: 85.79982,
    coordinateSource: 'demonstration',
    buildingName: 'Medical Unit',
    description:
      'On-campus health clinic staffed by SOA Medical officers with emergency ambulance link to SUM Hospital.',
    hours: '24 Hours Emergency · OPD 09:00 AM – 07:00 PM',
    venueAliases: ['medical', 'medical centre', 'dispensary', 'clinic', 'health centre'],
  },
  {
    id: 'loc-parking',
    name: 'Student & Visitor Parking Zone',
    shortCode: 'PRK',
    category: 'Parking',
    lat: 20.2495,
    lng: 85.8003,
    coordinateSource: 'demonstration',
    buildingName: 'Main Parking Bay',
    description:
      'Designated two-wheeler and visitor four-wheeler parking near the ITER main entrance and security gate.',
    hours: '06:30 AM – 10:00 PM',
    venueAliases: ['parking', 'bike parking', 'visitor parking'],
  },
];

export function getCampusLocationById(id: string | null | undefined): CampusLocation | undefined {
  if (!id) return undefined;
  return CAMPUS_LOCATIONS.find((loc) => loc.id === id);
}

/**
 * Matches a campus event venue string (e.g., "Bansuri Guru Auditorium", "Block E Seminar Hall 1")
 * to its configured CampusLocation marker.
 */
export function resolveVenueToLocation(venueText: string): CampusLocation | null {
  const normalized = venueText.trim().toLowerCase();
  if (!normalized) return null;

  // 1. Exact alias or strong substring match
  for (const loc of CAMPUS_LOCATIONS) {
    if (loc.name.toLowerCase() === normalized || loc.buildingName.toLowerCase() === normalized) {
      return loc;
    }
    if (loc.venueAliases.some((alias) => normalized.includes(alias) || alias.includes(normalized))) {
      return loc;
    }
  }

  // 2. Keyword fallback (Block A-E, Lab, Library, Auditorium, Stadium)
  if (normalized.includes('block a')) return getCampusLocationById('loc-block-a') ?? null;
  if (normalized.includes('block b')) return getCampusLocationById('loc-block-b') ?? null;
  if (normalized.includes('block c')) return getCampusLocationById('loc-block-c') ?? null;
  if (normalized.includes('block d')) return getCampusLocationById('loc-block-d') ?? null;
  if (normalized.includes('block e')) return getCampusLocationById('loc-block-e') ?? null;
  if (normalized.includes('bansuri') || normalized.includes('auditorium')) {
    return getCampusLocationById('loc-bansuri-auditorium') ?? null;
  }
  if (normalized.includes('lab')) return getCampusLocationById('loc-innovation-labs') ?? null;
  if (normalized.includes('library')) return getCampusLocationById('loc-central-library') ?? null;
  if (normalized.includes('stadium') || normalized.includes('sport')) {
    return getCampusLocationById('loc-sports-ground') ?? null;
  }
  if (normalized.includes('amphitheatre')) return getCampusLocationById('loc-amphitheatre') ?? null;

  return null;
}

/**
 * Resolves a timetable room entry (e.g., "Block C · Room 304", "Bansuri Guru Block · Lab 4")
 * to the matching building marker and room label.
 */
export function resolveTimetableRoom(roomString: string): {
  location: CampusLocation;
  roomLabel: string;
} | null {
  const parts = roomString.split('·').map((p) => p.trim());
  const buildingPart = parts[0] ?? roomString;
  const roomPart = parts[1] ?? roomString;
  const location = resolveVenueToLocation(buildingPart) ?? resolveVenueToLocation(roomString);
  if (!location) return null;
  return { location, roomLabel: roomPart };
}
