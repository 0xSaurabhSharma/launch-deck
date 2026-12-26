import { NextRequest, NextResponse } from "next/server";
import { getProjectBundle, getSupabaseAdmin, insertAsset, updateProject } from "@/lib/db";
import { deleteAssetObject, uploadAssetBuffer } from "@/lib/storage";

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

    const fd = await req.formData();
    const files = fd
      .getAll("photos")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const makeHeroFirst = String(fd.get("makeHero") ?? "false") === "true";

    if (files.length === 0) {
      return NextResponse.json({ error: "No image files provided." }, { status: 400 });
    }

    const newUrls: string[] = [];
    const newAssets = [];

    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const contentType = file.type || "image/jpeg";
      const uploaded = await uploadAssetBuffer({
        pathPrefix: `gallery/${id}`,
        fileName: file.name,
        buffer,
        contentType,
      });

      const asset = await insertAsset({
        project_id: id,
        category: "site_photo",
        label: file.name.replace(/\.[^.]+$/, ""),
        storage_path: uploaded.storagePath,
        public_url: uploaded.publicUrl,
        metadata: {
          mimeType: contentType,
          sizeBytes: file.size,
          source: "studio_gallery_upload",
        },
      });
      newUrls.push(uploaded.publicUrl);
      newAssets.push(asset);
    }

    const data = bundle.project.project_data;
    const updatedGallery = [...newUrls, ...(data.media.galleryUrls ?? [])];
    const nextHero =
      makeHeroFirst || !data.media.heroImageUrl ? newUrls[0] : data.media.heroImageUrl;

    const updatedProject = await updateProject(id, {
      project_data: {
        ...data,
        media: {
          heroImageUrl: nextHero,
          galleryUrls: updatedGallery,
        },
      },
    });

    return NextResponse.json(
      { project: updatedProject, assets: newAssets },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload property photos" },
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
      heroImageUrl?: string;
      galleryUrls?: string[];
    };

    const bundle = await getProjectBundle(id);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const data = bundle.project.project_data;
    const updatedProject = await updateProject(id, {
      project_data: {
        ...data,
        media: {
          heroImageUrl: body.heroImageUrl ?? data.media.heroImageUrl,
          galleryUrls: body.galleryUrls ?? data.media.galleryUrls,
        },
      },
    });

    return NextResponse.json({ project: updatedProject });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update gallery" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const urlToRemove = req.nextUrl.searchParams.get("url");
    if (!urlToRemove) {
      return NextResponse.json({ error: "url query param required" }, { status: 400 });
    }

    const bundle = await getProjectBundle(id);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const data = bundle.project.project_data;
    const nextGallery = (data.media.galleryUrls ?? []).filter((u) => u !== urlToRemove);
    const nextHero =
      data.media.heroImageUrl === urlToRemove ? nextGallery[0] : data.media.heroImageUrl;

    const updatedProject = await updateProject(id, {
      project_data: {
        ...data,
        media: {
          heroImageUrl: nextHero,
          galleryUrls: nextGallery,
        },
      },
    });

    // Clean up matching asset record if present
    const matching = bundle.assets.find((a) => a.public_url === urlToRemove);
    if (matching) {
      if (matching.storage_path) await deleteAssetObject(matching.storage_path).catch(() => undefined);
      await getSupabaseAdmin().from("assets").delete().eq("id", matching.id);
    }

    return NextResponse.json({ project: updatedProject, removedAssetId: matching?.id ?? null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to remove photo" },
      { status: 500 }
    );
  }
}
