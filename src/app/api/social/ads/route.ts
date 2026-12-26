import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { getProjectBundle, insertAsset } from "@/lib/db";
import { renderHtmlListToPngs } from "@/lib/pdf/render-pdf";
import {
  AD_DIMENSIONS,
  buildStaticAdHtml,
  type AdAspect,
} from "@/lib/social/ad-templates";
import { uploadAssetBuffer } from "@/lib/storage";
import { slugify } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      projectId?: string;
      aspects?: AdAspect[];
      angleIndices?: number[];
    };

    if (!body.projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const bundle = await getProjectBundle(body.projectId);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const aspects: AdAspect[] = (body.aspects?.length
      ? body.aspects
      : ["1:1", "4:5", "9:16"]
    ).filter((a): a is AdAspect => a === "1:1" || a === "4:5" || a === "9:16");

    const data = bundle.project.project_data;
    const totalAngles = Math.max(1, data.copyBank.adAngles.length);
    const angleIndices = (
      body.angleIndices?.length
        ? body.angleIndices
        : Array.from({ length: Math.min(3, totalAngles) }, (_, i) => i)
    ).filter((i) => i >= 0 && i < totalAngles);

    const bhkSummary =
      Array.from(new Set(bundle.unitTypes.map((u) => u.bhk))).join(" & ") || "Residences";

    const createdAssets = [];

    // Batch render per aspect ratio so Playwright viewport matches exact pixels
    for (const aspect of aspects) {
      const dim = AD_DIMENSIONS[aspect];
      const items = angleIndices.map((angleIndex) => ({
        id: `ad-${angleIndex}-${aspect.replace(":", "x")}`,
        html: buildStaticAdHtml({
          project: data,
          angleIndex,
          aspect,
          bhkSummary,
        }),
        angleIndex,
      }));

      const rendered = await renderHtmlListToPngs({
        items: items.map(({ id, html }) => ({ id, html })),
        width: dim.width,
        height: dim.height,
      });

      for (let i = 0; i < rendered.length; i++) {
        const png = rendered[i];
        const angleIndex = items[i].angleIndex;
        const angleName = data.copyBank.adAngles[angleIndex]?.angleName || `Angle ${angleIndex + 1}`;
        const uploaded = await uploadAssetBuffer({
          pathPrefix: `ads/${bundle.project.id}`,
          fileName: `${png.id}.png`,
          buffer: png.buffer,
          contentType: "image/png",
        });

        const asset = await insertAsset({
          project_id: bundle.project.id,
          category: "ad_png",
          label: `${angleName} (${aspect})`,
          storage_path: uploaded.storagePath,
          public_url: uploaded.publicUrl,
          metadata: {
            aspect,
            angleIndex,
            angleName,
            width: dim.width,
            height: dim.height,
            kind: "social_ad",
          },
        });
        createdAssets.push(asset);
      }
    }

    return NextResponse.json({ ads: createdAssets }, { status: 201 });
  } catch (err) {
    console.error("[/api/social/ads POST] failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate static ads" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const projectId = req.nextUrl.searchParams.get("projectId");
    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const bundle = await getProjectBundle(projectId);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const adAssets = bundle.assets.filter(
      (a) => a.category === "ad_png" && a.public_url && !a.metadata?.cpCode
    );
    if (adAssets.length === 0) {
      return NextResponse.json(
        { error: "No generated static ads found yet. Click Generate Ad Pack first." },
        { status: 404 }
      );
    }

    const zip = new JSZip();
    await Promise.all(
      adAssets.map(async (asset, idx) => {
        const res = await fetch(asset.public_url!);
        if (!res.ok) return;
        const buf = await res.arrayBuffer();
        const fileName = `${String(idx + 1).padStart(2, "0")}-${slugify(asset.label || "ad")}.png`;
        zip.file(fileName, buf);
      })
    );

    const zipBuffer = await zip.generateAsync({ type: "uint8array" });
    const downloadName = `${slugify(bundle.project.name)}-social-ads.zip`;

    return new NextResponse(Buffer.from(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${downloadName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to zip ads" },
      { status: 500 }
    );
  }
}
