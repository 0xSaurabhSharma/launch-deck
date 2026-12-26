import { NextRequest, NextResponse } from "next/server";
import { deleteProject, getProjectBundle, updateProject } from "@/lib/db";
import { computeMissingFields } from "@/lib/extraction/schemas";
import type { ProjectData, ProjectStatus } from "@/types/project";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const bundle = await getProjectBundle(id);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    return NextResponse.json(bundle);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch project" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      projectData?: ProjectData;
      status?: ProjectStatus;
    };

    const existing = await getProjectBundle(id);
    if (!existing) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const nextData = body.projectData ?? existing.project.project_data;
    const recalculatedMissing = computeMissingFields(nextData);
    const enrichedData: ProjectData = {
      ...nextData,
      extractionConfidence: {
        notes: nextData.extractionConfidence?.notes ?? [],
        missingFields: recalculatedMissing,
      },
    };

    const updated = await updateProject(id, {
      name: enrichedData.identity.name || existing.project.name,
      rera_number: enrichedData.identity.reraNumber || null,
      status: body.status ?? existing.project.status,
      project_data: enrichedData,
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update project" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await deleteProject(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete project" },
      { status: 500 }
    );
  }
}
