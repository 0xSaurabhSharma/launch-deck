"use client";

import React, { useMemo, useState } from "react";
import { Player } from "@remotion/player";
import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  Sparkles,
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
  { id: "aparna_en_companion", label: "Aparna · Joyful Female (Indian English)" },
  { id: "ishita_mr_conversational", label: "Ishita · Friendly Female (Conversational Marathi)" },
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
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err" | "info"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const bhkSummary =
    Array.from(new Set(unitTypes.map((u) => u.bhk))).join(" & ") || "Residences";

  const activeVoiceMeta = voiceovers.find((v) => v.public_url === selectedAudioUrl)?.metadata as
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
      brandPrimaryHex: data.identity.brandPrimaryHex || "#0F172A",
      brandAccentHex: data.identity.brandAccentHex || "#D97706",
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
    setStatusMsg({ type: "info", text: `Uploading ${files.length} property photo(s)...` });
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
      setStatusMsg({
        type: "ok",
        text: `Added ${files.length} property photo(s)! Your Reel, Ads, Microsite & Brochure PDF now use them immediately.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to upload photos",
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
      setStatusMsg({ type: "ok", text: "Photo removed from Reel & Ads gallery." });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Could not remove photo",
      });
    }
  }

  async function handleGenerateAds() {
    if (selectedAspects.length === 0) {
      setStatusMsg({ type: "err", text: "Select at least one aspect ratio." });
      return;
    }
    setGeneratingAds(true);
    setStatusMsg({ type: "info", text: "Rendering static ads via Playwright Chromium..." });
    try {
      const res = await fetch("/api/social/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          aspects: selectedAspects,
        }),
      });
      const json = (await res.json()) as { ads?: AssetRow[]; error?: string };
      if (!res.ok || !json.ads) throw new Error(json.error || "Ad generation failed.");
      onAssetsAdded(json.ads);
      setStatusMsg({
        type: "ok",
        text: `Generated ${json.ads.length} crisp static ad PNGs across ${selectedAspects.join(", ")}.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to generate ads.",
      });
    } finally {
      setGeneratingAds(false);
    }
  }

  async function handleGenerateTts() {
    setGeneratingTts(true);
    setStatusMsg({
      type: "info",
      text: `Generating female ${selectedLanguage} voiceover via Sarvam bulbul:v4-flash (${selectedVoicePreset})...`,
    });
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
        source?: string;
        note?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Voiceover generation failed.");
      if (json.asset?.public_url) {
        onAssetsAdded([json.asset]);
        setSelectedAudioUrl(json.asset.public_url);
        setStatusMsg({ type: "ok", text: json.note || "Female voiceover ready!" });
      } else {
        setStatusMsg({ type: "info", text: json.note || "Fallback to silent Reel preview." });
      }
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Sarvam TTS error.",
      });
    } finally {
      setGeneratingTts(false);
    }
  }

  async function handleRenderReelMp4() {
    setRenderingReel(true);
    setStatusMsg({
      type: "info",
      text: "Bundling & rendering 1080×1920 H.264 MP4 via Remotion (takes ~30–60s)...",
    });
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
      setStatusMsg({
        type: "ok",
        text: `Rendered ${json.asset.label}! Ready to download below.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to render MP4.",
      });
    } finally {
      setRenderingReel(false);
    }
  }

  return (
    <div className="space-y-8">
      {statusMsg && (
        <div
          className={cn(
            "rounded-xl border px-4 py-3 text-sm font-medium",
            statusMsg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : statusMsg.type === "err"
                ? "border-rose-200 bg-rose-50 text-rose-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
          )}
        >
          {statusMsg.text}
        </div>
      )}

      {/* 1. REMOTION SHORT-FORM VERTICAL REEL STUDIO */}
      <section className="grid gap-6 rounded-3xl border border-border bg-white p-6 shadow-xs lg:grid-cols-[360px_1fr]">
        <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-[28px] border-4 border-slate-900 bg-slate-950 shadow-xl">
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

        <div className="flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="h-5 w-5 text-amber-600" />
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  Remotion Vertical Reel Studio (9:16)
                </h2>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                25s · 1080×1920 · 30fps
              </span>
            </div>

            {/* Language + Voice Persona Switcher */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Narration Language
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                        "rounded-full border px-3 py-1 text-xs font-bold capitalize transition",
                        selectedLanguage === lang
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
                      )}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Sarvam Female Voice (bulbul:v4-flash)
                </label>
                <select
                  value={selectedVoicePreset}
                  onChange={(e) => setSelectedVoicePreset(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Editable Script */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Voiceover Script &amp; Timed Captions
              </label>
              <textarea
                rows={3}
                value={scriptOverrides[selectedLanguage]}
                onChange={(e) =>
                  setScriptOverrides((prev) => ({
                    ...prev,
                    [selectedLanguage]: e.target.value,
                  }))
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-surface-muted/40 p-3 text-xs leading-relaxed text-slate-800 focus:border-amber-600 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Background Clip + Audio Track */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">
                  Background Visual
                </label>
                <select
                  value={selectedBgVideo}
                  onChange={(e) => setSelectedBgVideo(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">Property Photo Showcase (Ken Burns)</option>
                  {walkthroughVideos.map((v) => (
                    <option key={v.id} value={v.public_url!}>
                      {v.label || "3D Walkthrough Video"}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">
                  Sarvam TTS Audio Track
                </label>
                <select
                  value={selectedAudioUrl}
                  onChange={(e) => setSelectedAudioUrl(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">No Voiceover (Visual Only)</option>
                  {voiceovers.map((vo) => {
                    const meta = vo.metadata as { modelUsed?: string; speakerUsed?: string } | undefined;
                    return (
                      <option key={vo.id} value={vo.public_url!}>
                        {vo.label} {meta?.speakerUsed ? `· ${meta.speakerUsed}` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {selectedAudioUrl && (
              <div className="rounded-xl bg-surface-muted/70 px-3 py-2 space-y-1">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                    <Volume2 className="h-3.5 w-3.5" />
                    Active Audio: {activeVoiceMeta?.speakerUsed || "Saved WAV"}
                  </span>
                  {activeVoiceMeta?.modelUsed && (
                    <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                      {activeVoiceMeta.modelUsed}
                    </span>
                  )}
                </div>
                <audio controls src={selectedAudioUrl} className="h-8 w-full" />
              </div>
            )}

            {/* Inline Property Photo Manager for Reel & Ads */}
            <div className="rounded-2xl border border-dashed border-slate-300 bg-surface-muted/40 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    Property Photos Feeding Reel &amp; Ads ({data.media.galleryUrls.length})
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    Upload your real site/interior photos or remove stock ones.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800">
                  {uploadingPhotos ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                  ) : (
                    <Upload className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  {uploadingPhotos ? "Uploading..." : "Add Property Photos"}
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
                <p className="text-[11px] text-amber-800">
                  No photos uploaded yet — upload 3–6 property photos above so your Reel &amp; Ads look sharp!
                </p>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {data.media.galleryUrls.map((url, idx) => (
                    <div
                      key={url}
                      className="group relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-900"
                    >
                      <img
                        src={url}
                        alt={`Property ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {data.media.heroImageUrl === url && (
                        <span className="absolute left-1 top-1 rounded bg-amber-500 px-1 py-0.5 text-[8px] font-bold text-slate-950">
                          HERO
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleRemovePhoto(url)}
                        title="Remove photo"
                        className="absolute right-1 top-1 rounded-full bg-slate-950/80 p-1 text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-border">
            <button
              type="button"
              disabled={generatingTts}
              onClick={handleGenerateTts}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 hover:border-amber-500 disabled:opacity-60"
            >
              {generatingTts ? (
                <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
              ) : (
                <Mic className="h-4 w-4 text-amber-600" />
              )}
              {generatingTts ? "Generating Voice..." : "Generate Aparna Voiceover"}
            </button>

            <button
              type="button"
              disabled={renderingReel}
              onClick={handleRenderReelMp4}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {renderingReel ? (
                <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
              ) : (
                <Sparkles className="h-4 w-4 text-amber-400" />
              )}
              {renderingReel ? "Rendering MP4..." : "Render & Download Reel MP4"}
            </button>
          </div>
        </div>
      </section>

      {/* Rendered MP4 Reels Gallery */}
      {renderedReels.length > 0 && (
        <section className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
            Rendered Reels (MP4)
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {renderedReels.map((r) => (
              <div key={r.id} className="overflow-hidden rounded-2xl border border-border bg-slate-950">
                <video controls src={r.public_url!} className="mx-auto max-h-[340px] w-full object-contain" />
                <div className="flex items-center justify-between bg-white px-3 py-2 text-xs">
                  <span className="truncate font-semibold text-slate-800">{r.label}</span>
                  <a href={r.public_url!} download className="font-bold text-amber-700 hover:underline">
                    MP4
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 2. STATIC AD PACK */}
      <section className="rounded-3xl border border-border bg-white p-6 shadow-xs space-y-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-emerald-700" />
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Programmatic Static Ad Pack
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Uses the exact property photos above with crisp typography, pricing badges &amp; RERA footer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["1:1", "4:5", "9:16"] as const).map((aspect) => {
              const active = selectedAspects.includes(aspect);
              return (
                <button
                  key={aspect}
                  type="button"
                  onClick={() => toggleAspect(aspect)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-bold",
                    active
                      ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                      : "border-slate-300 bg-white text-slate-500"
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
            >
              {generatingAds ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {generatingAds ? "Generating..." : "Generate Ad Pack"}
            </button>
            {staticAds.length > 0 && (
              <a
                href={`/api/social/ads?projectId=${encodeURIComponent(project.id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" /> Download ZIP ({staticAds.length})
              </a>
            )}
          </div>
        </div>

        {staticAds.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-surface-muted/40 p-8 text-center text-xs text-slate-500">
            Click <strong>Generate Ad Pack</strong> to render crisp 1:1, 4:5, and 9:16 creatives from your gallery photos &amp; copy bank.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {staticAds.map((ad) => (
              <div key={ad.id} className="overflow-hidden rounded-2xl border border-border bg-surface-muted/40">
                <img
                  src={ad.public_url!}
                  alt={ad.label || "Static Ad"}
                  className="max-h-[300px] w-full bg-slate-900 object-contain"
                />
                <div className="flex items-center justify-between px-3 py-2 text-[11px]">
                  <span className="truncate font-semibold text-slate-800">{ad.label}</span>
                  <a href={ad.public_url!} download className="font-bold text-amber-700 hover:underline">
                    PNG
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. COPY BANK */}
      <section className="space-y-4">
        <div className="rounded-2xl border border-border bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
              Canonical Short Pitch
            </h3>
            <button
              type="button"
              onClick={() => copyText("pitch", data.copyBank.shortPitch)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              {copiedKey === "pitch" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              Copy
            </button>
          </div>
          <p className="mt-2 rounded-xl bg-surface-muted/70 p-3 text-sm text-slate-800">
            {data.copyBank.shortPitch}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {data.copyBank.whatsappTemplates.map((tpl, idx) => (
            <div key={idx} className="rounded-2xl border border-border bg-white p-4 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  WhatsApp · {tpl.title}
                </h4>
                <button
                  type="button"
                  onClick={() => copyText(`wa_${idx}`, tpl.body)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedKey === `wa_${idx}` ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  Copy
                </button>
              </div>
              <pre className="whitespace-pre-wrap rounded-xl bg-surface-muted/70 p-3 font-sans text-xs text-slate-700">
                {tpl.body}
              </pre>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
