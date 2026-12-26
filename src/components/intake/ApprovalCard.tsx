"use client";

import React, { useState } from "react";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import type { LandmarkCategory, ProjectData, UnitTypeRow } from "@/types/project";
import { cn } from "@/lib/utils";

interface ApprovalCardProps {
  projectData: ProjectData;
  unitTypes: UnitTypeRow[];
  onChangeProjectData: (next: ProjectData) => void;
  onChangeUnitType: (id: string, patch: Partial<UnitTypeRow>) => void;
}

const MISSING_LABELS: Record<string, string> = {
  "identity.name": "Project name",
  "identity.builderName": "Builder name",
  "identity.reraNumber": "RERA number",
  "identity.possessionDate": "Possession date",
  "identity.builderPhone": "Builder phone",
  "location.city": "City",
  "location.locality": "Locality",
  "pricingRules.startingPriceLakhs": "Starting price",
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
      "mt-1 w-full rounded-md border px-3 py-2 text-[14px] text-foreground focus:outline-none",
      isMissing(path)
        ? "border-rose-400 bg-rose-50/70 focus:border-rose-600"
        : "border-border bg-surface focus:border-foreground"
    );

  const labelClass = (path: string) =>
    cn(
      "text-[13px] font-medium",
      isMissing(path) ? "text-rose-700" : "text-ink-secondary"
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
      return (
        !projectData.pricingRules.startingPriceLakhs ||
        projectData.pricingRules.startingPriceLakhs <= 0
      );
    }
    return true;
  });

  return (
    <div className="space-y-12">
      {/* Missing fields alert (shown only when needed) */}
      {activeMissingList.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-rose-300 bg-rose-50 px-4 py-3 text-[13px] text-rose-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span className="font-medium">
            Missing ({activeMissingList.length}):
          </span>
          <span className="text-rose-800">
            {activeMissingList.map((f) => MISSING_LABELS[f] ?? f).join(", ")}
          </span>
        </div>
      )}

      {(projectData.extractionConfidence?.notes?.length ?? 0) > 0 && (
        <p className="rounded-md border border-border bg-surface-muted/70 px-4 py-2.5 text-[13px] text-ink-secondary">
          {projectData.extractionConfidence!.notes.join(" · ")}
        </p>
      )}

      {/* Identity */}
      <section className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <h2 className="text-[16px] font-semibold text-foreground">Identity</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass("identity.name")}>Project name</label>
            <input
              value={projectData.identity.name}
              onChange={(e) => updateIdentity("name", e.target.value)}
              className={inputClass("identity.name")}
            />
          </div>
          <div>
            <label className={labelClass("identity.builderName")}>Builder</label>
            <input
              value={projectData.identity.builderName}
              onChange={(e) => updateIdentity("builderName", e.target.value)}
              className={inputClass("identity.builderName")}
              placeholder="Sahyadri Realty"
            />
          </div>
          <div>
            <label className={labelClass("identity.reraNumber")}>RERA number</label>
            <input
              value={projectData.identity.reraNumber}
              onChange={(e) => updateIdentity("reraNumber", e.target.value)}
              className={inputClass("identity.reraNumber")}
              placeholder="P51500054821"
            />
          </div>
          <div>
            <label className={labelClass("identity.propId")}>Property ID (Sheet)</label>
            <input
              value={projectData.identity.propId ?? ""}
              onChange={(e) => updateIdentity("propId", e.target.value)}
              className={inputClass("identity.propId")}
              placeholder="AKL-101"
            />
          </div>
          <div>
            <label className={labelClass("identity.possessionDate")}>Possession</label>
            <input
              value={projectData.identity.possessionDate}
              onChange={(e) => updateIdentity("possessionDate", e.target.value)}
              className={inputClass("identity.possessionDate")}
              placeholder="December 2027"
            />
          </div>
          <div>
            <label className={labelClass("identity.builderPhone")}>Phone</label>
            <input
              value={projectData.identity.builderPhone}
              onChange={(e) => updateIdentity("builderPhone", e.target.value)}
              className={inputClass("identity.builderPhone")}
              placeholder="+919822014500"
            />
          </div>
          <div>
            <label className={labelClass("identity.builderWhatsapp")}>WhatsApp</label>
            <input
              value={projectData.identity.builderWhatsapp}
              onChange={(e) => updateIdentity("builderWhatsapp", e.target.value)}
              className={inputClass("identity.builderWhatsapp")}
              placeholder="+919822014500"
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass("identity.tagline")}>Tagline</label>
            <input
              value={projectData.identity.tagline}
              onChange={(e) => updateIdentity("tagline", e.target.value)}
              className={inputClass("identity.tagline")}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass("identity.description")}>Summary</label>
            <textarea
              rows={3}
              value={projectData.identity.description}
              onChange={(e) => updateIdentity("description", e.target.value)}
              className={inputClass("identity.description")}
            />
          </div>
          <div className="flex items-end gap-4 sm:col-span-2">
            <label className="text-[13px] font-medium text-ink-secondary">
              Primary
              <input
                type="color"
                value={projectData.identity.brandPrimaryHex}
                onChange={(e) => updateIdentity("brandPrimaryHex", e.target.value)}
                className="mt-1 block h-9 w-14 cursor-pointer rounded border border-border bg-surface"
              />
            </label>
            <label className="text-[13px] font-medium text-ink-secondary">
              Accent
              <input
                type="color"
                value={projectData.identity.brandAccentHex}
                onChange={(e) => updateIdentity("brandAccentHex", e.target.value)}
                className="mt-1 block h-9 w-14 cursor-pointer rounded border border-border bg-surface"
              />
            </label>
            <label className="flex-1 text-[13px] font-medium text-ink-secondary">
              Interior style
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

      {/* Pricing & Units */}
      <section className="grid gap-6 border-t border-border pt-10 lg:grid-cols-[220px_1fr]">
        <h2 className="text-[16px] font-semibold text-foreground">Pricing</h2>
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <div>
              <label className={labelClass("pricingRules.startingPriceLakhs")}>
                Start (₹ L)
              </label>
              <input
                type="number"
                step="0.5"
                value={projectData.pricingRules.startingPriceLakhs || ""}
                onChange={(e) =>
                  updatePricing("startingPriceLakhs", Number(e.target.value))
                }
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
              <label className={labelClass("pricingRules.stampDutyPct")}>
                Stamp %
              </label>
              <input
                type="number"
                step="0.5"
                value={projectData.pricingRules.stampDutyPct}
                onChange={(e) => updatePricing("stampDutyPct", Number(e.target.value))}
                className={inputClass("pricingRules.stampDutyPct")}
              />
            </div>
            <div>
              <label className={labelClass("pricingRules.registrationFee")}>
                Reg. (₹)
              </label>
              <input
                type="number"
                step="1000"
                value={projectData.pricingRules.registrationFee}
                onChange={(e) =>
                  updatePricing("registrationFee", Number(e.target.value))
                }
                className={inputClass("pricingRules.registrationFee")}
              />
            </div>
            <div>
              <label className={labelClass("pricingRules.defaultInterestRatePct")}>
                Interest %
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

          <div className="overflow-x-auto border-b border-border">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="border-t border-border text-[12px] text-ink-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Unit</th>
                  <th className="py-2 pr-3 font-medium">BHK</th>
                  <th className="py-2 pr-3 font-medium">Carpet</th>
                  <th className="py-2 pr-3 font-medium">Built-up</th>
                  <th className="py-2 pr-3 font-medium">Rate (₹/sq.ft)</th>
                  <th className="py-2 font-medium">Parking (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border border-t border-border">
                {unitTypes.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <input
                        value={u.label}
                        onChange={(e) =>
                          onChangeUnitType(u.id, { label: e.target.value })
                        }
                        className="w-full rounded border border-border bg-surface px-2.5 py-1.5 text-[13px]"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        value={u.bhk}
                        onChange={(e) =>
                          onChangeUnitType(u.id, { bhk: e.target.value })
                        }
                        className="w-24 rounded border border-border bg-surface px-2.5 py-1.5 text-[13px]"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        value={u.carpet_sqft ?? ""}
                        onChange={(e) =>
                          onChangeUnitType(u.id, {
                            carpet_sqft: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="w-24 rounded border border-border bg-surface px-2.5 py-1.5 text-[13px] tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        value={u.builtup_sqft ?? ""}
                        onChange={(e) =>
                          onChangeUnitType(u.id, {
                            builtup_sqft: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="w-24 rounded border border-border bg-surface px-2.5 py-1.5 text-[13px] tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        value={u.base_rate_sqft ?? ""}
                        onChange={(e) =>
                          onChangeUnitType(u.id, {
                            base_rate_sqft: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="w-28 rounded border border-border bg-surface px-2.5 py-1.5 text-[13px] tabular-nums"
                      />
                    </td>
                    <td className="py-2.5">
                      <input
                        type="number"
                        value={u.parking_cost}
                        onChange={(e) =>
                          onChangeUnitType(u.id, {
                            parking_cost: Number(e.target.value) || 0,
                          })
                        }
                        className="w-28 rounded border border-border bg-surface px-2.5 py-1.5 text-[13px] tabular-nums"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Location */}
      <section className="grid gap-6 border-t border-border pt-10 lg:grid-cols-[220px_1fr]">
        <div className="space-y-2">
          <h2 className="text-[16px] font-semibold text-foreground">Location</h2>
          <button
            type="button"
            onClick={() =>
              updateLocation("landmarks", [
                ...projectData.location.landmarks,
                { name: "New landmark", category: "school", distanceKm: 2, driveMins: 6 },
              ])
            }
            className="inline-flex items-center gap-1 text-[13px] text-ink-secondary underline underline-offset-4 transition hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> Add landmark
          </button>
        </div>

        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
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
              <label className={labelClass("location.address")}>Address</label>
              <input
                value={projectData.location.address}
                onChange={(e) => updateLocation("address", e.target.value)}
                className={inputClass("location.address")}
              />
            </div>
          </div>

          <div className="divide-y divide-border border-y border-border">
            {projectData.location.landmarks.map((lm, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 py-2.5">
                <input
                  value={lm.name}
                  onChange={(e) => {
                    const next = [...projectData.location.landmarks];
                    next[idx] = { ...lm, name: e.target.value };
                    updateLocation("landmarks", next);
                  }}
                  className="min-w-[160px] flex-1 rounded border border-border bg-surface px-2.5 py-1.5 text-[13px]"
                />
                <select
                  value={lm.category}
                  onChange={(e) => {
                    const next = [...projectData.location.landmarks];
                    next[idx] = { ...lm, category: e.target.value as LandmarkCategory };
                    updateLocation("landmarks", next);
                  }}
                  className="rounded border border-border bg-surface px-2 py-1.5 text-[13px]"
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
                  className="w-16 rounded border border-border bg-surface px-2 py-1.5 text-[13px] tabular-nums"
                />
                <span className="text-[12px] text-ink-muted">km</span>
                <input
                  type="number"
                  value={lm.driveMins}
                  onChange={(e) => {
                    const next = [...projectData.location.landmarks];
                    next[idx] = { ...lm, driveMins: Number(e.target.value) };
                    updateLocation("landmarks", next);
                  }}
                  className="w-14 rounded border border-border bg-surface px-2 py-1.5 text-[13px] tabular-nums"
                />
                <span className="text-[12px] text-ink-muted">min</span>
                <button
                  type="button"
                  onClick={() =>
                    updateLocation(
                      "landmarks",
                      projectData.location.landmarks.filter((_, i) => i !== idx)
                    )
                  }
                  className="p-1 text-ink-muted transition hover:text-rose-600"
                  aria-label="Remove landmark"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Highlights & Amenities */}
      <section className="grid gap-6 border-t border-border pt-10 lg:grid-cols-[220px_1fr]">
        <h2 className="text-[16px] font-semibold text-foreground">
          Highlights &amp; amenities
        </h2>
        <div className="grid gap-8 md:grid-cols-2">
          <div className="space-y-2.5">
            <p className="text-[13px] font-medium text-ink-secondary">Highlights</p>
            {projectData.highlights.map((h, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  value={h}
                  onChange={(e) => {
                    const next = [...projectData.highlights];
                    next[idx] = e.target.value;
                    onChangeProjectData({ ...projectData, highlights: next });
                  }}
                  className="flex-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[13px]"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChangeProjectData({
                      ...projectData,
                      highlights: projectData.highlights.filter((_, i) => i !== idx),
                    })
                  }
                  className="p-1 text-ink-muted transition hover:text-rose-600"
                  aria-label="Remove highlight"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-2 pt-1">
              <input
                value={newHighlight}
                onChange={(e) => setNewHighlight(e.target.value)}
                placeholder="Add highlight"
                className="flex-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[13px]"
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
                className="rounded-md bg-foreground px-3 py-1.5 text-[13px] font-medium text-background"
              >
                Add
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-[13px] font-medium text-ink-secondary">Amenities</p>
            <div className="flex flex-wrap gap-1.5">
              {projectData.amenities.map((a, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded border border-border bg-surface px-2.5 py-1 text-[13px] text-foreground"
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
                    className="text-ink-muted transition hover:text-rose-600"
                    aria-label="Remove amenity"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <input
                value={newAmenity}
                onChange={(e) => setNewAmenity(e.target.value)}
                placeholder="Add amenity"
                className="flex-1 rounded-md border border-border bg-surface px-2.5 py-1.5 text-[13px]"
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
                className="rounded-md bg-foreground px-3 py-1.5 text-[13px] font-medium text-background"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
