import { CAMPUS_LOCATIONS, type CampusLocation } from '../data/campusLocations';

export interface RoutePoint {
  lat: number;
  lng: number;
  label: string;
  locationId?: string;
}

export interface CampusRouteResult {
  coordinates: Array<[number, number]>;
  distanceMeters: number;
  walkingMinutes: number;
  /**
   * 'osrm-actual': Real walking route fetched from OpenStreetMap OSRM pedestrian routing service.
   * 'demo-walkway': Shortest path along ITER's demonstration internal pedestrian walkway graph (not straight-line).
   */
  routeType: 'osrm-actual' | 'demo-walkway';
  routeSourceLabel: string;
  routeDisclaimer: string;
  steps: string[];
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

// ---------------------------------------------------------------------------
// Demonstration Internal Campus Pedestrian Walkway Graph
// Connects campus plazas & corridors so routes follow realistic walkways
// rather than straight-line point-to-point segments.
// ---------------------------------------------------------------------------
interface WalkwayNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  neighbors: string[];
}

const WALKWAY_NODES: WalkwayNode[] = [
  // Internal junction nodes along ITER courtyards & avenues
  {
    id: 'j-main-entry',
    name: 'Main Gate Plaza',
    lat: 20.24972,
    lng: 85.80052,
    neighbors: ['loc-admin-building', 'loc-parking', 'loc-block-a', 'j-south-spine'],
  },
  {
    id: 'j-south-spine',
    name: 'South Campus Walkway',
    lat: 20.24988,
    lng: 85.80005,
    neighbors: ['j-main-entry', 'loc-medical-centre', 'loc-girls-hostel', 'j-central-plaza'],
  },
  {
    id: 'j-central-plaza',
    name: 'Bansuri Guru Central Plaza',
    lat: 20.25032,
    lng: 85.79992,
    neighbors: [
      'j-south-spine',
      'loc-bansuri-auditorium',
      'loc-central-library',
      'loc-innovation-labs',
      'j-east-corridor',
      'j-west-corridor',
      'j-north-academic',
    ],
  },
  {
    id: 'j-east-corridor',
    name: 'Academic East Avenue (Blocks A & B)',
    lat: 20.25036,
    lng: 85.80048,
    neighbors: ['j-central-plaza', 'loc-block-a', 'loc-block-b', 'loc-amphitheatre'],
  },
  {
    id: 'j-west-corridor',
    name: 'Canteen & Block E Walkway',
    lat: 20.25052,
    lng: 85.79932,
    neighbors: ['j-central-plaza', 'loc-main-canteen', 'loc-block-e', 'loc-central-library', 'j-hostel-road'],
  },
  {
    id: 'j-north-academic',
    name: 'CSE & ECE Academic Courtyard',
    lat: 20.25092,
    lng: 85.79992,
    neighbors: ['j-central-plaza', 'loc-block-c', 'loc-block-d', 'loc-amphitheatre', 'j-sports-link', 'j-hostel-road'],
  },
  {
    id: 'j-hostel-road',
    name: 'North Hostel Avenue',
    lat: 20.25128,
    lng: 85.79935,
    neighbors: ['j-west-corridor', 'j-north-academic', 'loc-block-d', 'loc-boys-hostel'],
  },
  {
    id: 'j-sports-link',
    name: 'Sports Complex Pathway',
    lat: 20.25125,
    lng: 85.80045,
    neighbors: ['j-north-academic', 'loc-amphitheatre', 'loc-sports-ground'],
  },
];

function buildWalkwayGraph(): Map<string, { id: string; name: string; lat: number; lng: number; edges: string[] }> {
  const graph = new Map<string, { id: string; name: string; lat: number; lng: number; edges: string[] }>();

  for (const loc of CAMPUS_LOCATIONS) {
    graph.set(loc.id, {
      id: loc.id,
      name: loc.name,
      lat: loc.lat,
      lng: loc.lng,
      edges: [],
    });
  }

  for (const node of WALKWAY_NODES) {
    graph.set(node.id, {
      id: node.id,
      name: node.name,
      lat: node.lat,
      lng: node.lng,
      edges: [],
    });
  }

  // Bidirectional edges
  for (const node of WALKWAY_NODES) {
    for (const neighborId of node.neighbors) {
      const a = graph.get(node.id);
      const b = graph.get(neighborId);
      if (a && b) {
        if (!a.edges.includes(b.id)) a.edges.push(b.id);
        if (!b.edges.includes(a.id)) b.edges.push(a.id);
      }
    }
  }

  return graph;
}

function findNearestGraphNode(
  graph: Map<string, { id: string; name: string; lat: number; lng: number; edges: string[] }>,
  lat: number,
  lng: number
): string {
  let bestId = 'j-central-plaza';
  let bestDist = Infinity;
  for (const node of graph.values()) {
    const d = haversineMeters(lat, lng, node.lat, node.lng);
    if (d < bestDist) {
      bestDist = d;
      bestId = node.id;
    }
  }
  return bestId;
}

