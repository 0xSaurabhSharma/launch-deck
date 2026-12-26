import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  PlanGeometrySchema,
  ProjectExtractionSchema,
  RoomTypeSchema,
  normalizePlanGeometry,
  type ProjectExtractionResult,
} from "@/lib/extraction/schemas";
import { EMERALD_2BHK_PLAN } from "@/lib/seed-demo";
import {
  polygonAreaSqM,
  polygonCentroid,
  sqMToSqFt,
  stripEnvComment,
} from "@/lib/utils";
import type {
  Opening,
  OpeningType,
  PlanGeometry,
  RoomType,
  RoomZone,
  WallSegment,
} from "@/types/geometry";

export interface UploadedInlinePart {
  name: string;
  mimeType: string;
  buffer: Buffer;
  role: "brochure" | "floor_plan" | "photo" | "logo" | "voice_note";
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = stripEnvComment(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment.");
  }
  return new GoogleGenAI({ apiKey });
}

function toJsonSchemaClean(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

function normalizeAudioMime(mimeType: string, name: string): string {
  const lower = (mimeType || "").toLowerCase();
  if (lower.startsWith("audio/")) return lower.split(";")[0];
  const ext = name.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "mp3":
      return "audio/mp3";
    case "wav":
      return "audio/wav";
    case "m4a":
      return "audio/mp4";
    case "ogg":
    case "opus":
      return "audio/ogg";
    case "webm":
      return "audio/webm";
    default:
      return "audio/webm";
  }
}

