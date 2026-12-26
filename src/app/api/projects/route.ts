import { NextRequest, NextResponse } from "next/server";
import {
  createProject,
  ensureUniqueSlug,
  getProjectBundle,
  insertUnitType,
  listProjects,
} from "@/lib/db";
import {
  EMERALD_HEIGHTS_SLUG,
  EMERALD_PROJECT_DATA,
  EMERALD_SEED_UNITS,
} from "@/lib/seed-demo";

export const runtime = "nodejs";

export async function GET() {
  try {
    const projects = await listProjects();
    return NextResponse.json({ projects });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list projects" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { action?: string };

    if (body.action === "seed_demo") {
      // Idempotently return existing Emerald Heights if already seeded, or create fresh
      const existingList = await listProjects();
      const existing = existingList.find((p) => p.slug === EMERALD_HEIGHTS_SLUG);
      if (existing) {
        const bundle = await getProjectBundle(existing.id);
        return NextResponse.json({
          project: bundle?.project ?? existing,
          unitTypes: bundle?.unitTypes ?? [],
          alreadyExisted: true,
        });
      }

      const slug = await ensureUniqueSlug(EMERALD_HEIGHTS_SLUG);
      const project = await createProject({
        slug,
        status: "ready",
        name: EMERALD_PROJECT_DATA.identity.name,
        rera_number: EMERALD_PROJECT_DATA.identity.reraNumber,
        project_data: EMERALD_PROJECT_DATA,
      });

      const unitTypes = await Promise.all(
        EMERALD_SEED_UNITS.map((u) =>
          insertUnitType({
            project_id: project.id,
            label: u.label,
            bhk: u.bhk,
            carpet_sqft: u.carpet_sqft,
            builtup_sqft: u.builtup_sqft,
            base_rate_sqft: u.base_rate_sqft,
            floor_rise_rate: u.floor_rise_rate,
            parking_cost: u.parking_cost,
            other_charges: u.other_charges,
            plan_geometry: u.plan_geometry,
          })
        )
      );

      return NextResponse.json({ project, unitTypes, alreadyExisted: false }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create project" },
      { status: 500 }
    );
  }
}