function computeDemoWalkwayRoute(start: RoutePoint, dest: CampusLocation): CampusRouteResult {
  const graph = buildWalkwayGraph();
  const startNodeId = start.locationId && graph.has(start.locationId)
    ? start.locationId
    : findNearestGraphNode(graph, start.lat, start.lng);
  const endNodeId = dest.id;

  // Dijkstra shortest path on campus pedestrian graph
  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set<string>(graph.keys());

  for (const id of graph.keys()) {
    dist.set(id, Infinity);
    prev.set(id, null);
  }
  dist.set(startNodeId, 0);

  while (unvisited.size > 0) {
    let currId: string | null = null;
    let currBest = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < currBest) {
        currBest = d;
        currId = id;
      }
    }
    if (!currId || currId === endNodeId || currBest === Infinity) break;
    unvisited.delete(currId);

    const currNode = graph.get(currId)!;
    for (const nbrId of currNode.edges) {
      if (!unvisited.has(nbrId)) continue;
      const nbr = graph.get(nbrId)!;
      const alt = currBest + haversineMeters(currNode.lat, currNode.lng, nbr.lat, nbr.lng);
      if (alt < (dist.get(nbrId) ?? Infinity)) {
        dist.set(nbrId, alt);
        prev.set(nbrId, currId);
      }
    }
  }

  const nodePath: string[] = [];
  let cursor: string | null = endNodeId;
  while (cursor) {
    nodePath.unshift(cursor);
    cursor = prev.get(cursor) ?? null;
  }

  const coordinates: Array<[number, number]> = [];
  const steps: string[] = [];

  if (!start.locationId) {
    coordinates.push([start.lat, start.lng]);
    const entryNode = graph.get(startNodeId);
    if (entryNode) {
      steps.push(`Head from ${start.label} toward ${entryNode.name}`);
    }
  }

  for (let i = 0; i < nodePath.length; i += 1) {
    const node = graph.get(nodePath[i]);
    if (!node) continue;
    coordinates.push([node.lat, node.lng]);
    if (i === 0) {
      steps.push(`Start at ${node.name}`);
    } else if (i === nodePath.length - 1) {
      steps.push(`Arrive at ${node.name}`);
    } else {
      steps.push(`Continue along ${node.name}`);
    }
  }

  let totalMeters = 0;
  for (let i = 1; i < coordinates.length; i += 1) {
    totalMeters += haversineMeters(
      coordinates[i - 1][0],
      coordinates[i - 1][1],
      coordinates[i][0],
      coordinates[i][1]
    );
  }

  // Average campus walking speed ~80 meters / min (4.8 km/h)
  const walkingMinutes = Math.max(1, Math.ceil(totalMeters / 80));

  return {
    coordinates,
    distanceMeters: Math.round(totalMeters),
    walkingMinutes,
    routeType: 'demo-walkway',
    routeSourceLabel: 'Demonstration Campus Walkway Route',
    routeDisclaimer:
      'Simulated along ITER internal courtyard walkways because OpenStreetMap does not map every interior campus footpath.',
    steps,
  };
}

/**
 * Attempts real walking navigation via OpenStreetMap's public OSRM foot routing API.
 * Falls back transparently to the ITER Demonstration Walkway Graph if OSRM is unavailable
 * or returns an overly detached off-campus detour for short intra-campus paths.
 */
export async function calculateCampusRoute(
  start: RoutePoint,
  destination: CampusLocation
): Promise<CampusRouteResult> {
  if (start.locationId && start.locationId === destination.id) {
    return {
      coordinates: [[destination.lat, destination.lng]],
      distanceMeters: 0,
      walkingMinutes: 0,
      routeType: 'demo-walkway',
      routeSourceLabel: 'Already at Destination',
      routeDisclaimer: 'Your selected starting point and destination are the same campus location.',
      steps: [`You are already at ${destination.name}.`],
    };
  }

  const directMeters = haversineMeters(start.lat, start.lng, destination.lat, destination.lng);

  // Use OSRM for external GPS starts (> 350m away) or try OSRM with a fast timeout
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const url = `https://router.project-osrm.org/route/v1/foot/${start.lng},${start.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&steps=true`;

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = (await res.json()) as {
        code?: string;
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates?: Array<[number, number]> };
          legs?: Array<{
            steps?: Array<{ name?: string; distance?: number; maneuver?: { type?: string; modifier?: string } }>;
          }>;
        }>;
      };

      const route = data.routes?.[0];
      const coords = route?.geometry?.coordinates;
      // Reject OSRM if inside campus (< 350m) and OSRM snapped both points to the same road or detoured > 4x
      const reasonableInsideCampus =
        directMeters >= 350 || (route && route.distance >= 25 && route.distance <= Math.max(450, directMeters * 3.5));

      if (data.code === 'Ok' && route && Array.isArray(coords) && coords.length >= 2 && reasonableInsideCampus) {
        const latLngCoords: Array<[number, number]> = coords.map(([lng, lat]) => [lat, lng]);
        const rawSteps = route.legs?.[0]?.steps ?? [];
        const steps = rawSteps
          .filter((s) => (s.distance ?? 0) > 5 || s.maneuver?.type === 'arrive')
          .slice(0, 6)
          .map((s) => {
            if (s.maneuver?.type === 'arrive') return `Arrive at ${destination.name}`;
            const street = s.name?.trim() ? `onto ${s.name.trim()}` : 'along mapped path';
            const distText = s.distance ? ` (${formatDistance(s.distance)})` : '';
            const action = s.maneuver?.modifier ? `Turn ${s.maneuver.modifier}` : 'Walk';
            return `${action} ${street}${distText}`;
          });

        return {
          coordinates: latLngCoords,
          distanceMeters: Math.round(route.distance),
          walkingMinutes: Math.max(1, Math.ceil(route.distance / 80)),
          routeType: 'osrm-actual',
          routeSourceLabel: 'Actual OpenStreetMap Walking Route (OSRM)',
          routeDisclaimer:
            'Calculated along mapped OpenStreetMap pedestrian roads and footpaths via OSRM.',
          steps: steps.length > 0 ? steps : [`Follow mapped footpath to ${destination.name}`],
        };
      }
    }
  } catch {
    // Graceful fallback to internal campus demonstration walkway graph
  }

  return computeDemoWalkwayRoute(start, destination);
}