function normalizeDocMime(mimeType: string, name: string): string {
  const lower = (mimeType || "").toLowerCase().split(";")[0];
  if (lower === "application/pdf" || lower.startsWith("image/")) return lower;
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

/**
 * Stage 1 Schema: Gemini is dramatically more accurate at identifying EVERY labeled room
 * using 0..1000 normalized bounding boxes + exact connections than guessing raw meter wall graphs!
 */
const AnnotatedFloorPlanSchema = z.object({
  unitLabel: z.string().default("Extracted Floor Plan"),
  estimatedWidthM: z
    .number()
    .describe("Total horizontal span of the floor plan crop bounding box in meters (from printed ft/in dimensions, 1 ft = 0.3048 m)."),
  estimatedDepthM: z
    .number()
    .describe("Total vertical span of the floor plan crop bounding box in meters."),
  ceilingHeightM: z.number().default(3.05),
  rooms: z
    .array(
      z.object({
        id: z.string().describe("Unique snake_case id e.g. r_study, r_guest_1, r_bath_1"),
        label: z.string().describe("Exact annotated room name printed on plan, e.g. 'Guest #1', 'Theater Room', 'Master Bed'"),
        type: RoomTypeSchema,
        box: z
          .tuple([z.number(), z.number(), z.number(), z.number()])
          .describe("[xmin, ymin, xmax, ymax] in 0..1000 normalized coordinates across the ENTIRE image"),
        printedAreaSqFt: z.number().nullable().optional(),
      })
    )
    .min(1),
  connections: z
    .array(
      z.object({
        fromRoomId: z.string(),
        toRoomId: z.string().nullable().describe("Other room id, or null if opening goes to exterior"),
        type: z.enum(["door", "window", "balcony_slider", "arch"]),
        exteriorSide: z.enum(["N", "S", "E", "W"]).nullable().optional(),
      })
    )
    .default([]),
});

type AnnotatedFloorPlan = z.infer<typeof AnnotatedFloorPlanSchema>;

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Snap near-aligned room box coordinates together so touching rooms share IDENTICAL
 * boundary lines (watertight walls with zero gaps or double walls!).
 */
function snapAxisValues(values: number[], tol = 0.32): (v: number) => number {
  const sorted = [...values].sort((a, b) => a - b);
  const clusters: number[][] = [];
  for (const v of sorted) {
    const last = clusters[clusters.length - 1];
    if (!last || v - last[last.length - 1] > tol) {
      clusters.push([v]);
    } else {
      last.push(v);
    }
  }
  const anchors = clusters.map((c) => r2(c.reduce((s, x) => s + x, 0) / c.length));
  return (v: number) => {
    let best = anchors[0] ?? v;
    let bestD = Infinity;
    for (const a of anchors) {
      const d = Math.abs(v - a);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  };
}

interface RectRoom {
  id: string;
  label: string;
  type: RoomType;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  printedAreaSqFt?: number | null;
}

/**
 * Stage 2 Deterministic Geometric Compiler:
 * Converts annotated normalized room rectangles + connections into watertight
 * orthogonal metric WallSegments, Openings guaranteed to sit on valid wallIds,
 * RoomZones, and a logical tourOrder!
 */
export function compileAnnotatedPlanToGeometry(raw: AnnotatedFloorPlan): PlanGeometry {
  // Compute tight image-space crop bounds of the detected rooms
  let minU = Infinity;
  let minV = Infinity;
  let maxU = -Infinity;
  let maxV = -Infinity;
  for (const rm of raw.rooms) {
    const [x1, y1, x2, y2] = rm.box;
    minU = Math.min(minU, Math.min(x1, x2));
    minV = Math.min(minV, Math.min(y1, y2));
    maxU = Math.max(maxU, Math.max(x1, x2));
    maxV = Math.max(maxV, Math.max(y1, y2));
  }
  const spanU = Math.max(50, maxU - minU);
  const spanV = Math.max(50, maxV - minV);

  // Use aspect ratio of crop with realistic Indian/estate scale clamping
  const widthM = Math.max(6, Math.min(45, raw.estimatedWidthM || 14));
  const depthM = Math.max(5, Math.min(40, raw.estimatedDepthM || widthM * (spanV / spanU)));

  // Project rooms to metric coordinates
  const projected: RectRoom[] = raw.rooms
    .map((rm, idx) => {
      const bx1 = Math.min(rm.box[0], rm.box[2]);
      const by1 = Math.min(rm.box[1], rm.box[3]);
      const bx2 = Math.max(rm.box[0], rm.box[2]);
      const by2 = Math.max(rm.box[1], rm.box[3]);
      return {
        id: rm.id || `r_${idx + 1}`,
        label: rm.label.trim() || rm.type,
        type: rm.type as RoomType,
        x1: ((bx1 - minU) / spanU) * widthM,
        z1: ((by1 - minV) / spanV) * depthM,
        x2: ((bx2 - minU) / spanU) * widthM,
        z2: ((by2 - minV) / spanV) * depthM,
        printedAreaSqFt: rm.printedAreaSqFt,
      };
    })
    .filter((rm) => rm.x2 - rm.x1 >= 0.45 && rm.z2 - rm.z1 >= 0.45);

  // Snap nearly-touching room edges into clean shared grid coordinates!
  const snapTolX = Math.max(0.28, widthM * 0.025);
  const snapTolZ = Math.max(0.28, depthM * 0.025);
  const snapX = snapAxisValues(
    projected.flatMap((rm) => [rm.x1, rm.x2]),
    snapTolX
  );
  const snapZ = snapAxisValues(
    projected.flatMap((rm) => [rm.z1, rm.z2]),
    snapTolZ
  );

  // Unique sorted edge coordinates for clean subdivision
  const rooms: RectRoom[] = [];
  const seenIds = new Set<string>();
  for (const rm of projected) {
    let id = rm.id;
    let c = 2;
    while (seenIds.has(id)) {
      id = `${rm.id}_${c++}`;
    }
    seenIds.add(id);
    const x1 = r2(snapX(rm.x1));
    const x2 = r2(snapX(rm.x2));
    const z1 = r2(snapZ(rm.z1));
    const z2 = r2(snapZ(rm.z2));
    if (x2 - x1 < 0.5 || z2 - z1 < 0.5) continue;
    rooms.push({ ...rm, id, x1, z1, x2, z2 });
  }

  // Re-origin to (0,0)
  let ox = Infinity;
  let oz = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const rm of rooms) {
    ox = Math.min(ox, rm.x1);
    oz = Math.min(oz, rm.z1);
    maxX = Math.max(maxX, rm.x2);
    maxZ = Math.max(maxZ, rm.z2);
  }
  rooms.forEach((rm) => {
    rm.x1 = r2(rm.x1 - ox);
    rm.x2 = r2(rm.x2 - ox);
    rm.z1 = r2(rm.z1 - oz);
    rm.z2 = r2(rm.z2 - oz);
  });

  // Resolve minor bounding-box overlaps cleanly so adjacent rooms abut flush with zero crossed walls!
  // Larger rooms hold their footprint; smaller/hallway rooms trim along the shallower overlap axis.
  rooms.sort((a, b) => (b.x2 - b.x1) * (b.z2 - b.z1) - (a.x2 - a.x1) * (a.z2 - a.z1));
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const A = rooms[i];
      const B = rooms[j];
      const overlapX = Math.min(A.x2, B.x2) - Math.max(A.x1, B.x1);
      const overlapZ = Math.min(A.z2, B.z2) - Math.max(A.z1, B.z1);
      if (overlapX > 0.04 && overlapZ > 0.04) {
        if (overlapX <= overlapZ) {
          // Trim B horizontally away from A
          if ((B.x1 + B.x2) / 2 >= (A.x1 + A.x2) / 2) {
            if (B.x2 - A.x2 >= 0.65) B.x1 = r2(A.x2);
          } else {
            if (A.x1 - B.x1 >= 0.65) B.x2 = r2(A.x1);
          }
        } else {
          // Trim B vertically away from A
          if ((B.z1 + B.z2) / 2 >= (A.z1 + A.z2) / 2) {
            if (B.z2 - A.z2 >= 0.65) B.z1 = r2(A.z2);
          } else {
            if (A.z1 - B.z1 >= 0.65) B.z2 = r2(A.z1);
          }
        }
      }
    }
  }
  const cleanRooms = rooms.filter((rm) => rm.x2 - rm.x1 >= 0.5 && rm.z2 - rm.z1 >= 0.5);
  rooms.length = 0;
  rooms.push(...cleanRooms);

  const totalW = r2(maxX - ox);
  const totalD = r2(maxZ - oz);

  // Subdivide every room edge along all intersecting orthogonal lines to emit non-overlapping atomic walls!
  interface AtomicWall {
    id: string;
    orientation: "H" | "V";
    fixed: number;
    a: number;
    b: number;
    roomIds: string[];
    isExterior: boolean;
  }

  const hEdgeMap = new Map<number, Array<{ a: number; b: number; roomId: string }>>();
  const vEdgeMap = new Map<number, Array<{ a: number; b: number; roomId: string }>>();

  for (const rm of rooms) {
    const pushH = (z: number) => {
      const k = Math.round(z * 100);
      const arr = hEdgeMap.get(k) ?? [];
      arr.push({ a: rm.x1, b: rm.x2, roomId: rm.id });
      hEdgeMap.set(k, arr);
    };
    const pushV = (x: number) => {
      const k = Math.round(x * 100);
      const arr = vEdgeMap.get(k) ?? [];
      arr.push({ a: rm.z1, b: rm.z2, roomId: rm.id });
      vEdgeMap.set(k, arr);
    };
    pushH(rm.z1);
    pushH(rm.z2);
    pushV(rm.x1);
    pushV(rm.x2);
  }

  const atomicWalls: AtomicWall[] = [];
  let wCounter = 1;

  const emitAxis = (
    edgeMap: Map<number, Array<{ a: number; b: number; roomId: string }>>,
    orientation: "H" | "V"
  ) => {
    for (const [k, intervals] of edgeMap.entries()) {
      const fixed = k / 100;
      const breaks = Array.from(
        new Set(intervals.flatMap((iv) => [iv.a, iv.b]))
      ).sort((x, y) => x - y);

      for (let i = 0; i < breaks.length - 1; i++) {
        const segA = breaks[i];
        const segB = breaks[i + 1];
        if (segB - segA < 0.25) continue;
        const mid = (segA + segB) / 2;
        const touching = Array.from(
          new Set(
            intervals
              .filter((iv) => iv.a <= mid && iv.b >= mid)
              .map((iv) => iv.roomId)
          )
        );
        if (touching.length === 0) continue;

        atomicWalls.push({
          id: `w_${orientation.toLowerCase()}_${wCounter++}`,
          orientation,
          fixed,
          a: segA,
          b: segB,
          roomIds: touching,
          isExterior: touching.length === 1,
        });
      }
    }
  };

  emitAxis(hEdgeMap, "H");
  emitAxis(vEdgeMap, "V");

  const walls: WallSegment[] = atomicWalls.map((aw) => ({
    id: aw.id,
    start: aw.orientation === "H" ? [aw.a, aw.fixed] : [aw.fixed, aw.a],
    end: aw.orientation === "H" ? [aw.b, aw.fixed] : [aw.fixed, aw.b],
    thicknessM: aw.isExterior ? 0.23 : 0.12,
    isExterior: aw.isExterior,
  }));

  const ceilingH = Math.max(2.7, Math.min(4.0, raw.ceilingHeightM || 3.05));
  const openings: Opening[] = [];
  const usedWallOpening = new Set<string>();
  let opCounter = 1;

  const pushOpeningOnWall = (
    aw: AtomicWall,
    type: OpeningType,
    preferredWidth?: number
  ) => {
    const len = aw.b - aw.a;
    if (len < 0.6) return;
    if (usedWallOpening.has(aw.id) && type !== "window") return;
    const widthM = r2(
      Math.min(
        len - 0.18,
        preferredWidth ??
          (type === "balcony_slider"
            ? Math.min(2.8, len * 0.7)
            : type === "arch"
              ? Math.min(1.6, len * 0.65)
              : type === "window"
                ? Math.min(1.8, len * 0.55)
                : 0.95)
      )
    );
    if (widthM < 0.45) return;
    const offsetM = r2((len - widthM) / 2);
    const sillM = type === "window" ? 0.9 : 0;
    const heightM = r2(
      Math.min(
        ceilingH - sillM - 0.1,
        type === "window" ? 1.45 : type === "arch" ? 2.35 : 2.15
      )
    );

    openings.push({
      id: `op_${opCounter++}`,
      type,
      wallId: aw.id,
      offsetM,
      widthM,
      heightM,
      sillM,
    });
    usedWallOpening.add(aw.id);
  };

  // Place detected room-to-room doors/arches on their EXACT shared AtomicWall!
  const roomById = new Map<string, RectRoom>();
  rooms.forEach((rm) => roomById.set(rm.id, rm));

  for (const conn of raw.connections) {
    if (conn.toRoomId) {
      const shared = atomicWalls.filter(
        (aw) =>
          aw.roomIds.includes(conn.fromRoomId) && aw.roomIds.includes(conn.toRoomId!)
      );
      if (shared.length > 0) {
        const best = shared.sort((x, y) => y.b - y.a - (x.b - x.a))[0];
        pushOpeningOnWall(best, conn.type as OpeningType);
      }
    } else if (conn.exteriorSide) {
      const rm = roomById.get(conn.fromRoomId);
      if (!rm) continue;
      const extWalls = atomicWalls.filter((aw) => {
        if (!aw.isExterior || !aw.roomIds.includes(rm.id)) return false;
        if (conn.exteriorSide === "N") return aw.orientation === "H" && Math.abs(aw.fixed - rm.z1) < 0.05;
        if (conn.exteriorSide === "S") return aw.orientation === "H" && Math.abs(aw.fixed - rm.z2) < 0.05;
        if (conn.exteriorSide === "W") return aw.orientation === "V" && Math.abs(aw.fixed - rm.x1) < 0.05;
        return aw.orientation === "V" && Math.abs(aw.fixed - rm.x2) < 0.05;
      });
      if (extWalls.length > 0) {
        const best = extWalls.sort((x, y) => y.b - y.a - (x.b - x.a))[0];
        pushOpeningOnWall(best, conn.type as OpeningType);
      }
    }
  }

  // Guarantee connectivity: EVERY shared interior wall between a room and a hallway/gallery/open space
  // or between adjacent rooms with zero doorway yet gets a clean arch/door so 3D walkthrough never traps the user!
  const connectedPairs = new Set<string>();
  for (const op of openings) {
    const aw = atomicWalls.find((x) => x.id === op.wallId);
    if (aw && aw.roomIds.length === 2) {
      connectedPairs.add([...aw.roomIds].sort().join("|"));
    }
  }

  for (const aw of atomicWalls) {
    if (aw.roomIds.length !== 2) continue;
    const key = [...aw.roomIds].sort().join("|");
    if (connectedPairs.has(key)) continue;
    const rA = roomById.get(aw.roomIds[0]);
    const rB = roomById.get(aw.roomIds[1]);
    if (!rA || !rB) continue;

    // Avoid linking two private bedrooms directly if hallway exists, or bathrooms to kitchen
    if (
      (rA.type === "BATHROOM" && rB.type === "KITCHEN") ||
      (rA.type === "KITCHEN" && rB.type === "BATHROOM")
    ) {
      continue;
    }

    const isOpenType =
      rA.type === "HALLWAY" ||
      rB.type === "HALLWAY" ||
      rA.type === "LIVING" ||
      rB.type === "LIVING" ||
      rA.type === "DINING" ||
      rB.type === "DINING" ||
      rA.type === "ENTRY" ||
      rB.type === "ENTRY";
    const isBalc = rA.type === "BALCONY" || rB.type === "BALCONY";

    if (isBalc) {
      pushOpeningOnWall(aw, "balcony_slider");
      connectedPairs.add(key);
    } else if (isOpenType && aw.b - aw.a >= 0.9) {
      pushOpeningOnWall(aw, rA.type === "BATHROOM" || rB.type === "BATHROOM" ? "door" : "arch");
      connectedPairs.add(key);
    } else if (aw.b - aw.a >= 1.1 && (rA.type === "BATHROOM" || rB.type === "BATHROOM")) {
      pushOpeningOnWall(aw, "door");
      connectedPairs.add(key);
    }
  }

  // Add natural light windows on exterior walls for living/bedrooms/balconies that don't have one yet
  const roomsWithExtOpening = new Set<string>();
  for (const op of openings) {
    const aw = atomicWalls.find((x) => x.id === op.wallId);
    if (aw?.isExterior) aw.roomIds.forEach((id) => roomsWithExtOpening.add(id));
  }
  for (const rm of rooms) {
    if (roomsWithExtOpening.has(rm.id)) continue;
    const extWalls = atomicWalls
      .filter((aw) => aw.isExterior && aw.roomIds.includes(rm.id) && aw.b - aw.a >= 1.1)
      .sort((a, b) => b.b - b.a - (a.b - a.a));
    if (extWalls[0]) {
      pushOpeningOnWall(
        extWalls[0],
        "window",
        rm.type === "BALCONY" ? (extWalls[0].b - extWalls[0].a) * 0.85 : undefined
      );
      roomsWithExtOpening.add(rm.id);
    }
  }

  const roomZones: RoomZone[] = rooms.map((rm) => {
    const polygon: Array<[number, number]> = [
      [rm.x1, rm.z1],
      [rm.x2, rm.z1],
      [rm.x2, rm.z2],
      [rm.x1, rm.z2],
    ];
    const center = polygonCentroid(polygon);
    const areaSqFt =
      rm.printedAreaSqFt && rm.printedAreaSqFt > 10
        ? Math.round(rm.printedAreaSqFt)
        : sqMToSqFt(polygonAreaSqM(polygon));
    return {
      id: rm.id,
      label: rm.label,
      type: rm.type,
      polygon,
      center,
      focalPoint: [r2(center[0] + 0.35), r2(center[1] - 0.3)],
      areaSqFt,
    };
  });

  // Natural tour order visiting main spaces cleanly
  const priority: RoomType[] = [
    "ENTRY",
    "HALLWAY",
    "LIVING",
    "DINING",
    "BALCONY",
    "KITCHEN",
    "MASTER_BED",
    "BEDROOM",
    "POOJA",
  ];
  const tourOrder: string[] = [];
  for (const type of priority) {
    for (const r of roomZones) {
      if (r.type === type && tourOrder.length < 10 && !tourOrder.includes(r.id)) {
        tourOrder.push(r.id);
      }
    }
  }

  return {
    unitLabel: raw.unitLabel || "Extracted Floor Plan",
    ceilingHeightM: r2(ceilingH),
    widthM: totalW,
    depthM: totalD,
    walls,
    openings,
    rooms: roomZones,
    tourOrder: tourOrder.length >= 2 ? tourOrder : roomZones.slice(0, 6).map((r) => r.id),
  };
}

