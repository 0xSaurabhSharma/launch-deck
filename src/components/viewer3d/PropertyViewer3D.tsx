"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import {
  Camera,
  Download,
  Eye,
  Loader2,
  Moon,
  Move3d,
  Play,
  Square,
  Sun,
  Video,
} from "lucide-react";
import { CameraController, type ViewerMode } from "@/components/viewer3d/CameraController";
import { LightingRig } from "@/components/viewer3d/LightingRig";
import { buildFurnitureGroup } from "@/lib/three/furniture-factory";
import { buildArchitectureGroup } from "@/lib/three/geometry-builder";
import { buildAutoTourPath } from "@/lib/three/pathfinder";
import { createProceduralTextures } from "@/lib/three/textures";
import {
  startCinemaRecorder,
  triggerBlobDownload,
  type RecorderSession,
  type VideoAspectPreset,
} from "@/lib/three/video-recorder";
import type { PlanGeometry, RoomZone } from "@/types/geometry";
import type { AssetRow, InteriorTheme, UnitTypeRow } from "@/types/project";
import { cn, formatLakhs } from "@/lib/utils";

interface PropertyViewer3DProps {
  projectId: string;
  projectName: string;
  reraNumber?: string;
  startingPriceLakhs?: number;
  initialTheme: InteriorTheme;
  unitTypes: UnitTypeRow[];
  showExportControls?: boolean;
  onVideoSaved?: (asset: AssetRow) => void;
}

class CanvasErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
          <Camera className="h-9 w-9 text-amber-600" />
          <h3 className="mt-3 text-sm font-bold text-slate-900">
            WebGL 3D View Unavailable
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-600">
            {this.state.message || "Your browser or GPU driver blocked WebGL rendering."}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

interface ApartmentSceneProps {
  plan: PlanGeometry;
  theme: InteriorTheme;
  mode: ViewerMode;
  isNight: boolean;
  nightOverride: number | null;
  jumpTarget: { room: RoomZone; nonce: number } | null;
  floorGlideTarget: { x: number; z: number; nonce: number } | null;
  tourPlaying: boolean;
  onSelectRoomPin: (room: RoomZone) => void;
  onFloorClick: (x: number, z: number) => void;
  onTourProgress: (progress: number, roomLabel: string) => void;
  onTourComplete: () => void;
}

function ApartmentScene({
  plan,
  theme,
  mode,
  isNight,
  nightOverride,
  jumpTarget,
  floorGlideTarget,
  tourPlaying,
  onSelectRoomPin,
  onFloorClick,
  onTourProgress,
  onTourComplete,
}: ApartmentSceneProps) {
  const textures = useMemo(() => createProceduralTextures(theme), [theme]);
  const architecture = useMemo(
    () => buildArchitectureGroup(plan, theme, textures),
    [plan, theme, textures]
  );
  const furniture = useMemo(
    () => buildFurnitureGroup(plan, theme, textures),
    [plan, theme, textures]
  );
  const tourPath = useMemo(
    () => buildAutoTourPath(plan, furniture.obstacles),
    [plan, furniture.obstacles]
  );

  // Dispose GPU assets cleanly when unit/theme changes or unmounts
  useEffect(() => {
    return () => {
      architecture.dispose();
      furniture.dispose();
      textures.dispose();
    };
  }, [architecture, furniture, textures]);

  // Toggle ceiling visibility automatically: hidden in Dollhouse, visible in Walkthrough & Auto-Tour
  useEffect(() => {
    architecture.ceilingGroup.visible = mode !== "dollhouse";
  }, [architecture, mode]);

  const allEmissive = useMemo(
    () => [...architecture.emissiveMaterials, ...furniture.lampEmissiveMaterials],
    [architecture.emissiveMaterials, furniture.lampEmissiveMaterials]
  );

  const handleSceneClick = (e: ThreeEvent<MouseEvent>) => {
    if (mode !== "walkthrough") return;
    if (e.object?.userData?.walkable) {
      e.stopPropagation();
      onFloorClick(e.point.x, e.point.z);
    }
  };

  return (
    <>
      <LightingRig
        isNight={isNight}
        nightOverride={nightOverride}
        emissiveMaterials={allEmissive}
        lampAnchors={furniture.lampAnchors}
        planWidth={plan.widthM}
        planDepth={plan.depthM}
      />

      <primitive object={architecture.root} onClick={handleSceneClick} />
      <primitive object={furniture.group} />

      {/* Clickable floating HTML room pins in Dollhouse mode */}
      {mode === "dollhouse" &&
        plan.rooms.map((room) => (
          <Html
            key={room.id}
            position={[room.center[0], 1.15, room.center[1]]}
            center
            distanceFactor={15}
            zIndexRange={[10, 0]}
          >
            <button
              type="button"
              onClick={() => onSelectRoomPin(room)}
              className="group flex flex-col items-center rounded-full border border-white/80 bg-slate-950/80 px-2.5 py-1 text-white shadow-lg backdrop-blur-sm transition hover:scale-105 hover:bg-amber-500 hover:text-slate-950"
            >
              <span className="whitespace-nowrap text-[10px] font-bold leading-tight">
                {room.label}
              </span>
              {room.areaSqFt && (
                <span className="whitespace-nowrap text-[8.5px] text-amber-300 group-hover:text-slate-900">
                  {room.areaSqFt} sq.ft
                </span>
              )}
            </button>
          </Html>
        ))}

      <CameraController
        mode={mode}
        plan={plan}
        tourPath={tourPath}
        jumpTarget={jumpTarget}
        floorGlideTarget={floorGlideTarget}
        tourPlaying={tourPlaying}
        onTourProgress={onTourProgress}
        onTourComplete={onTourComplete}
      />
    </>
  );
}

