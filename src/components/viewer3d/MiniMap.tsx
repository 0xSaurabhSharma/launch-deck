"use client";

import React, { useMemo } from "react";
import type { PlanGeometry, RoomType, WallSegment } from "@/types/geometry";

export interface CameraPose2D {
  x: number;
  z: number;
  yaw: number; // radians, where 0 looks toward -Z (North)
}

interface MiniMapProps {
  plan: PlanGeometry;
  pose: CameraPose2D | null;
  mode: "dollhouse" | "walkthrough" | "autotour";
  activeRoomId?: string | null;
  onNavigatePoint: (x: number, z: number) => void;
}

const MINI_FILLS: Record<RoomType, string> = {
  ENTRY: "rgba(226,232,240,0.4)",
  LIVING: "rgba(254,243,199,0.52)",
  DINING: "rgba(253,230,138,0.5)",
  KITCHEN: "rgba(255,237,213,0.48)",
  MASTER_BED: "rgba(219,234,254,0.48)",
  BEDROOM: "rgba(224,231,255,0.45)",
  BATHROOM: "rgba(207,250,254,0.42)",
  BALCONY: "rgba(209,250,229,0.5)",
  HALLWAY: "rgba(241,245,249,0.38)",
  POOJA: "rgba(252,231,243,0.45)",
};

export function MiniMap({
  plan,
  pose,
  mode,
  activeRoomId,
  onNavigatePoint,
}: MiniMapProps) {
  const pad = 0.6;
  const vbW = plan.widthM + pad * 2;
  const vbH = plan.depthM + pad * 2;

  const wallMap = useMemo(() => {
    const m = new Map<string, WallSegment>();
    plan.walls.forEach((w) => m.set(w.id, w));
    return m;
  }, [plan.walls]);

  function handleSvgClick(e: React.MouseEvent<SVGSVGElement>) {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = Math.max(0.4, Math.min(plan.widthM - 0.4, nx * vbW - pad));
    const wz = Math.max(0.4, Math.min(plan.depthM - 0.4, ny * vbH - pad));
    onNavigatePoint(wx, wz);
  }

  // FOV cone facing camera look direction (-sin(yaw), -cos(yaw))
  const conePath = useMemo(() => {
    if (!pose) return "";
    const fx = -Math.sin(pose.yaw);
    const fz = -Math.cos(pose.yaw);
    const baseAngle = Math.atan2(fz, fx);
    const spread = 0.46; // ~52 deg cone
    const len = 1.9;
    const ax = pose.x + Math.cos(baseAngle - spread) * len;
    const az = pose.z + Math.sin(baseAngle - spread) * len;
    const bx = pose.x + Math.cos(baseAngle + spread) * len;
    const bz = pose.z + Math.sin(baseAngle + spread) * len;
    return `M ${pose.x} ${pose.z} L ${ax} ${az} A ${len} ${len} 0 0 1 ${bx} ${bz} Z`;
  }, [pose]);

  return (
    <div className="pointer-events-auto w-[178px] overflow-hidden rounded-2xl border border-white/25 bg-slate-950/78 p-2 text-white shadow-2xl backdrop-blur-md sm:w-[205px]">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-amber-300">
          Floor Mini-Map
        </span>
        <span className="text-[9px] text-slate-300">
          {mode === "dollhouse" ? "Tap to orbit" : "Tap to walk"}
        </span>
      </div>

      <svg
        viewBox={`${-pad} ${-pad} ${vbW} ${vbH}`}
        onClick={handleSvgClick}
        className="w-full cursor-crosshair rounded-xl border border-white/15 bg-slate-900/90"
        style={{ aspectRatio: `${vbW} / ${vbH}` }}
      >
        {/* Rooms */}
        {plan.rooms.map((r) => {
          const pts = r.polygon.map(([x, z]) => `${x},${z}`).join(" ");
          const active = r.id === activeRoomId;
          return (
            <g key={r.id}>
              <polygon
                points={pts}
                fill={active ? "rgba(245,158,11,0.45)" : (MINI_FILLS[r.type] ?? "rgba(255,255,255,0.2)")}
                stroke={active ? "#fbbf24" : "rgba(255,255,255,0.12)"}
                strokeWidth={active ? 0.14 : 0.05}
              />
              <text
                x={r.center[0]}
                y={r.center[1] + 0.14}
                textAnchor="middle"
                fontSize={0.44}
                fontWeight={700}
                fill="#f8fafc"
                opacity={0.9}
                style={{ pointerEvents: "none" }}
              >
                {r.label.split(" ")[0].slice(0, 7)}
              </text>
            </g>
          );
        })}

        {/* Walls */}
        {plan.walls.map((w) => (
          <line
            key={w.id}
            x1={w.start[0]}
            y1={w.start[1]}
            x2={w.end[0]}
            y2={w.end[1]}
            stroke={w.isExterior ? "#e2e8f0" : "#94a3b8"}
            strokeWidth={Math.max(0.14, w.thicknessM)}
            strokeLinecap="square"
            style={{ pointerEvents: "none" }}
          />
        ))}

        {/* Passable door/arch markers */}
        {plan.openings.map((op) => {
          const w = wallMap.get(op.wallId);
          if (!w || op.type === "window") return null;
          const dx = w.end[0] - w.start[0];
          const dz = w.end[1] - w.start[1];
          const len = Math.hypot(dx, dz) || 1;
          const ux = dx / len;
          const uz = dz / len;
          return (
            <line
              key={op.id}
              x1={w.start[0] + ux * op.offsetM}
              y1={w.start[1] + uz * op.offsetM}
              x2={w.start[0] + ux * (op.offsetM + op.widthM)}
              y2={w.start[1] + uz * (op.offsetM + op.widthM)}
              stroke="#10b981"
              strokeWidth={0.22}
              strokeLinecap="butt"
              style={{ pointerEvents: "none" }}
            />
          );
        })}

        {/* Camera FOV cone + dot */}
        {pose && (
          <g style={{ pointerEvents: "none" }}>
            <path d={conePath} fill="rgba(251,191,36,0.34)" />
            <circle cx={pose.x} cy={pose.z} r={0.34} fill="#f59e0b" stroke="#0f172a" strokeWidth={0.12} />
          </g>
        )}
      </svg>
    </div>
  );
}
