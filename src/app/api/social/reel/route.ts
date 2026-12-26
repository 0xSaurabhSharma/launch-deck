import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { bundle as remotionBundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { getProjectBundle, insertAsset } from "@/lib/db";
import type { ReelLanguage } from "@/lib/social/sarvam-tts";
import { uploadAssetBuffer } from "@/lib/storage";
import { formatLakhs, slugify } from "@/lib/utils";
import type { PropertyReelProps } from "@/remotion/compositions/PropertyReel";

export const runtime = "nodejs";
export const maxDuration = 180;

let cachedServeUrl: string | null = null;

function resolveBrowserExecutable(): string | undefined {
  const candidates = [
    process.env.CHROMIUM_EXECUTABLE_PATH,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return undefined;
}

async function getRemotionServeUrl(): Promise<string> {
  if (cachedServeUrl && existsSync(/*turbopackIgnore: true*/ cachedServeUrl)) {
    return cachedServeUrl;
  }
  const entry = path.join(process.cwd(), "src", "remotion", "index.ts");
  cachedServeUrl = await remotionBundle({
    entryPoint: entry,
    onProgress: () => undefined,
  });
  return cachedServeUrl;
}

export async function POST(req: NextRequest) {
  let tmpDir: string | null = null;
  try {
    const body = (await req.json()) as {
      projectId?: string;
      language?: ReelLanguage;
      scriptText?: string;
      audioUrl?: string;
      backgroundVideoUrl?: string;
    };

    if (!body.projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const language: ReelLanguage =
      body.language === "marathi" || body.language === "english"
        ? body.language
        : "hinglish";

    const projectBundle = await getProjectBundle(body.projectId);
    if (!projectBundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const data = projectBundle.project.project_data;
    const bhkSummary =
      Array.from(new Set(projectBundle.unitTypes.map((u) => u.bhk))).join(" & ") || "Residences";
    const defaultVideo = projectBundle.assets.find(
      (a) => a.category === "walkthrough_video" && a.public_url
    )?.public_url;

    const inputProps: PropertyReelProps = {
      projectName: data.identity.name,
      builderName: data.identity.builderName || data.identity.name,
      localityCity: [data.location.locality, data.location.city].filter(Boolean).join(", "),
      startingPriceLabel: formatLakhs(data.pricingRules.startingPriceLakhs),
      possessionDate: data.identity.possessionDate || "Scheduled",
      reraNumber: data.identity.reraNumber || "",
      phone: data.identity.builderPhone || "",
      bhkSummary,
      brandPrimaryHex: data.identity.brandPrimaryHex || "#0F172A",
      brandAccentHex: data.identity.brandAccentHex || "#D97706",
      logoUrl: data.identity.logoUrl,
      backgroundVideoUrl: body.backgroundVideoUrl || defaultVideo || undefined,
      galleryUrls: data.media.galleryUrls.length > 0
        ? data.media.galleryUrls
        : data.media.heroImageUrl
          ? [data.media.heroImageUrl]
          : [],
      scriptText:
        body.scriptText?.trim() ||
        data.copyBank.reelScripts[language] ||
        data.copyBank.shortPitch,
      highlights: data.highlights.slice(0, 4),
      landmarks: data.location.landmarks
        .slice(0, 4)
        .map((l) => ({ name: l.name, driveMins: l.driveMins })),
      audioUrl: body.audioUrl || undefined,
    };

    const serveUrl = await getRemotionServeUrl();
    const browserExecutable = resolveBrowserExecutable();

    const composition = await selectComposition({
      serveUrl,
      id: "PropertyReel",
      inputProps: inputProps as unknown as Record<string, unknown>,
      browserExecutable,
    });

    tmpDir = await mkdtemp(path.join(os.tmpdir(), "relaunch-reel-"));
    const outPath = path.join(tmpDir, `${slugify(data.identity.name)}-${language}.mp4`);

    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: outPath,
      inputProps: inputProps as unknown as Record<string, unknown>,
      browserExecutable,
      concurrency: 2,
    });

    const mp4Buffer = await readFile(outPath);
    const uploaded = await uploadAssetBuffer({
      pathPrefix: `reels/${projectBundle.project.id}`,
      fileName: `reel-${language}.mp4`,
      buffer: mp4Buffer,
      contentType: "video/mp4",
    });

    const asset = await insertAsset({
      project_id: projectBundle.project.id,
      category: "reel_mp4",
      label: `Property Reel · ${language.toUpperCase()} (9:16 MP4)`,
      storage_path: uploaded.storagePath,
      public_url: uploaded.publicUrl,
      metadata: {
        language,
        width: 1080,
        height: 1920,
        fps: 30,
        durationSec: 25,
        sizeBytes: mp4Buffer.length,
        hasVoiceover: Boolean(inputProps.audioUrl),
      },
    });

    return NextResponse.json({ asset }, { status: 201 });
  } catch (err) {
    console.error("[/api/social/reel POST] failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to render Reel MP4" },
      { status: 500 }
    );
  } finally {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
