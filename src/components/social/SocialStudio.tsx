"use client";

import React, { useMemo, useState } from "react";
import { Player } from "@remotion/player";
import {
  Check,
  Copy,
  Download,
  Loader2,
  Mic,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { PropertyReel, type PropertyReelProps } from "@/remotion/compositions/PropertyReel";
import {
  REEL_DURATION_FRAMES,
  REEL_FPS,
  REEL_HEIGHT,
  REEL_WIDTH,
} from "@/remotion/Root";
import type { AdAspect } from "@/lib/social/ad-templates";
import type { ReelLanguage } from "@/lib/social/sarvam-tts";
import type { AssetRow, ProjectRow, UnitTypeRow } from "@/types/project";
import { cn, formatLakhs } from "@/lib/utils";

const VOICE_OPTIONS = [
  { id: "aparna_hi_customer", label: "Aparna · Warm Female (Hindi/Hinglish/Marathi)" },
  { id: "aparna_en_companion", label: "Aparna · Joyful Female (English)" },
  { id: "ishita_mr_conversational", label: "Ishita · Female (Marathi)" },
  { id: "aparna_en_edtech", label: "Aparna · Clear Female (English)" },
];

interface SocialStudioProps {
  project: ProjectRow;
  unitTypes: UnitTypeRow[];
  assets: AssetRow[];
  onAssetsAdded: (newAssets: AssetRow[]) => void;
  onProjectUpdated?: (updated: ProjectRow) => void;
  onAssetRemoved?: (assetId: string) => void;
}

export function SocialStudio({
  project,
  unitTypes,
  assets,
  onAssetsAdded,
  onProjectUpdated,
  onAssetRemoved,
}: SocialStudioProps) {
  const data = project.project_data;
  const [selectedLanguage, setSelectedLanguage] = useState<ReelLanguage>("hinglish");
  const [selectedVoicePreset, setSelectedVoicePreset] = useState<string>("aparna_hi_customer");
  const [scriptOverrides, setScriptOverrides] = useState<Record<ReelLanguage, string>>({
    hinglish: data.copyBank.reelScripts.hinglish || data.copyBank.shortPitch,
    marathi: data.copyBank.reelScripts.marathi || data.copyBank.shortPitch,
    english: data.copyBank.reelScripts.english || data.copyBank.shortPitch,
  });

  const walkthroughVideos = useMemo(
    () => assets.filter((a) => a.category === "walkthrough_video" && a.public_url),
    [assets]
  );
  const voiceovers = useMemo(
    () => assets.filter((a) => a.category === "voiceover_wav" && a.public_url),
    [assets]
  );
  const staticAds = useMemo(
    () =>
      assets.filter(
        (a) => a.category === "ad_png" && a.public_url && !a.metadata?.cpCode
      ),
    [assets]
  );
  const renderedReels = useMemo(
    () => assets.filter((a) => a.category === "reel_mp4" && a.public_url),
    [assets]
  );

  const [selectedBgVideo, setSelectedBgVideo] = useState<string>("");
  const [selectedAudioUrl, setSelectedAudioUrl] = useState<string>(
    voiceovers.find((v) => v.metadata?.language === "hinglish")?.public_url ??
      voiceovers[0]?.public_url ??
      ""
  );
  const [selectedAspects, setSelectedAspects] = useState<AdAspect[]>(["1:1", "4:5", "9:16"]);

  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [generatingAds, setGeneratingAds] = useState(false);
  const [generatingTts, setGeneratingTts] = useState(false);
  const [renderingReel, setRenderingReel] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err" | "info";
    text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const bhkSummary =
    Array.from(new Set(unitTypes.map((u) => u.bhk))).join(" & ") || "Residences";

  const activeVoiceMeta = voiceovers.find((v) => v.public_url === selectedAudioUrl)
    ?.metadata as
    | { modelUsed?: string; speakerUsed?: string; gender?: string }
    | undefined;

  const reelProps: PropertyReelProps = useMemo(
    () => ({
      projectName: data.identity.name,
      builderName: data.identity.builderName || data.identity.name,
      localityCity: [data.location.locality, data.location.city].filter(Boolean).join(", "),
      startingPriceLabel: formatLakhs(data.pricingRules.startingPriceLakhs),
      possessionDate: data.identity.possessionDate || "Scheduled",
      reraNumber: data.identity.reraNumber || "",
      phone: data.identity.builderPhone || "",
      bhkSummary,
      brandPrimaryHex: data.identity.brandPrimaryHex || "#111315",
      brandAccentHex: data.identity.brandAccentHex || "#A8622A",
      logoUrl: data.identity.logoUrl,
      backgroundVideoUrl: selectedBgVideo || undefined,
      galleryUrls:
        data.media.galleryUrls.length > 0
          ? data.media.galleryUrls
          : data.media.heroImageUrl
            ? [data.media.heroImageUrl]
            : [],
      scriptText: scriptOverrides[selectedLanguage],
      highlights: data.highlights.slice(0, 4),
      landmarks: data.location.landmarks
        .slice(0, 4)
        .map((l) => ({ name: l.name, driveMins: l.driveMins })),
      audioUrl: selectedAudioUrl || undefined,
    }),
    [data, bhkSummary, selectedBgVideo, selectedAudioUrl, scriptOverrides, selectedLanguage]
  );

  function toggleAspect(a: AdAspect) {
    setSelectedAspects((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  }

  function copyText(key: string, value: string) {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  async function handleUploadGalleryPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    setStatusMsg({ type: "info", text: `Uploading ${files.length} photo(s)...` });
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("photos", f));
      const res = await fetch(`/api/projects/${project.id}/assets/gallery`, {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        project?: ProjectRow;
        assets?: AssetRow[];
        error?: string;
      };
      if (!res.ok || !json.project) throw new Error(json.error || "Upload failed");
      onProjectUpdated?.(json.project);
      if (json.assets) onAssetsAdded(json.assets);
      setStatusMsg({ type: "ok", text: `Added ${files.length} photo(s).` });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Upload failed.",
      });
    } finally {
      setUploadingPhotos(false);
    }
  }

  async function handleRemovePhoto(url: string) {
    try {
      const res = await fetch(
        `/api/projects/${project.id}/assets/gallery?url=${encodeURIComponent(url)}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as {
        project?: ProjectRow;
        removedAssetId?: string | null;
        error?: string;
      };
      if (!res.ok || !json.project) throw new Error(json.error || "Remove failed");
      onProjectUpdated?.(json.project);
      if (json.removedAssetId) onAssetRemoved?.(json.removedAssetId);
      setStatusMsg({ type: "ok", text: "Photo removed." });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Remove failed.",
      });
    }
  }

  async function handleGenerateAds() {
    if (selectedAspects.length === 0) {
      setStatusMsg({ type: "err", text: "Pick at least one aspect ratio." });
      return;
    }
    setGeneratingAds(true);
    setStatusMsg({ type: "info", text: "Rendering static ads..." });
    try {
      const res = await fetch("/api/social/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: project.id, aspects: selectedAspects }),
      });
      const json = (await res.json()) as { ads?: AssetRow[]; error?: string };
      if (!res.ok || !json.ads) throw new Error(json.error || "Ad generation failed.");
      onAssetsAdded(json.ads);
      setStatusMsg({ type: "ok", text: `Created ${json.ads.length} ads.` });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Ad generation failed.",
      });
    } finally {
      setGeneratingAds(false);
    }
  }

  async function handleGenerateTts() {
    setGeneratingTts(true);
    setStatusMsg({ type: "info", text: `Generating ${selectedLanguage} voiceover...` });
    try {
      const res = await fetch("/api/social/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          language: selectedLanguage,
          voicePresetId: selectedVoicePreset,
          scriptOverride: scriptOverrides[selectedLanguage],
        }),
      });
      const json = (await res.json()) as {
        asset?: AssetRow | null;
        note?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Voice generation failed.");
      if (json.asset?.public_url) {
        onAssetsAdded([json.asset]);
        setSelectedAudioUrl(json.asset.public_url);
        setStatusMsg({ type: "ok", text: json.note || "Voiceover ready." });
      } else {
        setStatusMsg({ type: "info", text: json.note || "No audio generated." });
      }
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Voice error.",
      });
    } finally {
      setGeneratingTts(false);
    }
  }

  async function handleRenderReelMp4() {
    setRenderingReel(true);
    setStatusMsg({ type: "info", text: "Rendering 1080×1920 MP4 (30–60s)..." });
    try {
      const res = await fetch("/api/social/reel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          language: selectedLanguage,
          scriptText: scriptOverrides[selectedLanguage],
          audioUrl: selectedAudioUrl || undefined,
          backgroundVideoUrl: selectedBgVideo || undefined,
        }),
      });
      const json = (await res.json()) as { asset?: AssetRow; error?: string };
      if (!res.ok || !json.asset?.public_url) {
        throw new Error(json.error || "MP4 render failed.");
      }
      onAssetsAdded([json.asset]);
      setStatusMsg({ type: "ok", text: `Rendered ${json.asset.label}.` });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "MP4 render failed.",
      });
    } finally {
      setRenderingReel(false);
    }
  }

  return (
    <div className="space-y-14">
      {statusMsg && (
        <div
          className={cn(
            "rounded-md border px-4 py-2.5 text-[13px]",
            statusMsg.type === "ok"
              ? "border-[#0f6e56]/25 bg-[#0f6e56]/8 text-[#0f6e56]"
              : statusMsg.type === "err"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-border bg-surface-muted text-foreground"
          )}
        >
          {statusMsg.text}
        </div>
      )}

      {/* 1. Vertical Reel */}
      <section className="grid gap-10 lg:grid-cols-[310px_1fr] lg:items-start">
        <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-lg bg-[#111315]">
          <Player
            component={PropertyReel as unknown as React.FC<Record<string, unknown>>}
            inputProps={reelProps as unknown as Record<string, unknown>}
            durationInFrames={REEL_DURATION_FRAMES}
            compositionWidth={REEL_WIDTH}
            compositionHeight={REEL_HEIGHT}
            fps={REEL_FPS}
            controls
            loop
            style={{ width: "100%", aspectRatio: "9 / 16" }}
          />
        </div>

        <div className="space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[22px] font-semibold tracking-tight text-foreground">
              Vertical reel
            </h2>
            <span className="text-[12px] text-ink-muted tabular-nums">
              1080×1920 · 25s
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[13px] font-medium text-ink-secondary">Language</p>
              <div className="flex items-center gap-4 border-b border-border text-[13px]">
                {(["hinglish", "marathi", "english"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      setSelectedLanguage(lang);
                      if (lang === "english") setSelectedVoicePreset("aparna_en_companion");
                      else setSelectedVoicePreset("aparna_hi_customer");
                      const match = voiceovers.find((v) => v.metadata?.language === lang);
                      if (match?.public_url) setSelectedAudioUrl(match.public_url);
                    }}
                    className={cn(
                      "border-b-2 pb-2 font-medium capitalize transition",
                      selectedLanguage === lang
                        ? "border-foreground text-foreground"
                        : "border-transparent text-ink-secondary hover:text-foreground"
                    )}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[13px] font-medium text-ink-secondary">
                Voice (bulbul:v4-flash)
              </label>
              <select
                value={selectedVoicePreset}
                onChange={(e) => setSelectedVoicePreset(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-border bg-surface px-3 py-2 text-[13px] text-foreground focus:border-foreground focus:outline-none"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[13px] font-medium text-ink-secondary">Script</label>
            <textarea
              rows={4}
              value={scriptOverrides[selectedLanguage]}
              onChange={(e) =>
                setScriptOverrides((prev) => ({
                  ...prev,
                  [selectedLanguage]: e.target.value,
                }))
              }
              className="mt-1.5 w-full rounded-md border border-border bg-surface p-3 text-[13px] leading-relaxed text-foreground focus:border-foreground focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-[13px] font-medium text-ink-secondary">
                Background
              </label>
              <select
                value={selectedBgVideo}
                onChange={(e) => setSelectedBgVideo(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-border bg-surface px-3 py-2 text-[13px]"
              >
                <option value="">Property photos</option>
                {walkthroughVideos.map((v) => (
                  <option key={v.id} value={v.public_url!}>
                    {v.label || "3D walkthrough"}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[13px] font-medium text-ink-secondary">
                Voice track
              </label>
              <select
                value={selectedAudioUrl}
                onChange={(e) => setSelectedAudioUrl(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-border bg-surface px-3 py-2 text-[13px]"
              >
                <option value="">Silent</option>
                {voiceovers.map((vo) => {
                  const meta = vo.metadata as
                    | { speakerUsed?: string }
                    | undefined;
                  return (
                    <option key={vo.id} value={vo.public_url!}>
                      {vo.label}
                      {meta?.speakerUsed ? ` · ${meta.speakerUsed}` : ""}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {selectedAudioUrl && (
            <div className="space-y-1.5 border-t border-border pt-3">
              <div className="flex items-center justify-between text-[12px] text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5" />
                  {activeVoiceMeta?.speakerUsed || "Saved audio"}
                </span>
                {activeVoiceMeta?.modelUsed && (
                  <span className="font-mono text-[11px] text-ink-muted">
                    {activeVoiceMeta.modelUsed}
                  </span>
                )}
              </div>
              <audio controls src={selectedAudioUrl} className="h-8 w-full" />
            </div>
          )}

          {/* Reel & Ad Photos */}
          <div className="space-y-2.5 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-foreground">
                Source photos ({data.media.galleryUrls.length})
              </p>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-foreground underline underline-offset-4 transition hover:opacity-70">
                {uploadingPhotos ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {uploadingPhotos ? "Uploading..." : "Add photos"}
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingPhotos}
                  onChange={(e) => {
                    void handleUploadGalleryPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            {data.media.galleryUrls.length === 0 ? (
              <p className="text-[13px] text-ink-muted">
                No photos yet. Add property photos for reels and ads.
              </p>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {data.media.galleryUrls.map((url, idx) => (
                  <div
                    key={url}
                    className="group relative h-16 w-24 shrink-0 overflow-hidden rounded bg-surface-muted"
                  >
                    <img
                      src={url}
                      alt={`Property ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRemovePhoto(url)}
                      aria-label="Remove photo"
                      className="absolute right-1 top-1 rounded bg-[#111315]/80 p-1 text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <button
              type="button"
              disabled={generatingTts}
              onClick={handleGenerateTts}
              className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2 text-[13px] font-medium text-foreground transition hover:border-foreground/40 disabled:opacity-60"
            >
              {generatingTts ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
              {generatingTts ? "Generating..." : "Generate voice"}
            </button>
            <button
              type="button"
              disabled={renderingReel}
              onClick={handleRenderReelMp4}
              className="inline-flex items-center gap-2 rounded-md bg-foreground px-5 py-2 text-[13px] font-medium text-background transition hover:opacity-90 disabled:opacity-60"
            >
              {renderingReel && <Loader2 className="h-4 w-4 animate-spin" />}
              {renderingReel ? "Rendering..." : "Render MP4"}
            </button>
          </div>
        </div>
      </section>

      {/* Rendered Reels */}
      {renderedReels.length > 0 && (
        <section className="space-y-4 border-t border-border pt-10">
          <h3 className="text-[18px] font-semibold tracking-tight text-foreground">
            Rendered reels
          </h3>
          <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">
            {renderedReels.map((r) => (
              <div key={r.id} className="space-y-2">
                <video
                  controls
                  src={r.public_url!}
                  className="mx-auto max-h-[340px] w-full rounded-md bg-[#111315] object-contain"
                />
                <div className="flex items-center justify-between text-[13px]">
                  <span className="truncate font-medium text-foreground">{r.label}</span>
                  <a
                    href={r.public_url!}
                    download
                    className="text-accent underline underline-offset-4"
                  >
                    MP4
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 2. Static Ads */}
      <section className="space-y-5 border-t border-border pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-[22px] font-semibold tracking-tight text-foreground">
            Static ads
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {(["1:1", "4:5", "9:16"] as const).map((aspect) => {
              const active = selectedAspects.includes(aspect);
              return (
                <button
                  key={aspect}
                  type="button"
                  onClick={() => toggleAspect(aspect)}
                  className={cn(
                    "rounded-md border px-2.5 py-1.5 text-[12px] font-medium tabular-nums transition",
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-surface text-ink-secondary"
                  )}
                >
                  {aspect}
                </button>
              );
            })}
            <button
              type="button"
              disabled={generatingAds}
              onClick={handleGenerateAds}
              className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-4 py-1.5 text-[13px] font-medium text-background transition hover:opacity-90 disabled:opacity-60"
            >
              {generatingAds && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {generatingAds ? "Generating..." : "Generate ads"}
            </button>
            {staticAds.length > 0 && (
              <a
                href={`/api/social/ads?projectId=${encodeURIComponent(project.id)}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3.5 py-1.5 text-[13px] font-medium text-foreground"
              >
                <Download className="h-3.5 w-3.5" /> ZIP ({staticAds.length})
              </a>
            )}
          </div>
        </div>

        {staticAds.length === 0 ? (
          <div className="rounded-md border border-dashed border-border py-10 text-center text-[13px] text-ink-secondary">
            No ads rendered yet.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {staticAds.map((ad) => (
              <div key={ad.id} className="space-y-2">
                <img
                  src={ad.public_url!}
                  alt={ad.label || "Static ad"}
                  className="max-h-[300px] w-full rounded-md bg-[#111315] object-contain"
                />
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate text-ink-secondary">{ad.label}</span>
                  <a
                    href={ad.public_url!}
                    download
                    className="shrink-0 font-medium text-foreground underline underline-offset-4"
                  >
                    PNG
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Copy Bank */}
      <section className="space-y-8 border-t border-border pt-10">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[18px] font-semibold tracking-tight text-foreground">
              Copy bank
            </h3>
            <button
              type="button"
              onClick={() => copyText("pitch", data.copyBank.shortPitch)}
              className="inline-flex items-center gap-1.5 text-[13px] text-ink-secondary transition hover:text-foreground"
            >
              {copiedKey === "pitch" ? (
                <Check className="h-3.5 w-3.5 text-[#0f6e56]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy pitch
            </button>
          </div>
          <p className="max-w-3xl text-[14px] leading-relaxed text-ink-secondary">
            {data.copyBank.shortPitch}
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          {data.copyBank.whatsappTemplates.map((tpl, idx) => (
            <div key={idx} className="space-y-2 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-[14px] font-medium text-foreground">{tpl.title}</h4>
                <button
                  type="button"
                  onClick={() => copyText(`wa_${idx}`, tpl.body)}
                  className="inline-flex items-center gap-1 text-[12px] text-ink-secondary transition hover:text-foreground"
                >
                  {copiedKey === `wa_${idx}` ? (
                    <Check className="h-3.5 w-3.5 text-[#0f6e56]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-ink-secondary">
                {tpl.body}
              </pre>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
