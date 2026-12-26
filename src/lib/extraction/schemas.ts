import { z } from "zod";
import { polygonAreaSqM, polygonCentroid, sqMToSqFt } from "@/lib/utils";
import type { Opening, PlanGeometry, RoomType, RoomZone, WallSegment } from "@/types/geometry";
import type { InteriorTheme, LandmarkCategory, ProjectData } from "@/types/project";

export const LandmarkSchema = z.object({
  name: z.string(),
  category: z.enum(["school", "hospital", "transit", "mall", "work", "highway"]),
  distanceKm: z.number(),
  driveMins: z.number(),
});

export const ProjectExtractionSchema = z.object({
  identity: z.object({
    name: z.string().default(""),
    builderName: z.string().default(""),
    tagline: z.string().default(""),
    description: z.string().default(""),
    possessionDate: z.string().default(""),
    reraNumber: z.string().default(""),
    reraWebsite: z.string().default("https://maharera.maharashtra.gov.in"),
    builderPhone: z.string().default(""),
    builderWhatsapp: z.string().default(""),
    brandPrimaryHex: z.string().default("#0F172A"),
    brandAccentHex: z.string().default("#D97706"),
  }),
  location: z.object({
    address: z.string().default(""),
    city: z.string().default(""),
    locality: z.string().default(""),
    lat: z.number().nullable().optional(),
    lng: z.number().nullable().optional(),
    landmarks: z.array(LandmarkSchema).default([]),
  }),
  highlights: z.array(z.string()).default([]),
  amenities: z.array(z.string()).default([]),
  specifications: z
    .array(
      z.object({
        category: z.string(),
        detail: z.string(),
      })
    )
    .default([]),
  pricingRules: z.object({
    startingPriceLakhs: z.number().default(0),
    gstPct: z.number().default(5),
    stampDutyPct: z.number().default(6),
    registrationFee: z.number().default(30000),
    defaultInterestRatePct: z.number().default(8.5),
    defaultTenureYears: z.number().default(20),
    paymentMilestones: z
      .array(
        z.object({
          stage: z.string(),
          pct: z.number(),
        })
      )
      .default([]),
  }),
  unitTypes: z
    .array(
      z.object({
        label: z.string(),
        bhk: z.string(),
        carpetSqFt: z.number().nullable().optional(),
        builtupSqFt: z.number().nullable().optional(),
        baseRateSqFt: z.number().nullable().optional(),
        floorRiseRate: z.number().default(25),
        parkingCost: z.number().default(300000),
        otherCharges: z.number().default(150000),
      })
    )
    .default([]),
  missingFields: z.array(z.string()).default([]),
  extractionNotes: z.array(z.string()).default([]),
});

export type ProjectExtractionResult = z.infer<typeof ProjectExtractionSchema>;

export const RoomTypeSchema = z.enum([
  "ENTRY",
  "LIVING",
  "DINING",
  "KITCHEN",
  "MASTER_BED",
  "BEDROOM",
  "BATHROOM",
  "BALCONY",
  "HALLWAY",
  "POOJA",
]);

export const PlanGeometrySchema = z.object({
  unitLabel: z.string().default("Extracted Unit Plan"),
  ceilingHeightM: z.number().default(3.0),
  widthM: z.number().positive(),
  depthM: z.number().positive(),
  walls: z
    .array(
      z.object({
        id: z.string(),
        start: z.tuple([z.number(), z.number()]),
        end: z.tuple([z.number(), z.number()]),
        thicknessM: z.number().default(0.15),
        isExterior: z.boolean().default(false),
      })
    )
    .min(4),
  openings: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(["door", "window", "balcony_slider", "arch"]),
        wallId: z.string(),
        offsetM: z.number().min(0),
        widthM: z.number().positive(),
        heightM: z.number().positive(),
        sillM: z.number().min(0).default(0),
      })
    )
    .default([]),
  rooms: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        type: RoomTypeSchema,
        polygon: z.array(z.tuple([z.number(), z.number()])).min(3),
        center: z.tuple([z.number(), z.number()]).optional(),
        focalPoint: z.tuple([z.number(), z.number()]).optional(),
        areaSqFt: z.number().optional(),
      })
    )
    .min(1),
  tourOrder: z.array(z.string()).default([]),
});

