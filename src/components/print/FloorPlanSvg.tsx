import React from "react";
import type { PlanGeometry, RoomType, WallSegment } from "@/types/geometry";

const ROOM_FILLS: Record<RoomType, string> = {
  ENTRY: "#eef2f6",
  LIVING: "#fef7e0",
  DINING: "#fef3c7",
  KITCHEN: "#fff1e6",
  MASTER_BED: "#e8f1fb",
  BEDROOM: "#eef0fb",
  BATHROOM: "#e0f2f6",
  BALCONY: "#e3f5ec",
  HALLWAY: "#f4f6f8",
  POOJA: "#fceef5",
};

interface FloorPlanSvgProps {
  plan: PlanGeometry;
  className?: string;
}

export function FloorPlanSvg({ plan, className }: FloorPlanSvgProps) {
  const pxPerM = 46;
  const pad = 28;
  const w = plan.widthM * pxPerM + pad * 2;
  const h = plan.depthM * pxPerM + pad * 2;
  const tx = (m: number) => pad + m * pxPerM;
  const tz = (m: number) => pad + m * pxPerM;

  const wallMap = new Map<string, WallSegment>();
  plan.walls.forEach((wall) => wallMap.set(wall.id, wall));

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={className ?? "w-full h-auto rounded-lg border border-slate-200 bg-white"}
    >
      {plan.rooms.map((room) => {
        const pts = room.polygon.map(([x, z]) => `${tx(x)},${tz(z)}`).join(" ");
        return (
          <g key={room.id}>
            <polygon
              points={pts}
              fill={ROOM_FILLS[room.type] ?? "#f8fafc"}
              stroke="#cbd5e1"
              strokeWidth={1}
            />
            <text
              x={tx(room.center[0])}
              y={tz(room.center[1]) - 3}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#0f172a"
            >
              {room.label}
            </text>
            {room.areaSqFt && (
              <text
                x={tx(room.center[0])}
                y={tz(room.center[1]) + 9}
                textAnchor="middle"
                fontSize="8.5"
                fill="#475569"
              >
                {room.areaSqFt} sq.ft
              </text>
            )}
          </g>
        );
      })}

      {plan.walls.map((wall) => (
        <line
          key={wall.id}
          x1={tx(wall.start[0])}
          y1={tz(wall.start[1])}
          x2={tx(wall.end[0])}
          y2={tz(wall.end[1])}
          stroke={wall.isExterior ? "#0f172a" : "#334155"}
          strokeWidth={Math.max(3, wall.thicknessM * pxPerM)}
          strokeLinecap="square"
        />
      ))}

      {plan.openings.map((op) => {
        const wall = wallMap.get(op.wallId);
        if (!wall) return null;
        const dx = wall.end[0] - wall.start[0];
        const dz = wall.end[1] - wall.start[1];
        const len = Math.hypot(dx, dz) || 1;
        const ux = dx / len;
        const uz = dz / len;
        const x1 = wall.start[0] + ux * op.offsetM;
        const z1 = wall.start[1] + uz * op.offsetM;
        const x2 = x1 + ux * op.widthM;
        const z2 = z1 + uz * op.widthM;
        const color =
          op.type === "window"
            ? "#0284c7"
            : op.type === "balcony_slider"
              ? "#059669"
              : "#d97706";
        return (
          <line
            key={op.id}
            x1={tx(x1)}
            y1={tz(z1)}
            x2={tx(x2)}
            y2={tz(z2)}
            stroke={color}
            strokeWidth={Math.max(6, wall.thicknessM * pxPerM + 1)}
            strokeLinecap="butt"
          />
        );
      })}
    </svg>
  );
}
