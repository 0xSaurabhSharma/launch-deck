import { NextRequest, NextResponse } from "next/server";
import { getProjectBundle, getProjectBySlug } from "@/lib/db";
import { renderUrlToPdf } from "@/lib/pdf/render-pdf";
import { slugify, stripEnvComment } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const projectId = sp.get("projectId");
    const slug = sp.get("slug");
    const type = sp.get("type") || "brochure";

    if (!["brochure", "price-sheet", "cost-sheet"].includes(type)) {
      return NextResponse.json({ error: "Invalid PDF type" }, { status: 400 });
    }

    const bundle = projectId
      ? await getProjectBundle(projectId)
      : slug
        ? await getProjectBySlug(slug)
        : null;

    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const origin =
      req.nextUrl.origin ||
      stripEnvComment(process.env.NEXT_PUBLIC_APP_URL) ||
      "http://127.0.0.1:3000";

    const printParams = new URLSearchParams();
    for (const key of [
      "cp",
      "unitId",
      "floor",
      "downPct",
      "ratePct",
      "tenureYears",
      "buyerName",
      "buyerPhone",
    ]) {
      const val = sp.get(key);
      if (val) printParams.set(key, val);
    }

    const qs = printParams.toString();
    const targetUrl = `${origin}/print/${bundle.project.slug}/${type}${qs ? `?${qs}` : ""}`;

    const pdfBuffer = await renderUrlToPdf(targetUrl);
    const cpSuffix = sp.get("cp") ? `-${slugify(sp.get("cp")!)}` : "";
    const fileName = `${slugify(bundle.project.name)}-${type}${cpSuffix}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[/api/pdf] render failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to render PDF" },
      { status: 500 }
    );
  }
}
