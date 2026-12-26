import { NextRequest, NextResponse } from "next/server";
import {
  createProject,
  ensureUniqueSlug,
  insertAsset,
  insertUnitType,
  updateProject,
} from "@/lib/db";
import {
  extractPlanGeometryWithGemini,
  extractProjectDataWithGemini,
  type UploadedInlinePart,
} from "@/lib/extraction/gemini-extract";
import { enrichLocationWithLandmarks } from "@/lib/extraction/maps-enrich";
import { assembleProjectData } from "@/lib/extraction/schemas";
import { EMERALD_2BHK_PLAN } from "@/lib/seed-demo";
import { uploadAssetBuffer } from "@/lib/storage";
import { slugify } from "@/lib/utils";
import type { InteriorTheme } from "@/types/project";

export const runtime = "nodejs";
export const maxDuration = 120;

const VALID_THEMES = new Set<InteriorTheme>([
  "modern_indian",
  "luxury_marble",
  "warm_minimal",
]);

function collectFiles(formData: FormData, key: string): File[] {
  return formData
    .getAll(key)
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const mapsUrl = String(formData.get("mapsUrl") ?? "").trim();
    const extraText = String(formData.get("extraText") ?? "").trim();
    const rawTheme = String(formData.get("interiorTheme") ?? "modern_indian");
    const interiorTheme: InteriorTheme = VALID_THEMES.has(rawTheme as InteriorTheme)
      ? (rawTheme as InteriorTheme)
      : "modern_indian";

    const brochureFiles = collectFiles(formData, "brochures");
    const floorPlanFiles = collectFiles(formData, "floorPlans");
    const photoFiles = collectFiles(formData, "photos");
    const logoFiles = collectFiles(formData, "logo");
    const voiceFiles = collectFiles(formData, "voiceNote");

    const totalFiles =
      brochureFiles.length +
      floorPlanFiles.length +
      photoFiles.length +
      logoFiles.length +
      voiceFiles.length;

    if (totalFiles === 0 && !mapsUrl && !extraText) {
      return NextResponse.json(
        {
          error:
            "Please drop at least one brochure, floor plan, photo, voice note, or Google Maps link.",
        },
        { status: 400 }
      );
    }

    // 1. Create intake project shell immediately so raw uploads map cleanly under projectId
    const tempSlug = await ensureUniqueSlug(`draft-${Date.now().toString(36)}`);
    const shell = await createProject({
      slug: tempSlug,
      status: "intake",
      name: "Extracting Project...",
      project_data: {
        identity: {
          name: "Extracting Project...",
          builderName: "",
          tagline: "",
          description: "",
          possessionDate: "",
          reraNumber: "",
          reraWebsite: "https://maharera.maharashtra.gov.in",
          builderPhone: "",
          builderWhatsapp: "",
          brandPrimaryHex: "#0F172A",
          brandAccentHex: "#D97706",
          interiorTheme,
        },
        location: { address: "", city: "", locality: "", mapsUrl, landmarks: [] },
        highlights: [],
        amenities: [],
        specifications: [],
        pricingRules: {
          startingPriceLakhs: 0,
          gstPct: 5,
          stampDutyPct: 6,
          registrationFee: 30000,
          defaultInterestRatePct: 8.5,
          defaultTenureYears: 20,
          paymentMilestones: [],
        },
        media: { galleryUrls: [] },
        copyBank: {
          shortPitch: "",
          adAngles: [],
          reelScripts: { hinglish: "", marathi: "", english: "" },
          whatsappTemplates: [],
        },
      },
    });

    const warnings: string[] = [];
    const inlineParts: UploadedInlinePart[] = [];
    const uploadedFloorPlans: Array<{
      part: UploadedInlinePart;
      publicUrl: string;
    }> = [];
    const galleryUrls: string[] = [];
    let logoUrl: string | undefined;

    // 2. Upload all raw files to Storage + record in assets table
    const processGroup = async (
      files: File[],
      role: UploadedInlinePart["role"],
      category: "raw_upload" | "site_photo" | "logo"
    ) => {
      for (const file of files) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const mimeType = file.type || "application/octet-stream";
        const uploaded = await uploadAssetBuffer({
          pathPrefix: `raw/${shell.id}`,
          fileName: file.name,
          buffer,
          contentType: mimeType,
        });

        await insertAsset({
          project_id: shell.id,
          category,
          label: file.name,
          storage_path: uploaded.storagePath,
          public_url: uploaded.publicUrl,
          metadata: { role, mimeType, sizeBytes: file.size, provider: uploaded.provider },
        });

        const part: UploadedInlinePart = {
          name: file.name,
          mimeType,
          buffer,
          role,
        };
        inlineParts.push(part);

        if (role === "floor_plan") {
          uploadedFloorPlans.push({ part, publicUrl: uploaded.publicUrl });
        } else if (role === "photo") {
          galleryUrls.push(uploaded.publicUrl);
        } else if (role === "logo" && !logoUrl) {
          logoUrl = uploaded.publicUrl;
        }
      }
    };

    await Promise.all([
      processGroup(brochureFiles, "brochure", "raw_upload"),
      processGroup(floorPlanFiles, "floor_plan", "raw_upload"),
      processGroup(photoFiles, "photo", "site_photo"),
      processGroup(logoFiles, "logo", "logo"),
      processGroup(voiceFiles, "voice_note", "raw_upload"),
    ]);

    // 3. Run Call A (ProjectData) then Call B (Floor Plan Geometry) sequentially
    // to avoid bursting RPM/TPM simultaneously and to reuse model cooldown state.
    const { modelUsed: projectModelUsed, ...extracted } = await extractProjectDataWithGemini({
      files: inlineParts,
      mapsUrl,
      extraText,
    });

    const geometries: Array<
      Awaited<ReturnType<typeof extractPlanGeometryWithGemini>> & {
        sourcePlanUrl: string;
        fileName: string;
      }
    > = [];
    for (let idx = 0; idx < uploadedFloorPlans.length; idx++) {
      const fp = uploadedFloorPlans[idx];
      const res = await extractPlanGeometryWithGemini({
        floorPlanFile: fp.part,
        unitLabelHint: `Unit Plan ${idx + 1} (${fp.part.name.replace(/\.[^.]+$/, "")})`,
      });
      geometries.push({ ...res, sourcePlanUrl: fp.publicUrl, fileName: fp.part.name });
    }

    // 4. Enrich location via Google Maps Places / Distance Matrix (or graceful fallback)
    const enrichedLocation = await enrichLocationWithLandmarks({
      mapsUrl,
      city: extracted.location.city,
      locality: extracted.location.locality,
      lat: extracted.location.lat,
      lng: extracted.location.lng,
    });
    if (enrichedLocation.source === "fallback") {
      warnings.push(enrichedLocation.note);
    }

    const extraNotes = [
      `Project details extracted via ${projectModelUsed}.`,
      enrichedLocation.note,
      ...geometries.map((g) => g.note),
    ];

    const finalProjectData = assembleProjectData(extracted, {
      interiorTheme,
      mapsUrl: mapsUrl || undefined,
      lat: enrichedLocation.lat,
      lng: enrichedLocation.lng,
      landmarks: enrichedLocation.landmarks,
      logoUrl,
      heroImageUrl: galleryUrls[0],
      galleryUrls,
      extraNotes,
    });

    // 5. Persist canonical project record (status: 'review')
    const updatedProject = await updateProject(shell.id, {
      status: "review",
      name: finalProjectData.identity.name,
      rera_number: finalProjectData.identity.reraNumber || null,
      project_data: finalProjectData,
    });

    // 6. Save extracted unit_types paired with PlanGeometry
    if (geometries.length > 0) {
      await Promise.all(
        geometries.map((geo, idx) => {
          const meta = extracted.unitTypes[idx];
          return insertUnitType({
            project_id: updatedProject.id,
            label: meta?.label || geo.geometry.unitLabel,
            bhk: normalizeBhk(meta?.bhk || geo.geometry.unitLabel),
            carpet_sqft: meta?.carpetSqFt && meta.carpetSqFt > 0 ? meta.carpetSqFt : null,
            builtup_sqft: meta?.builtupSqFt && meta.builtupSqFt > 0 ? meta.builtupSqFt : null,
            base_rate_sqft: meta?.baseRateSqFt && meta.baseRateSqFt > 0 ? meta.baseRateSqFt : null,
            floor_rise_rate: meta?.floorRiseRate && meta.floorRiseRate > 0 ? meta.floorRiseRate : 25,
            parking_cost: meta?.parkingCost && meta.parkingCost > 0 ? meta.parkingCost : 300000,
            other_charges: meta?.otherCharges && meta.otherCharges > 0 ? meta.otherCharges : 150000,
            plan_geometry: geo.geometry,
            source_plan_url: geo.sourcePlanUrl,
          });
        })
      );
    } else if (extracted.unitTypes.length > 0) {
      await Promise.all(
        extracted.unitTypes.map((meta) =>
          insertUnitType({
            project_id: updatedProject.id,
            label: meta.label,
            bhk: normalizeBhk(meta.bhk || meta.label),
            carpet_sqft: meta.carpetSqFt && meta.carpetSqFt > 0 ? meta.carpetSqFt : null,
            builtup_sqft: meta.builtupSqFt && meta.builtupSqFt > 0 ? meta.builtupSqFt : null,
            base_rate_sqft: meta.baseRateSqFt && meta.baseRateSqFt > 0 ? meta.baseRateSqFt : null,
            floor_rise_rate: meta.floorRiseRate && meta.floorRiseRate > 0 ? meta.floorRiseRate : 25,
            parking_cost: meta.parkingCost && meta.parkingCost > 0 ? meta.parkingCost : 300000,
            other_charges: meta.otherCharges && meta.otherCharges > 0 ? meta.otherCharges : 150000,
            plan_geometry: {
              ...EMERALD_2BHK_PLAN,
              unitLabel: meta.label,
            },
          })
        )
      );
      warnings.push(
        "No floor plan image uploaded — attached an editable 2 BHK template you can modify in the 2D Editor."
      );
    } else {
      await insertUnitType({
        project_id: updatedProject.id,
        label: "2 BHK Standard Plan (Editable)",
        bhk: "2 BHK",
        carpet_sqft: 918,
        builtup_sqft: 1120,
        base_rate_sqft: null,
        plan_geometry: EMERALD_2BHK_PLAN,
      });
      warnings.push(
        "No floor plan image uploaded — created an editable starter 2 BHK layout."
      );
    }

    return NextResponse.json({
      projectId: updatedProject.id,
      slug: updatedProject.slug || slugify(updatedProject.name),
      status: updatedProject.status,
      missingFields: finalProjectData.extractionConfidence?.missingFields ?? [],
      warnings,
    });
  } catch (err) {
    console.error("[/api/extract] failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Extraction pipeline failed" },
      { status: 500 }
    );
  }
}

function normalizeBhk(raw: string): string {
  const trimmed = raw.trim();
  if (/^[1-5]$/.test(trimmed)) return `${trimmed} BHK`;
  const m = trimmed.match(/\b([1-5])\s*BHK\b/i);
  if (m) return `${m[1]} BHK`;
  if (/villa/i.test(trimmed)) return "Villa";
  return trimmed || "2 BHK";
}