const modelCooldownUntil = new Map<string, number>();

export const PROJECT_DATA_MODELS = [
  "gemini-2.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-4-hydrogen",
] as const;

export const FLOOR_PLAN_MODELS = [
  "gemini-2.5-flash",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
] as const;

export const COPY_MODELS = [
  "gemini-2.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
] as const;

function classifyGeminiCooldownMs(err: unknown): {
  cooldownMs: number;
  kind: "quota" | "unavailable" | "deprecated" | "timeout" | "other";
} {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (msg.includes("404") || msg.includes("no longer available") || msg.includes("not found")) {
    return { cooldownMs: 60 * 60 * 1000, kind: "deprecated" };
  }
  if (
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("quota")
  ) {
    return { cooldownMs: 90 * 1000, kind: "quota" };
  }
  if (msg.includes("503") || msg.includes("unavailable") || msg.includes("high demand")) {
    return { cooldownMs: 45 * 1000, kind: "unavailable" };
  }
  if (msg.includes("aborted") || msg.includes("timeout")) {
    return { cooldownMs: 45 * 1000, kind: "timeout" };
  }
  return { cooldownMs: 0, kind: "other" };
}

function getOrderedCandidateModels(models: readonly string[]): string[] {
  const now = Date.now();
  const ready = models.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  if (ready.length > 0) return ready;
  // Every model is temporarily cooling down — retry the one expiring soonest.
  return [...models]
    .sort((a, b) => (modelCooldownUntil.get(a) ?? 0) - (modelCooldownUntil.get(b) ?? 0))
    .slice(0, 2);
}

