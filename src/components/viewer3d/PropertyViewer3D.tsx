"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  Moon,
  Move3d,
  Play,
  RotateCcw,
  RotateCw,
  Square,
  Sun,
  Video,
} from "lucide-react";
import {
  CameraController,
  type DpadAction,
  type ViewerMode,
} from "@/components/viewer3d/CameraController";
import { LightingRig } from "@/components/viewer3d/LightingRig";
import { MiniMap, type CameraPose2D } from "@/components/viewer3d/MiniMap";
import { buildFurnitureGroup } from "@/lib/three/furniture-factory";
import { buildArchitectureGroup } from "@/lib/three/geometry-builder";
import { mountModelSlots } from "@/lib/three/model-library";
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
  pointGlideTarget: { x: number; z: number; nonce: number } | null;
  activeDpadRef: React.MutableRefObject<Set<DpadAction>>;
  tourPlaying: boolean;
  onCameraPose: (pose: CameraPose2D, roomId: string | null) => void;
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
  pointGlideTarget,
  activeDpadRef,
  tourPlaying,
  onCameraPose,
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
  const gltfLayerRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const layer = gltfLayerRef.current;
    if (!layer) return;
    return mountModelSlots(layer, furniture.modelSlots);
  }, [furniture]);

  useEffect(() => {
    return () => {
      architecture.dispose();
      furniture.dispose();
      textures.dispose();
    };
  }, [architecture, furniture, textures]);

  // Hide ceiling in Dollhouse so full layout shines; show dark studio cutaway wall caps in Dollhouse!
  useEffect(() => {
    architecture.ceilingGroup.visible = mode !== "dollhouse";
    architecture.wallCapsGroup.visible = mode === "dollhouse";
    for (const fan of furniture.fanRotors) {
      fan.visible = mode !== "dollhouse";
    }
  }, [architecture, furniture, mode]);

  // Gently spin wooden ceiling fans for a natural, lively home feel!
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    for (const fan of furniture.fanRotors) {
      if (fan.visible) fan.rotation.y += dt * 1.45;
    }
  });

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
      <group ref={gltfLayerRef} name="polyhaven_gltf_layer" />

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
        obstacles={furniture.obstacles}
        tourPath={tourPath}
        jumpTarget={jumpTarget}
        pointGlideTarget={pointGlideTarget}
        activeDpadRef={activeDpadRef}
        tourPlaying={tourPlaying}
        onCameraPose={onCameraPose}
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

  // Navigation & MiniMap state
  const [jumpTarget, setJumpTarget] = useState<{ room: RoomZone; nonce: number } | null>(null);
  const [pointGlideTarget, setPointGlideTarget] = useState<{
    x: number;
    z: number;
    nonce: number;
  } | null>(null);
  const [camPose, setCamPose] = useState<CameraPose2D | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const activeDpadRef = useRef<Set<DpadAction>>(new Set());

  // Auto-tour + Video Recorder state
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

  const activeUnit = unitTypes.find((u) => u.id === selectedUnitId) ?? unitTypes[0] ?? null;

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
        setStatusNotice(`Video downloaded locally (${json.error || "cloud upload skipped"}).`);
      }
    } catch (err) {
      setStatusNotice(`Recording stopped: ${err instanceof Error ? err.message : "error"}`);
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
        setStatusNotice("3D canvas not ready yet — wait a second and retry.");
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
    if (recordingFlagRef.current) void finishRecording();
  }

  function stepRoom(delta: -1 | 1) {
    if (!activeUnit) return;
    const rooms = activeUnit.plan_geometry.rooms;
    if (rooms.length === 0) return;
    const curIdx = rooms.findIndex((r) => r.id === activeRoomId);
    const nextIdx = curIdx === -1 ? 0 : (curIdx + delta + rooms.length) % rooms.length;
    setJumpTarget({ room: rooms[nextIdx], nonce: Date.now() });
  }

  function captureSnapshot() {
    const canvas = canvasElRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${mode}-snapshot.png`;
    a.click();
    setStatusNotice("Captured high-resolution 3D snapshot PNG.");
  }

  const pressDpad = (action: DpadAction) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      activeDpadRef.current.add(action);
    },
    onPointerUp: () => activeDpadRef.current.delete(action),
    onPointerLeave: () => activeDpadRef.current.delete(action),
    onPointerCancel: () => activeDpadRef.current.delete(action),
  });

  useEffect(() => {
    const clear = () => activeDpadRef.current.clear();
    window.addEventListener("pointerup", clear);
    return () => {
      window.removeEventListener("pointerup", clear);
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
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-3">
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
                "rounded-md border px-3 py-1.5 text-[12px] font-medium transition",
                activeUnit.id === u.id
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-surface text-ink-secondary hover:text-foreground"
              )}
            >
              {u.bhk} · {u.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
            {[
              { id: "dollhouse" as const, label: "Dollhouse", icon: Move3d },
              { id: "walkthrough" as const, label: "Walk", icon: Eye },
              { id: "autotour" as const, label: "Tour", icon: Play },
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
                    "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[12px] font-medium transition",
                    active
                      ? "bg-foreground text-background"
                      : "text-ink-secondary hover:text-foreground"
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
              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition",
              isNight
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-surface text-foreground hover:border-foreground/40"
            )}
          >
            {isNight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {isNight ? "Night" : "Day"}
          </button>

          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as InteriorTheme)}
            className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-[12px] font-medium text-foreground"
            title="Interior material theme"
          >
            <option value="modern_indian">Modern Indian</option>
            <option value="luxury_marble">Luxury Marble</option>
            <option value="warm_minimal">Warm Minimal</option>
          </select>

          <button
            type="button"
            onClick={captureSnapshot}
            title="Save snapshot PNG"
            aria-label="Save snapshot PNG"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-ink-secondary transition hover:border-foreground/40 hover:text-foreground"
          >
            <Camera className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main 3D Viewport */}
      <div className="relative h-[560px] w-full overflow-hidden rounded-lg border border-border bg-[#111315] md:h-[640px]">
        <CanvasErrorBoundary>
          <Canvas
            shadows="percentage"
            dpr={[1, 2]}
            camera={{ fov: 46, near: 0.1, far: 160, position: [12, 11, 14] }}
            gl={{
              antialias: true,
              preserveDrawingBuffer: true,
              toneMapping: 4, // ACESFilmicToneMapping
              toneMappingExposure: 1.08,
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
              pointGlideTarget={pointGlideTarget}
              activeDpadRef={activeDpadRef}
              tourPlaying={tourPlaying}
              onCameraPose={(pose, roomId) => {
                setCamPose(pose);
                setActiveRoomId(roomId);
              }}
              onSelectRoomPin={(room) => setJumpTarget({ room, nonce: Date.now() })}
              onFloorClick={(x, z) => setPointGlideTarget({ x, z, nonce: Date.now() })}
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
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-slate-950/68 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {plan.unitLabel} · {plan.widthM}m × {plan.depthM}m
          </div>
          <span className="w-fit rounded-full bg-slate-950/55 px-2.5 py-0.5 text-[10.5px] text-slate-200 backdrop-blur-sm">
            {mode === "walkthrough"
              ? "Wall-safe glide · Use D-Pad, WASD, drag look, or tap Mini-Map"
              : mode === "dollhouse"
                ? "Orbit & zoom · Click any room pin or Mini-Map"
                : "Smooth A* doorway auto-tour"}
          </span>
        </div>

        {/* Interactive Mini-Map (visible in Dollhouse & Walkthrough & Auto-Tour!) */}
        {!isRecording && (
          <div className="absolute right-4 top-4 z-20">
            <MiniMap
              plan={plan}
              pose={camPose}
              mode={mode}
              activeRoomId={activeRoomId}
              onNavigatePoint={(x, z) =>
                setPointGlideTarget({ x, z, nonce: Date.now() })
              }
            />
          </div>
        )}

        {/* Recording Live Pill */}
        {isRecording && (
          <div className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white shadow-lg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            REC {aspectPreset} · {Math.round(tourProgress * 100)}%
          </div>
        )}

        {/* On-Screen Walkthrough Navigation Buttons (D-Pad + Turn + Prev/Next Room) */}
        {mode === "walkthrough" && (
          <div className="absolute bottom-16 right-4 z-20 flex flex-col items-end gap-2">
            {/* Turn & Room step row */}
            <div className="flex items-center gap-1 rounded-2xl border border-white/20 bg-slate-950/75 p-1 text-white shadow-xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => stepRoom(-1)}
                title="Previous room"
                className="flex h-8 w-8 items-center justify-center rounded-xl hover:bg-white/15"
              >
                <ChevronLeft className="h-4 w-4 text-amber-300" />
              </button>
              <button
                type="button"
                title="Turn left (Q)"
                className="flex h-8 w-8 select-none items-center justify-center rounded-xl hover:bg-white/15 active:bg-amber-500 active:text-slate-950"
                {...pressDpad("turnLeft")}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Turn right (E)"
                className="flex h-8 w-8 select-none items-center justify-center rounded-xl hover:bg-white/15 active:bg-amber-500 active:text-slate-950"
                {...pressDpad("turnRight")}
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepRoom(1)}
                title="Next room"
                className="flex h-8 w-8 items-center justify-center rounded-xl hover:bg-white/15"
              >
                <ChevronRight className="h-4 w-4 text-amber-300" />
              </button>
            </div>

            {/* Hold-to-walk D-Pad */}
            <div className="grid grid-cols-3 gap-1 rounded-2xl border border-white/20 bg-slate-950/75 p-1.5 text-white shadow-xl backdrop-blur-md">
              <span />
              <button
                type="button"
                aria-label="Walk forward"
                className="flex h-9 w-9 select-none items-center justify-center rounded-xl bg-white/10 hover:bg-amber-500 hover:text-slate-950 active:scale-95"
                {...pressDpad("forward")}
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <span />
              <button
                type="button"
                aria-label="Step left"
                className="flex h-9 w-9 select-none items-center justify-center rounded-xl bg-white/10 hover:bg-amber-500 hover:text-slate-950 active:scale-95"
                {...pressDpad("left")}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Walk backward"
                className="flex h-9 w-9 select-none items-center justify-center rounded-xl bg-white/10 hover:bg-amber-500 hover:text-slate-950 active:scale-95"
                {...pressDpad("back")}
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Step right"
                className="flex h-9 w-9 select-none items-center justify-center rounded-xl bg-white/10 hover:bg-amber-500 hover:text-slate-950 active:scale-95"
                {...pressDpad("right")}
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Bottom HUD */}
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
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 pr-4">
              {plan.rooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setJumpTarget({ room, nonce: Date.now() })}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition",
                    activeRoomId === room.id
                      ? "border-amber-400 bg-amber-500 text-slate-950"
                      : "border-white/25 bg-slate-950/72 text-white hover:border-amber-400 hover:bg-amber-500 hover:text-slate-950"
                  )}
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
        <div className="flex flex-col gap-3 border-t border-border pt-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-[13px] font-medium text-foreground">
              <Video className="h-4 w-4 text-ink-secondary" />
              Export video
            </div>
            <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-[12px] font-medium">
              {(["16:9", "9:16"] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAspectPreset(preset)}
                  className={cn(
                    "rounded px-2.5 py-1 tabular-nums",
                    aspectPreset === preset
                      ? "bg-foreground text-background"
                      : "text-ink-secondary"
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-ink-secondary">
              <input
                type="checkbox"
                checked={dayNightMidTour}
                onChange={(e) => setDayNightMidTour(e.target.checked)}
                className="accent-[#111315]"
              />
              Day to night
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRecording || isUploadingVideo}
              onClick={() => startTour(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3.5 py-2 text-[12px] font-medium text-foreground hover:border-foreground/40 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Play tour
            </button>
            {isRecording ? (
              <button
                type="button"
                onClick={stopTour}
                className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-4 py-2 text-[12px] font-medium text-white hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop &amp; save
              </button>
            ) : (
              <button
                type="button"
                disabled={isUploadingVideo}
                onClick={() => startTour(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-4 py-2 text-[12px] font-medium text-background hover:opacity-90 disabled:opacity-60"
              >
                {isUploadingVideo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isUploadingVideo ? "Saving..." : "Record video"}
              </button>
            )}
          </div>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-md border border-border bg-surface-muted px-3.5 py-2 text-[12px] text-foreground">
          {statusNotice}
        </div>
      )}
    </div>
  );
}
