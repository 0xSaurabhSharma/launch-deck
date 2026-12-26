"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  IndianRupee,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import type { LandmarkCategory, ProjectData, UnitTypeRow } from "@/types/project";
import { cn } from "@/lib/utils";

interface ApprovalCardProps {
  projectData: ProjectData;
  unitTypes: UnitTypeRow[];
  onChangeProjectData: (next: ProjectData) => void;
  onChangeUnitType: (id: string, patch: Partial<UnitTypeRow>) => void;
}

const MISSING_LABELS: Record<string, string> = {
  "identity.name": "Project Name",
  "identity.builderName": "Builder / Developer Name",
  "identity.reraNumber": "RERA Registration Number",
  "identity.possessionDate": "Possession Date",
  "identity.builderPhone": "Builder Phone / WhatsApp",
  "location.city": "City",
  "location.locality": "Locality",
  "pricingRules.startingPriceLakhs": "Starting Price (₹ Lakhs)",
};

export function ApprovalCard({
  projectData,
  unitTypes,
  onChangeProjectData,
  onChangeUnitType,
}: ApprovalCardProps) {
  const [newAmenity, setNewAmenity] = useState("");
  const [newHighlight, setNewHighlight] = useState("");
  const missingSet = new Set(projectData.extractionConfidence?.missingFields ?? []);

  const isMissing = (path: string) => missingSet.has(path);

  function updateIdentity<K extends keyof ProjectData["identity"]>(
    key: K,
    value: ProjectData["identity"][K]
  ) {
    onChangeProjectData({
      ...projectData,
      identity: { ...projectData.identity, [key]: value },
    });
  }

  function updateLocation<K extends keyof ProjectData["location"]>(
    key: K,
    value: ProjectData["location"][K]
  ) {
    onChangeProjectData({
      ...projectData,
      location: { ...projectData.location, [key]: value },
    });
  }

  function updatePricing<K extends keyof ProjectData["pricingRules"]>(
    key: K,
    value: ProjectData["pricingRules"][K]
  ) {
    onChangeProjectData({
      ...projectData,
      pricingRules: { ...projectData.pricingRules, [key]: value },
    });
  }

  const inputClass = (path: string) =>
    cn(
      "mt-1 w-full rounded-xl border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2",
      isMissing(path)
        ? "border-rose-400 bg-rose-50/70 focus:border-rose-500 focus:ring-rose-200"
        : "border-slate-300 bg-white focus:border-amber-600 focus:ring-amber-100"
    );

  const labelClass = (path: string) =>
    cn(
      "flex items-center gap-1.5 text-xs font-semibold",
      isMissing(path) ? "text-rose-700" : "text-slate-600"
    );

  const activeMissingList = Array.from(missingSet).filter((f) => {
    if (f === "identity.name") return !projectData.identity.name?.trim();
    if (f === "identity.builderName") return !projectData.identity.builderName?.trim();
    if (f === "identity.reraNumber") return !projectData.identity.reraNumber?.trim();
    if (f === "identity.possessionDate") return !projectData.identity.possessionDate?.trim();
    if (f === "identity.builderPhone") return !projectData.identity.builderPhone?.trim();
    if (f === "location.city") return !projectData.location.city?.trim();
    if (f === "location.locality") return !projectData.location.locality?.trim();
    if (f === "pricingRules.startingPriceLakhs") {
      return !projectData.pricingRules.startingPriceLakhs || projectData.pricingRules.startingPriceLakhs <= 0;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Confidence Banner */}
      {activeMissingList.length > 0 ? (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h3 className="text-sm font-bold text-rose-900">
                {activeMissingList.length} field{activeMissingList.length === 1 ? "" : "s"} need quick verification
              </h3>
              <p className="mt-0.5 text-xs text-rose-700">
                Highlighted in red below. Fill them in before generating your Launcher Kit.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeMissingList.map((field) => (
                  <span
                    key={field}
                    className="rounded-full bg-rose-600/10 px-2.5 py-0.5 text-xs font-semibold text-rose-800"
                  >
                    {MISSING_LABELS[field] ?? field}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
          All critical identity, RERA, location, and pricing fields are complete.
        </div>
      )}

      {/* Extraction notes */}
      {(projectData.extractionConfidence?.notes?.length ?? 0) > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
          <span className="font-semibold">Extraction notes: </span>
          {projectData.extractionConfidence!.notes.join(" • ")}
        </div>
      )}

      {/* Identity */}
      <section className="rounded-2xl border border-border bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center gap-2">
          <Building2 className="h-4.5 w-4.5 text-slate-700" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
            Project Identity &amp; RERA
          </h3>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass("identity.name")}>
              Project Name {isMissing("identity.name") && <span className="text-rose-600">*</span>}
            </label>
            <input
              value={projectData.identity.name}
              onChange={(e) => updateIdentity("name", e.target.value)}
              className={inputClass("identity.name")}
            />
          </div>
          <div>
            <label className={labelClass("identity.builderName")}>
              Builder / Group Name{" "}
              {isMissing("identity.builderName") && <span className="text-rose-600">*</span>}
            </label>
            <input
              value={projectData.identity.builderName}
              onChange={(e) => updateIdentity("builderName", e.target.value)}
              className={inputClass("identity.builderName")}
              placeholder="e.g. Sahyadri Realty Group"
            />
          </div>
          <div>
            <label className={labelClass("identity.reraNumber")}>
              RERA Number{" "}
              {isMissing("identity.reraNumber") && <span className="text-rose-600">*</span>}
            </label>
            <input
              value={projectData.identity.reraNumber}
              onChange={(e) => updateIdentity("reraNumber", e.target.value)}
              className={inputClass("identity.reraNumber")}
              placeholder="e.g. P51500054821"
            />
          </div>
          <div>
            <label className={labelClass("identity.possessionDate")}>
              Possession Date{" "}
              {isMissing("identity.possessionDate") && <span className="text-rose-600">*</span>}
            </label>
            <input
              value={projectData.identity.possessionDate}
              onChange={(e) => updateIdentity("possessionDate", e.target.value)}
              className={inputClass("identity.possessionDate")}
              placeholder="e.g. December 2027"
            />
          </div>
          <div>
            <label className={labelClass("identity.builderPhone")}>
              Builder Phone{" "}
              {isMissing("identity.builderPhone") && <span className="text-rose-600">*</span>}
            </label>
            <input
              value={projectData.identity.builderPhone}
              onChange={(e) => updateIdentity("builderPhone", e.target.value)}
              className={inputClass("identity.builderPhone")}
              placeholder="+919822014500"
            />
          </div>
          <div>
            <label className={labelClass("identity.builderWhatsapp")}>WhatsApp Number</label>
            <input
              value={projectData.identity.builderWhatsapp}
              onChange={(e) => updateIdentity("builderWhatsapp", e.target.value)}
              className={inputClass("identity.builderWhatsapp")}
              placeholder="+919822014500"
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass("identity.tagline")}>Tagline</label>
            <input
              value={projectData.identity.tagline}
              onChange={(e) => updateIdentity("tagline", e.target.value)}
              className={inputClass("identity.tagline")}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass("identity.description")}>Project Overview</label>
            <textarea
              rows={3}
              value={projectData.identity.description}
              onChange={(e) => updateIdentity("description", e.target.value)}
              className={inputClass("identity.description")}
            />
          </div>
          <div className="flex items-center gap-4">
            <label className="text-xs font-semibold text-slate-600">
              Primary Color
              <input
                type="color"
                value={projectData.identity.brandPrimaryHex}
                onChange={(e) => updateIdentity("brandPrimaryHex", e.target.value)}
                className="mt-1 block h-9 w-16 cursor-pointer rounded-lg border border-slate-300"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Accent Color
              <input
                type="color"
                value={projectData.identity.brandAccentHex}
                onChange={(e) => updateIdentity("brandAccentHex", e.target.value)}
                className="mt-1 block h-9 w-16 cursor-pointer rounded-lg border border-slate-300"
              />
            </label>
            <label className="flex-1 text-xs font-semibold text-slate-600">
              Interior Theme
              <select
                value={projectData.identity.interiorTheme}
                onChange={(e) =>
                  updateIdentity(
                    "interiorTheme",
                    e.target.value as ProjectData["identity"]["interiorTheme"]
                  )
                }
                className={inputClass("identity.interiorTheme")}
              >
                <option value="modern_indian">Modern Indian</option>
                <option value="luxury_marble">Luxury Marble</option>
                <option value="warm_minimal">Warm Minimal</option>
              </select>
            </label>
          </div>
        </div>
      </section>

      {/* Pricing & Unit Types */}
      <section className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-5">
        <div className="flex items-center gap-2">
          <IndianRupee className="h-4.5 w-4.5 text-emerald-700" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
            Pricing Rules &amp; Unit Configurations
          </h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={labelClass("pricingRules.startingPriceLakhs")}>
              Starting Price (₹ Lakhs){" "}
              {isMissing("pricingRules.startingPriceLakhs") && (
                <span className="text-rose-600">*</span>
              )}
            </label>
            <input
              type="number"
              step="0.5"
              value={projectData.pricingRules.startingPriceLakhs || ""}
              onChange={(e) => updatePricing("startingPriceLakhs", Number(e.target.value))}
              className={inputClass("pricingRules.startingPriceLakhs")}
              placeholder="54.5"
            />
          </div>
          <div>
            <label className={labelClass("pricingRules.gstPct")}>GST %</label>
            <input
              type="number"
              step="0.5"
              value={projectData.pricingRules.gstPct}
              onChange={(e) => updatePricing("gstPct", Number(e.target.value))}
              className={inputClass("pricingRules.gstPct")}
            />
          </div>
          <div>
            <label className={labelClass("pricingRules.stampDutyPct")}>Stamp Duty %</label>
            <input
              type="number"
              step="0.5"
              value={projectData.pricingRules.stampDutyPct}
              onChange={(e) => updatePricing("stampDutyPct", Number(e.target.value))}
              className={inputClass("pricingRules.stampDutyPct")}
            />
          </div>
          <div>
            <label className={labelClass("pricingRules.registrationFee")}>Registration (₹)</label>
            <input
              type="number"
              step="1000"
              value={projectData.pricingRules.registrationFee}
              onChange={(e) => updatePricing("registrationFee", Number(e.target.value))}
              className={inputClass("pricingRules.registrationFee")}
            />
          </div>
          <div>
            <label className={labelClass("pricingRules.defaultInterestRatePct")}>
              Interest Rate %
            </label>
            <input
              type="number"
              step="0.1"
              value={projectData.pricingRules.defaultInterestRatePct}
              onChange={(e) =>
                updatePricing("defaultInterestRatePct", Number(e.target.value))
              }
              className={inputClass("pricingRules.defaultInterestRatePct")}
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-surface-muted text-slate-600">
              <tr>
                <th className="px-3 py-2 font-semibold">Unit Label</th>
                <th className="px-3 py-2 font-semibold">Config</th>
                <th className="px-3 py-2 font-semibold">Carpet (sq.ft)</th>
                <th className="px-3 py-2 font-semibold">Built-up (sq.ft)</th>
                <th className="px-3 py-2 font-semibold">Base Rate (₹/sq.ft)</th>
                <th className="px-3 py-2 font-semibold">Parking (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-white">
              {unitTypes.map((u) => (
                <tr key={u.id}>
                  <td className="px-3 py-2">
                    <input
                      value={u.label}
                      onChange={(e) => onChangeUnitType(u.id, { label: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      value={u.bhk}
                      onChange={(e) => onChangeUnitType(u.id, { bhk: e.target.value })}
                      className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      value={u.carpet_sqft ?? ""}
                      onChange={(e) =>
                        onChangeUnitType(u.id, {
                          carpet_sqft: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      value={u.builtup_sqft ?? ""}
                      onChange={(e) =>
                        onChangeUnitType(u.id, {
                          builtup_sqft: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      value={u.base_rate_sqft ?? ""}
                      onChange={(e) =>
                        onChangeUnitType(u.id, {
                          base_rate_sqft: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-28 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      value={u.parking_cost}
                      onChange={(e) =>
                        onChangeUnitType(u.id, {
                          parking_cost: Number(e.target.value) || 0,
                        })
                      }
                      className="w-28 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Location & Landmarks */}
      <section className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="h-4.5 w-4.5 text-amber-700" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
              Location &amp; Nearby Landmarks
            </h3>
          </div>
          <button
            type="button"
            onClick={() =>
              updateLocation("landmarks", [
                ...projectData.location.landmarks,
                { name: "New Landmark", category: "school", distanceKm: 2, driveMins: 6 },
              ])
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Landmark
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className={labelClass("location.city")}>City</label>
            <input
              value={projectData.location.city}
              onChange={(e) => updateLocation("city", e.target.value)}
              className={inputClass("location.city")}
            />
          </div>
          <div>
            <label className={labelClass("location.locality")}>Locality</label>
            <input
              value={projectData.location.locality}
              onChange={(e) => updateLocation("locality", e.target.value)}
              className={inputClass("location.locality")}
            />
          </div>
          <div>
            <label className={labelClass("location.address")}>Full Address</label>
            <input
              value={projectData.location.address}
              onChange={(e) => updateLocation("address", e.target.value)}
              className={inputClass("location.address")}
            />
          </div>
        </div>

        <div className="grid gap-2 md:grid-cols-2">
          {projectData.location.landmarks.map((lm, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted/40 p-2"
            >
              <input
                value={lm.name}
                onChange={(e) => {
                  const next = [...projectData.location.landmarks];
                  next[idx] = { ...lm, name: e.target.value };
                  updateLocation("landmarks", next);
                }}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
              />
              <select
                value={lm.category}
                onChange={(e) => {
                  const next = [...projectData.location.landmarks];
                  next[idx] = { ...lm, category: e.target.value as LandmarkCategory };
                  updateLocation("landmarks", next);
                }}
                className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs"
              >
                <option value="school">School</option>
                <option value="hospital">Hospital</option>
                <option value="transit">Transit</option>
                <option value="mall">Mall</option>
                <option value="work">Work</option>
                <option value="highway">Highway</option>
              </select>
              <input
                type="number"
                step="0.1"
                value={lm.distanceKm}
                onChange={(e) => {
                  const next = [...projectData.location.landmarks];
                  next[idx] = { ...lm, distanceKm: Number(e.target.value) };
                  updateLocation("landmarks", next);
                }}
                className="w-14 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs"
                title="Distance (km)"
              />
              <span className="text-[10px] text-slate-500">km</span>
              <input
                type="number"
                value={lm.driveMins}
                onChange={(e) => {
                  const next = [...projectData.location.landmarks];
                  next[idx] = { ...lm, driveMins: Number(e.target.value) };
                  updateLocation("landmarks", next);
                }}
                className="w-12 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs"
                title="Drive minutes"
              />
              <span className="text-[10px] text-slate-500">m</span>
              <button
                type="button"
                onClick={() =>
                  updateLocation(
                    "landmarks",
                    projectData.location.landmarks.filter((_, i) => i !== idx)
                  )
                }
                className="p-1 text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Highlights & Amenities */}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-border bg-white p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-800">
            Key Highlights
          </h3>
          <div className="space-y-2">
            {projectData.highlights.map((h, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  value={h}
                  onChange={(e) => {
                    const next = [...projectData.highlights];
                    next[idx] = e.target.value;
                    onChangeProjectData({ ...projectData, highlights: next });
                  }}
                  className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChangeProjectData({
                      ...projectData,
                      highlights: projectData.highlights.filter((_, i) => i !== idx),
                    })
                  }
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={newHighlight}
              onChange={(e) => setNewHighlight(e.target.value)}
              placeholder="Add project highlight..."
              className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newHighlight.trim()) return;
                onChangeProjectData({
                  ...projectData,
                  highlights: [...projectData.highlights, newHighlight.trim()],
                });
                setNewHighlight("");
              }}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Add
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-white p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-800">
            Amenities
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {projectData.amenities.map((a, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-medium text-slate-800"
              >
                {a}
                <button
                  type="button"
                  onClick={() =>
                    onChangeProjectData({
                      ...projectData,
                      amenities: projectData.amenities.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-slate-400 hover:text-rose-600"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={newAmenity}
              onChange={(e) => setNewAmenity(e.target.value)}
              placeholder="Add amenity (e.g. Rooftop Pool)..."
              className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (!newAmenity.trim()) return;
                onChangeProjectData({
                  ...projectData,
                  amenities: [...projectData.amenities, newAmenity.trim()],
                });
                setNewAmenity("");
              }}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Add
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
