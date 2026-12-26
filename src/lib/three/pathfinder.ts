import * as THREE from "three";
import { getWallMidpoint } from "@/lib/three/geometry-builder";
import type { ObstacleBox } from "@/lib/three/furniture-factory";
import type { Opening, PlanGeometry, RoomZone, WallSegment } from "@/types/geometry";

const CELL_SIZE = 0.15; // 15cm grid resolution
const WALL_CLEARANCE_M = 0.34;
const FURNITURE_CLEARANCE_M = 0.16;
const EYE_LEVEL_Y = 1.62;
const LOOK_AT_Y = 1.18;

export interface TourPath {
  curve: THREE.CatmullRomCurve3;
  roomStops: Array<{
    roomId: string;
    label: string;
    t: number;
    focalPoint: [number, number];
  }>;
  totalLengthM: number;
  evaluateLookAt: (t: number, out: THREE.Vector3) => THREE.Vector3;
}

interface Grid {
  cols: number;
  rows: number;
  blocked: Uint8Array;
}

function toGrid(x: number, z: number, cols: number, rows: number): [number, number] {
  const c = Math.max(0, Math.min(cols - 1, Math.floor(x / CELL_SIZE)));
  const r = Math.max(0, Math.min(rows - 1, Math.floor(z / CELL_SIZE)));
  return [c, r];
}

function toWorld(c: number, r: number): [number, number] {
  return [(c + 0.5) * CELL_SIZE, (r + 0.5) * CELL_SIZE];
}

function markDisc(grid: Grid, wx: number, wz: number, radiusM: number, val: 0 | 1) {
  const radCells = Math.ceil(radiusM / CELL_SIZE);
  const [cc, cr] = toGrid(wx, wz, grid.cols, grid.rows);
  for (let dr = -radCells; dr <= radCells; dr++) {
    for (let dc = -radCells; dc <= radCells; dc++) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      if (Math.hypot(dc * CELL_SIZE, dr * CELL_SIZE) <= radiusM) {
        grid.blocked[nr * grid.cols + nc] = val;
      }
    }
  }
}

function buildOccupancyGrid(plan: PlanGeometry, obstacles: ObstacleBox[]): Grid {
  const cols = Math.max(8, Math.ceil(plan.widthM / CELL_SIZE) + 1);
  const rows = Math.max(8, Math.ceil(plan.depthM / CELL_SIZE) + 1);
  const blocked = new Uint8Array(cols * rows);
  const grid: Grid = { cols, rows, blocked };

  const wallMap = new Map<string, WallSegment>();
  plan.walls.forEach((w) => wallMap.set(w.id, w));

  // 1. Block all walls with safety clearance
  for (const w of plan.walls) {
    const dx = w.end[0] - w.start[0];
    const dz = w.end[1] - w.start[1];
    const len = Math.hypot(dx, dz);
    const steps = Math.max(2, Math.ceil(len / (CELL_SIZE * 0.5)));
    const rad = w.thicknessM / 2 + WALL_CLEARANCE_M;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      markDisc(grid, w.start[0] + dx * t, w.start[1] + dz * t, rad, 1);
    }
  }

  // 2. Block furniture bounding boxes with gentle buffer
  for (const ob of obstacles) {
    const c0 = Math.max(0, Math.floor((ob.minX - FURNITURE_CLEARANCE_M) / CELL_SIZE));
    const c1 = Math.min(cols - 1, Math.ceil((ob.maxX + FURNITURE_CLEARANCE_M) / CELL_SIZE));
    const r0 = Math.max(0, Math.floor((ob.minZ - FURNITURE_CLEARANCE_M) / CELL_SIZE));
    const r1 = Math.min(rows - 1, Math.ceil((ob.maxZ + FURNITURE_CLEARANCE_M) / CELL_SIZE));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        blocked[r * cols + c] = 1;
      }
    }
  }

  // 3. Re-carve passable interior doorways, arches & balcony sliders cleanly
  for (const op of plan.openings as Opening[]) {
    if (op.type === "window") continue;
    const w = wallMap.get(op.wallId);
    if (!w) continue;
    const [mx, mz] = getWallMidpoint(w, op);
    const dx = w.end[0] - w.start[0];
    const dz = w.end[1] - w.start[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    // Carve corridor perpendicular through the wall so A* glides dead-center through the frame
    const clearWidth = Math.max(0.28, Math.min(0.45, op.widthM * 0.34));
    for (let s = -0.65; s <= 0.65; s += 0.1) {
      markDisc(grid, mx + nx * s, mz + nz * s, clearWidth, 0);
    }
  }

  return grid;
}

