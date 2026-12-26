"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Mic,
  Palette,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { InteriorTheme } from "@/types/project";
import { cn } from "@/lib/utils";

const THEME_OPTIONS: Array<{
  id: InteriorTheme;
  name: string;
  desc: string;
  swatches: [string, string, string];
}> = [
  {
    id: "modern_indian",
    name: "Modern Indian",
    desc: "Warm teak, ivory marble, brass accents",
    swatches: ["#0F172A", "#8B5E3C", "#D97706"],
  },
  {
    id: "luxury_marble",
    name: "Luxury Marble",
    desc: "Italian Statuario, champagne gold, charcoal",
    swatches: ["#1E293B", "#E2E8F0", "#C8A45D"],
  },
  {
    id: "warm_minimal",
    name: "Warm Minimal",
    desc: "Pale oak, linen beige, soft terracotta",
    swatches: ["#292524", "#D6CFC4", "#B45309"],
  },
];

const MAX_RECORDING_SECONDS = 120;

const PIPELINE_STEPS = [
  "Uploading raw assets to secure storage...",
  "Running Gemini 2.5 Flash multimodal extraction...",
  "Reconstructing metric PlanGeometry & snapping walls...",
  "Enriching nearby schools, transit & highways...",
];

interface FileListRowProps {
  files: File[];
  onRemove: (idx: number) => void;
}