/**
 * Shared Gemini runner with per-model fallback, timeout protection, and transient
 * cooldown tracking so a single 429/503/timeout never stalls or fails extraction.
 */
export async function generateJsonWithGeminiFallback<T>(params: {
  models: readonly string[];
  contents: Parameters<GoogleGenAI["models"]["generateContent"]>[0]["contents"];
  jsonSchema: Record<string, unknown>;
  temperature?: number;
  timeoutMs?: number;
  validate?: (parsed: unknown) => T;
}): Promise<{ data: T; modelUsed: string; errors: string[]; allTransientErrors: boolean }> {
  const ai = getGeminiClient();
  const candidates = getOrderedCandidateModels(params.models);
  const timeoutMs = params.timeoutMs ?? 25000;
  const errors: string[] = [];
  let nonTransientCount = 0;

  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          abortSignal: AbortSignal.timeout(timeoutMs),
          responseMimeType: "application/json",
          responseJsonSchema: params.jsonSchema,
          temperature: params.temperature ?? 0.1,
        },
      });

      if (!response.text) {
        errors.push(`${model}: empty response`);
        nonTransientCount++;
        continue;
      }

      const rawJson = JSON.parse(response.text) as unknown;
      const data = params.validate ? params.validate(rawJson) : (rawJson as T);
      return {
        data,
        modelUsed: model,
        errors,
        allTransientErrors: false,
      };
    } catch (err) {
      const info = classifyGeminiCooldownMs(err);
      if (info.cooldownMs > 0) {
        modelCooldownUntil.set(model, Date.now() + info.cooldownMs);
      } else {
        nonTransientCount++;
      }
      const brief = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, " ").slice(0, 140);
      errors.push(`${model} (${info.kind}): ${brief}`);
    }
  }

  return Promise.reject(
    Object.assign(
      new Error(`All Gemini models failed: ${errors.join(" | ")}`),
      { allTransientErrors: nonTransientCount === 0, modelErrors: errors }
    )
  );
}

