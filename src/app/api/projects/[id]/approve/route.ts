import { NextRequest, NextResponse } from "next/server";
import { getProjectBundle, updateProject, updateUnitType } from "@/lib/db";
import {
  PlanGeometrySchema,
  computeMissingFields,
  normalizePlanGeometry,
} from "@/lib/extraction/schemas";
import { generateCopyBank } from "@/lib/social/copy-generator";
import type { ProjectData } from "@/types/project";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const bundle = await getProjectBundle(id);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      projectData?: ProjectData;
      unitTypes?: Array<{
        id: string;
        label?: string;
        bhk?: string;
        carpet_sqft?: number | null;
        builtup_sqft?: number | null;
        base_rate_sqft?: number | null;
        plan_geometry?: unknown;
      }>;
    };

    // Persist any edited unit types first
    if (Array.isArray(body.unitTypes)) {
      await Promise.all(
        body.unitTypes.map(async (u) => {
          const patch: Parameters<typeof updateUnitType>[2] = {};
          if (u.label !== undefined) patch.label = u.label;
          if (u.bhk !== undefined) patch.bhk = u.bhk;
          if (u.carpet_sqft !== undefined) patch.carpet_sqft = u.carpet_sqft;
          if (u.builtup_sqft !== undefined) patch.builtup_sqft = u.builtup_sqft;
          if (u.base_rate_sqft !== undefined) patch.base_rate_sqft = u.base_rate_sqft;
          if (u.plan_geometry !== undefined) {
            const parsed = PlanGeometrySchema.safeParse(u.plan_geometry);
            if (parsed.success) {
              patch.plan_geometry = normalizePlanGeometry(parsed.data);
            }
          }
          if (Object.keys(patch).length > 0) {
            await updateUnitType(u.id, id, patch);
          }
        })
      );
    }

    const baseProjectData = body.projectData ?? bundle.project.project_data;
    const { copyBank, source } = await generateCopyBank(baseProjectData);
    const missingFields = computeMissingFields(baseProjectData);

    const finalizedData: ProjectData = {
      ...baseProjectData,
      copyBank,
      extractionConfidence: {
        notes: [
          ...(baseProjectData.extractionConfidence?.notes ?? []),
          `Approved & copy bank generated via ${source === "gemini" ? "Gemini 2.5 Flash" : "deterministic templates"}.`,
        ],
        missingFields,
      },
    };

    await updateProject(id, {
      status: "ready",
      name: finalizedData.identity.name || bundle.project.name,
      rera_number: finalizedData.identity.reraNumber || null,
      project_data: finalizedData,
    });

    const refreshed = await getProjectBundle(id);
    return NextResponse.json({
      bundle: refreshed,
      copySource: source,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to approve project" },
      { status: 500 }
    );
  }
}