export const CopyBankSchema = z.object({
  shortPitch: z.string(),
  adAngles: z
    .array(
      z.object({
        angleName: z.string(),
        headline: z.string(),
        subheadline: z.string(),
        cta: z.string(),
        badgeText: z.string(),
      })
    )
    .min(1),
  reelScripts: z.object({
    hinglish: z.string(),
    marathi: z.string(),
    english: z.string(),
  }),
  whatsappTemplates: z
    .array(
      z.object({
        title: z.string(),
        body: z.string(),
      })
    )
    .min(1),
});

const SNAP_ANGLE_RAD = (3 * Math.PI) / 180; // 3 degrees

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function snapWallSegment(w: WallSegment): WallSegment {
  const [x1, z1] = w.start;
  const [x2, z2] = w.end;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return w;

  const angleFromH = Math.atan2(Math.abs(dz), Math.abs(dx));
  const angleFromV = Math.atan2(Math.abs(dx), Math.abs(dz));

  if (angleFromH <= SNAP_ANGLE_RAD) {
    const midZ = round2((z1 + z2) / 2);
    return {
      ...w,
      start: [round2(x1), midZ],
      end: [round2(x2), midZ],
    };
  }
  if (angleFromV <= SNAP_ANGLE_RAD) {
    const midX = round2((x1 + x2) / 2);
    return {
      ...w,
      start: [midX, round2(z1)],
      end: [midX, round2(z2)],
    };
  }

  return {
    ...w,
    start: [round2(x1), round2(z1)],
    end: [round2(x2), round2(z2)],
  };
}