function FileChips({ files, onRemove }: FileListRowProps) {
  if (files.length === 0) return null;
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {files.map((file, idx) => (
        <span
          key={`${file.name}-${idx}`}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs"
        >
          <span className="truncate max-w-[160px]">{file.name}</span>
          <span className="text-[10px] text-slate-400">
            {(file.size / 1024 / 1024).toFixed(1)}MB
          </span>
          <button
            type="button"
            onClick={() => onRemove(idx)}
            className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label={`Remove ${file.name}`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  );
}

export function DropZone() {
  const router = useRouter();
  const [brochures, setBrochures] = useState<File[]>([]);
  const [floorPlans, setFloorPlans] = useState<File[]>([]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [logo, setLogo] = useState<File | null>(null);
  const [mapsUrl, setMapsUrl] = useState("");
  const [extraText, setExtraText] = useState("");
  const [interiorTheme, setInteriorTheme] = useState<InteriorTheme>("modern_indian");

  // Voice note state
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (voiceUrl) URL.revokeObjectURL(voiceUrl);
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [voiceUrl]);

  useEffect(() => {
    if (!isSubmitting) return;
    const interval = setInterval(() => {
      setStepIdx((prev) => Math.min(prev + 1, PIPELINE_STEPS.length - 1));
    }, 3200);
    return () => clearInterval(interval);
  }, [isSubmitting]);

  function replaceVoiceFile(file: File | null) {
    if (voiceUrl) URL.revokeObjectURL(voiceUrl);
    setVoiceFile(file);
    setVoiceUrl(file ? URL.createObjectURL(file) : null);
  }

  async function startRecording() {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording is unavailable in this browser. Upload an audio file instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || "audio/webm";
        const ext = mime.includes("mp4") ? "m4a" : "webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        const recorded = new File([blob], `builder-voice-note.${ext}`, { type: mime });
        replaceVoiceFile(recorded);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecording(false);
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= MAX_RECORDING_SECONDS) {
            recorder.stop();
            return MAX_RECORDING_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      setError(
        `Could not start microphone: ${err instanceof Error ? err.message : "Permission denied"}`
      );
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }

  function handleSmartDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    for (const file of dropped) {
      const name = file.name.toLowerCase();
      if (file.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|opus)$/.test(name)) {
        replaceVoiceFile(file);
      } else if (name.includes("plan") || name.includes("bhk") || name.includes("floor")) {
        setFloorPlans((prev) => [...prev, file]);
      } else if (name.includes("logo")) {
        setLogo(file);
      } else if (file.type === "application/pdf" || name.endsWith(".pdf")) {
        setBrochures((prev) => [...prev, file]);
      } else if (file.type.startsWith("image/")) {
        setPhotos((prev) => [...prev, file]);
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const hasContent =
      brochures.length > 0 ||
      floorPlans.length > 0 ||
      photos.length > 0 ||
      Boolean(logo) ||
      Boolean(voiceFile) ||
      Boolean(mapsUrl.trim()) ||
      Boolean(extraText.trim());

    if (!hasContent) {
      setError("Drop at least one file, record a voice note, or paste a Google Maps link.");
      return;
    }

    setIsSubmitting(true);
    setStepIdx(0);

    try {
      const fd = new FormData();
      brochures.forEach((f) => fd.append("brochures", f));
      floorPlans.forEach((f) => fd.append("floorPlans", f));
      photos.forEach((f) => fd.append("photos", f));
      if (logo) fd.append("logo", logo);
      if (voiceFile) fd.append("voiceNote", voiceFile);
      fd.append("mapsUrl", mapsUrl.trim());
      fd.append("extraText", extraText.trim());
      fd.append("interiorTheme", interiorTheme);

      const res = await fetch("/api/extract", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        projectId?: string;
        error?: string;
      };

      if (!res.ok || !json.projectId) {
        throw new Error(json.error || "Extraction failed. Please try again.");
      }

      router.push(`/studio/${json.projectId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setIsSubmitting(false);
    }
  }

  const mm = String(Math.floor(recordSeconds / 60)).padStart(2, "0");
  const ss = String(recordSeconds % 60).padStart(2, "0");
  const totalCount =
    brochures.length +
    floorPlans.length +
    photos.length +
    (logo ? 1 : 0) +
    (voiceFile ? 1 : 0);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Unified smart drop banner */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleSmartDrop}
        className={cn(
          "relative rounded-3xl border-2 border-dashed p-6 transition-all md:p-8",
          isDragging
            ? "border-amber-500 bg-amber-50/70 scale-[1.005]"
            : "border-slate-300 bg-white/90 hover:border-slate-400"
        )}
      >
        <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">
              Zero-Form Intake
            </p>
            <h2 className="font-display text-2xl font-semibold text-slate-900 md:text-3xl">
              Dump raw project files in one shot
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Drag everything here or pick by bucket. Gemini 2.5 Flash reads PDFs, floor plans &amp; Marathi/Hindi/English voice notes together.
            </p>
          </div>
          {totalCount > 0 && (
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
              <Upload className="h-3.5 w-3.5 text-amber-400" />
              {totalCount} file{totalCount === 1 ? "" : "s"} queued
            </span>
          )}
        </div>

        {/* 4 Clean Upload Buckets */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Floor plans */}
          <div className="rounded-2xl border border-border bg-surface-muted/60 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Layers className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Floor Plans</h3>
                  <p className="text-xs text-slate-500">PNG, JPG, PDF — builds editable 2D/3D geometry</p>
                </div>
              </div>
              <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                Browse
                <input
                  type="file"
                  multiple
                  accept=".png,.jpg,.jpeg,.webp,.pdf,image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      setFloorPlans((prev) => [...prev, ...Array.from(e.target.files!)]);
                    }
                  }}
                />
              </label>
            </div>
            <FileChips
              files={floorPlans}
              onRemove={(idx) => setFloorPlans((prev) => prev.filter((_, i) => i !== idx))}
            />
          </div>

          {/* Brochure / Rate Card / RERA */}
          <div className="rounded-2xl border border-border bg-surface-muted/60 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <FileText className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Brochure / Rate Card / RERA
                  </h3>
                  <p className="text-xs text-slate-500">PDF or scans of pricing &amp; amenities</p>
                </div>
              </div>
              <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                Browse
                <input
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      setBrochures((prev) => [...prev, ...Array.from(e.target.files!)]);
                    }
                  }}
                />
              </label>
            </div>
            <FileChips
              files={brochures}
              onRemove={(idx) => setBrochures((prev) => prev.filter((_, i) => i !== idx))}
            />
          </div>

          {/* Site photos */}
          <div className="rounded-2xl border border-border bg-surface-muted/60 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <ImageIcon className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Site / Exterior Photos</h3>
                  <p className="text-xs text-slate-500">Used for hero visuals, PDFs &amp; ads</p>
                </div>
              </div>
              <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                Browse
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      setPhotos((prev) => [...prev, ...Array.from(e.target.files!)]);
                    }
                  }}
                />
              </label>
            </div>
            <FileChips
              files={photos}
              onRemove={(idx) => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
            />
          </div>

          {/* Builder logo */}
          <div className="rounded-2xl border border-border bg-surface-muted/60 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-200/80 text-slate-800">
                  <Sparkles className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Builder Logo</h3>
                  <p className="text-xs text-slate-500">Optional transparent PNG/JPG</p>
                </div>
              </div>
              <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50">
                {logo ? "Replace" : "Browse"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) setLogo(e.target.files[0]);
                  }}
                />
              </label>
            </div>
            <FileChips files={logo ? [logo] : []} onRemove={() => setLogo(null)} />
          </div>
        </div>
      </div>

      {/* Voice Note Recorder + Maps Link */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl",
                  isRecording ? "bg-rose-100 text-rose-600" : "bg-amber-50 text-amber-700"
                )}
              >
                <Mic className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  2-Min Builder Voice Note
                </h3>
                <p className="text-xs text-slate-500">
                  Speak in Marathi, Hindi, Hinglish, or English
                </p>
              </div>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-500">
              {mm}:{ss} / 02:00
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {!isRecording ? (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Mic className="h-3.5 w-3.5 text-amber-400" />
                {voiceFile ? "Record Again" : "Start Recording"}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Recording
              </button>
            )}

            <label className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Upload Audio
              <input
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.opus"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) replaceVoiceFile(e.target.files[0]);
                }}
              />
            </label>

            {isRecording && (
              <div className="flex items-center gap-1 pl-2" aria-label="Recording">
                {[0, 0.15, 0.3, 0.1, 0.25].map((delay, i) => (
                  <span
                    key={i}
                    className="h-5 w-1 rounded-full bg-rose-500"
                    style={{
                      animation: `pulse-bar 0.8s ease-in-out ${delay}s infinite`,
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {voiceUrl && voiceFile && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-surface-muted p-2.5">
              <audio controls src={voiceUrl} className="h-8 flex-1" />
              <button
                type="button"
                onClick={() => replaceVoiceFile(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-rose-600"
                title="Remove audio"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-4">
          <div>
            <label
              htmlFor="mapsUrl"
              className="flex items-center gap-2 text-sm font-semibold text-slate-900"
            >
              <MapPin className="h-4 w-4 text-emerald-700" />
              Google Maps Link or Locality
            </label>
            <input
              id="mapsUrl"
              type="text"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="Paste maps.app.goo.gl link, lat/lng, or 'Beed Bypass, Sambhajinagar'"
              className="mt-2 w-full rounded-xl border border-slate-300 bg-surface-muted/40 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="extraText"
              className="text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Quick Notes / WhatsApp Blur (Optional)
            </label>
            <textarea
              id="extraText"
              rows={2}
              value={extraText}
              onChange={(e) => setExtraText(e.target.value)}
              placeholder="e.g. RERA P51500099999, 2 & 3 BHK from 52L, possession Dec 2027, clubhouse + EV bays..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-surface-muted/40 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Interior Theme Picker */}
      <div className="rounded-2xl border border-border bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <Palette className="h-4 w-4 text-amber-700" />
          <h3 className="text-sm font-semibold text-slate-900">
            Default 3D Interior Theme
          </h3>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {THEME_OPTIONS.map((opt) => {
            const active = interiorTheme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setInteriorTheme(opt.id)}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition-all",
                  active
                    ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                    : "border-border bg-surface-muted/40 text-slate-800 hover:border-slate-400"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{opt.name}</span>
                  <div className="flex -space-x-1">
                    {opt.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="h-4 w-4 rounded-full border border-white/70"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <p
                  className={cn(
                    "mt-1 text-xs",
                    active ? "text-slate-300" : "text-slate-500"
                  )}
                >
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Submit Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold">
            {isSubmitting ? PIPELINE_STEPS[stepIdx] : "Ready to extract canonical project JSON"}
          </p>
          <p className="text-xs text-slate-400">
            Creates a draft in review mode — you&apos;ll verify missing fields &amp; 2D floor plans before launch.
          </p>
        </div>
        <button
          type="submit"
          disabled={isSubmitting || isRecording}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Extracting...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Dump &amp; Extract Project
            </>
          )}
        </button>
      </div>
    </form>
  );
}
