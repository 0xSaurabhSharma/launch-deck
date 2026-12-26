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
  { label: string; icon: React.ElementType; color: string }
> = {
  school: { label: "Schools", icon: GraduationCap, color: "bg-sky-50 text-sky-700 border-sky-200" },
  hospital: { label: "Hospitals", icon: Hospital, color: "bg-rose-50 text-rose-700 border-rose-200" },
  transit: { label: "Transit", icon: TrainFront, color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  mall: { label: "Shopping", icon: ShoppingBag, color: "bg-amber-50 text-amber-800 border-amber-200" },
  work: { label: "Work Hubs", icon: Briefcase, color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  highway: { label: "Highways", icon: Route, color: "bg-slate-100 text-slate-700 border-slate-300" },
};

export function ConnectivityMap({
  location,
  projectName,
  accentHex,
  primaryHex,
}: ConnectivityMapProps) {
  const mapsHref =
    location.mapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      location.address || `${projectName} ${location.locality} ${location.city}`
    )}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
      {/* Stylized Radial Corridor Map */}
      <div
        className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-3xl p-6 text-white shadow-lg"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${accentHex}30 0%, transparent 45%), linear-gradient(155deg, ${primaryHex} 0%, #090e1a 100%)`,
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
              Location &amp; Connectivity
            </p>
            <h3 className="mt-1 font-display text-2xl font-bold">
              {location.locality || location.city}
            </h3>
            <p className="mt-0.5 max-w-sm text-xs text-slate-300">
              {location.address}
            </p>
          </div>
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm hover:bg-white/25"
          >
            Open Maps <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {/* Concentric rings visual */}
        <div className="relative my-6 flex h-56 items-center justify-center">
          <div className="absolute h-52 w-52 rounded-full border border-white/10" />
          <div className="absolute h-36 w-36 rounded-full border border-dashed border-white/20" />
          <div className="absolute h-20 w-20 rounded-full border border-amber-400/35" />
          <div
            className="z-10 flex h-12 w-12 items-center justify-center rounded-full shadow-lg"
            style={{ backgroundColor: accentHex }}
          >
            <Building className="h-5 w-5 text-slate-950" />
          </div>

          {location.landmarks.slice(0, 6).map((lm, idx) => {
            const angle = (idx / Math.max(1, Math.min(6, location.landmarks.length))) * Math.PI * 2 - Math.PI / 2;
            const radiusPct = Math.min(44, 24 + (lm.driveMins / 25) * 20);
            const left = 50 + Math.cos(angle) * radiusPct;
            const top = 50 + Math.sin(angle) * (radiusPct * 0.85);
            return (
              <div
                key={idx}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-slate-900/90 px-2.5 py-1 text-[10px] font-semibold text-white shadow-md backdrop-blur-xs whitespace-nowrap"
                style={{ left: `${left}%`, top: `${top}%` }}
              >
                <span className="text-amber-300">{lm.driveMins}m</span> · {lm.name.split(" ").slice(0, 2).join(" ")}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-amber-400" />
            {location.lat && location.lng
              ? `${location.lat.toFixed(4)}° N, ${location.lng.toFixed(4)}° E`
              : location.city}
          </span>
          <span>Estimated drive times</span>
        </div>
      </div>

      {/* Categorized landmark list */}
      <div className="grid content-start gap-2.5">
        {location.landmarks.map((lm, idx) => {
          const meta = CATEGORY_META[lm.category] ?? CATEGORY_META.highway;
          const Icon = meta.icon;
          return (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-white px-4 py-3 shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${meta.color}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {lm.name}
                  </p>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    {meta.label}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold text-slate-900">{lm.driveMins} mins</p>
                <p className="text-[11px] text-slate-500">{lm.distanceKm} km</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