export function normalizePlanGeometry(raw: z.infer<typeof PlanGeometrySchema>): PlanGeometry {
  // 1. Snap nearly orthogonal walls within 3 degrees
  const snappedWalls = raw.walls.map((w) =>
    snapWallSegment({
      id: w.id,
      start: w.start,
      end: w.end,
      thicknessM: w.isExterior
        ? Math.max(0.18, Math.min(0.35, w.thicknessM || 0.23))
        : Math.max(0.08, Math.min(0.2, w.thicknessM || 0.12)),
      isExterior: w.isExterior,
    })
  );

  // 2. Find bounding box across walls & rooms to shift min X/Z to (0,0)
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;

  for (const w of snappedWalls) {
    minX = Math.min(minX, w.start[0], w.end[0]);
    minZ = Math.min(minZ, w.start[1], w.end[1]);
    maxX = Math.max(maxX, w.start[0], w.end[0]);
    maxZ = Math.max(maxZ, w.start[1], w.end[1]);
  }
  for (const r of raw.rooms) {
    for (const [x, z] of r.polygon) {
      minX = Math.min(minX, x);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxZ = Math.max(maxZ, z);
    }
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minZ = 0;
    maxX = raw.widthM;
    maxZ = raw.depthM;
  }

  const shiftX = (x: number) => round2(x - minX);
  const shiftZ = (z: number) => round2(z - minZ);

  const walls: WallSegment[] = snappedWalls
    .map((w) => ({
      ...w,
      start: [shiftX(w.start[0]), shiftZ(w.start[1])] as [number, number],
      end: [shiftX(w.end[0]), shiftZ(w.end[1])] as [number, number],
    }))
    .filter((w) => Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1]) >= 0.2);

  const wallMap = new Map<string, WallSegment>();
  for (const w of walls) {
    wallMap.set(w.id, w);
  }

  // 3. Clamp openings accurately onto parent wallId
  const ceilingHeight = Math.max(2.6, Math.min(4.2, raw.ceilingHeightM || 3.0));
  const openings: Opening[] = [];
  for (const op of raw.openings) {
    const parent = wallMap.get(op.wallId);
    if (!parent) continue;
    const wallLen = Math.hypot(
      parent.end[0] - parent.start[0],
      parent.end[1] - parent.start[1]
    );
    if (wallLen < 0.45) continue;

    const widthM = round2(Math.min(Math.max(0.4, op.widthM), Math.max(0.4, wallLen - 0.1)));
    const maxOffset = Math.max(0, wallLen - widthM);
    const offsetM = round2(Math.max(0, Math.min(op.offsetM, maxOffset)));
    const sillM =
      op.type === "door" || op.type === "balcony_slider" || op.type === "arch"
        ? 0
        : round2(Math.max(0.1, Math.min(ceilingHeight - 0.5, op.sillM || 0.9)));
    const heightM = round2(
      Math.max(0.4, Math.min(ceilingHeight - sillM - 0.05, op.heightM || 2.1))
    );

    openings.push({
      id: op.id,
      type: op.type,
      wallId: op.wallId,
      offsetM,
      widthM,
      heightM,
      sillM,
    });
  }

  // 4. Normalize room polygons, centroids, focal points, and areas
  const rooms: RoomZone[] = raw.rooms.map((r) => {
    const polygon = r.polygon.map(([x, z]) => [shiftX(x), shiftZ(z)] as [number, number]);
    const center = polygonCentroid(polygon);
    const computedSqFt = sqMToSqFt(polygonAreaSqM(polygon));
    const focalPoint: [number, number] = r.focalPoint
      ? [shiftX(r.focalPoint[0]), shiftZ(r.focalPoint[1])]
      : center;

    return {
      id: r.id,
      label: r.label.trim() || r.type,
      type: r.type as RoomType,
      polygon,
      center,
      focalPoint,
      areaSqFt: r.areaSqFt && r.areaSqFt > 10 ? Math.round(r.areaSqFt) : computedSqFt,
    };
  });

  // 5. Ensure tourOrder references valid room IDs and covers main rooms
  const roomIds = new Set(rooms.map((r) => r.id));
  const tourOrder = raw.tourOrder.filter((id) => roomIds.has(id));
  if (tourOrder.length === 0) {
    const priority: RoomType[] = [
      "ENTRY",
      "LIVING",
      "DINING",
      "BALCONY",
      "KITCHEN",
      "HALLWAY",
      "MASTER_BED",
      "BEDROOM",
      "POOJA",
    ];
    for (const type of priority) {
      for (const room of rooms) {
        if (room.type === type && !tourOrder.includes(room.id)) {
          tourOrder.push(room.id);
        }
      }
    }
  }

  return {
    unitLabel: raw.unitLabel || "Unit Floor Plan",
    ceilingHeightM: round2(ceilingHeight),
    widthM: round2(Math.max(3, maxX - minX)),
    depthM: round2(Math.max(3, maxZ - minZ)),
    walls,
    openings,
    rooms,
    tourOrder,
  };
}

export function computeMissingFields(data: ProjectData): string[] {
  const missing: string[] = [];
  if (!data.identity.name?.trim()) missing.push("identity.name");
  if (!data.identity.builderName?.trim()) missing.push("identity.builderName");
  if (!data.identity.reraNumber?.trim()) missing.push("identity.reraNumber");
  if (!data.identity.possessionDate?.trim()) missing.push("identity.possessionDate");
  if (!data.identity.builderPhone?.trim()) missing.push("identity.builderPhone");
  if (!data.location.city?.trim()) missing.push("location.city");
  if (!data.location.locality?.trim()) missing.push("location.locality");
  if (!data.pricingRules.startingPriceLakhs || data.pricingRules.startingPriceLakhs <= 0) {
    missing.push("pricingRules.startingPriceLakhs");
  }
  return missing;
}

