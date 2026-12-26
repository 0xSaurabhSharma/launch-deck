import { NextRequest, NextResponse } from "next/server";
import { getProjectBundle, updateProject, updateUnitType } from "@/lib/db";
import { extractPlanGeometryWithGemini } from "@/lib/extraction/gemini-extract";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string; unitId: string }> }
) {
  try {
    const { id, unitId } = await context.params;
    const bundle = await getProjectBundle(id);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const unit = bundle.unitTypes.find((u) => u.id === unitId);
    if (!unit) {
      return NextResponse.json({ error: "Unit type not found" }, { status: 404 });
    }
    if (!unit.source_plan_url) {
      return NextResponse.json(
        { error: "This unit does not have an uploaded source floor plan image." },
        { status: 400 }
      );
    }

    const imgRes = await fetch(unit.source_plan_url, { signal: AbortSignal.timeout(20000) });
    if (!imgRes.ok) {
      return NextResponse.json(
        { error: `Could not fetch source plan image (HTTP ${imgRes.status}).` },
        { status: 502 }
      );
    }

    const contentType = imgRes.headers.get("content-type") || "image/png";
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    const fileName = unit.source_plan_url.split("/").pop() || "floor-plan.png";

    const extracted = await extractPlanGeometryWithGemini({
      floorPlanFile: {
        name: fileName,
        mimeType: contentType,
        buffer,
        role: "floor_plan",
      },
      unitLabelHint: unit.label,
    });

    const updatedUnit = await updateUnitType(unitId, id, {
      plan_geometry: extracted.geometry,
    });

    const data = bundle.project.project_data;
    await updateProject(id, {
      project_data: {
        ...data,
        extractionConfidence: {
          missingFields: data.extractionConfidence?.missingFields ?? [],
          notes: [
            ...(data.extractionConfidence?.notes ?? []).slice(-4),
            extracted.note,
          ],
        },
      },
    });

    return NextResponse.json({
      unitType: updatedUnit,
      note: extracted.note,
      modelUsed: extracted.modelUsed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Re-extraction failed" },
      { status: 500 }
    );
  }
}
