import type { KonaweBuildingLandmark } from '../data/konaweLandmarks';
import { KONAWE_CARTOON_ROADS, type RoadFeature } from '../data/konaweRoads';
import { latLonToWorldXZ, worldXZToLatLon } from './geoProjection';
import type { WorldPoint } from './landmarkRouting';

export type LeafletTravelMode = 'DRIVING' | 'WALKING';

export interface LandmarkPairMetric {
  originLabel: string;
  destinationLabel: string;
  originCoordsKey: string;
  destinationCoordsKey: string;
  travelMode: LeafletTravelMode;
  condition: 'ROUTE_EXISTS' | 'ROUTE_NOT_FOUND';
  distanceMeters: number | null;
  durationMillis: number | null;
}

export interface LeafletRoutePathResult {
  originLabel: string;
  destinationLabel: string;
  travelMode: LeafletTravelMode;
  distanceMeters: number;
  durationMillis: number;
  pathLatLng: Array<{ lat: number; lon: number }>;
  worldPoints: WorldPoint[];
  roadSummary: string[];
}

export function landmarkCoordsKey(lat: number, lon: number): string {
  return `${lat.toFixed(6)},${lon.toFixed(6)}`;
}

export function pairCacheKey(
  originLabel: string,
  originLat: number,
  originLon: number,
  destLabel: string,
  destLat: number,
  destLon: number,
  travelMode: LeafletTravelMode
): string {
  return `${originLabel}@${landmarkCoordsKey(originLat, originLon)}->${destLabel}@${landmarkCoordsKey(
    destLat,
    destLon
  )}:${travelMode}`;
}

