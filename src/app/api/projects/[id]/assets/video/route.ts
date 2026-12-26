import { NextRequest, NextResponse } from "next/server";
import { getProjectBundle, insertAsset } from "@/lib/db";
import { uploadAssetBuffer } from "@/lib/storage";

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

    const formData = await req.formData();
    const file = formData.get("video");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Missing video file" }, { status: 400 });
    }

    const unitTypeId = String(formData.get("unitTypeId") ?? "").trim() || null;
    const aspect = String(formData.get("aspect") ?? "16:9");
    const dayNightTransition = String(formData.get("dayNightTransition") ?? "false") === "true";

    const buffer = Buffer.from(await file.arrayBuffer());
    const contentType = file.type || "video/webm";
    const ext = contentType.includes("mp4") ? "mp4" : "webm";

    const uploaded = await uploadAssetBuffer({
      pathPrefix: `videos/${id}`,
      fileName: `walkthrough-${aspect.replace(":", "x")}.${ext}`,
      buffer,
      contentType,
    });

    const asset = await insertAsset({
      project_id: id,
      unit_type_id: unitTypeId,
      category: "walkthrough_video",
      label: `3D Auto-Tour (${aspect}${dayNightTransition ? " · Day→Night" : ""})`,
      storage_path: uploaded.storagePath,
      public_url: uploaded.publicUrl,
      metadata: {
        aspect,
        dayNightTransition,
        contentType,
        sizeBytes: file.size,
      },
    });

    return NextResponse.json({ asset }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save walkthrough video" },
      { status: 500 }
    );
  }
}
