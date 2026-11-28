import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertCircle,
  ArrowUpDown,
  BookOpen,
  Clock,
  Compass,
  Crosshair,
  Footprints,
  History,
  Info,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { StudentDashboardPayload } from '../../types/campus';
import {
  CAMPUS_LOCATIONS,
  CATEGORY_META,
  ITER_CAMPUS_CENTER,
  ITER_DEFAULT_ZOOM,
  getCampusLocationById,
  resolveTimetableRoom,
  resolveVenueToLocation,
  type CampusLocation,
  type CampusLocationCategory,
} from '../../data/campusLocations';
import {
  calculateCampusRoute,
  formatDistance,
  type CampusRouteResult,
  type RoutePoint,
} from '../../utils/campusRouting';

export interface MapNavigationTarget {
  locationId: string;
  eventTitle?: string;
  roomLabel?: string;
  nonce: number;
}

interface CampusMapPageProps {
  data: StudentDashboardPayload;
  initialTarget?: MapNavigationTarget | null;
  onClearInitialTarget?: () => void;
}

type SidebarMode = 'explore' | 'navigate' | 'classroom';

const ALL_CATEGORIES: Array<'All' | CampusLocationCategory> = [
  'All',
  'Academic',
  'Library & Admin',
  'Auditorium & Events',
  'Labs',
  'Hostels',
  'Food & Canteen',
  'Sports',
  'Medical',
  'Parking',
];

function createLocationMarkerIcon(
  loc: CampusLocation,
  options: { isSelected: boolean; isDestination: boolean; isStart: boolean }
): L.DivIcon {
  const meta = CATEGORY_META[loc.category];
  const bgColor = options.isDestination
    ? '#2563EB'
    : options.isStart
      ? '#059669'
      : options.isSelected
        ? '#0B1F3A'
        : meta.color;

  const size = options.isDestination || options.isSelected ? 34 : 28;
  const ring = options.isDestination
    ? 'box-shadow:0 0 0 5px rgba(37,99,235,0.28),0 4px 10px rgba(11,31,58,0.3);'
    : options.isStart
      ? 'box-shadow:0 0 0 5px rgba(5,150,105,0.28),0 4px 10px rgba(11,31,58,0.25);'
      : options.isSelected
        ? 'box-shadow:0 0 0 4px rgba(11,31,58,0.22),0 4px 10px rgba(11,31,58,0.3);'
        : 'box-shadow:0 2px 6px rgba(11,31,58,0.26);';

  const html = `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="
        min-width:${size}px;
        height:${size}px;
        padding:0 6px;
        border-radius:10px;
        background:${bgColor};
        color:#ffffff;
        border:2px solid #ffffff;
        display:flex;
        align-items:center;
        justify-content:center;
        font-family:'IBM Plex Mono',monospace;
        font-size:10px;
        font-weight:700;
        letter-spacing:0.02em;
        white-space:nowrap;
        ${ring}
      ">${loc.shortCode}</div>
      <div style="
        width:0;
        height:0;
        border-left:5px solid transparent;
        border-right:5px solid transparent;
        border-top:6px solid ${bgColor};
        margin-top:-1px;
      "></div>
    </div>
  `;

  return L.divIcon({
    html,
    className: '',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -size - 8],
  });
}

