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
  swatches: [string, string, string];
}> = [
  { id: "modern_indian", name: "Modern Indian", swatches: ["#111315", "#8C5F3A", "#A8622A"] },
  { id: "luxury_marble", name: "Luxury Marble", swatches: ["#2E323B", "#E4E9EE", "#C8A45D"] },
  { id: "warm_minimal", name: "Warm Minimal", swatches: ["#3A3431", "#DED7CD", "#B67E4C"] },
];

const MAX_RECORDING_SECONDS = 120;

const PIPELINE_STEPS = [
  "Uploading files...",
  "Reading documents and voice note...",
  "Digitizing floor plan walls and rooms...",
  "Fetching nearby landmarks...",
];

function FileChips({ files, onRemove }: { files: File[]; onRemove: (idx: number) => void }) {
  if (files.length === 0) return null;
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {files.map((file, idx) => (
        <span
          key={`${file.name}-${idx}`}
          className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-surface-muted px-2 py-1 text-xs text-foreground"
        >
          <span className="max-w-[160px] truncate">{file.name}</span>
          <button
            type="button"
            onClick={() => onRemove(idx)}
            className="text-ink-muted hover:text-foreground"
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
      setError("Microphone unavailable. Upload an audio file instead.");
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
        replaceVoiceFile(new File([blob], `voice-note.${ext}`, { type: mime }));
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
      setError(err instanceof Error ? err.message : "Microphone permission denied.");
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
    for (const file of Array.from(e.dataTransfer.files)) {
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
      setError("Add at least one file, voice note, or Google Maps link.");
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

      const res = await fetch("/api/extract", { method: "POST", body: fd });
      const json = (await res.json()) as { projectId?: string; error?: string };
      if (!res.ok || !json.projectId) {
        throw new Error(json.error || "Extraction failed.");
      }
      router.push(`/studio/${json.projectId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setIsSubmitting(false);
    }
  }

  const mm = String(Math.floor(recordSeconds / 60)).padStart(2, "0");
  const ss = String(recordSeconds % 60).padStart(2, "0");

  return (
    <form onSubmit={handleSubmit} className="space-y-10">
      <div>
        <h1 className="text-3xl font-semibold tracking-[-0.025em] text-foreground">
          Add project source files
        </h1>
        <p className="mt-2 text-[15px] text-ink-secondary">
          Drop whatever you have. You review every detail before publishing.
        </p>
      </div>

      {/* Unified hairline upload matrix — flat, zero nested card stacks */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleSmartDrop}
        className={cn(
          "divide-y divide-border rounded-xl border bg-white transition",
          isDragging ? "border-accent ring-2 ring-accent/20" : "border-border"
        )}
      >
        <UploadRow
          icon={Layers}
          title="Floor plans"
          hint="PNG, JPG, WebP, or PDF"
          accept=".png,.jpg,.jpeg,.webp,.pdf,image/*,application/pdf"
          multiple
          files={floorPlans}
          onPick={(list) => setFloorPlans((prev) => [...prev, ...list])}
          onRemove={(i) => setFloorPlans((prev) => prev.filter((_, idx) => idx !== i))}
        />
        <UploadRow
          icon={FileText}
          title="Brochure or rate card"
          hint="PDF or image scan"
          accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
          multiple
          files={brochures}
          onPick={(list) => setBrochures((prev) => [...prev, ...list])}
          onRemove={(i) => setBrochures((prev) => prev.filter((_, idx) => idx !== i))}
        />
        <UploadRow
          icon={ImageIcon}
          title="Property photos"
          hint="Used in microsite, PDFs, ads, and reels"
          accept="image/*"
          multiple
          files={photos}
          onPick={(list) => setPhotos((prev) => [...prev, ...list])}
          onRemove={(i) => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}
        />
        <UploadRow
          icon={Upload}
          title="Builder logo"
          hint="Optional PNG or JPG"
          accept="image/*"
          files={logo ? [logo] : []}
          onPick={(list) => list[0] && setLogo(list[0])}
          onRemove={() => setLogo(null)}
        />
      </div>

      {/* Location + Voice side-by-side without outer heavy cards */}
      <div className="grid gap-10 md:grid-cols-2">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Mic className="h-4 w-4 text-ink-secondary" />
              Voice note
            </label>
            <span className="text-xs tabular-nums text-ink-muted">
              {mm}:{ss} / 02:00
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isRecording ? (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-foreground px-3.5 text-xs font-medium text-white hover:bg-neutral-800"
              >
                <Mic className="h-3.5 w-3.5" />
                {voiceFile ? "Re-record" : "Record"}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-rose-600 px-3.5 text-xs font-medium text-white hover:bg-rose-700"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </button>
            )}
            <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-border bg-white px-3.5 text-xs font-medium text-foreground hover:border-neutral-400">
              Upload audio
              <input
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.opus"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && replaceVoiceFile(e.target.files[0])}
              />
            </label>
            {isRecording && (
              <div className="flex items-center gap-1 pl-1">
                {[0, 0.15, 0.3, 0.1, 0.25].map((delay, i) => (
                  <span
                    key={i}
                    className="h-4 w-0.5 rounded-full bg-rose-500"
                    style={{ animation: `pulse-bar 0.8s ease-in-out ${delay}s infinite` }}
                  />
                ))}
              </div>
            )}
          </div>
          {voiceUrl && voiceFile && (
            <div className="flex items-center gap-2">
              <audio controls src={voiceUrl} className="h-9 flex-1" />
              <button
                type="button"
                onClick={() => replaceVoiceFile(null)}
                className="p-1.5 text-ink-muted hover:text-rose-600"
                aria-label="Remove audio"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="mapsUrl"
              className="flex items-center gap-2 text-sm font-medium text-foreground"
            >
              <MapPin className="h-4 w-4 text-ink-secondary" />
              Location or Google Maps link
            </label>
            <input
              id="mapsUrl"
              type="text"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="Paste link or city name"
              className="mt-2 h-10 w-full rounded-lg border border-border bg-white px-3 text-sm text-foreground placeholder:text-ink-muted focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="extraText" className="text-sm font-medium text-foreground">
              Notes
            </label>
            <textarea
              id="extraText"
              rows={2}
              value={extraText}
              onChange={(e) => setExtraText(e.target.value)}
              placeholder="Optional pricing, RERA, or possession notes"
              className="mt-2 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground placeholder:text-ink-muted focus:border-foreground focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Compact Interior Theme Swatches */}
      <div className="border-t border-border pt-8">
        <p className="mb-3 text-sm font-medium text-foreground">3D interior finish</p>
        <div className="flex flex-wrap gap-2.5">
          {THEME_OPTIONS.map((opt) => {
            const active = interiorTheme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setInteriorTheme(opt.id)}
                className={cn(
                  "inline-flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium transition",
                  active
                    ? "border-foreground bg-foreground text-white"
                    : "border-border bg-white text-foreground hover:border-neutral-400"
                )}
              >
                <span className="flex -space-x-1">
                  {opt.swatches.map((hex) => (
                    <span
                      key={hex}
                      className="h-3.5 w-3.5 rounded-full border border-white/80"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
                {opt.name}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </p>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <span className="text-sm text-ink-secondary">
          {isSubmitting ? PIPELINE_STEPS[stepIdx] : "Creates a draft for review."}
        </span>
        <button
          type="submit"
          disabled={isSubmitting || isRecording}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-foreground px-6 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isSubmitting ? "Extracting..." : "Extract project"}
        </button>
      </div>
    </form>
  );
}

function UploadRow(props: {
  icon: React.ElementType;
  title: string;
  hint: string;
  accept: string;
  multiple?: boolean;
  files: File[];
  onPick: (files: File[]) => void;
  onRemove: (index: number) => void;
}) {
  const Icon = props.icon;
  return (
    <div className="p-4 sm:px-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Icon className="h-4 w-4 shrink-0 text-ink-secondary" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{props.title}</p>
            <p className="text-xs text-ink-muted">{props.hint}</p>
          </div>
        </div>
        <label className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-md border border-border bg-white px-3 text-xs font-medium text-foreground hover:border-neutral-400">
          {props.files.length > 0 && !props.multiple ? "Replace" : "Choose"}
          <input
            type="file"
            multiple={props.multiple}
            accept={props.accept}
            className="hidden"
            onChange={(e) => {
              if (e.target.files) props.onPick(Array.from(e.target.files));
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <FileChips files={props.files} onRemove={props.onRemove} />
    </div>
  );
}