export function formatRouteDistance(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(2)} km` : `${km.toFixed(1)} km`;
}

export function formatRouteDuration(durationMillis: number | null | undefined): string {
  if (durationMillis == null || !Number.isFinite(durationMillis)) return '—';
  const totalSec = Math.max(0, Math.round(durationMillis / 1000));
  if (totalSec < 60) return `${totalSec} dtk`;
  const totalMin = Math.round(totalSec / 60);
  if (totalMin < 60) return `${totalMin} mnt`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins === 0 ? `${hours} jam` : `${hours} j ${mins} mnt`;
}

interface FastGraphEdge {
  to: number;
  distKm: number;
  highway: string;
  roadName: string;
}

interface FastGraphNode {
  id: number;
  x: number;
  z: number;
  lat: number;
  lon: number;
  edges: FastGraphEdge[];
}

interface FastRoadSegment {
  id: number;
  roadName: string;
  highway: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  nodeA: number;
  nodeB: number;
  lenKm: number;
}

interface FastRoadGraph {
  nodes: FastGraphNode[];
  segments: FastRoadSegment[];
  segGrid: Map<string, number[]>;
  segCellSizeKm: number;
}

const SEG_GRID_CELL_KM = 0.15; // 150m spatial hash cells

const TRUCK_DRIVABLE_HIGHWAYS = new Set([
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'residential',
]);

const MAJOR_HIGHWAYS = new Set(['trunk', 'primary', 'secondary', 'tertiary']);

function cellKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

function projectPointToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { x: number; z: number; t: number; dist: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-12) {
    return { x: ax, z: az, t: 0, dist: Math.hypot(px - ax, pz - az) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const x = ax + t * abx;
  const z = az + t * abz;
  return { x, z, t, dist: Math.hypot(px - x, pz - z) };
}

function getEdgeSpeedKmh(highway: string, travelMode: LeafletTravelMode): number {
  if (travelMode === 'WALKING') {
    return 5.0;
  }
  switch (highway) {
    case 'trunk':
      return 70;
    case 'primary':
      return 58;
    case 'secondary':
      return 48;
    case 'tertiary':
      return 38;
    case 'residential':
      return 18;
    case 'service':
      return 12;
    case 'bridge':
      return 8;
    default:
      return 16;
  }
}

/**
 * Cost per km for Dijkstra:
 * - For DRIVING (Mobil / Truk), optimizes travel time + strong road-class hierarchy so trucks
 *   stay on Jalan Arteri / Provinsi / Kabupaten / Penghubung rather than cutting through village streets.
 * - For WALKING, minimizes walking distance across all streets & paths.
 */
function getEdgeCostPerKm(highway: string, travelMode: LeafletTravelMode): number {
  if (travelMode === 'WALKING') {
    switch (highway) {
      case 'bridge':
        return 3.0;
      case 'trunk':
        return 1.08;
      default:
        return 1.0;
    }
  }
  const speed = getEdgeSpeedKmh(highway, 'DRIVING');
  let hierarchyPenalty = 1.0;
  switch (highway) {
    case 'trunk':
      hierarchyPenalty = 1.0;
      break;
    case 'primary':
      hierarchyPenalty = 1.04;
      break;
    case 'secondary':
      hierarchyPenalty = 1.1;
      break;
    case 'tertiary':
      hierarchyPenalty = 1.18;
      break;
    case 'residential':
      hierarchyPenalty = 1.65;
      break;
    case 'service':
      hierarchyPenalty = 2.6;
      break;
    case 'bridge':
      hierarchyPenalty = 6.0;
      break;
    default:
      hierarchyPenalty = 2.0;
  }
  // Travel-time hours per km * hierarchy penalty
  return (1 / speed) * hierarchyPenalty;
}

/**
 * Builds a spatially-indexed, topologically-split road graph from KONAWE_CARTOON_ROADS.
 * Splits both X-intersections (crossing segments) and T-junctions (endpoints within 25m)
 * so highways, secondary roads, and village connectors connect cleanly at every intersection.
 */
function buildFastRoadGraph(roads: RoadFeature[], travelMode: LeafletTravelMode): FastRoadGraph {
  const filteredRoads =
    travelMode === 'DRIVING'
      ? roads.filter((r) => TRUCK_DRIVABLE_HIGHWAYS.has(r.highway))
      : roads;

  const nodes: FastGraphNode[] = [];
  const nodeBucket = new Map<string, number>();

  const getOrCreateNode = (x: number, z: number): number => {
    // 2m snapping bucket cleanly merges shared OSM vertices
    const key = `${Math.round(x * 500)},${Math.round(z * 500)}`;
    const hit = nodeBucket.get(key);
    if (hit !== undefined) return hit;
    const { lat, lon } = worldXZToLatLon(x, z);
    const id = nodes.length;
    nodes.push({ id, x, z, lat, lon, edges: [] });
    nodeBucket.set(key, id);
    return id;
  };

  interface RawPolyline {
    roadName: string;
    highway: string;
    nodeIds: number[];
  }

  const polylines: RawPolyline[] = [];
  for (const road of filteredRoads) {
    if (road.coords.length < 2) continue;
    const nodeIds: number[] = [];
    for (const [lon, lat] of road.coords) {
      const { x, z } = latLonToWorldXZ(lat, lon);
      const nid = getOrCreateNode(x, z);
      if (nodeIds.length === 0 || nodeIds[nodeIds.length - 1] !== nid) {
        nodeIds.push(nid);
      }
    }
    if (nodeIds.length >= 2) {
      polylines.push({
        roadName: road.name,
        highway: road.highway,
        nodeIds,
      });
    }
  }

  interface RawSeg {
    polyIdx: number;
    segIdx: number;
    na: number;
    nb: number;
  }
  const rawSegs: RawSeg[] = [];
  const rawGrid = new Map<string, number[]>();

  for (let pi = 0; pi < polylines.length; pi++) {
    const poly = polylines[pi];
    for (let si = 0; si < poly.nodeIds.length - 1; si++) {
      const na = poly.nodeIds[si];
      const nb = poly.nodeIds[si + 1];
      const a = nodes[na];
      const b = nodes[nb];
      const rSegIdx = rawSegs.length;
      rawSegs.push({ polyIdx: pi, segIdx: si, na, nb });

      const minCx = Math.floor(Math.min(a.x, b.x) / SEG_GRID_CELL_KM);
      const maxCx = Math.floor(Math.max(a.x, b.x) / SEG_GRID_CELL_KM);
      const minCz = Math.floor(Math.min(a.z, b.z) / SEG_GRID_CELL_KM);
      const maxCz = Math.floor(Math.max(a.z, b.z) / SEG_GRID_CELL_KM);

      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const ck = cellKey(cx, cz);
          let arr = rawGrid.get(ck);
          if (!arr) {
            arr = [];
            rawGrid.set(ck, arr);
          }
          arr.push(rSegIdx);
        }
      }
    }
  }

  const segSplits = new Map<string, Array<{ t: number; nodeId: number }>>();
  const recordSplit = (polyIdx: number, segIdx: number, t: number, nodeId: number) => {
    const sk = `${polyIdx}:${segIdx}`;
    let list = segSplits.get(sk);
    if (!list) {
      list = [];
      segSplits.set(sk, list);
    }
    list.push({ t, nodeId });
  };

  // 1. Split ALL X-intersections where two road segments cross each other
  const checkedSegPairs = new Set<string>();
  for (const list of rawGrid.values()) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i++) {
      const idx1 = list[i];
      const s1 = rawSegs[idx1];
      const a1 = nodes[s1.na];
      const b1 = nodes[s1.nb];
      const d1x = b1.x - a1.x;
      const d1z = b1.z - a1.z;

      for (let j = i + 1; j < list.length; j++) {
        const idx2 = list[j];
        const s2 = rawSegs[idx2];
        if (s1.polyIdx === s2.polyIdx) continue;
        if (s1.na === s2.na || s1.na === s2.nb || s1.nb === s2.na || s1.nb === s2.nb) continue;

        const pairKey = idx1 < idx2 ? `${idx1}-${idx2}` : `${idx2}-${idx1}`;
        if (checkedSegPairs.has(pairKey)) continue;
        checkedSegPairs.add(pairKey);

        const a2 = nodes[s2.na];
        const b2 = nodes[s2.nb];
        const d2x = b2.x - a2.x;
        const d2z = b2.z - a2.z;

        const denom = d1x * d2z - d1z * d2x;
        if (Math.abs(denom) < 1e-11) continue;

        const qpx = a2.x - a1.x;
        const qpz = a2.z - a1.z;
        const t = (qpx * d2z - qpz * d2x) / denom;
        const u = (qpx * d1z - qpz * d1x) / denom;

        if (t > 0.005 && t < 0.995 && u > 0.005 && u < 0.995) {
          const ix = a1.x + t * d1x;
          const iz = a1.z + t * d1z;
          const crossNodeId = getOrCreateNode(ix, iz);
          if (crossNodeId !== s1.na && crossNodeId !== s1.nb) {
            recordSplit(s1.polyIdx, s1.segIdx, t, crossNodeId);
          }
          if (crossNodeId !== s2.na && crossNodeId !== s2.nb) {
            recordSplit(s2.polyIdx, s2.segIdx, u, crossNodeId);
          }
        }
      }
    }
  }

  // 2. Snap polyline endpoints onto nearby segments (<= 25m) to close T-junctions
  // Uses the exact collinear projection node on the target segment + a short connector edge
  // so main highways keep their clean geometry without bending sideways.
  const endpointEntries: Array<{ nodeId: number; highway: string; roadName: string }> = [];
  const seenEndpoints = new Set<number>();
  for (const poly of polylines) {
    for (const epId of [poly.nodeIds[0], poly.nodeIds[poly.nodeIds.length - 1]]) {
      if (seenEndpoints.has(epId)) continue;
      seenEndpoints.add(epId);
      endpointEntries.push({ nodeId: epId, highway: poly.highway, roadName: poly.roadName });
    }
  }

  const SNAP_RADIUS_KM = 0.025;
  const junctionLinks: Array<{ na: number; nb: number; highway: string; roadName: string }> = [];

  for (const epEntry of endpointEntries) {
    const epId = epEntry.nodeId;
    const ep = nodes[epId];
    const cx = Math.floor(ep.x / SEG_GRID_CELL_KM);
    const cz = Math.floor(ep.z / SEG_GRID_CELL_KM);

    let bestSeg: RawSeg | null = null;
    let bestT = 0;
    let bestProjX = ep.x;
    let bestProjZ = ep.z;
    let bestDist = SNAP_RADIUS_KM;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = rawGrid.get(cellKey(cx + dx, cz + dz));
        if (!list) continue;
        for (const rIdx of list) {
          const seg = rawSegs[rIdx];
          if (seg.na === epId || seg.nb === epId) continue;
          const a = nodes[seg.na];
          const b = nodes[seg.nb];
          const proj = projectPointToSegment(ep.x, ep.z, a.x, a.z, b.x, b.z);
          if (proj.dist < bestDist) {
            bestDist = proj.dist;
            bestSeg = seg;
            bestT = proj.t;
            bestProjX = proj.x;
            bestProjZ = proj.z;
          }
        }
      }
    }

    if (bestSeg) {
      let targetNodeId: number;
      if (bestT <= 0.01) {
        targetNodeId = bestSeg.na;
      } else if (bestT >= 0.99) {
        targetNodeId = bestSeg.nb;
      } else {
        targetNodeId = getOrCreateNode(bestProjX, bestProjZ);
        if (targetNodeId !== bestSeg.na && targetNodeId !== bestSeg.nb) {
          recordSplit(bestSeg.polyIdx, bestSeg.segIdx, bestT, targetNodeId);
        }
      }
      if (targetNodeId !== epId) {
        junctionLinks.push({
          na: epId,
          nb: targetNodeId,
          highway: epEntry.highway,
          roadName: epEntry.roadName,
        });
      }
    }
  }

  const segments: FastRoadSegment[] = [];
  const edgeSeen = new Set<string>();

  const addGraphEdge = (na: number, nb: number, highway: string, roadName: string) => {
    if (na === nb) return;
    const a = nodes[na];
    const b = nodes[nb];
    const distKm = Math.hypot(b.x - a.x, b.z - a.z);
    if (distKm < 1e-6) return;

    const uKey = na < nb ? `${na}-${nb}:${highway}` : `${nb}-${na}:${highway}`;
    if (edgeSeen.has(uKey)) return;
    edgeSeen.add(uKey);

    a.edges.push({ to: nb, distKm, highway, roadName });
    b.edges.push({ to: na, distKm, highway, roadName });
    segments.push({
      id: segments.length,
      roadName,
      highway,
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      nodeA: na,
      nodeB: nb,
      lenKm: distKm,
    });
  };

  for (let pi = 0; pi < polylines.length; pi++) {
    const poly = polylines[pi];
    for (let si = 0; si < poly.nodeIds.length - 1; si++) {
      const na = poly.nodeIds[si];
      const nb = poly.nodeIds[si + 1];
      const splits = segSplits.get(`${pi}:${si}`);
      if (!splits || splits.length === 0) {
        addGraphEdge(na, nb, poly.highway, poly.roadName);
      } else {
        const ordered = [...splits].sort((u, v) => u.t - v.t);
        let prevId = na;
        for (const sp of ordered) {
          addGraphEdge(prevId, sp.nodeId, poly.highway, poly.roadName);
          prevId = sp.nodeId;
        }
        addGraphEdge(prevId, nb, poly.highway, poly.roadName);
      }
    }
  }

  for (const link of junctionLinks) {
    addGraphEdge(link.na, link.nb, link.highway, link.roadName);
  }

  // 3. Bridge any disconnected sub-networks via spatial grid nearest-node lookup
  const compId = new Int32Array(nodes.length).fill(-1);
  const compMembers: number[][] = [];
  for (let i = 0; i < nodes.length; i++) {
    if (compId[i] !== -1) continue;
    const cid = compMembers.length;
    const members: number[] = [];
    const queue = [i];
    compId[i] = cid;
    let qHead = 0;
    while (qHead < queue.length) {
      const u = queue[qHead++];
      members.push(u);
      for (const e of nodes[u].edges) {
        if (compId[e.to] === -1) {
          compId[e.to] = cid;
          queue.push(e.to);
        }
      }
    }
    compMembers.push(members);
  }

  if (compMembers.length > 1) {
    let mainCid = 0;
    for (let cid = 1; cid < compMembers.length; cid++) {
      if (compMembers[cid].length > compMembers[mainCid].length) {
        mainCid = cid;
      }
    }

    const NODE_GRID_KM = 0.4;
    const mainNodeGrid = new Map<string, number[]>();
    const addNodeToMainGrid = (nid: number) => {
      const n = nodes[nid];
      const ck = cellKey(Math.floor(n.x / NODE_GRID_KM), Math.floor(n.z / NODE_GRID_KM));
      let arr = mainNodeGrid.get(ck);
      if (!arr) {
        arr = [];
        mainNodeGrid.set(ck, arr);
      }
      arr.push(nid);
    };

    for (const nid of compMembers[mainCid]) {
      addNodeToMainGrid(nid);
    }

    const otherCids = compMembers
      .map((m, cid) => ({ cid, size: m.length }))
      .filter((x) => x.cid !== mainCid)
      .sort((a, b) => b.size - a.size);

    for (const { cid } of otherCids) {
      const members = compMembers[cid];
      let bestU = -1;
      let bestV = -1;
      let bestDistSq = Infinity;

      const step = members.length > 24 ? Math.ceil(members.length / 24) : 1;
      for (let mi = 0; mi < members.length; mi += step) {
        const u = members[mi];
        const nu = nodes[u];
        const cx = Math.floor(nu.x / NODE_GRID_KM);
        const cz = Math.floor(nu.z / NODE_GRID_KM);

        let ring = 0;
        let foundInRing = false;
        while (ring <= 24) {
          for (let dx = -ring; dx <= ring; dx++) {
            for (let dz = -ring; dz <= ring; dz++) {
              if (ring > 0 && Math.abs(dx) < ring && Math.abs(dz) < ring) continue;
              const bucket = mainNodeGrid.get(cellKey(cx + dx, cz + dz));
              if (!bucket) continue;
              for (const v of bucket) {
                const nv = nodes[v];
                const dSq = (nu.x - nv.x) * (nu.x - nv.x) + (nu.z - nv.z) * (nu.z - nv.z);
                if (dSq < bestDistSq) {
                  bestDistSq = dSq;
                  bestU = u;
                  bestV = v;
                  foundInRing = true;
                }
              }
            }
          }
          if (foundInRing) {
            const nextRing = ring + 1;
            for (let dx = -nextRing; dx <= nextRing; dx++) {
              for (let dz = -nextRing; dz <= nextRing; dz++) {
                if (Math.abs(dx) < nextRing && Math.abs(dz) < nextRing) continue;
                const bucket = mainNodeGrid.get(cellKey(cx + dx, cz + dz));
                if (!bucket) continue;
                for (const v of bucket) {
                  const nv = nodes[v];
                  const dSq = (nu.x - nv.x) * (nu.x - nv.x) + (nu.z - nv.z) * (nu.z - nv.z);
                  if (dSq < bestDistSq) {
                    bestDistSq = dSq;
                    bestU = u;
                    bestV = v;
                  }
                }
              }
            }
            break;
          }
          ring++;
        }
      }

      if (bestU !== -1 && bestV !== -1) {
        addGraphEdge(bestU, bestV, 'bridge', 'Jalan Penghubung Jaringan');
        for (const nid of members) {
          addNodeToMainGrid(nid);
        }
      }
    }
  }

  // 4. Build final segment spatial grid for fast landmark snapping
  const segGrid = new Map<string, number[]>();
  for (const seg of segments) {
    const minCx = Math.floor(Math.min(seg.ax, seg.bx) / SEG_GRID_CELL_KM);
    const maxCx = Math.floor(Math.max(seg.ax, seg.bx) / SEG_GRID_CELL_KM);
    const minCz = Math.floor(Math.min(seg.az, seg.bz) / SEG_GRID_CELL_KM);
    const maxCz = Math.floor(Math.max(seg.az, seg.bz) / SEG_GRID_CELL_KM);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const ck = cellKey(cx, cz);
        let arr = segGrid.get(ck);
        if (!arr) {
          arr = [];
          segGrid.set(ck, arr);
        }
        arr.push(seg.id);
      }
    }
  }

  return { nodes, segments, segGrid, segCellSizeKm: SEG_GRID_CELL_KM };
}

const graphCache: Partial<Record<LeafletTravelMode, FastRoadGraph>> = {};
function getFastRoadGraph(travelMode: LeafletTravelMode): FastRoadGraph {
  let g = graphCache[travelMode];
  if (!g) {
    g = buildFastRoadGraph(KONAWE_CARTOON_ROADS, travelMode);
    graphCache[travelMode] = g;
  }
  return g;
}

interface LandmarkRoadSnap {
  lx: number;
  lz: number;
  jx: number;
  jz: number;
  accessDistKm: number;
  seg: FastRoadSegment;
}

function snapLandmarkToRoad(
  graph: FastRoadGraph,
  lm: KonaweBuildingLandmark,
  travelMode: LeafletTravelMode
): LandmarkRoadSnap | null {
  if (graph.segments.length === 0) return null;
  const { x: lx, z: lz } = latLonToWorldXZ(lm.lat, lm.lon);
  const cx = Math.floor(lx / graph.segCellSizeKm);
  const cz = Math.floor(lz / graph.segCellSizeKm);

  let bestAnyDist = Infinity;
  let bestAnyX = lx;
  let bestAnyZ = lz;
  let bestAnySeg: FastRoadSegment | null = null;

  let bestMajorDist = Infinity;
  let bestMajorX = lx;
  let bestMajorZ = lz;
  let bestMajorSeg: FastRoadSegment | null = null;

  const seenSeg = new Set<number>();

  for (let ring = 0; ring <= 24; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dz = -ring; dz <= ring; dz++) {
        if (ring > 0 && Math.abs(dx) < ring && Math.abs(dz) < ring) continue;
        const list = graph.segGrid.get(cellKey(cx + dx, cz + dz));
        if (!list) continue;
        for (const sid of list) {
          if (seenSeg.has(sid)) continue;
          seenSeg.add(sid);
          const seg = graph.segments[sid];
          if (seg.highway === 'bridge') continue;
          const proj = projectPointToSegment(lx, lz, seg.ax, seg.az, seg.bx, seg.bz);
          if (proj.dist < bestAnyDist) {
            bestAnyDist = proj.dist;
            bestAnyX = proj.x;
            bestAnyZ = proj.z;
            bestAnySeg = seg;
          }
          if (MAJOR_HIGHWAYS.has(seg.highway) && proj.dist < bestMajorDist) {
            bestMajorDist = proj.dist;
            bestMajorX = proj.x;
            bestMajorZ = proj.z;
            bestMajorSeg = seg;
          }
        }
      }
    }

    if (
      bestAnySeg &&
      bestAnyDist <= ring * graph.segCellSizeKm &&
      (travelMode === 'WALKING' || bestMajorSeg || ring >= 3)
    ) {
      break;
    }
  }

  if (!bestAnySeg) {
    for (const seg of graph.segments) {
      if (seg.highway === 'bridge') continue;
      const proj = projectPointToSegment(lx, lz, seg.ax, seg.az, seg.bx, seg.bz);
      if (proj.dist < bestAnyDist) {
        bestAnyDist = proj.dist;
        bestAnyX = proj.x;
        bestAnyZ = proj.z;
        bestAnySeg = seg;
      }
      if (MAJOR_HIGHWAYS.has(seg.highway) && proj.dist < bestMajorDist) {
        bestMajorDist = proj.dist;
        bestMajorX = proj.x;
        bestMajorZ = proj.z;
        bestMajorSeg = seg;
      }
    }
  }

  // In DRIVING mode, connect directly to a nearby main road (trunk/primary/secondary/tertiary)
  // if it is close enough to avoid detours through minor residential lanes
  if (
    travelMode === 'DRIVING' &&
    bestMajorSeg &&
    bestMajorDist <= bestAnyDist * 1.35 + 0.08
  ) {
    return {
      lx,
      lz,
      jx: bestMajorX,
      jz: bestMajorZ,
      accessDistKm: bestMajorDist,
      seg: bestMajorSeg,
    };
  }

  if (!bestAnySeg) return null;
  return {
    lx,
    lz,
    jx: bestAnyX,
    jz: bestAnyZ,
    accessDistKm: bestAnyDist,
    seg: bestAnySeg,
  };
}

interface DijkstraState {
  cost: Float64Array;
  realDistKm: Float64Array;
  durationHours: Float64Array;
  prevNode: Int32Array;
  prevHighway: string[];
  prevRoadName: string[];
}

function runSingleSourceDijkstra(
  graph: FastRoadGraph,
  origSnap: LandmarkRoadSnap,
  travelMode: LeafletTravelMode
): DijkstraState {
  const n = graph.nodes.length;
  const cost = new Float64Array(n).fill(Infinity);
  const realDistKm = new Float64Array(n).fill(Infinity);
  const durationHours = new Float64Array(n).fill(Infinity);
  const prevNode = new Int32Array(n).fill(-1);
  const prevHighway = new Array<string>(n).fill('');
  const prevRoadName = new Array<string>(n).fill('');
  const visited = new Uint8Array(n);

  const heapCost: number[] = [];
  const heapId: number[] = [];

  const push = (c: number, id: number) => {
    heapCost.push(c);
    heapId.push(id);
    let idx = heapCost.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (heapCost[parent] <= heapCost[idx]) break;
      const tc = heapCost[parent];
      heapCost[parent] = heapCost[idx];
      heapCost[idx] = tc;
      const ti = heapId[parent];
      heapId[parent] = heapId[idx];
      heapId[idx] = ti;
      idx = parent;
    }
  };

  const pop = (): number => {
    const top = heapId[0];
    const lastC = heapCost.pop()!;
    const lastId = heapId.pop()!;
    if (heapCost.length > 0) {
      heapCost[0] = lastC;
      heapId[0] = lastId;
      let idx = 0;
      const len = heapCost.length;
      while (true) {
        let smallest = idx;
        const left = 2 * idx + 1;
        const right = 2 * idx + 2;
        if (left < len && heapCost[left] < heapCost[smallest]) smallest = left;
        if (right < len && heapCost[right] < heapCost[smallest]) smallest = right;
        if (smallest === idx) break;
        const tc = heapCost[idx];
        heapCost[idx] = heapCost[smallest];
        heapCost[smallest] = tc;
        const ti = heapId[idx];
        heapId[idx] = heapId[smallest];
        heapId[smallest] = ti;
        idx = smallest;
      }
    }
    return top;
  };

  const entryCostPerKm = getEdgeCostPerKm(origSnap.seg.highway, travelMode);
  const entrySpeed = getEdgeSpeedKmh(origSnap.seg.highway, travelMode);

  const seed = (nid: number) => {
    const node = graph.nodes[nid];
    const d = Math.hypot(node.x - origSnap.jx, node.z - origSnap.jz);
    const c = d * entryCostPerKm;
    if (c < cost[nid]) {
      cost[nid] = c;
      realDistKm[nid] = d;
      durationHours[nid] = d / entrySpeed;
      prevNode[nid] = -1;
      prevHighway[nid] = origSnap.seg.highway;
      prevRoadName[nid] = origSnap.seg.roadName;
      push(c, nid);
    }
  };

  seed(origSnap.seg.nodeA);
  seed(origSnap.seg.nodeB);

  while (heapCost.length > 0) {
    const u = pop();
    if (visited[u]) continue;
    visited[u] = 1;

    const uCost = cost[u];
    const uDist = realDistKm[u];
    const uDur = durationHours[u];
    const edges = graph.nodes[u].edges;

    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (visited[e.to]) continue;
      const altCost = uCost + e.distKm * getEdgeCostPerKm(e.highway, travelMode);
      if (altCost < cost[e.to]) {
        cost[e.to] = altCost;
        realDistKm[e.to] = uDist + e.distKm;
        durationHours[e.to] = uDur + e.distKm / getEdgeSpeedKmh(e.highway, travelMode);
        prevNode[e.to] = u;
        prevHighway[e.to] = e.highway;
        prevRoadName[e.to] = e.roadName;
        push(altCost, e.to);
      }
    }
  }

  return { cost, realDistKm, durationHours, prevNode, prevHighway, prevRoadName };
}

function summarizeRoadNames(names: string[]): string[] {
  const result: string[] = [];
  for (const name of names) {
    if (!name || name === 'Jalan Penghubung Jaringan') continue;
    if (result[result.length - 1] !== name) {
      result.push(name);
    }
  }
  return result.slice(0, 6);
}

// Session caches keyed by coordinates + travel mode
const pairMetricStore = new Map<string, LandmarkPairMetric>();
const routePathStore = new Map<string, LeafletRoutePathResult>();

export function getCachedPairMetric(
  origin: KonaweBuildingLandmark,
  dest: KonaweBuildingLandmark,
  travelMode: LeafletTravelMode
): LandmarkPairMetric | null {
  return (
    pairMetricStore.get(
      pairCacheKey(origin.label, origin.lat, origin.lon, dest.label, dest.lat, dest.lon, travelMode)
    ) ?? null
  );
}

export function getCachedMetricsForOrigin(
  origin: KonaweBuildingLandmark,
  destinations: KonaweBuildingLandmark[],
  travelMode: LeafletTravelMode
): Record<string, LandmarkPairMetric> {
  const result: Record<string, LandmarkPairMetric> = {};
  for (const dest of destinations) {
    const hit = getCachedPairMetric(origin, dest, travelMode);
    if (hit) {
      result[dest.label] = hit;
    }
  }
  return result;
}

export function getCachedRoutePath(
  origin: KonaweBuildingLandmark,
  dest: KonaweBuildingLandmark,
  travelMode: LeafletTravelMode
): LeafletRoutePathResult | null {
  return (
    routePathStore.get(
      pairCacheKey(origin.label, origin.lat, origin.lon, dest.label, dest.lat, dest.lon, travelMode)
    ) ?? null
  );
}

/**
 * Computes the optimal road route along the Leaflet/OSM network between two landmarks.
 */
export function computeLeafletRouteBetweenLandmarks(
  origin: KonaweBuildingLandmark,
  destination: KonaweBuildingLandmark,
  travelMode: LeafletTravelMode
): LeafletRoutePathResult | null {
  const key = pairCacheKey(
    origin.label,
    origin.lat,
    origin.lon,
    destination.label,
    destination.lat,
    destination.lon,
    travelMode
  );
  const cached = routePathStore.get(key);
  if (cached) return cached;

  const graph = getFastRoadGraph(travelMode);
  const origSnap = snapLandmarkToRoad(graph, origin, travelMode);
  const destSnap = snapLandmarkToRoad(graph, destination, travelMode);
  if (!origSnap || !destSnap) return null;

  const accessSpeed = travelMode === 'WALKING' ? 5.0 : 18.0;
  const accessDurHrs = (origSnap.accessDistKm + destSnap.accessDistKm) / accessSpeed;

  let worldPoints: WorldPoint[] = [];
  let roadDistKm = 0;
  let roadDurHrs = 0;
  const roadNames: string[] = [origSnap.seg.roadName];

  const sameSegment =
    origSnap.seg.id === destSnap.seg.id ||
    (origSnap.seg.nodeA === destSnap.seg.nodeA && origSnap.seg.nodeB === destSnap.seg.nodeB) ||
    (origSnap.seg.nodeA === destSnap.seg.nodeB && origSnap.seg.nodeB === destSnap.seg.nodeA);

  if (sameSegment) {
    const segDistKm = Math.hypot(destSnap.jx - origSnap.jx, destSnap.jz - origSnap.jz);
    roadDistKm = segDistKm;
    roadDurHrs = segDistKm / getEdgeSpeedKmh(origSnap.seg.highway, travelMode);
    worldPoints = [
      { x: origSnap.lx, z: origSnap.lz },
      { x: origSnap.jx, z: origSnap.jz },
      { x: destSnap.jx, z: destSnap.jz },
      { x: destSnap.lx, z: destSnap.lz },
    ];
  } else {
    const dijkstra = runSingleSourceDijkstra(graph, origSnap, travelMode);
    const exitCostPerKm = getEdgeCostPerKm(destSnap.seg.highway, travelMode);
    const exitSpeed = getEdgeSpeedKmh(destSnap.seg.highway, travelMode);

    const nodeA = graph.nodes[destSnap.seg.nodeA];
    const nodeB = graph.nodes[destSnap.seg.nodeB];
    const dToA = Math.hypot(destSnap.jx - nodeA.x, destSnap.jz - nodeA.z);
    const dToB = Math.hypot(destSnap.jx - nodeB.x, destSnap.jz - nodeB.z);

    const candA = dijkstra.cost[destSnap.seg.nodeA] + dToA * exitCostPerKm;
    const candB = dijkstra.cost[destSnap.seg.nodeB] + dToB * exitCostPerKm;
    const bestEndNode = candA <= candB ? destSnap.seg.nodeA : destSnap.seg.nodeB;
    const endSegDist = candA <= candB ? dToA : dToB;

    if (!Number.isFinite(Math.min(candA, candB))) {
      return null;
    }

    roadDistKm = dijkstra.realDistKm[bestEndNode] + endSegDist;
    roadDurHrs = dijkstra.durationHours[bestEndNode] + endSegDist / exitSpeed;

    const revNodes: number[] = [];
    const revNames: string[] = [];
    let cur = bestEndNode;
    while (cur !== -1) {
      revNodes.push(cur);
      if (dijkstra.prevRoadName[cur]) {
        revNames.push(dijkstra.prevRoadName[cur]);
      }
      cur = dijkstra.prevNode[cur];
    }
    revNodes.reverse();
    revNames.reverse();
    roadNames.push(...revNames, destSnap.seg.roadName);

    worldPoints = [{ x: origSnap.lx, z: origSnap.lz }, { x: origSnap.jx, z: origSnap.jz }];
    for (const nid of revNodes) {
      worldPoints.push({ x: graph.nodes[nid].x, z: graph.nodes[nid].z });
    }
    worldPoints.push({ x: destSnap.jx, z: destSnap.jz }, { x: destSnap.lx, z: destSnap.lz });
  }

  // Deduplicate near-identical consecutive points
  const cleanWorldPoints: WorldPoint[] = [];
  for (const pt of worldPoints) {
    const prev = cleanWorldPoints[cleanWorldPoints.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.z - prev.z) > 1e-4) {
      cleanWorldPoints.push(pt);
    }
  }
  if (cleanWorldPoints.length < 2) {
    cleanWorldPoints.push({ x: destSnap.lx, z: destSnap.lz });
  }

  const pathLatLng = cleanWorldPoints.map((pt) => worldXZToLatLon(pt.x, pt.z));
  const totalDistMeters = Math.round((origSnap.accessDistKm + roadDistKm + destSnap.accessDistKm) * 1000);
  const totalDurationMillis = Math.round((accessDurHrs + roadDurHrs) * 3600 * 1000);

  const result: LeafletRoutePathResult = {
    originLabel: origin.label,
    destinationLabel: destination.label,
    travelMode,
    distanceMeters: totalDistMeters,
    durationMillis: totalDurationMillis,
    pathLatLng,
    worldPoints: cleanWorldPoints,
    roadSummary: summarizeRoadNames(roadNames),
  };

  routePathStore.set(key, result);
  pairMetricStore.set(key, {
    originLabel: origin.label,
    destinationLabel: destination.label,
    originCoordsKey: landmarkCoordsKey(origin.lat, origin.lon),
    destinationCoordsKey: landmarkCoordsKey(destination.lat, destination.lon),
    travelMode,
    condition: 'ROUTE_EXISTS',
    distanceMeters: totalDistMeters,
    durationMillis: totalDurationMillis,
  });

  return result;
}

/**
 * Computes optimal road-network distances & durations from one origin landmark
 * to every other landmark in a single Dijkstra pass.
 */
export function computeLeafletMetricsFromOrigin(
  origin: KonaweBuildingLandmark,
  destinations: KonaweBuildingLandmark[],
  travelMode: LeafletTravelMode
): Record<string, LandmarkPairMetric> {
  const graph = getFastRoadGraph(travelMode);
  const origSnap = snapLandmarkToRoad(graph, origin, travelMode);
  const accessSpeed = travelMode === 'WALKING' ? 5.0 : 18.0;
  const origCoordsKey = landmarkCoordsKey(origin.lat, origin.lon);

  const out: Record<string, LandmarkPairMetric> = {};
  const uncachedDests: KonaweBuildingLandmark[] = [];

  for (const dest of destinations) {
    if (dest.label === origin.label) {
      out[dest.label] = {
        originLabel: origin.label,
        destinationLabel: dest.label,
        originCoordsKey: origCoordsKey,
        destinationCoordsKey: landmarkCoordsKey(dest.lat, dest.lon),
        travelMode,
        condition: 'ROUTE_EXISTS',
        distanceMeters: 0,
        durationMillis: 0,
      };
      continue;
    }
    const hit = getCachedPairMetric(origin, dest, travelMode);
    if (hit) {
      out[dest.label] = hit;
    } else {
      uncachedDests.push(dest);
    }
  }

  if (uncachedDests.length === 0 || !origSnap) {
    return out;
  }

  const dijkstra = runSingleSourceDijkstra(graph, origSnap, travelMode);

  for (const dest of uncachedDests) {
    const destSnap = snapLandmarkToRoad(graph, dest, travelMode);
    const destCoordsKey = landmarkCoordsKey(dest.lat, dest.lon);
    const pk = pairCacheKey(
      origin.label,
      origin.lat,
      origin.lon,
      dest.label,
      dest.lat,
      dest.lon,
      travelMode
    );

    if (!destSnap) {
      const notFound: LandmarkPairMetric = {
        originLabel: origin.label,
        destinationLabel: dest.label,
        originCoordsKey: origCoordsKey,
        destinationCoordsKey: destCoordsKey,
        travelMode,
        condition: 'ROUTE_NOT_FOUND',
        distanceMeters: null,
        durationMillis: null,
      };
      pairMetricStore.set(pk, notFound);
      out[dest.label] = notFound;
      continue;
    }

    const sameSeg =
      origSnap.seg.id === destSnap.seg.id ||
      (origSnap.seg.nodeA === destSnap.seg.nodeA && origSnap.seg.nodeB === destSnap.seg.nodeB) ||
      (origSnap.seg.nodeA === destSnap.seg.nodeB && origSnap.seg.nodeB === destSnap.seg.nodeA);

    let roadDistKm = 0;
    let roadDurHrs = 0;

    if (sameSeg) {
      roadDistKm = Math.hypot(destSnap.jx - origSnap.jx, destSnap.jz - origSnap.jz);
      roadDurHrs = roadDistKm / getEdgeSpeedKmh(origSnap.seg.highway, travelMode);
    } else {
      const exitCostPerKm = getEdgeCostPerKm(destSnap.seg.highway, travelMode);
      const exitSpeed = getEdgeSpeedKmh(destSnap.seg.highway, travelMode);
      const nodeA = graph.nodes[destSnap.seg.nodeA];
      const nodeB = graph.nodes[destSnap.seg.nodeB];
      const dToA = Math.hypot(destSnap.jx - nodeA.x, destSnap.jz - nodeA.z);
      const dToB = Math.hypot(destSnap.jx - nodeB.x, destSnap.jz - nodeB.z);
      const candA = dijkstra.cost[destSnap.seg.nodeA] + dToA * exitCostPerKm;
      const candB = dijkstra.cost[destSnap.seg.nodeB] + dToB * exitCostPerKm;
      const bestNode = candA <= candB ? destSnap.seg.nodeA : destSnap.seg.nodeB;
      const endSegDist = candA <= candB ? dToA : dToB;

      if (!Number.isFinite(Math.min(candA, candB))) {
        const notFound: LandmarkPairMetric = {
          originLabel: origin.label,
          destinationLabel: dest.label,
          originCoordsKey: origCoordsKey,
          destinationCoordsKey: destCoordsKey,
          travelMode,
          condition: 'ROUTE_NOT_FOUND',
          distanceMeters: null,
          durationMillis: null,
        };
        pairMetricStore.set(pk, notFound);
        out[dest.label] = notFound;
        continue;
      }

      roadDistKm = dijkstra.realDistKm[bestNode] + endSegDist;
      roadDurHrs = dijkstra.durationHours[bestNode] + endSegDist / exitSpeed;
    }

    const totalDistMeters = Math.round((origSnap.accessDistKm + roadDistKm + destSnap.accessDistKm) * 1000);
    const accessDurHrs = (origSnap.accessDistKm + destSnap.accessDistKm) / accessSpeed;
    const totalDurationMillis = Math.round((accessDurHrs + roadDurHrs) * 3600 * 1000);

    const metric: LandmarkPairMetric = {
      originLabel: origin.label,
      destinationLabel: dest.label,
      originCoordsKey: origCoordsKey,
      destinationCoordsKey: destCoordsKey,
      travelMode,
      condition: 'ROUTE_EXISTS',
      distanceMeters: totalDistMeters,
      durationMillis: totalDurationMillis,
    };
    pairMetricStore.set(pk, metric);
    out[dest.label] = metric;
  }

  return out;
}

/**
 * Computes the complete N x N landmark matrix along the Leaflet road network.
 */
export function computeLeafletFullMatrix(
  landmarks: KonaweBuildingLandmark[],
  travelMode: LeafletTravelMode
): number {
  for (const origin of landmarks) {
    computeLeafletMetricsFromOrigin(origin, landmarks, travelMode);
  }
  return landmarks.length * landmarks.length;
}
