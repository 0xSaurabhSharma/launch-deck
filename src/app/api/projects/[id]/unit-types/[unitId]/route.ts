import { NextRequest, NextResponse } from "next/server";
import { updateUnitType } from "@/lib/db";
import { PlanGeometrySchema, normalizePlanGeometry } from "@/lib/extraction/schemas";

export const runtime = "nodejs";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; unitId: string }> }
) {
  try {
    const { id, unitId } = await context.params;
    const body = (await req.json()) as {
      label?: string;
      bhk?: string;
      carpet_sqft?: number | null;
      builtup_sqft?: number | null;
      base_rate_sqft?: number | null;
      floor_rise_rate?: number;
      parking_cost?: number;
      other_charges?: number;
      plan_geometry?: unknown;
    };

    const patch: Parameters<typeof updateUnitType>[2] = {};
    if (body.label !== undefined) patch.label = body.label;
    if (body.bhk !== undefined) patch.bhk = body.bhk;
    if (body.carpet_sqft !== undefined) patch.carpet_sqft = body.carpet_sqft;
    if (body.builtup_sqft !== undefined) patch.builtup_sqft = body.builtup_sqft;
    if (body.base_rate_sqft !== undefined) patch.base_rate_sqft = body.base_rate_sqft;
    if (body.floor_rise_rate !== undefined) patch.floor_rise_rate = body.floor_rise_rate;
    if (body.parking_cost !== undefined) patch.parking_cost = body.parking_cost;
    if (body.other_charges !== undefined) patch.other_charges = body.other_charges;

    if (body.plan_geometry !== undefined) {
      const parsed = PlanGeometrySchema.safeParse(body.plan_geometry);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid PlanGeometry", details: parsed.error.flatten() },
          { status: 400 }
        );
      }
      patch.plan_geometry = normalizePlanGeometry(parsed.data);
    }

    const updated = await updateUnitType(unitId, id, patch);
    return NextResponse.json({ unitType: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update unit type" },
      { status: 500 }
    );
  }
}
