import { NextRequest, NextResponse } from "next/server";
import { getProjectBundle, insertAsset } from "@/lib/db";
import { generateSarvamVoiceover, type ReelLanguage } from "@/lib/social/sarvam-tts";
import { uploadAssetBuffer } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      projectId?: string;
      language?: ReelLanguage;
      voicePresetId?: string;
      scriptOverride?: string;
    };

    if (!body.projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    const language: ReelLanguage =
      body.language === "marathi" || body.language === "english"
        ? body.language
        : "hinglish";

    const bundle = await getProjectBundle(body.projectId);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const scriptText =
      body.scriptOverride?.trim() ||
      bundle.project.project_data.copyBank.reelScripts[language] ||
      bundle.project.project_data.copyBank.shortPitch;

    const tts = await generateSarvamVoiceover({
      text: scriptText,
      language,
      voicePresetId: body.voicePresetId,
    });

    if (!tts.buffer) {
      return NextResponse.json({
        asset: null,
        source: tts.source,
        note: tts.note,
      });
    }

    const uploaded = await uploadAssetBuffer({
      pathPrefix: `voiceovers/${bundle.project.id}`,
      fileName: `reel-${language}-${tts.speakerUsed || "voice"}.${tts.extension}`,
      buffer: tts.buffer,
      contentType: tts.mimeType,
    });

    const asset = await insertAsset({
      project_id: bundle.project.id,
      category: "voiceover_wav",
      label: `${tts.speakerUsed || "Sarvam Female"} (${language})`,
      storage_path: uploaded.storagePath,
      public_url: uploaded.publicUrl,
      metadata: {
        language,
        modelUsed: tts.modelUsed,
        speakerUsed: tts.speakerUsed,
        gender: "Female",
        sizeBytes: tts.buffer.length,
      },
    });

    return NextResponse.json(
      {
        asset,
        source: tts.source,
        note: tts.note,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Voiceover generation failed" },
      { status: 500 }
    );
  }
}
