"use client";

import React from "react";
import {
  Briefcase,
  Building,
  ExternalLink,
  GraduationCap,
  Hospital,
  MapPin,
  Route,
  ShoppingBag,
  TrainFront,
} from "lucide-react";
import type { LandmarkCategory, ProjectData } from "@/types/project";

interface ConnectivityMapProps {
  location: ProjectData["location"];
  projectName: string;
  accentHex: string;
  primaryHex: string;
}

const CATEGORY_META: Record<
  LandmarkCategory,
  { label: string; icon: React.ElementType }
> = {
  school: { label: "School", icon: GraduationCap },
  hospital: { label: "Hospital", icon: Hospital },
  transit: { label: "Transit", icon: TrainFront },
  mall: { label: "Shopping", icon: ShoppingBag },
  work: { label: "Work hub", icon: Briefcase },
  highway: { label: "Highway", icon: Route },
};

export function ConnectivityMap({
  location,
  projectName,
  accentHex,
}: ConnectivityMapProps) {
  const mapsHref =
    location.mapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      location.address || `${projectName} ${location.locality} ${location.city}`
    )}`;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-start">
      {/* Dark radial corridor diagram */}
      <div className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-lg bg-[#111315] p-6 text-white">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-[20px] font-semibold tracking-tight">
              {location.locality || location.city}
            </h3>
            {location.address && (
              <p className="mt-1 max-w-sm text-[13px] text-white/60">
                {location.address}
              </p>
            )}
          </div>
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/20 px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-white/10"
          >
            Open maps <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="relative my-6 flex h-56 items-center justify-center">
          <div className="absolute h-52 w-52 rounded-full border border-white/10" />
          <div className="absolute h-36 w-36 rounded-full border border-dashed border-white/20" />
          <div className="absolute h-20 w-20 rounded-full border border-white/30" />
          <div
            className="z-10 flex h-11 w-11 items-center justify-center rounded-full"
            style={{ backgroundColor: accentHex || "#A8622A" }}
          >
            <Building className="h-4.5 w-4.5 text-white" />
          </div>

          {location.landmarks.slice(0, 6).map((lm, idx) => {
            const count = Math.max(1, Math.min(6, location.landmarks.length));
            const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
            const radiusPct = Math.min(44, 24 + (lm.driveMins / 25) * 20);
            const left = 50 + Math.cos(angle) * radiusPct;
            const top = 50 + Math.sin(angle) * (radiusPct * 0.85);
            return (
              <div
                key={idx}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded border border-white/15 bg-[#1b1e22] px-2.5 py-1 text-[11px] text-white/90 whitespace-nowrap tabular-nums"
                style={{ left: `${left}%`, top: `${top}%` }}
              >
                <span className="text-white/60">{lm.driveMins}m</span> ·{" "}
                {lm.name.split(" ").slice(0, 2).join(" ")}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[12px] text-white/55 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            {location.lat && location.lng
              ? `${location.lat.toFixed(4)}° N, ${location.lng.toFixed(4)}° E`
              : location.city}
          </span>
          <span>Estimated drive time</span>
        </div>
      </div>

      {/* Hairline-separated landmark rows */}
      <ul className="border-b border-border">
        {location.landmarks.map((lm, idx) => {
          const meta = CATEGORY_META[lm.category] ?? CATEGORY_META.highway;
          const Icon = meta.icon;
          return (
            <li
              key={idx}
              className="flex items-center justify-between gap-4 border-t border-border py-3.5"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0 text-ink-secondary" />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium text-foreground">
                    {lm.name}
                  </p>
                  <p className="text-[12px] text-ink-muted">{meta.label}</p>
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="text-[14px] font-medium text-foreground">
                  {lm.driveMins} min
                </p>
                <p className="text-[12px] text-ink-muted">{lm.distanceKm} km</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