export function assembleProjectData(
  extracted: ProjectExtractionResult,
  opts: {
    interiorTheme: InteriorTheme;
    mapsUrl?: string;
    lat?: number;
    lng?: number;
    landmarks: Array<{
      name: string;
      category: LandmarkCategory;
      distanceKm: number;
      driveMins: number;
    }>;
    logoUrl?: string;
    heroImageUrl?: string;
    galleryUrls: string[];
    extraNotes: string[];
  }
): ProjectData {
  const projectData: ProjectData = {
    identity: {
      name: extracted.identity.name.trim() || "Untitled Project",
      builderName: extracted.identity.builderName.trim(),
      tagline:
        extracted.identity.tagline.trim() ||
        "Modern residences crafted for contemporary Indian living",
      description:
        extracted.identity.description.trim() ||
        "Thoughtfully planned residential development with sunlit spaces, strong connectivity, and everyday conveniences.",
      possessionDate: extracted.identity.possessionDate.trim(),
      reraNumber: extracted.identity.reraNumber.trim(),
      reraWebsite:
        extracted.identity.reraWebsite.trim() || "https://maharera.maharashtra.gov.in",
      builderPhone: extracted.identity.builderPhone.trim(),
      builderWhatsapp:
        extracted.identity.builderWhatsapp.trim() || extracted.identity.builderPhone.trim(),
      logoUrl: opts.logoUrl,
      brandPrimaryHex: /^#[0-9a-fA-F]{6}$/.test(extracted.identity.brandPrimaryHex)
        ? extracted.identity.brandPrimaryHex
        : "#0F172A",
      brandAccentHex: /^#[0-9a-fA-F]{6}$/.test(extracted.identity.brandAccentHex)
        ? extracted.identity.brandAccentHex
        : "#D97706",
      interiorTheme: opts.interiorTheme,
    },
    location: {
      address: extracted.location.address.trim(),
      city: extracted.location.city.trim(),
      locality: extracted.location.locality.trim(),
      mapsUrl: opts.mapsUrl || undefined,
      lat: opts.lat ?? extracted.location.lat ?? undefined,
      lng: opts.lng ?? extracted.location.lng ?? undefined,
      landmarks: opts.landmarks.length > 0 ? opts.landmarks : extracted.location.landmarks,
    },
    highlights:
      extracted.highlights.length > 0
        ? extracted.highlights
        : ["Vastu-aligned layouts with generous natural light and ventilation"],
    amenities: extracted.amenities,
    specifications: extracted.specifications,
    pricingRules: {
      startingPriceLakhs:
        extracted.pricingRules.startingPriceLakhs > 0
          ? extracted.pricingRules.startingPriceLakhs
          : 0,
      gstPct: extracted.pricingRules.gstPct > 0 ? extracted.pricingRules.gstPct : 5,
      stampDutyPct:
        extracted.pricingRules.stampDutyPct > 0 ? extracted.pricingRules.stampDutyPct : 6,
      registrationFee:
        extracted.pricingRules.registrationFee > 0
          ? extracted.pricingRules.registrationFee
          : 30000,
      defaultInterestRatePct:
        extracted.pricingRules.defaultInterestRatePct > 0
          ? extracted.pricingRules.defaultInterestRatePct
          : 8.5,
      defaultTenureYears:
        extracted.pricingRules.defaultTenureYears > 0
          ? extracted.pricingRules.defaultTenureYears
          : 20,
      paymentMilestones:
        extracted.pricingRules.paymentMilestones.length > 0
          ? extracted.pricingRules.paymentMilestones
          : [
              { stage: "Booking Amount", pct: 10 },
              { stage: "On Agreement Registration", pct: 15 },
              { stage: "Plinth Completion", pct: 15 },
              { stage: "Slab Milestones", pct: 35 },
              { stage: "Finishing & Plaster", pct: 15 },
              { stage: "Possession Handover", pct: 10 },
            ],
    },
    media: {
      heroImageUrl: opts.heroImageUrl,
      galleryUrls: opts.galleryUrls,
    },
    copyBank: {
      shortPitch: "",
      adAngles: [],
      reelScripts: { hinglish: "", marathi: "", english: "" },
      whatsappTemplates: [],
    },
    extractionConfidence: {
      missingFields: [],
      notes: [...extracted.extractionNotes, ...opts.extraNotes],
    },
  };

  const missingSet = new Set([
    ...computeMissingFields(projectData),
    ...extracted.missingFields.filter((f) => f.includes(".")),
  ]);
  projectData.extractionConfidence!.missingFields = Array.from(missingSet);

  return projectData;
}