export function PropertyViewer3D({
  projectId,
  projectName,
  reraNumber,
  startingPriceLakhs,
  initialTheme,
  unitTypes,
  showExportControls = true,
  onVideoSaved,
}: PropertyViewer3DProps) {
  const [selectedUnitId, setSelectedUnitId] = useState(unitTypes[0]?.id ?? "");
  const [theme, setTheme] = useState<InteriorTheme>(initialTheme);
  const [mode, setMode] = useState<ViewerMode>("dollhouse");
  const [isNight, setIsNight] = useState(false);

  // Interaction signals
  const [jumpTarget, setJumpTarget] = useState<{ room: RoomZone; nonce: number } | null>(null);
  const [floorGlideTarget, setFloorGlideTarget] = useState<{
    x: number;
    z: number;
    nonce: number;
  } | null>(null);

  // Auto-tour + Cinema Video Recorder state
  const [tourPlaying, setTourPlaying] = useState(false);
  const [tourProgress, setTourProgress] = useState(0);
  const [tourRoomLabel, setTourRoomLabel] = useState("");
  const [aspectPreset, setAspectPreset] = useState<VideoAspectPreset>("16:9");
  const [dayNightMidTour, setDayNightMidTour] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<RecorderSession | null>(null);
  const recordingFlagRef = useRef(false);

  const activeUnit =
    unitTypes.find((u) => u.id === selectedUnitId) ?? unitTypes[0] ?? null;

  const nightOverride = useMemo(() => {
    if (mode !== "autotour" || !tourPlaying || !dayNightMidTour) return null;
    if (tourProgress < 0.36) return 0;
    if (tourProgress > 0.64) return 1;
    return (tourProgress - 0.36) / 0.28;
  }, [mode, tourPlaying, dayNightMidTour, tourProgress]);

  const finishRecording = useCallback(async () => {
    const session = recorderRef.current;
    if (!session || !recordingFlagRef.current) return;
    recordingFlagRef.current = false;
    setIsRecording(false);
    setStatusNotice("Encoding video & downloading...");

    try {
      const blob = await session.stopAndFinalize();
      recorderRef.current = null;
      const ext = blob.type.includes("mp4") ? "mp4" : "webm";
      const fileName = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${aspectPreset.replace(":", "x")}.${ext}`;
      triggerBlobDownload(blob, fileName);

      // Upload to Supabase Storage so Microsite & Reels inherit it automatically
      setIsUploadingVideo(true);
      const fd = new FormData();
      fd.append("video", new File([blob], fileName, { type: blob.type || "video/webm" }));
      fd.append("unitTypeId", activeUnit?.id ?? "");
      fd.append("aspect", aspectPreset);
      fd.append("dayNightTransition", String(dayNightMidTour));

      const res = await fetch(`/api/projects/${projectId}/assets/video`, {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { asset?: AssetRow; error?: string };
      if (res.ok && json.asset) {
        onVideoSaved?.(json.asset);
        setStatusNotice(`Video downloaded & saved to project assets (${aspectPreset}).`);
      } else {
        setStatusNotice(
          `Video downloaded locally (upload notice: ${json.error || "failed"}).`
        );
      }
    } catch (err) {
      setStatusNotice(
        `Recording stopped: ${err instanceof Error ? err.message : "error"}`
      );
    } finally {
      setIsUploadingVideo(false);
    }
  }, [projectId, projectName, aspectPreset, activeUnit?.id, dayNightMidTour, onVideoSaved]);

  const handleTourComplete = useCallback(() => {
    setTourPlaying(false);
    if (recordingFlagRef.current) {
      void finishRecording();
    } else {
      setStatusNotice("Auto-tour complete.");
    }
  }, [finishRecording]);

  function startTour(record: boolean) {
    setStatusNotice(null);
    setTourProgress(0);
    setMode("autotour");
    setTourPlaying(true);

    if (record) {
      if (!canvasElRef.current) {
        setStatusNotice("3D canvas not ready yet — wait a moment and try again.");
        return;
      }
      recordingFlagRef.current = true;
      setIsRecording(true);
      recorderRef.current = startCinemaRecorder({
        sourceCanvas: canvasElRef.current,
        aspect: aspectPreset,
        projectName,
        reraNumber,
        priceLabel:
          startingPriceLakhs && startingPriceLakhs > 0
            ? formatLakhs(startingPriceLakhs)
            : undefined,
      });
      setStatusNotice(
        `Recording ${aspectPreset} walkthrough${dayNightMidTour ? " with Day → Night transition" : ""}...`
      );
    }
  }

  function stopTour() {
    setTourPlaying(false);
    if (recordingFlagRef.current) {
      void finishRecording();
    }
  }

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
    };
  }, []);

  if (!activeUnit) {
    return (
      <div className="rounded-2xl border border-border bg-white p-10 text-center text-sm text-slate-500">
        No floor plans available to render in 3D.
      </div>
    );
  }

  const plan = activeUnit.plan_geometry;

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-border bg-white px-3.5 py-2.5 shadow-xs">
        {/* Unit Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          {unitTypes.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => {
                setSelectedUnitId(u.id);
                setTourPlaying(false);
              }}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                activeUnit.id === u.id
                  ? "bg-slate-900 text-white"
                  : "bg-surface-muted text-slate-700 hover:bg-slate-200"
              )}
            >
              {u.bhk} · {u.label}
            </button>
          ))}
        </div>

        {/* Modes + Theme + Day/Night */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-surface-muted/70 p-0.5">
            {[
              { id: "dollhouse" as const, label: "Dollhouse", icon: Move3d },
              { id: "walkthrough" as const, label: "Walkthrough", icon: Eye },
              { id: "autotour" as const, label: "Auto-Tour", icon: Play },
            ].map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (isRecording) stopTour();
                    setMode(m.id);
                    setTourPlaying(m.id === "autotour");
                    if (m.id === "autotour") setTourProgress(0);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    active ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsNight((n) => !n)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition",
              isNight
                ? "border-indigo-700 bg-slate-900 text-amber-300"
                : "border-amber-300 bg-amber-50 text-amber-900"
            )}
          >
            {isNight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {isNight ? "Night" : "Day"}
          </button>

          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as InteriorTheme)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            title="Interior material theme"
          >
            <option value="modern_indian">Modern Indian</option>
            <option value="luxury_marble">Luxury Marble</option>
            <option value="warm_minimal">Warm Minimal</option>
          </select>
        </div>
      </div>

      {/* Main 3D Viewport */}
      <div className="relative h-[540px] w-full overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 shadow-lg md:h-[620px]">
        <CanvasErrorBoundary>
          <Canvas
            shadows="percentage"
            dpr={[1, 2]}
            camera={{ fov: 48, near: 0.1, far: 140, position: [12, 11, 14] }}
            gl={{
              antialias: true,
              preserveDrawingBuffer: true,
              toneMapping: 4, // ACESFilmicToneMapping
              toneMappingExposure: 1.05,
            }}
            onCreated={({ gl }) => {
              canvasElRef.current = gl.domElement;
            }}
          >
            <ApartmentScene
              plan={plan}
              theme={theme}
              mode={mode}
              isNight={isNight}
              nightOverride={nightOverride}
              jumpTarget={jumpTarget}
              floorGlideTarget={floorGlideTarget}
              tourPlaying={tourPlaying}
              onSelectRoomPin={(room) =>
                setJumpTarget({ room, nonce: Date.now() })
              }
              onFloorClick={(x, z) =>
                setFloorGlideTarget({ x, z, nonce: Date.now() })
              }
              onTourProgress={(p, label) => {
                setTourProgress(p);
                setTourRoomLabel(label);
              }}
              onTourComplete={handleTourComplete}
            />
          </Canvas>
        </CanvasErrorBoundary>

        {/* Top-left subtle info overlay */}
        <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-1">
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-slate-950/65 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {plan.unitLabel} · {plan.widthM}m × {plan.depthM}m
          </div>
          {mode === "walkthrough" && (
            <span className="w-fit rounded-full bg-slate-950/55 px-2.5 py-0.5 text-[10.5px] text-slate-200 backdrop-blur-sm">
              Drag to look · WASD / Arrows or tap floor to glide
            </span>
          )}
          {mode === "dollhouse" && (
            <span className="w-fit rounded-full bg-slate-950/55 px-2.5 py-0.5 text-[10.5px] text-slate-200 backdrop-blur-sm">
              Orbit &amp; zoom · Click any room pin to inspect
            </span>
          )}
        </div>

        {/* Recording Live Pill */}
        {isRecording && (
          <div className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white shadow-lg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            REC {aspectPreset} · {Math.round(tourProgress * 100)}%
          </div>
        )}

        {/* Bottom HUD: Walkthrough room jump pills OR Auto-Tour timeline */}
        <div className="absolute inset-x-4 bottom-4 flex flex-col gap-2">
          {mode === "autotour" && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-950/75 px-4 py-2.5 text-white backdrop-blur-md">
              <button
                type="button"
                onClick={() => (tourPlaying ? stopTour() : startTour(false))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-slate-950 hover:bg-amber-400"
              >
                {tourPlaying ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
              </button>
              <div className="min-w-[160px] flex-1">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-amber-300">
                    {tourRoomLabel || "Dynamic A* Spline Tour"}
                  </span>
                  <span className="font-mono text-slate-300">
                    {Math.round(tourProgress * 100)}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-100"
                    style={{ width: `${Math.round(tourProgress * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {mode === "walkthrough" && (
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {plan.rooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setJumpTarget({ room, nonce: Date.now() })}
                  className="shrink-0 rounded-full border border-white/25 bg-slate-950/70 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:border-amber-400 hover:bg-amber-500 hover:text-slate-950"
                >
                  {room.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Export Walkthrough Video Controls */}
      {showExportControls && (
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-4 shadow-xs md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Video className="h-4.5 w-4.5 text-amber-600" />
              Dynamic Walkthrough Export
            </div>
            <div className="inline-flex rounded-lg border border-border bg-surface-muted/70 p-0.5 text-xs font-semibold">
              {(["16:9", "9:16"] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAspectPreset(preset)}
                  className={cn(
                    "rounded-md px-2.5 py-1",
                    aspectPreset === preset
                      ? "bg-slate-900 text-white"
                      : "text-slate-600"
                  )}
                >
                  {preset === "16:9" ? "16:9 Landscape" : "9:16 Reel"}
                </button>
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={dayNightMidTour}
                onChange={(e) => setDayNightMidTour(e.target.checked)}
                className="accent-amber-600"
              />
              Day → Night Mid-Tour
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRecording || isUploadingVideo}
              onClick={() => startTour(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-emerald-600" />
              Play Dynamic Tour
            </button>
            {isRecording ? (
              <button
                type="button"
                onClick={stopTour}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop &amp; Save Video
              </button>
            ) : (
              <button
                type="button"
                disabled={isUploadingVideo}
                onClick={() => startTour(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
              >
                {isUploadingVideo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isUploadingVideo ? "Saving to Cloud..." : "Export Walkthrough Video"}
              </button>
            )}
          </div>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
          {statusNotice}
        </div>
      )}
    </div>
  );
}