export async function extractProjectDataWithGemini(input: {
  files: UploadedInlinePart[];
  mapsUrl?: string;
  extraText?: string;
}): Promise<ProjectExtractionResult & { modelUsed: string }> {
  const contentParts: Array<
    { inlineData: { data: string; mimeType: string } } | { text: string }
  > = [];

  for (const file of input.files) {
    if (file.role === "logo" || file.role === "photo") {
      if (file.buffer.length <= 6 * 1024 * 1024) {
        contentParts.push({ text: `Attached ${file.role}: ${file.name}` });
        contentParts.push({
          inlineData: {
            data: file.buffer.toString("base64"),
            mimeType: normalizeDocMime(file.mimeType, file.name),
          },
        });
      }
      continue;
    }

    const mimeType =
      file.role === "voice_note"
        ? normalizeAudioMime(file.mimeType, file.name)
        : normalizeDocMime(file.mimeType, file.name);

    contentParts.push({ text: `Attached ${file.role}: ${file.name}` });
    contentParts.push({
      inlineData: { data: file.buffer.toString("base64"), mimeType },
    });
  }

  contentParts.push({
    text: [
      "You are an expert Indian real estate analyst extracting canonical structured project data from raw developer files (brochures, rate cards, floor plans, site photos, and spoken Marathi/Hindi/Hinglish/English voice notes).",
      input.mapsUrl ? `Google Maps Link / Location Hint: ${input.mapsUrl}` : "",
      input.extraText ? `Additional Context: ${input.extraText}` : "",
      "",
      "Rules:",
      "- Do NOT invent RERA numbers, phone numbers, or prices not present in uploads/voice note. Leave truly missing string fields empty and startingPriceLakhs=0.",
      "- Translate spoken Marathi/Hindi/Hinglish details accurately into clean English.",
      "- Indian pricing: startingPriceLakhs in lakhs (e.g. 54.5 for ₹54.5 L). Defaults: gstPct=5, stampDutyPct=6, registrationFee=30000, defaultInterestRatePct=8.5, defaultTenureYears=20.",
      "- Use standard BHK labels like '1 BHK', '2 BHK', '3 BHK', '4 BHK', or 'Villa'.",
    ]
      .filter(Boolean)
      .join("\n"),
  });

  const { data, modelUsed } = await generateJsonWithGeminiFallback({
    models: PROJECT_DATA_MODELS,
    contents: contentParts,
    jsonSchema: toJsonSchemaClean(ProjectExtractionSchema),
    temperature: 0.1,
    timeoutMs: 25000,
    validate: (raw) => ProjectExtractionSchema.parse(raw),
  });

  return { ...data, modelUsed };
}