function findNearestWalkable(grid: Grid, targetX: number, targetZ: number): [number, number] {
  const [sc, sr] = toGrid(targetX, targetZ, grid.cols, grid.rows);
  if (grid.blocked[sr * grid.cols + sc] === 0) return [sc, sr];

  for (let rad = 1; rad <= 16; rad++) {
    let best: [number, number] | null = null;
    let bestDist = Infinity;
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const nc = sc + dc;
        const nr = sr + dr;
        if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
        if (grid.blocked[nr * grid.cols + nc] === 0) {
          const d = Math.hypot(dc, dr);
          if (d < bestDist) {
            bestDist = d;
            best = [nc, nr];
          }
        }
      }
    }
    if (best) return best;
  }
  return [sc, sr];
}

function runAStar(
  grid: Grid,
  start: [number, number],
  goal: [number, number]
): Array<[number, number]> {
  const { cols, rows, blocked } = grid;
  const total = cols * rows;
  const idx = (c: number, r: number) => r * cols + c;
  const startIdx = idx(start[0], start[1]);
  const goalIdx = idx(goal[0], goal[1]);
  if (startIdx === goalIdx) return [toWorld(start[0], start[1])];

  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(goal[0] - start[0], goal[1] - start[1]);
  const open: number[] = [startIdx];
  inOpen[startIdx] = 1;

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  let iterations = 0;
  while (open.length > 0 && iterations < 9000) {
    iterations += 1;
    let bestPos = 0;
    let current = open[0];
    let bestF = fScore[current];
    for (let i = 1; i < open.length; i++) {
      const candidate = open[i];
      if (fScore[candidate] < bestF) {
        bestF = fScore[candidate];
        current = candidate;
        bestPos = i;
      }
    }

    if (current === goalIdx) {
      const path: Array<[number, number]> = [];
      let cur = current;
      while (cur !== -1) {
        const c = cur % cols;
        const r = Math.floor(cur / cols);
        path.push(toWorld(c, r));
        cur = cameFrom[cur];
      }
      return path.reverse();
    }

    open.splice(bestPos, 1);
    inOpen[current] = 0;
    closed[current] = 1;

    const cc = current % cols;
    const cr = Math.floor(current / cols);

    for (const [dc, dr, cost] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nIdx = idx(nc, nr);
      if (closed[nIdx] || (blocked[nIdx] === 1 && nIdx !== goalIdx)) continue;
      // Prevent corner cutting across diagonal blocked walls
      if (dc !== 0 && dr !== 0) {
        if (blocked[idx(cc + dc, cr)] === 1 || blocked[idx(cc, cr + dr)] === 1) continue;
      }

      const tentative = gScore[current] + cost;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentative;
        fScore[nIdx] = tentative + Math.hypot(goal[0] - nc, goal[1] - nr);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  // Fallback straight line if disconnected (should never happen on connected plans)
  return [toWorld(start[0], start[1]), toWorld(goal[0], goal[1])];
}

function hasLineOfSight(grid: Grid, a: [number, number], b: [number, number]): boolean {
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.max(2, Math.ceil(dist / (CELL_SIZE * 0.5)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [c, r] = toGrid(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, grid.cols, grid.rows);
    if (grid.blocked[r * grid.cols + c] === 1) return false;
  }
  return true;
}

function smoothWaypoints(grid: Grid, raw: Array<[number, number]>): Array<[number, number]> {
  if (raw.length <= 2) return raw;
  const out: Array<[number, number]> = [raw[0]];
  let i = 0;
  while (i < raw.length - 1) {
    let farthest = i + 1;
    for (let j = raw.length - 1; j > i + 1; j--) {
      if (hasLineOfSight(grid, raw[i], raw[j])) {
        farthest = j;
        break;
      }
    }
    out.push(raw[farthest]);
    i = farthest;
  }
  return out;
}

export function buildAutoTourPath(
  plan: PlanGeometry,
  obstacles: ObstacleBox[]
): TourPath | null {
  const roomMap = new Map<string, RoomZone>();
  plan.rooms.forEach((r) => roomMap.set(r.id, r));

  const orderedRooms = plan.tourOrder
    .map((id) => roomMap.get(id))
    .filter((r): r is RoomZone => Boolean(r));

  if (orderedRooms.length < 2) {
    if (plan.rooms.length < 2) return null;
    orderedRooms.push(...plan.rooms.slice(0, 5));
  }

  const grid = buildOccupancyGrid(plan, obstacles);
  const combinedPoints: Array<[number, number]> = [];
  const stopIndices: Array<{ room: RoomZone; pointIndex: number }> = [];

  for (let i = 0; i < orderedRooms.length - 1; i++) {
    const from = orderedRooms[i];
    const to = orderedRooms[i + 1];
    const startCell = findNearestWalkable(grid, from.center[0], from.center[1]);
    const endCell = findNearestWalkable(grid, to.center[0], to.center[1]);
    const segmentRaw = runAStar(grid, startCell, endCell);
    const segmentSmooth = smoothWaypoints(grid, segmentRaw);

    if (i === 0) {
      stopIndices.push({ room: from, pointIndex: 0 });
      combinedPoints.push(...segmentSmooth);
    } else {
      combinedPoints.push(...segmentSmooth.slice(1));
    }
    stopIndices.push({ room: to, pointIndex: Math.max(0, combinedPoints.length - 1) });
  }

  // Deduplicate ultra-close points so CatmullRom spline never stutters
  const vec3s: THREE.Vector3[] = [];
  const stopToVecIdx = new Map<number, number>();
  for (let i = 0; i < combinedPoints.length; i++) {
    const [wx, wz] = combinedPoints[i];
    const prev = vec3s[vec3s.length - 1];
    if (!prev || Math.hypot(wx - prev.x, wz - prev.z) >= 0.25) {
      vec3s.push(new THREE.Vector3(wx, EYE_LEVEL_Y, wz));
    }
    stopToVecIdx.set(i, vec3s.length - 1);
  }

  if (vec3s.length < 2) return null;

  const curve = new THREE.CatmullRomCurve3(vec3s, false, "centripetal", 0.45);
  const totalLengthM = curve.getLength();

  // Map each room stop to approximate curve parameter t ∈ [0,1]
  const roomStops = stopIndices.map((s) => {
    const vIdx = stopToVecIdx.get(s.pointIndex) ?? 0;
    return {
      roomId: s.room.id,
      label: s.room.label,
      t: vec3s.length > 1 ? vIdx / (vec3s.length - 1) : 0,
      focalPoint: s.room.focalPoint,
    };
  });

  const aheadPos = new THREE.Vector3();
  const curPos = new THREE.Vector3();
  const focalVec = new THREE.Vector3();

  const evaluateLookAt = (t: number, out: THREE.Vector3): THREE.Vector3 => {
    const clamped = Math.max(0, Math.min(1, t));
    curve.getPointAt(clamped, curPos);
    const lookAheadT = Math.min(1, clamped + 0.065);
    curve.getPointAt(lookAheadT, aheadPos);

    // If right at the end of the tour, keep looking gently toward final room focalPoint
    if (lookAheadT - clamped < 0.01) {
      const last = roomStops[roomStops.length - 1];
      out.set(last.focalPoint[0], LOOK_AT_Y, last.focalPoint[1]);
      return out;
    }

    // Default: look smoothly along path ahead
    out.set(aheadPos.x, EYE_LEVEL_Y - 0.16, aheadPos.z);

    // Blend softly toward current room's focal point when passing near a room stop
    for (const stop of roomStops) {
      const dt = Math.abs(clamped - stop.t);
      if (dt < 0.085) {
        const w = Math.cos(((dt / 0.085) * Math.PI) / 2) ** 2 * 0.42;
        focalVec.set(stop.focalPoint[0], LOOK_AT_Y, stop.focalPoint[1]);
        out.lerp(focalVec, w);
        break;
      }
    }

    return out;
  };

  return {
    curve,
    roomStops,
    totalLengthM,
    evaluateLookAt,
  };
}

/**
 * Computes a collision-free multi-waypoint path between ANY two world points
 * (used in Walkthrough mode so room jumps & mini-map clicks glide cleanly through doorways
 * instead of clipping through walls!).
 */
export function findWalkPath(
  plan: PlanGeometry,
  obstacles: ObstacleBox[],
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number
): THREE.Vector3[] {
  const grid = buildOccupancyGrid(plan, obstacles);
  const startCell = findNearestWalkable(grid, startX, startZ);
  const endCell = findNearestWalkable(grid, targetX, targetZ);
  const raw = runAStar(grid, startCell, endCell);
  const smooth = smoothWaypoints(grid, raw);
  return smooth.map(([x, z]) => new THREE.Vector3(x, EYE_LEVEL_Y, z));
}
