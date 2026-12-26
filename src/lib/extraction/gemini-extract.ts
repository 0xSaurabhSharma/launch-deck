import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  PlanGeometrySchema,
  ProjectExtractionSchema,
  normalizePlanGeometry,
  type ProjectExtractionResult,
} from "@/lib/extraction/schemas";
import { EMERALD_2BHK_PLAN } from "@/lib/seed-demo";
import { stripEnvComment } from "@/lib/utils";
import type { PlanGeometry } from "@/types/geometry";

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

export async function extractProjectDataWithGemini(input: {
  files: UploadedInlinePart[];
  mapsUrl?: string;
  extraText?: string;
}): Promise<ProjectExtractionResult> {
  const ai = getGeminiClient();

  const contentParts: Array<
    { inlineData: { data: string; mimeType: string } } | { text: string }
  > = [];

  for (const file of input.files) {
    if (file.role === "logo" || file.role === "photo") {
      // Include up to 2 photos lightly for branding/context
      if (file.buffer.length <= 6 * 1024 * 1024) {
        contentParts.push({
          text: `Attached ${file.role}: ${file.name}`,
        });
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

    contentParts.push({
      text: `Attached ${file.role}: ${file.name}`,
    });
    contentParts.push({
      inlineData: {
        data: file.buffer.toString("base64"),
        mimeType,
      },
    });
  }

  contentParts.push({
    text: [
      "You are an expert Indian real estate analyst extracting canonical structured project data from raw developer files (brochures, rate cards, floor plans, site photos, and spoken Marathi/Hindi/Hinglish/English voice notes).",
      input.mapsUrl ? `Google Maps Link / Location Hint: ${input.mapsUrl}` : "",
      input.extraText ? `Additional Context: ${input.extraText}` : "",
      "",
      "Rules:",
      "- Do NOT invent RERA numbers, phone numbers, or prices that are not present in the uploads/voice note. Leave truly missing string fields as \"\" and missing startingPriceLakhs as 0, and add their dotted field path (e.g., \"identity.reraNumber\", \"pricingRules.startingPriceLakhs\") to missingFields.",
      "- Translate spoken Marathi/Hindi/Hinglish details accurately into clean English.",
      "- Extract Indian pricing conventions cleanly: startingPriceLakhs in lakhs (e.g. 54.5 for ₹54.5 Lakh, 125 for ₹1.25 Cr). Default gstPct=5, stampDutyPct=6, registrationFee=30000, defaultInterestRatePct=8.5, defaultTenureYears=20 unless explicitly specified.",
      "- Extract every unit configuration mentioned (1 BHK, 2 BHK, 3 BHK, 4 BHK, Villa) with carpetSqFt, builtupSqFt, baseRateSqFt, floorRiseRate, parkingCost, otherCharges.",
      "- Pick a refined brandPrimaryHex (dark hex) and brandAccentHex matching the brochure/brand tone.",
      "- Put brief helpful remarks in extractionNotes (e.g. 'Extracted from voice note + brochure PDF').",
    ]
      .filter(Boolean)
      .join("\n"),
  });

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: contentParts,
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: toJsonSchemaClean(ProjectExtractionSchema),
      temperature: 0.1,
    },
  });

  if (!response.text) {
    throw new Error("Gemini returned empty response for project extraction.");
  }

  const parsed = ProjectExtractionSchema.parse(JSON.parse(response.text));
  return parsed;
}

export async function extractPlanGeometryWithGemini(input: {
  floorPlanFile: UploadedInlinePart;
  unitLabelHint?: string;
}): Promise<{ geometry: PlanGeometry; note: string }> {
  const ai = getGeminiClient();

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          inlineData: {
            data: input.floorPlanFile.buffer.toString("base64"),
            mimeType: normalizeDocMime(
              input.floorPlanFile.mimeType,
              input.floorPlanFile.name
            ),
          },
        },
        {
          text: [
            `Convert this architectural floor plan (${input.floorPlanFile.name}) into a clean 2D metric PlanGeometry JSON for Three.js extrusion.`,
            input.unitLabelHint ? `Unit label hint: ${input.unitLabelHint}` : "",
            "",
            "CRITICAL GEOMETRY RULES:",
            "- Output coordinates in METERS on the (x, z) floor plane with origin (0,0) at the top-left corner.",
            "- Convert feet/inches dimensions accurately (1 ft = 0.3048 m). Typical 2 BHK is ~10m x 8.5m; 3 BHK is ~12.5m x 9.5m.",
            "- Keep ALL walls strictly horizontal (z1 == z2) or vertical (x1 == x2) so rooms form clean sealed rectangles.",
            "- Exterior walls: thicknessM=0.23, isExterior=true. Interior partitions: thicknessM=0.12, isExterior=false.",
            "- Every opening (door, window, balcony_slider, arch) MUST reference an exact wallId from walls[], with 0 <= offsetM and offsetM + widthM <= wall length.",
            "- Doors & arches have sillM=0, heightM=2.1. Windows have sillM=0.9, heightM=1.4.",
            "- Provide every visible room (ENTRY, LIVING, DINING, KITCHEN, MASTER_BED, BEDROOM, BATHROOM, BALCONY, HALLWAY, POOJA) with exact ordered 4-vertex (or polygon) coordinates matching the shared walls.",
            "- Provide tourOrder containing the room IDs in a natural walking path from ENTRY -> LIVING -> BALCONY -> KITCHEN -> HALLWAY -> MASTER_BED -> BEDROOM.",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: toJsonSchemaClean(PlanGeometrySchema),
        temperature: 0.1,
      },
    });

    if (!response.text) {
      throw new Error("Empty floor plan geometry response from Gemini.");
    }

    const raw = PlanGeometrySchema.parse(JSON.parse(response.text));
    return {
      geometry: normalizePlanGeometry(raw),
      note: `Extracted ${raw.rooms.length} rooms, ${raw.walls.length} walls, and ${raw.openings.length} openings from ${input.floorPlanFile.name}.`,
    };
  } catch (err) {
    // Graceful fallback: never crash the intake pipeline if a messy sketch fails strict extraction
    return {
      geometry: {
        ...EMERALD_2BHK_PLAN,
        unitLabel: input.unitLabelHint || EMERALD_2BHK_PLAN.unitLabel,
      },
      note: `Floor plan geometry auto-extraction fell back to editable 2 BHK template (${err instanceof Error ? err.message : "parse error"}). Adjust walls/rooms in the 2D Editor.`,
    };
  }
}