function createGpsMarkerIcon(): L.DivIcon {
  const html = `
    <div style="transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;">
      <div style="
        width:20px;
        height:20px;
        border-radius:9999px;
        background:#059669;
        border:3px solid #ffffff;
        box-shadow:0 0 0 6px rgba(5,150,105,0.28),0 2px 6px rgba(11,31,58,0.35);
      "></div>
    </div>
  `;
  return L.divIcon({
    html,
    className: '',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function buildSafePopupNode(loc: CampusLocation, extraRoomLabel?: string | null): HTMLDivElement {
  const container = document.createElement('div');
  container.style.minWidth = '210px';
  container.style.maxWidth = '260px';

  const kicker = document.createElement('div');
  kicker.style.fontSize = '11px';
  kicker.style.fontWeight = '600';
  kicker.style.color = CATEGORY_META[loc.category].textDark;
  kicker.textContent = `${loc.category} · ${
    loc.coordinateSource === 'verified' ? 'Verified Campus Coord' : 'Demo Marker'
  }`;

  const title = document.createElement('div');
  title.style.marginTop = '3px';
  title.style.fontSize = '13px';
  title.style.fontWeight = '700';
  title.style.color = '#0B1F3A';
  title.textContent = loc.name;

  const desc = document.createElement('div');
  desc.style.marginTop = '4px';
  desc.style.fontSize = '11px';
  desc.style.color = '#475569';
  desc.textContent = loc.description;

  const hours = document.createElement('div');
  hours.style.marginTop = '6px';
  hours.style.fontSize = '11px';
  hours.style.fontWeight = '500';
  hours.style.color = '#334155';
  hours.textContent = `Hours: ${loc.hours}`;

  container.appendChild(kicker);
  container.appendChild(title);

  if (extraRoomLabel) {
    const roomLine = document.createElement('div');
    roomLine.style.marginTop = '4px';
    roomLine.style.fontSize = '11px';
    roomLine.style.fontWeight = '700';
    roomLine.style.color = '#2563EB';
    roomLine.textContent = `Classroom: ${extraRoomLabel}`;
    container.appendChild(roomLine);
  }

  container.appendChild(desc);
  container.appendChild(hours);
  return container;
}

interface ClassroomDirectoryEntry {
  id: string;
  courseCode: string;
  subjectName: string;
  buildingName: string;
  roomNumber: string;
  timing?: string;
  facultyName?: string;
  locationId: string;
  source: 'timetable' | 'exam' | 'campus';
}

export function CampusMapPage({
  data,
  initialTarget,
  onClearInitialTarget,
}: CampusMapPageProps) {
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>('explore');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | CampusLocationCategory>('All');
  const [recentSearches, setRecentSearches] = useState<string[]>([
    'Bansuri Guru Auditorium',
    'Central Library',
    'Block C',
  ]);

  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(
    initialTarget?.locationId ?? 'loc-bansuri-auditorium'
  );
  const [highlightedRoom, setHighlightedRoom] = useState<string | null>(
    initialTarget?.roomLabel ?? null
  );
  const [eventBannerTitle, setEventBannerTitle] = useState<string | null>(
    initialTarget?.eventTitle ?? null
  );

  // Navigation state (respects persisted user default starting building)
  const [startMode, setStartMode] = useState<'manual' | 'gps'>('manual');
  const [startLocationId, setStartLocationId] = useState<string>(
    data.preferences?.defaultStartLocationId || 'loc-admin-building'
  );
  const [destinationId, setDestinationId] = useState<string>(
    initialTarget?.locationId ?? 'loc-block-c'
  );
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(
    null
  );
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [routeResult, setRouteResult] = useState<CampusRouteResult | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Classroom search state
  const [classroomQuery, setClassroomQuery] = useState('');

  // Map tile status
  const [tileError, setTileError] = useState(false);

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsMarkerRef = useRef<L.Marker | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());

  const selectedLocation = useMemo(
    () => getCampusLocationById(selectedLocationId) ?? null,
    [selectedLocationId]
  );

  const destinationLocation = useMemo(
    () => getCampusLocationById(destinationId) ?? null,
    [destinationId]
  );

  const startLocationObj = useMemo(
    () => getCampusLocationById(startLocationId) ?? null,
    [startLocationId]
  );

  // Filtered campus locations
  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CAMPUS_LOCATIONS.filter((loc) => {
      if (selectedCategory !== 'All' && loc.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.shortCode.toLowerCase().includes(q) ||
        loc.buildingName.toLowerCase().includes(q) ||
        loc.category.toLowerCase().includes(q) ||
        loc.description.toLowerCase().includes(q) ||
        (loc.rooms ?? []).some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedCategory]);

  const popularLocations = useMemo(
    () => CAMPUS_LOCATIONS.filter((loc) => loc.popular),
    []
  );

  // Build Classroom & Exam Hall Directory from weekly timetable, exams, and campus rooms
  const classroomEntries = useMemo<ClassroomDirectoryEntry[]>(() => {
    const entries: ClassroomDirectoryEntry[] = [];
    const seenKeys = new Set<string>();

    const allTimetableSlots =
      data.weeklyTimetable && data.weeklyTimetable.length > 0 ? data.weeklyTimetable : data.timetable;

    for (const slot of allTimetableSlots) {
      const resolved = resolveTimetableRoom(slot.room);
      if (resolved) {
        const key = `${slot.courseCode}-${resolved.roomLabel}`.toLowerCase();
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        entries.push({
          id: `cls-tt-${slot.id}`,
          courseCode: slot.courseCode,
          subjectName: slot.courseName,
          buildingName: resolved.location.buildingName,
          roomNumber: resolved.roomLabel,
          timing: `${slot.day} · ${slot.startTime}–${slot.endTime} · ${slot.type}`,
          facultyName: slot.facultyName,
          locationId: resolved.location.id,
          source: 'timetable',
        });
      }
    }

    // Add upcoming exam halls
    for (const exam of data.exams ?? []) {
      const resolved = resolveTimetableRoom(exam.venue);
      if (resolved) {
        entries.push({
          id: `cls-ex-${exam.id}`,
          courseCode: `${exam.courseCode} EXAM`,
          subjectName: `${exam.courseName} (${exam.examType})`,
          buildingName: resolved.location.buildingName,
          roomNumber: resolved.roomLabel,
          timing: `${exam.date} · ${exam.time}`,
          locationId: resolved.location.id,
          source: 'exam',
        });
      }
    }

    // Add key campus halls/labs for broader building & room search
    for (const loc of CAMPUS_LOCATIONS) {
      if (!loc.rooms) continue;
      for (const room of loc.rooms) {
        const alreadyInTimetable = entries.some(
          (e) => e.locationId === loc.id && e.roomNumber.toLowerCase() === room.toLowerCase()
        );
        if (alreadyInTimetable) continue;
        entries.push({
          id: `cls-loc-${loc.id}-${room}`,
          courseCode: loc.shortCode,
          subjectName: `${loc.buildingName} — ${room}`,
          buildingName: loc.buildingName,
          roomNumber: room,
          locationId: loc.id,
          source: 'campus',
        });
      }
    }

    return entries;
  }, [data.timetable, data.weeklyTimetable, data.exams]);

  const filteredClassrooms = useMemo(() => {
    const q = classroomQuery.trim().toLowerCase();
    if (!q) return classroomEntries;
    return classroomEntries.filter(
      (c) =>
        c.courseCode.toLowerCase().includes(q) ||
        c.subjectName.toLowerCase().includes(q) ||
        c.roomNumber.toLowerCase().includes(q) ||
        c.buildingName.toLowerCase().includes(q) ||
        (c.facultyName ?? '').toLowerCase().includes(q)
    );
  }, [classroomEntries, classroomQuery]);

  const recordSearchTerm = useCallback((term: string) => {
    const cleaned = term.trim();
    if (cleaned.length < 2) return;
    setRecentSearches((prev) => {
      const deduped = prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase());
      return [cleaned, ...deduped].slice(0, 5);
    });
  }, []);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: ITER_CAMPUS_CENTER,
      zoom: ITER_DEFAULT_ZOOM,
      zoomControl: false,
      minZoom: 14,
      maxZoom: 19,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });

    tileLayer.on('tileerror', () => {
      setTileError(true);
    });
    tileLayer.on('tileload', () => {
      setTileError(false);
    });

    tileLayer.addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Ensure proper tile sizing after flex/grid layout settles
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      routeLayerRef.current = null;
      gpsMarkerRef.current = null;
      markerMapRef.current.clear();
    };
  }, []);

  // Sync Campus Location Markers whenever category filter, selection, or route endpoints change
  useEffect(() => {
    const layer = markersLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    markerMapRef.current.clear();

    const visibleSet = new Set(filteredLocations.map((l) => l.id));
    // Always keep active start, destination, and selected markers visible on map
    if (selectedLocationId) visibleSet.add(selectedLocationId);
    if (routeResult) {
      visibleSet.add(destinationId);
      if (startMode === 'manual') visibleSet.add(startLocationId);
    }

    for (const loc of CAMPUS_LOCATIONS) {
      if (!visibleSet.has(loc.id)) continue;

      const isSelected = loc.id === selectedLocationId;
      const isDestination = Boolean(routeResult && loc.id === destinationId);
      const isStart = Boolean(routeResult && startMode === 'manual' && loc.id === startLocationId);

      const marker = L.marker([loc.lat, loc.lng], {
        icon: createLocationMarkerIcon(loc, { isSelected, isDestination, isStart }),
        zIndexOffset: isDestination ? 500 : isSelected ? 400 : isStart ? 350 : 100,
      });

      marker.bindPopup(
        buildSafePopupNode(loc, isSelected ? highlightedRoom : null),
        { closeButton: true, maxWidth: 270 }
      );

      marker.on('click', () => {
        setSelectedLocationId(loc.id);
        setHighlightedRoom(null);
      });

      marker.addTo(layer);
      markerMapRef.current.set(loc.id, marker);
    }
  }, [
    filteredLocations,
    selectedLocationId,
    destinationId,
    startLocationId,
    startMode,
    routeResult,
    highlightedRoom,
  ]);

  // Sync GPS Current Location Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (gpsMarkerRef.current) {
      gpsMarkerRef.current.remove();
      gpsMarkerRef.current = null;
    }

    if (gpsCoords) {
      const gpsMarker = L.marker([gpsCoords.lat, gpsCoords.lng], {
        icon: createGpsMarkerIcon(),
        zIndexOffset: 600,
      });

      const node = document.createElement('div');
      const strong = document.createElement('div');
      strong.style.fontWeight = '700';
      strong.style.fontSize = '12px';
      strong.style.color = '#059669';
      strong.textContent = 'Your Current GPS Location';
      const sub = document.createElement('div');
      sub.style.fontSize = '11px';
      sub.style.color = '#475569';
      sub.textContent = `${gpsCoords.lat.toFixed(5)}, ${gpsCoords.lng.toFixed(5)} (±${Math.round(
        gpsCoords.accuracy
      )} m)`;
      node.appendChild(strong);
      node.appendChild(sub);

      gpsMarker.bindPopup(node);
      gpsMarker.addTo(map);
      gpsMarkerRef.current = gpsMarker;
    }
  }, [gpsCoords]);

  // Draw Active Route Polyline on Map
  useEffect(() => {
    const layer = routeLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    if (!routeResult || routeResult.coordinates.length < 2) return;

    // White halo casing for crisp legibility over OpenStreetMap roads
    L.polyline(routeResult.coordinates, {
      color: '#ffffff',
      weight: 8,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(layer);

    // Primary electric-blue route line (solid for OSRM actual, dashed for demonstration walkway)
    const activePath = L.polyline(routeResult.coordinates, {
      color: '#2563EB',
      weight: 4.5,
      opacity: 0.95,
      dashArray: routeResult.routeType === 'demo-walkway' ? '8 8' : undefined,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(layer);

    const bounds = activePath.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [56, 56], maxZoom: 18 });
    }
  }, [routeResult]);

  const focusLocationOnMap = useCallback(
    (loc: CampusLocation, roomLabel?: string | null) => {
      setSelectedLocationId(loc.id);
      setHighlightedRoom(roomLabel ?? null);

      const map = mapRef.current;
      if (map) {
        map.flyTo([loc.lat, loc.lng], 18, { duration: 0.65 });
        window.setTimeout(() => {
          const marker = markerMapRef.current.get(loc.id);
          if (marker) {
            marker.setPopupContent(buildSafePopupNode(loc, roomLabel));
            marker.openPopup();
          }
        }, 200);
      }
    },
    []
  );

  const runNavigation = useCallback(
    async (overrideStartMode?: 'manual' | 'gps', overrideStartId?: string, overrideDestId?: string) => {
      const effectiveMode = overrideStartMode ?? startMode;
      const effectiveStartId = overrideStartId ?? startLocationId;
      const effectiveDestId = overrideDestId ?? destinationId;

      const dest = getCampusLocationById(effectiveDestId);
      if (!dest) {
        setRouteError('Please choose a valid campus destination.');
        return;
      }

      let startPoint: RoutePoint | null = null;
      if (effectiveMode === 'gps') {
        if (!gpsCoords) {
          setRouteError('Enable GPS location first or switch to a manual starting point.');
          return;
        }
        startPoint = {
          lat: gpsCoords.lat,
          lng: gpsCoords.lng,
          label: 'Your GPS Location',
        };
      } else {
        const startLoc = getCampusLocationById(effectiveStartId);
        if (!startLoc) {
          setRouteError('Please choose a valid starting location.');
          return;
        }
        startPoint = {
          lat: startLoc.lat,
          lng: startLoc.lng,
          label: startLoc.name,
          locationId: startLoc.id,
        };
      }

      setRouteLoading(true);
      setRouteError(null);
      try {
        const result = await calculateCampusRoute(startPoint, dest);
        setRouteResult(result);
        setSelectedLocationId(dest.id);
      } catch {
        setRouteError('Unable to compute a route right now. Please try again.');
      } finally {
        setRouteLoading(false);
      }
    },
    [startMode, startLocationId, destinationId, gpsCoords]
  );

  // React to Event Navigation handoff ("Navigate to Venue" from EventsPage)
  useEffect(() => {
    if (!initialTarget?.locationId) return;
    const targetLoc = getCampusLocationById(initialTarget.locationId);
    if (!targetLoc) return;

    setSidebarMode('navigate');
    setDestinationId(targetLoc.id);
    setSelectedLocationId(targetLoc.id);
    setHighlightedRoom(initialTarget.roomLabel ?? null);
    setEventBannerTitle(initialTarget.eventTitle ?? null);

    // Choose a sensible default starting point that differs from the destination
    const safeStart =
      targetLoc.id === 'loc-admin-building' ? 'loc-block-c' : 'loc-admin-building';
    setStartLocationId(safeStart);
    setStartMode('manual');

    focusLocationOnMap(targetLoc, initialTarget.roomLabel ?? null);
    void runNavigation('manual', safeStart, targetLoc.id);
    onClearInitialTarget?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTarget?.nonce]);

  const handleRequestGps = () => {
    setGpsError(null);
    if (!('geolocation' in navigator)) {
      setGpsError('Browser geolocation is not supported on this device. Use manual start instead.');
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };
        setGpsCoords(coords);
        setStartMode('gps');
        setGpsLoading(false);
        setGpsError(null);
        mapRef.current?.flyTo([coords.lat, coords.lng], 17, { duration: 0.7 });
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'GPS permission was denied. You can select any campus building manually as your starting point.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError('GPS location request timed out. Please retry or select a manual starting point.');
        } else {
          setGpsError('Unable to determine your GPS location right now. Select a manual start below.');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  const handleSwapEndpoints = () => {
    if (startMode !== 'manual') return;
    const prevStart = startLocationId;
    setStartLocationId(destinationId);
    setDestinationId(prevStart);
    setRouteResult(null);
  };

  const handleClearRoute = () => {
    setRouteResult(null);
    setRouteError(null);
    setEventBannerTitle(null);
    mapRef.current?.flyTo(ITER_CAMPUS_CENTER, ITER_DEFAULT_ZOOM, { duration: 0.5 });
  };

  const handleQuickNavigateTo = (loc: CampusLocation) => {
    setDestinationId(loc.id);
    setSidebarMode('navigate');
    setEventBannerTitle(null);
    const nextStart =
      startMode === 'manual' && startLocationId === loc.id
        ? loc.id === 'loc-admin-building'
          ? 'loc-block-c'
          : 'loc-admin-building'
        : startLocationId;
    if (startMode === 'manual' && nextStart !== startLocationId) {
      setStartLocationId(nextStart);
    }
    void runNavigation(startMode, nextStart, loc.id);
  };

  return (
    <div className="space-y-4">
      {/* Compact Workspace Header */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 md:flex-row md:items-center">
        <div>
          <p className="text-xs font-medium text-slate-500">
            ITER, SOA University · Jagamara, Bhubaneswar · OpenStreetMap &amp; Leaflet
          </p>
          <h1 className="mt-0.5 font-display text-xl font-bold tracking-tight text-navy-900">
            Campus Map &amp; Navigation
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSidebarMode('explore')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                sidebarMode === 'explore'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Explore</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarMode('navigate')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                sidebarMode === 'navigate'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <Navigation className="h-3.5 w-3.5" />
              <span>Navigate</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarMode('classroom')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                sidebarMode === 'classroom'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Find My Classroom</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Map Workspace (~30% Left Panel / ~70% Map Area) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT SIDEBAR (~30% width) */}
        <aside className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-4 xl:col-span-3 lg:h-[calc(100vh-190px)] lg:min-h-[600px]">
          {/* TAB 1: EXPLORE LOCATIONS */}
          {sidebarMode === 'explore' && (
            <div className="flex h-full flex-col">
              <div className="border-b border-slate-100 p-4 space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    recordSearchTerm(searchQuery);
                    if (filteredLocations[0]) {
                      focusLocationOnMap(filteredLocations[0]);
                    }
                  }}
                  className="relative"
                >
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search blocks, library, canteen..."
                    aria-label="Search campus locations"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:bg-white focus:outline-none"
                  />
                </form>

                {/* Category Filters */}
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter locations by category">
                  {ALL_CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat;
                    const colorDot = cat === 'All' ? '#0B1F3A' : CATEGORY_META[cat].color;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'border-navy-900 bg-navy-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-xs shrink-0"
                          style={{ backgroundColor: active ? '#ffffff' : colorDot }}
                          aria-hidden="true"
                        />
                        <span>{cat === 'All' ? 'All' : CATEGORY_META[cat].shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {/* Recent Searches */}
                {recentSearches.length > 0 && !searchQuery.trim() && (
                  <div className="px-4 py-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5" />
                        <span>Recent Searches</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setRecentSearches([])}
                        className="text-slate-400 hover:text-navy-900"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {recentSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => setSearchQuery(term)}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-navy-900 hover:border-electric-600 hover:bg-white transition-colors"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Campus Facility Shortcuts */}
                {selectedCategory === 'All' && !searchQuery.trim() && (
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-semibold text-slate-500">Quick Campus Facilities</p>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {[
                        { id: 'loc-central-library', label: 'Central Library' },
                        { id: 'loc-main-canteen', label: 'Main Canteen' },
                        { id: 'loc-boys-hostel', label: 'Boys Hostels' },
                        { id: 'loc-girls-hostel', label: 'Girls Hostels' },
                        { id: 'loc-bansuri-auditorium', label: 'Auditorium' },
                        { id: 'loc-medical-centre', label: 'Medical Centre' },
                      ].map((item) => {
                        const loc = getCampusLocationById(item.id);
                        if (!loc) return null;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => {
                              recordSearchTerm(loc.name);
                              focusLocationOnMap(loc);
                            }}
                            className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-left text-xs font-medium text-navy-900 hover:border-electric-600 hover:bg-slate-50 transition-colors"
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-xs"
                              style={{ backgroundColor: CATEGORY_META[loc.category].color }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Popular Destinations */}
                {selectedCategory === 'All' && !searchQuery.trim() && (
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-semibold text-slate-500">Popular Academic Destinations</p>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {popularLocations.slice(0, 6).map((loc) => (
                        <button
                          key={loc.id}
                          type="button"
                          onClick={() => {
                            recordSearchTerm(loc.name);
                            focusLocationOnMap(loc);
                          }}
                          className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-left text-xs font-medium text-navy-900 hover:border-electric-600 hover:bg-slate-50 transition-colors"
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{ backgroundColor: CATEGORY_META[loc.category].color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{loc.buildingName}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Matching Campus Locations List */}
                <div className="px-4 py-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>Campus Directory</span>
                    <span className="font-mono tabular-nums">{filteredLocations.length} places</span>
                  </div>

                  {filteredLocations.length === 0 ? (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-center">
                      <p className="text-xs font-semibold text-navy-900">
                        No campus location matches "{searchQuery}"
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Try searching for Block A–E, Central Library, Auditorium, Hostels, or Canteen.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('All');
                        }}
                        className="mt-3 rounded-md bg-navy-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-navy-800"
                      >
                        Reset Filters
                      </button>
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {filteredLocations.map((loc) => {
                        const isSelected = loc.id === selectedLocationId;
                        const meta = CATEGORY_META[loc.category];
                        return (
                          <div
                            key={loc.id}
                            className={`rounded-lg border p-3 transition-colors ${
                              isSelected
                                ? 'border-electric-600 bg-blue-50/40'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                recordSearchTerm(loc.name);
                                focusLocationOnMap(loc);
                              }}
                              className="w-full text-left"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-bold" style={{ color: meta.textDark }}>
                                  {loc.shortCode} · {loc.category}
                                </span>
                                <span className="text-[10px] font-medium text-slate-500">
                                  {loc.coordinateSource === 'verified' ? 'Verified' : 'Demo Marker'}
                                </span>
                              </div>
                              <p className="mt-1 text-xs font-semibold text-navy-900">{loc.name}</p>
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                                {loc.description}
                              </p>
                            </button>
                            <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2">
                              <button
                                type="button"
                                onClick={() => focusLocationOnMap(loc)}
                                className="flex-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-slate-50"
                              >
                                Locate
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickNavigateTo(loc)}
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-navy-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-navy-800"
                              >
                                <Navigation className="h-3 w-3" />
                                <span>Navigate</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: WALKING NAVIGATION */}
          {sidebarMode === 'navigate' && (
            <div className="flex h-full flex-col overflow-y-auto p-4 space-y-4">
              {eventBannerTitle && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-navy-900">
                  <p className="font-semibold text-electric-600">Event Venue Selected</p>
                  <p className="mt-0.5 font-medium">{eventBannerTitle}</p>
                </div>
              )}

              <div className="space-y-3">
                {/* Starting Point */}
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="map-start-select" className="text-xs font-semibold text-navy-900">
                      Starting Location
                    </label>
                    <button
                      type="button"
                      disabled={gpsLoading}
                      onClick={handleRequestGps}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-electric-600 hover:text-blue-700 disabled:opacity-50"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      <span>{gpsLoading ? 'Locating GPS...' : 'Use My GPS'}</span>
                    </button>
                  </div>

                  {startMode === 'gps' && gpsCoords ? (
                    <div className="mt-1.5 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      <div>
                        <p className="font-semibold">Browser GPS Active</p>
                        <p className="font-mono text-[11px] text-emerald-800 tabular-nums">
                          {gpsCoords.lat.toFixed(5)}, {gpsCoords.lng.toFixed(5)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStartMode('manual')}
                        className="rounded-md border border-emerald-300 bg-white px-2 py-1 text-[11px] font-semibold text-navy-900 hover:bg-emerald-50"
                      >
                        Manual
                      </button>
                    </div>
                  ) : (
                    <select
                      id="map-start-select"
                      value={startLocationId}
                      onChange={(e) => {
                        setStartMode('manual');
                        setStartLocationId(e.target.value);
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900 focus:border-electric-600 focus:outline-none"
                    >
                      {CAMPUS_LOCATIONS.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name} ({loc.shortCode})
                        </option>
                      ))}
                    </select>
                  )}

                  {gpsError && (
                    <p className="mt-1.5 text-[11px] leading-snug text-amber-700">{gpsError}</p>
                  )}
                </div>

                {/* Swap Button */}
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={startMode !== 'manual'}
                    onClick={handleSwapEndpoints}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-navy-900 disabled:opacity-40"
                  >
                    <ArrowUpDown className="h-3 w-3" />
                    <span>Swap Start &amp; Destination</span>
                  </button>
                </div>

                {/* Destination */}
                <div>
                  <label htmlFor="map-dest-select" className="block text-xs font-semibold text-navy-900">
                    Destination
                  </label>
                  <select
                    id="map-dest-select"
                    value={destinationId}
                    onChange={(e) => {
                      setDestinationId(e.target.value);
                      const loc = getCampusLocationById(e.target.value);
                      if (loc) focusLocationOnMap(loc);
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-navy-900 focus:border-electric-600 focus:outline-none"
                  >
                    {CAMPUS_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} ({loc.shortCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={routeLoading}
                    onClick={() => void runNavigation()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>{routeLoading ? 'Calculating Route...' : 'Navigate'}</span>
                  </button>
                  {routeResult && (
                    <button
                      type="button"
                      onClick={handleClearRoute}
                      aria-label="Clear active route"
                      className="rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {routeError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{routeError}</span>
                </div>
              )}

              {/* Route Information Summary */}
              {routeResult && destinationLocation && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Estimated Distance</p>
                      <p className="mt-1 font-mono text-lg font-bold text-navy-900 tabular-nums">
                        {formatDistance(routeResult.distanceMeters)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] font-medium text-slate-500">Walking Time</p>
                      <p className="mt-1 font-mono text-lg font-bold text-electric-600 tabular-nums">
                        {routeResult.walkingMinutes} min
                      </p>
                    </div>
                  </div>

                  {/* Honest Route Provenance Disclosure */}
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-navy-900">
                      <Footprints className="h-3.5 w-3.5 text-electric-600 shrink-0" />
                      <span>{routeResult.routeSourceLabel}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      {routeResult.routeDisclaimer}
                    </p>
                  </div>

                  {/* Endpoints Recap */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5">
                    <p className="text-slate-600">
                      <span className="font-semibold text-emerald-700">From:</span>{' '}
                      {startMode === 'gps' ? 'Your GPS Location' : startLocationObj?.name}
                    </p>
                    <p className="text-slate-600">
                      <span className="font-semibold text-electric-600">To:</span>{' '}
                      {destinationLocation.name}
                    </p>
                  </div>

                  {/* Walking Steps */}
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500">Route Waypoints</p>
                    <ol className="mt-2 space-y-1.5">
                      {routeResult.steps.map((step, idx) => (
                        <li key={`${step}-${idx}`} className="flex items-start gap-2 text-xs text-slate-700">
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-[10px] font-bold text-navy-900 tabular-nums">
                            {idx + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}

              {/* Upcoming Event Venues Quick Navigation */}
              {data.events.length > 0 && (
                <div className="border-t border-slate-200 pt-4">
                  <p className="text-[11px] font-semibold text-slate-500">Upcoming Event Venues</p>
                  <div className="mt-2 space-y-2">
                    {data.events.slice(0, 4).map((evt) => {
                      const loc = resolveVenueToLocation(evt.venue);
                      if (!loc) return null;
                      return (
                        <button
                          key={evt.id}
                          type="button"
                          onClick={() => {
                            setEventBannerTitle(`${evt.title} (${evt.date})`);
                            handleQuickNavigateTo(loc);
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-left hover:border-electric-600 hover:bg-white transition-colors"
                        >
                          <p className="truncate text-xs font-semibold text-navy-900">{evt.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {evt.venue} · {evt.date}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: FIND MY CLASSROOM */}
          {sidebarMode === 'classroom' && (
            <div className="flex h-full flex-col">
              <div className="border-b border-slate-100 p-4 space-y-2.5">
                <p className="text-xs font-semibold text-navy-900">Find My Classroom</p>
                <p className="text-[11px] text-slate-500">
                  Search your ITER timetable or campus directory by subject code, room number, or building.
                </p>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={classroomQuery}
                    onChange={(e) => setClassroomQuery(e.target.value)}
                    placeholder="e.g., CSE 3101, Room 304, Block E, Lab 4"
                    aria-label="Search classrooms by subject code, room number, or building"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {filteredClassrooms.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center">
                    <p className="text-xs font-semibold text-navy-900">No matching classroom found</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Try searching CSE 3101, CSE 3108, Room 304, Room 202, Lab 4, or Block A–E.
                    </p>
                  </div>
                ) : (
                  filteredClassrooms.map((entry) => {
                    const targetLoc = getCampusLocationById(entry.locationId);
                    return (
                      <div
                        key={entry.id}
                        className="rounded-lg border border-slate-200 bg-white p-3.5 hover:border-slate-300 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-bold text-electric-600">
                            {entry.courseCode}
                          </span>
                          <span
                            className={`font-medium ${
                              entry.source === 'exam' ? 'text-amber-700' : 'text-slate-500'
                            }`}
                          >
                            {entry.source === 'timetable'
                              ? 'Weekly Timetable'
                              : entry.source === 'exam'
                                ? 'Exam Venue'
                                : 'Campus Room'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-navy-900">{entry.subjectName}</p>
                        <p className="mt-1 text-[11px] text-slate-600">
                          <span className="font-semibold text-navy-900">{entry.buildingName}</span> ·{' '}
                          <span className="font-mono font-semibold text-navy-900">
                            {entry.roomNumber}
                          </span>
                        </p>
                        {entry.timing && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {entry.timing}
                            {entry.facultyName ? ` · ${entry.facultyName}` : ''}
                          </p>
                        )}
                        {targetLoc && (
                          <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                focusLocationOnMap(targetLoc, `${entry.roomNumber} (${entry.courseCode})`);
                              }}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-navy-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-navy-800"
                            >
                              <MapPin className="h-3 w-3" />
                              <span>Locate on Map</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHighlightedRoom(`${entry.roomNumber} (${entry.courseCode})`);
                                handleQuickNavigateTo(targetLoc);
                              }}
                              className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-navy-900 hover:bg-slate-50"
                            >
                              <Navigation className="h-3 w-3 text-electric-600" />
                              <span>Route</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </aside>

        {/* MAIN MAP AREA (~70% width) */}
        <section className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:col-span-8 xl:col-span-9 h-[540px] lg:h-[calc(100vh-190px)] lg:min-h-[600px]">
          <div
            ref={mapContainerRef}
            className="h-full w-full"
            aria-label="Interactive OpenStreetMap canvas of ITER, SOA University campus"
          />

          {/* Top-Left Coordinate Provenance Notice */}
          <div className="pointer-events-none absolute left-3 top-3 z-[400] max-w-xs sm:max-w-sm">
            <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white/95 px-3 py-2 text-[11px] text-slate-700 shadow-sm backdrop-blur-xs">
              <Info className="h-3.5 w-3.5 shrink-0 text-electric-600" />
              <span>
                <span className="font-semibold text-navy-900">2 Verified ITER Anchor Pins</span> (Auditorium &amp; Admin Gate) · 14 internal buildings are demonstration markers.
              </span>
            </div>
            {tileError && (
              <div className="pointer-events-auto mt-2 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 shadow-sm">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  OpenStreetMap tiles could not load in this network. Campus markers and route planning remain active.
                </span>
              </div>
            )}
          </div>

          {/* Top-Right Floating Map Controls */}
          <div className="absolute right-3 top-3 z-[400] flex flex-col gap-2">
            <button
              type="button"
              onClick={() => mapRef.current?.flyTo(ITER_CAMPUS_CENTER, ITER_DEFAULT_ZOOM, { duration: 0.6 })}
              title="Recenter on ITER Campus"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-semibold text-navy-900 shadow-sm hover:bg-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5 text-electric-600" />
              <span className="hidden sm:inline">Recenter ITER</span>
            </button>
            <button
              type="button"
              disabled={gpsLoading}
              onClick={handleRequestGps}
              title="Locate me with browser GPS"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-semibold text-navy-900 shadow-sm hover:bg-white transition-colors disabled:opacity-60"
            >
              <Crosshair className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden sm:inline">{gpsLoading ? 'Locating...' : 'My Location'}</span>
            </button>
          </div>

          {/* Bottom-Left Selected Location Detail Sheet */}
          {selectedLocation && (
            <div className="absolute bottom-4 left-3 right-14 z-[400] max-w-md rounded-xl border border-slate-200 bg-white/98 p-4 shadow-lg backdrop-blur-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">
                    <span style={{ color: CATEGORY_META[selectedLocation.category].textDark }}>
                      {selectedLocation.category}
                    </span>{' '}
                    ·{' '}
                    {selectedLocation.coordinateSource === 'verified'
                      ? 'Verified Campus Coordinate'
                      : 'Demonstration Marker'}
                  </p>
                  <h2 className="mt-0.5 font-display text-sm font-bold text-navy-900">
                    {selectedLocation.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLocationId(null);
                    setHighlightedRoom(null);
                  }}
                  aria-label="Close location details"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {highlightedRoom && (
                <p className="mt-1.5 text-xs font-semibold text-electric-600">
                  Located Classroom: {highlightedRoom}
                </p>
              )}

              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {selectedLocation.description}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-slate-400" />
                  <span>{selectedLocation.hours}</span>
                </span>
                <span className="font-mono tabular-nums">
                  {selectedLocation.lat.toFixed(5)}°N, {selectedLocation.lng.toFixed(5)}°E
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => handleQuickNavigateTo(selectedLocation)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-electric-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>Navigate Here</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStartMode('manual');
                    setStartLocationId(selectedLocation.id);
                    setSidebarMode('navigate');
                    setRouteResult(null);
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Set as Start
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