export async function extractPlanGeometryWithGemini(input: {
  floorPlanFile: UploadedInlinePart;
  unitLabelHint?: string;
}): Promise<{ geometry: PlanGeometry; note: string; modelUsed: string }> {
  const mimeType = normalizeDocMime(input.floorPlanFile.mimeType, input.floorPlanFile.name);
  const inlinePart = {
    inlineData: {
      data: input.floorPlanFile.buffer.toString("base64"),
      mimeType,
    },
  };

  const stage1Prompt = [
    `You are a precision architectural CAD digitizer. Read EVERY single annotated room, bathroom, closet, balcony, lanai, hallway, gallery, study, theater, game room, kitchen, foyer, and open space printed on this floor plan (${input.floorPlanFile.name}).`,
    input.unitLabelHint ? `Unit label hint: ${input.unitLabelHint}` : "",
    "",
    "CRITICAL ACCURACY INSTRUCTIONS (DO NOT SKIP ANY ROOM):",
    "1. Scan the image systematically LEFT-TO-RIGHT, TOP-TO-BOTTOM and list EVERY labeled enclosed space (ignore blank dashed exterior roof overhangs outside walls).",
    "2. For each room, give its exact printed label (e.g., 'Lanai', 'Billiard/Game Room', 'Theater Room', 'Wet Bar', 'Study', 'Gallery', 'Guest #1', 'Guest #2', 'Guest #3', 'Bath 1', 'Bath 2', 'Bath 3', 'Powder', 'Guest Balcony', 'Balcony', 'Hall', 'Storage', 'Master Bed', 'Kitchen', etc.).",
    "3. Map every room to its best RoomType enum: ENTRY, LIVING (use for Living/Game/Theater/Wet Bar/Lounge), DINING, KITCHEN, MASTER_BED, BEDROOM (use for Guest #1/2/3, Study), BATHROOM (use for Bath/Powder/W.I.C.), BALCONY (use for Balcony/Lanai/Terrace), HALLWAY (use for Hall/Gallery/Passage/Storage/Open To Below/Elev), POOJA.",
    "4. Give accurate `box: [xmin, ymin, xmax, ymax]` in 0..1000 normalized image coordinates matching each room's yellow/interior walls EXACTLY so touching rooms touch edge-to-edge!",
    "5. Calculate `estimatedWidthM` and `estimatedDepthM` from the printed dimensions (1 ft = 0.3048 m). For example, if the left wing room is 22'-4\" wide (~6.8m) and spans ~230/1000 of the plan width, the total width is ~29.5m.",
    "6. Calculate `printedAreaSqFt` if dimensions like `13'-8\" x 20'-0\"` are printed (13.67 * 20 = 273 sq.ft).",
    "7. In `connections[]`, list every visible door, arch, balcony_slider, and window between rooms (fromRoomId -> toRoomId) or to exterior (toRoomId: null, exteriorSide: 'N'|'S'|'E'|'W').",
    "8. Double-check you captured ALL labeled rooms — a 2-3 BHK plan has 6-12 rooms; a large villa/estate floor plan has 12-22+ rooms!",
  ]
    .filter(Boolean)
    .join("\n");

  let lastError = "";
  let sawUnderThreeRooms = false;

  try {
    const result = await generateJsonWithGeminiFallback({
      models: FLOOR_PLAN_MODELS,
      contents: [inlinePart, { text: stage1Prompt }],
      jsonSchema: toJsonSchemaClean(AnnotatedFloorPlanSchema),
      temperature: 0.1,
      timeoutMs: 28000,
      validate: (raw) => {
        const annotated = AnnotatedFloorPlanSchema.parse(raw);
        if (annotated.rooms.length < 3) {
          sawUnderThreeRooms = true;
          throw new Error(`only detected ${annotated.rooms.length} room(s)`);
        }
        return annotated;
      },
    });

    const geometry = compileAnnotatedPlanToGeometry(result.data);
    return {
      geometry,
      modelUsed: result.modelUsed,
      note: `Digitized ${geometry.rooms.length} rooms, ${geometry.walls.length} walls, and ${geometry.openings.length} openings from ${input.floorPlanFile.name} via ${result.modelUsed}.`,
    };
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
  }

  // Only run a direct PlanGeometrySchema pass if models responded but under-segmented rooms
  // (avoids wasting extra quota when all models returned 429/503).
  if (sawUnderThreeRooms) {
    try {
      const direct = await generateJsonWithGeminiFallback({
        models: ["gemini-2.5-flash", "gemini-3.5-flash-lite"],
        contents: [
          inlinePart,
          {
            text: `Convert ALL rooms, walls, doors, arches, and windows from ${input.floorPlanFile.name} into metric PlanGeometry JSON (1 ft = 0.3048 m). Keep walls horizontal/vertical and capture EVERY labeled room.`,
          },
        ],
        jsonSchema: toJsonSchemaClean(PlanGeometrySchema),
        temperature: 0.1,
        timeoutMs: 25000,
        validate: (raw) => {
          const parsed = PlanGeometrySchema.parse(raw);
          if (parsed.rooms.length < 3) {
            throw new Error(`direct fallback detected ${parsed.rooms.length} room(s)`);
          }
          return parsed;
        },
      });

      return {
        geometry: normalizePlanGeometry(direct.data),
        modelUsed: `${direct.modelUsed}-direct`,
        note: `Extracted ${direct.data.rooms.length} rooms from ${input.floorPlanFile.name} via ${direct.modelUsed} (direct fallback).`,
      };
    } catch (err) {
      lastError = `${lastError}; direct: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  return {
    geometry: {
      ...EMERALD_2BHK_PLAN,
      unitLabel: input.unitLabelHint || EMERALD_2BHK_PLAN.unitLabel,
    },
    modelUsed: "template-fallback",
    note: `Auto-extraction failed (${lastError.slice(0, 260)}). Loaded editable starter template — use 2D Editor or Re-extract plan.`,
  };
}
