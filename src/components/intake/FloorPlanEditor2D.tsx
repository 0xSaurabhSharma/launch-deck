"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  DoorOpen,
  Grid3x3,
  Loader2,
  MousePointer2,
  Plus,
  Route,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  Opening,
  OpeningType,
  PlanGeometry,
  RoomType,
  RoomZone,
  WallSegment,
} from "@/types/geometry";
import { cn } from "@/lib/utils";

type EditorTool = "select" | "add_wall" | "add_opening" | "delete";

interface FloorPlanEditor2DProps {
  geometry: PlanGeometry;
  sourcePlanUrl?: string | null;
  onChange: (next: PlanGeometry) => void;
  onSave?: () => Promise<void>;
  isSaving?: boolean;
  onReExtract?: () => Promise<void>;
  isReExtracting?: boolean;
}

const ROOM_COLORS: Record<RoomType, string> = {
  ENTRY: "#e2e8f0",
  LIVING: "#fef3c7",
  DINING: "#fde68a",
  KITCHEN: "#ffedd5",
  MASTER_BED: "#dbeafe",
  BEDROOM: "#e0e7ff",
  BATHROOM: "#cffafe",
  BALCONY: "#d1fae5",
  HALLWAY: "#f1f5f9",
  POOJA: "#fce7f3",
};

const ROOM_TYPES: RoomType[] = [
  "ENTRY",
  "LIVING",
  "DINING",
  "KITCHEN",
  "MASTER_BED",
  "BEDROOM",
  "BATHROOM",
  "BALCONY",
  "HALLWAY",
  "POOJA",
];

const OPENING_TYPES: OpeningType[] = ["door", "window", "balcony_slider", "arch"];

const PX_PER_M = 58;
const PAD_PX = 48;

function roundGrid(n: number, snap: boolean): number {
  if (!snap) return Math.round(n * 100) / 100;
  return Math.round(n * 10) / 10; // 0.1m snap
}

function pointToSegmentDistance(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): { dist: number; t: number; len: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return { dist: Math.hypot(px - x1, pz - z1), t: 0, len: 0 };
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const projX = x1 + t * dx;
  const projZ = z1 + t * dz;
  return { dist: Math.hypot(px - projX, pz - projZ), t, len: Math.sqrt(lenSq) };
}

export function FloorPlanEditor2D({
  geometry,
  sourcePlanUrl,
  onChange,
  onSave,
  isSaving,
  onReExtract,
  isReExtracting,
}: FloorPlanEditor2DProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tool, setTool] = useState<EditorTool>("select");
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [overlayOpacity, setOverlayOpacity] = useState(0.3);
  const [showTourPath, setShowTourPath] = useState(true);
  const [newOpeningType, setNewOpeningType] = useState<OpeningType>("door");
  const [pendingWallStart, setPendingWallStart] = useState<[number, number] | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(
    geometry.rooms[0]?.id ?? null
  );
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const [dragHandle, setDragHandle] = useState<{
    wallId: string;
    end: "start" | "end";
  } | null>(null);

  const svgWidth = Math.max(600, geometry.widthM * PX_PER_M + PAD_PX * 2);
  const svgHeight = Math.max(460, geometry.depthM * PX_PER_M + PAD_PX * 2);

  const toX = (m: number) => PAD_PX + m * PX_PER_M;
  const toZ = (m: number) => PAD_PX + m * PX_PER_M;

  function pointerToMeters(e: React.PointerEvent<SVGSVGElement>): [number, number] {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const rect = svg.getBoundingClientRect();
    const scaleX = svgWidth / rect.width;
    const scaleY = svgHeight / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;
    return [
      roundGrid(Math.max(0, (px - PAD_PX) / PX_PER_M), snapToGrid),
      roundGrid(Math.max(0, (py - PAD_PX) / PX_PER_M), snapToGrid),
    ];
  }

  const wallMap = useMemo(() => {
    const m = new Map<string, WallSegment>();
    for (const w of geometry.walls) m.set(w.id, w);
    return m;
  }, [geometry.walls]);

  const roomMap = useMemo(() => {
    const m = new Map<string, RoomZone>();
    for (const r of geometry.rooms) m.set(r.id, r);
    return m;
  }, [geometry.rooms]);

  const selectedRoom = selectedRoomId ? roomMap.get(selectedRoomId) ?? null : null;
  const selectedWall = selectedWallId ? wallMap.get(selectedWallId) ?? null : null;
  const selectedOpening = selectedOpeningId
    ? geometry.openings.find((o) => o.id === selectedOpeningId) ?? null
    : null;

  function handleSvgPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!dragHandle) return;
    const [mx, mz] = pointerToMeters(e);
    const nextWalls = geometry.walls.map((w) => {
      if (w.id !== dragHandle.wallId) return w;
      return {
        ...w,
        [dragHandle.end]: [mx, mz] as [number, number],
      };
    });
    onChange({
      ...geometry,
      walls: nextWalls,
      widthM: Math.max(geometry.widthM, mx),
      depthM: Math.max(geometry.depthM, mz),
    });
  }

  function handleSvgPointerUp() {
    if (dragHandle) setDragHandle(null);
  }

  function handleCanvasClick(e: React.MouseEvent<SVGSVGElement>) {
    if (tool === "select") return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = svgWidth / rect.width;
    const scaleY = svgHeight / rect.height;
    const mx = roundGrid(
      Math.max(0, ((e.clientX - rect.left) * scaleX - PAD_PX) / PX_PER_M),
      snapToGrid
    );
    const mz = roundGrid(
      Math.max(0, ((e.clientY - rect.top) * scaleY - PAD_PX) / PX_PER_M),
      snapToGrid
    );

    if (tool === "add_wall") {
      if (!pendingWallStart) {
        setPendingWallStart([mx, mz]);
      } else {
        const len = Math.hypot(mx - pendingWallStart[0], mz - pendingWallStart[1]);
        if (len >= 0.3) {
          const newWall: WallSegment = {
            id: `w_${Date.now().toString(36)}`,
            start: pendingWallStart,
            end: [mx, mz],
            thicknessM: 0.12,
            isExterior: false,
          };
          onChange({
            ...geometry,
            walls: [...geometry.walls, newWall],
            widthM: Math.max(geometry.widthM, mx, pendingWallStart[0]),
            depthM: Math.max(geometry.depthM, mz, pendingWallStart[1]),
          });
          setSelectedWallId(newWall.id);
          setSelectedRoomId(null);
          setSelectedOpeningId(null);
        }
        setPendingWallStart(null);
      }
      return;
    }

    if (tool === "add_opening") {
      let bestWall: WallSegment | null = null;
      let bestDist = Infinity;
      let bestOffset = 0;
      let bestLen = 0;
      for (const w of geometry.walls) {
        const res = pointToSegmentDistance(mx, mz, w.start[0], w.start[1], w.end[0], w.end[1]);
        if (res.dist < bestDist) {
          bestDist = res.dist;
          bestWall = w;
          bestOffset = res.t * res.len;
          bestLen = res.len;
        }
      }
      if (bestWall && bestDist <= 0.65 && bestLen >= 0.8) {
        const width =
          newOpeningType === "balcony_slider"
            ? Math.min(2.2, bestLen - 0.1)
            : newOpeningType === "window"
              ? Math.min(1.5, bestLen - 0.1)
              : Math.min(0.9, bestLen - 0.1);
        const offsetM = Math.max(0, Math.min(bestOffset - width / 2, bestLen - width));
        const newOpening: Opening = {
          id: `op_${Date.now().toString(36)}`,
          type: newOpeningType,
          wallId: bestWall.id,
          offsetM: Math.round(offsetM * 100) / 100,
          widthM: Math.round(width * 100) / 100,
          heightM: newOpeningType === "window" ? 1.4 : 2.1,
          sillM: newOpeningType === "window" ? 0.9 : 0,
        };
        onChange({
          ...geometry,
          openings: [...geometry.openings, newOpening],
        });
        setSelectedOpeningId(newOpening.id);
        setSelectedWallId(null);
        setSelectedRoomId(null);
      }
    }
  }

  function updateRoom(id: string, patch: Partial<RoomZone>) {
    onChange({
      ...geometry,
      rooms: geometry.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  }

  function updateOpening(id: string, patch: Partial<Opening>) {
    onChange({
      ...geometry,
      openings: geometry.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)),
    });
  }

  function moveTourItem(index: number, delta: -1 | 1) {
    const next = [...geometry.tourOrder];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange({ ...geometry, tourOrder: next });
  }

  const tourPoints = geometry.tourOrder
    .map((id) => roomMap.get(id))
    .filter((r): r is RoomZone => Boolean(r))
    .map((r) => `${toX(r.center[0])},${toZ(r.center[1])}`)
    .join(" ");

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      {/* Left: Canvas Area */}
      <div className="rounded-2xl border border-border bg-white shadow-xs overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "select" as const, label: "Select / Drag", icon: MousePointer2 },
              { id: "add_wall" as const, label: "Add Wall", icon: Plus },
              { id: "add_opening" as const, label: "Add Opening", icon: DoorOpen },
              { id: "delete" as const, label: "Delete", icon: Trash2 },
            ].map((btn) => {
              const Icon = btn.icon;
              const active = tool === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => {
                    setTool(btn.id);
                    setPendingWallStart(null);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition",
                    active
                      ? "bg-slate-900 text-white"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {btn.label}
                </button>
              );
            })}

            {tool === "add_opening" && (
              <select
                value={newOpeningType}
                onChange={(e) => setNewOpeningType(e.target.value as OpeningType)}
                className="ml-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium"
              >
                {OPENING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace("_", " ")}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setSnapToGrid((s) => !s)}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium",
                snapToGrid
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-600"
              )}
            >
              <Grid3x3 className="h-3.5 w-3.5" />
              0.1m Snap
            </button>
            <button
              type="button"
              onClick={() => setShowTourPath((s) => !s)}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium",
                showTourPath
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : "border-slate-200 bg-white text-slate-600"
              )}
            >
              <Route className="h-3.5 w-3.5" />
              Tour Path
            </button>
            {sourcePlanUrl && (
              <label className="flex items-center gap-1.5 text-slate-600">
                Overlay
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="w-20 accent-amber-600"
                />
              </label>
            )}
          </div>
        </div>

        {/* Hint bar */}
        <div className="flex items-center justify-between border-b border-border/60 bg-white px-4 py-1.5 text-[11px] text-slate-500">
          <span>
            {tool === "select" &&
              "Click rooms/walls/openings to edit. Drag amber corner dots to reposition walls."}
            {tool === "add_wall" &&
              (pendingWallStart
                ? `Start set at (${pendingWallStart[0]}m, ${pendingWallStart[1]}m). Click end point.`
                : "Click first point on grid to start a new wall.")}
            {tool === "add_opening" &&
              `Click close to any wall to drop a ${newOpeningType.replace("_", " ")}.`}
            {tool === "delete" && "Click any wall or opening to remove it."}
          </span>
          <span className="font-mono">
            {geometry.widthM.toFixed(1)}m × {geometry.depthM.toFixed(1)}m · {geometry.rooms.length} rooms · {geometry.walls.length} walls
          </span>
        </div>

        {/* Interactive SVG */}
        <div className="overflow-auto bg-slate-50 p-3">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="mx-auto w-full max-w-[920px] select-none rounded-xl border border-slate-200 bg-white shadow-inner"
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerLeave={handleSvgPointerUp}
            onClick={handleCanvasClick}
          >
            {/* 1m background grid */}
            <defs>
              <pattern
                id="meter-grid"
                width={PX_PER_M}
                height={PX_PER_M}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${PX_PER_M} 0 L 0 0 0 ${PX_PER_M}`}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width={svgWidth} height={svgHeight} fill="url(#meter-grid)" />

            {/* Optional reference floor plan overlay */}
            {sourcePlanUrl && (
              <image
                href={sourcePlanUrl}
                x={PAD_PX}
                y={PAD_PX}
                width={geometry.widthM * PX_PER_M}
                height={geometry.depthM * PX_PER_M}
                opacity={overlayOpacity}
                preserveAspectRatio="none"
              />
            )}

            {/* Room Polygons */}
            {geometry.rooms.map((room) => {
              const pts = room.polygon.map(([x, z]) => `${toX(x)},${toZ(z)}`).join(" ");
              const selected = selectedRoomId === room.id;
              return (
                <g
                  key={room.id}
                  onClick={(e) => {
                    if (tool === "select") {
                      e.stopPropagation();
                      setSelectedRoomId(room.id);
                      setSelectedWallId(null);
                      setSelectedOpeningId(null);
                    }
                  }}
                  className={tool === "select" ? "cursor-pointer" : ""}
                >
                  <polygon
                    points={pts}
                    fill={ROOM_COLORS[room.type] ?? "#f1f5f9"}
                    fillOpacity={selected ? 0.85 : 0.55}
                    stroke={selected ? "#b45309" : "transparent"}
                    strokeWidth={selected ? 2.5 : 0}
                  />
                  <text
                    x={toX(room.center[0])}
                    y={toZ(room.center[1]) - 4}
                    textAnchor="middle"
                    className="fill-slate-800 text-[11px] font-bold pointer-events-none"
                  >
                    {room.label}
                  </text>
                  {room.areaSqFt && (
                    <text
                      x={toX(room.center[0])}
                      y={toZ(room.center[1]) + 10}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9.5px] font-medium pointer-events-none"
                    >
                      {room.areaSqFt} sq.ft
                    </text>
                  )}
                </g>
              );
            })}

            {/* Tour Order Path */}
            {showTourPath && geometry.tourOrder.length > 1 && (
              <g className="pointer-events-none">
                <polyline
                  points={tourPoints}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                  opacity="0.9"
                />
                {geometry.tourOrder.map((id, idx) => {
                  const room = roomMap.get(id);
                  if (!room) return null;
                  return (
                    <g key={`${id}-${idx}`}>
                      <circle
                        cx={toX(room.center[0])}
                        cy={toZ(room.center[1]) - 22}
                        r={9}
                        fill="#0f172a"
                        stroke="#f59e0b"
                        strokeWidth={1.5}
                      />
                      <text
                        x={toX(room.center[0])}
                        y={toZ(room.center[1]) - 18.5}
                        textAnchor="middle"
                        className="fill-white text-[9px] font-bold"
                      >
                        {idx + 1}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Walls */}
            {geometry.walls.map((w) => {
              const selected = selectedWallId === w.id;
              return (
                <g key={w.id}>
                  <line
                    x1={toX(w.start[0])}
                    y1={toZ(w.start[1])}
                    x2={toX(w.end[0])}
                    y2={toZ(w.end[1])}
                    stroke={selected ? "#d97706" : w.isExterior ? "#0f172a" : "#334155"}
                    strokeWidth={Math.max(4, w.thicknessM * PX_PER_M)}
                    strokeLinecap="square"
                    className="cursor-pointer"
                    onClick={(e) => {
                      if (tool === "delete") {
                        e.stopPropagation();
                        onChange({
                          ...geometry,
                          walls: geometry.walls.filter((item) => item.id !== w.id),
                          openings: geometry.openings.filter((o) => o.wallId !== w.id),
                        });
                        if (selectedWallId === w.id) setSelectedWallId(null);
                      } else if (tool === "select") {
                        e.stopPropagation();
                        setSelectedWallId(w.id);
                        setSelectedRoomId(null);
                        setSelectedOpeningId(null);
                      }
                    }}
                  />
                  {tool === "select" && (
                    <>
                      <circle
                        cx={toX(w.start[0])}
                        cy={toZ(w.start[1])}
                        r={selected ? 6 : 4}
                        fill={selected ? "#f59e0b" : "#ffffff"}
                        stroke="#0f172a"
                        strokeWidth={1.5}
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedWallId(w.id);
                          setDragHandle({ wallId: w.id, end: "start" });
                        }}
                      />
                      <circle
                        cx={toX(w.end[0])}
                        cy={toZ(w.end[1])}
                        r={selected ? 6 : 4}
                        fill={selected ? "#f59e0b" : "#ffffff"}
                        stroke="#0f172a"
                        strokeWidth={1.5}
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedWallId(w.id);
                          setDragHandle({ wallId: w.id, end: "end" });
                        }}
                      />
                    </>
                  )}
                </g>
              );
            })}

            {/* Openings */}
            {geometry.openings.map((op) => {
              const wall = wallMap.get(op.wallId);
              if (!wall) return null;
              const dx = wall.end[0] - wall.start[0];
              const dz = wall.end[1] - wall.start[1];
              const len = Math.hypot(dx, dz);
              if (len < 0.01) return null;
              const ux = dx / len;
              const uz = dz / len;
              const x1 = wall.start[0] + ux * op.offsetM;
              const z1 = wall.start[1] + uz * op.offsetM;
              const x2 = x1 + ux * op.widthM;
              const z2 = z1 + uz * op.widthM;
              const selected = selectedOpeningId === op.id;

              const color =
                op.type === "window"
                  ? "#0284c7"
                  : op.type === "balcony_slider"
                    ? "#059669"
                    : op.type === "arch"
                      ? "#a855f7"
                      : "#d97706";

              return (
                <line
                  key={op.id}
                  x1={toX(x1)}
                  y1={toZ(z1)}
                  x2={toX(x2)}
                  y2={toZ(z2)}
                  stroke={selected ? "#e11d48" : color}
                  strokeWidth={Math.max(8, wall.thicknessM * PX_PER_M + 2)}
                  strokeLinecap="butt"
                  className="cursor-pointer"
                  onClick={(e) => {
                    if (tool === "delete") {
                      e.stopPropagation();
                      onChange({
                        ...geometry,
                        openings: geometry.openings.filter((item) => item.id !== op.id),
                      });
                      if (selectedOpeningId === op.id) setSelectedOpeningId(null);
                    } else if (tool === "select") {
                      e.stopPropagation();
                      setSelectedOpeningId(op.id);
                      setSelectedRoomId(null);
                      setSelectedWallId(null);
                    }
                  }}
                />
              );
            })}

            {/* Pending new wall marker */}
            {pendingWallStart && (
              <circle
                cx={toX(pendingWallStart[0])}
                cy={toZ(pendingWallStart[1])}
                r={7}
                fill="#d97706"
                stroke="#ffffff"
                strokeWidth={2}
              />
            )}
          </svg>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 border-t border-border bg-white px-4 py-2 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-xs bg-slate-900" /> Exterior Wall
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-xs bg-slate-600" /> Interior Wall
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-xs bg-amber-600" /> Door
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-xs bg-sky-600" /> Window
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-xs bg-emerald-600" /> Slider
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-xs bg-purple-500" /> Arch
          </span>
        </div>
      </div>

      {/* Right Inspector */}
      <aside className="space-y-4">
        {/* Save & AI Re-extract actions */}
        {onSave && (
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5 text-amber-400" />
            {isSaving ? "Saving Plan Geometry..." : "Save 2D Floor Plan Changes"}
          </button>
        )}
        {onReExtract && sourcePlanUrl && (
          <button
            type="button"
            onClick={onReExtract}
            disabled={isReExtracting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
          >
            {isReExtracting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            )}
            {isReExtracting ? "Re-Extracting with AI..." : "Re-Extract Plan with AI (2-Stage CAD)"}
          </button>
        )}

        {/* Selected Room Editor */}
        {selectedRoom && (
          <div className="rounded-2xl border border-border bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Room Inspector
              </h4>
              <span className="font-mono text-[10px] text-slate-400">{selectedRoom.id}</span>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Display Label</label>
              <input
                value={selectedRoom.label}
                onChange={(e) => updateRoom(selectedRoom.id, { label: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Type</label>
                <select
                  value={selectedRoom.type}
                  onChange={(e) =>
                    updateRoom(selectedRoom.id, { type: e.target.value as RoomType })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                >
                  {ROOM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Area (sq.ft)</label>
                <input
                  type="number"
                  value={selectedRoom.areaSqFt ?? ""}
                  onChange={(e) =>
                    updateRoom(selectedRoom.id, {
                      areaSqFt: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {/* Selected Wall Editor */}
        {selectedWall && (
          <div className="rounded-2xl border border-border bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Wall Inspector
              </h4>
              <button
                type="button"
                onClick={() => {
                  onChange({
                    ...geometry,
                    walls: geometry.walls.filter((w) => w.id !== selectedWall.id),
                    openings: geometry.openings.filter((o) => o.wallId !== selectedWall.id),
                  });
                  setSelectedWallId(null);
                }}
                className="text-rose-600 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={selectedWall.isExterior}
                onChange={(e) =>
                  onChange({
                    ...geometry,
                    walls: geometry.walls.map((w) =>
                      w.id === selectedWall.id
                        ? {
                            ...w,
                            isExterior: e.target.checked,
                            thicknessM: e.target.checked ? 0.23 : 0.12,
                          }
                        : w
                    ),
                  })
                }
              />
              Exterior Wall (0.23m)
            </label>
            <p className="font-mono text-[11px] text-slate-500">
              ({selectedWall.start[0]}, {selectedWall.start[1]}) → ({selectedWall.end[0]},{" "}
              {selectedWall.end[1]})
            </p>
          </div>
        )}

        {/* Selected Opening Editor */}
        {selectedOpening && (
          <div className="rounded-2xl border border-border bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Opening Inspector
              </h4>
              <button
                type="button"
                onClick={() => {
                  onChange({
                    ...geometry,
                    openings: geometry.openings.filter((o) => o.id !== selectedOpening.id),
                  });
                  setSelectedOpeningId(null);
                }}
                className="text-rose-600 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Type</label>
              <select
                value={selectedOpening.type}
                onChange={(e) =>
                  updateOpening(selectedOpening.id, {
                    type: e.target.value as OpeningType,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              >
                {OPENING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace("_", " ")}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Offset (m)</label>
                <input
                  type="number"
                  step="0.05"
                  value={selectedOpening.offsetM}
                  onChange={(e) =>
                    updateOpening(selectedOpening.id, {
                      offsetM: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Width (m)</label>
                <input
                  type="number"
                  step="0.05"
                  value={selectedOpening.widthM}
                  onChange={(e) =>
                    updateOpening(selectedOpening.id, {
                      widthM: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tour Order Panel */}
        <div className="rounded-2xl border border-border bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Route className="h-4 w-4 text-amber-700" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Auto-Tour Sequence
            </h4>
          </div>
          <p className="text-[11px] text-slate-500">
            Phase 2&apos;s 3D camera will fly smoothly through rooms in this exact order.
          </p>

          <div className="space-y-1.5">
            {geometry.tourOrder.map((roomId, idx) => {
              const room = roomMap.get(roomId);
              if (!room) return null;
              return (
                <div
                  key={`${roomId}-${idx}`}
                  className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/50 px-2.5 py-1.5 text-xs"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                    {idx + 1}
                  </span>
                  <span className="flex-1 truncate font-medium text-slate-800">
                    {room.label}
                  </span>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveTourItem(idx, -1)}
                    className="rounded p-0.5 text-slate-500 hover:bg-white disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === geometry.tourOrder.length - 1}
                    onClick={() => moveTourItem(idx, 1)}
                    className="rounded p-0.5 text-slate-500 hover:bg-white disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...geometry,
                        tourOrder: geometry.tourOrder.filter((_, i) => i !== idx),
                      })
                    }
                    className="rounded p-0.5 text-slate-400 hover:text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {geometry.rooms.some((r) => !geometry.tourOrder.includes(r.id)) && (
            <div className="pt-1">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Add room to tour
              </p>
              <div className="flex flex-wrap gap-1">
                {geometry.rooms
                  .filter((r) => !geometry.tourOrder.includes(r.id))
                  .map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...geometry,
                          tourOrder: [...geometry.tourOrder, r.id],
                        })
                      }
                      className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-amber-500 hover:text-amber-700"
                    >
                      + {r.label}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
