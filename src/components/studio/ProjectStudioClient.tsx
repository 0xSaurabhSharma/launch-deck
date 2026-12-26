"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Box,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  Handshake,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Megaphone,
  Mic,
  RefreshCw,
  Save,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import dynamic from "next/dynamic";
import { ApprovalCard } from "@/components/intake/ApprovalCard";
import { FloorPlanEditor2D } from "@/components/intake/FloorPlanEditor2D";
import { SocialStudio } from "@/components/social/SocialStudio";
import type { PlanGeometry } from "@/types/geometry";
import type { AssetRow, ProjectData, ProjectDetailBundle, UnitTypeRow } from "@/types/project";
import { cn, formatLakhs, formatRelativeDate } from "@/lib/utils";

const PropertyViewer3D = dynamic(
  () => import("@/components/viewer3d/PropertyViewer3D").then((m) => m.PropertyViewer3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[540px] items-center justify-center rounded-3xl border border-border bg-slate-900 text-sm font-medium text-amber-300">
        Loading pure Three.js architectural engine...
      </div>
    ),
  }
);

type StudioTab = "overview" | "3d" | "collateral" | "social" | "uploads" | "leads";
type ReviewSubTab = "details" | "floorplan";

interface ProjectStudioClientProps {
  initialBundle: ProjectDetailBundle;
}

export function ProjectStudioClient({ initialBundle }: ProjectStudioClientProps) {
  const [project, setProject] = useState(initialBundle.project);
  const [projectData, setProjectData] = useState<ProjectData>(
    initialBundle.project.project_data
  );
  const [unitTypes, setUnitTypes] = useState<UnitTypeRow[]>(initialBundle.unitTypes);
  const [leads, setLeads] = useState(initialBundle.leads);
  const [channelPartners] = useState(initialBundle.channelPartners);
  const [assets, setAssets] = useState<AssetRow[]>(initialBundle.assets);
  const [refreshingLeads, setRefreshingLeads] = useState(false);

  const [isReviewMode, setIsReviewMode] = useState(project.status !== "ready");
  const [reviewSubTab, setReviewSubTab] = useState<ReviewSubTab>("details");
  const [studioTab, setStudioTab] = useState<StudioTab>("overview");
  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    initialBundle.unitTypes[0]?.id ?? ""
  );

  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [isReExtracting, setIsReExtracting] = useState(false);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeUnit = unitTypes.find((u) => u.id === selectedUnitId) ?? unitTypes[0] ?? null;

  function showToast(type: "ok" | "err", text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  function handleUpdateUnitLocal(id: string, patch: Partial<UnitTypeRow>) {
    setUnitTypes((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  }

  async function handleSaveDraft() {
    setIsSavingDraft(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectData }),
      });
      const json = (await res.json()) as { project?: typeof project; error?: string };
      if (!res.ok || !json.project) throw new Error(json.error || "Save failed");
      setProject(json.project);
      setProjectData(json.project.project_data);
      showToast("ok", "Draft project details saved to Supabase.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Could not save draft");
    } finally {
      setIsSavingDraft(false);
    }
  }

  async function handleSaveActivePlan() {
    if (!activeUnit) return;
    setIsSavingPlan(true);
    try {
      const res = await fetch(
        `/api/projects/${project.id}/unit-types/${activeUnit.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label: activeUnit.label,
            bhk: activeUnit.bhk,
            carpet_sqft: activeUnit.carpet_sqft,
            builtup_sqft: activeUnit.builtup_sqft,
            base_rate_sqft: activeUnit.base_rate_sqft,
            parking_cost: activeUnit.parking_cost,
            plan_geometry: activeUnit.plan_geometry,
          }),
        }
      );
      const json = (await res.json()) as { unitType?: UnitTypeRow; error?: string };
      if (!res.ok || !json.unitType) throw new Error(json.error || "Failed to save plan");
      handleUpdateUnitLocal(activeUnit.id, {
        ...json.unitType,
        plan_geometry: json.unitType.plan_geometry,
      });
      showToast("ok", `Saved normalized 2D PlanGeometry for ${activeUnit.label}.`);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Plan save failed");
    } finally {
      setIsSavingPlan(false);
    }
  }

  async function handleReExtractActivePlan() {
    if (!activeUnit?.source_plan_url) return;
    setIsReExtracting(true);
    try {
      const res = await fetch(
        `/api/projects/${project.id}/unit-types/${activeUnit.id}/re-extract`,
        { method: "POST" }
      );
      const json = (await res.json()) as {
        unitType?: UnitTypeRow;
        note?: string;
        error?: string;
      };
      if (!res.ok || !json.unitType) throw new Error(json.error || "Re-extraction failed");
      handleUpdateUnitLocal(activeUnit.id, {
        ...json.unitType,
        plan_geometry: json.unitType.plan_geometry,
      });
      showToast("ok", json.note || "Re-extracted floor plan cleanly.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Could not re-extract plan");
    } finally {
      setIsReExtracting(false);
    }
  }

  async function handleUploadGallery(files: FileList | null) {
    if (!files || files.length === 0) return;
    setIsUploadingGallery(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("photos", f));
      const res = await fetch(`/api/projects/${project.id}/assets/gallery`, {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        project?: typeof project;
        assets?: AssetRow[];
        error?: string;
      };
      if (!res.ok || !json.project) throw new Error(json.error || "Upload failed");
      setProject(json.project);
      setProjectData(json.project.project_data);
      if (json.assets) setAssets((prev) => [...json.assets!, ...prev]);
      showToast("ok", `Uploaded ${files.length} property photo(s) to Gallery.`);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploadingGallery(false);
    }
  }

  async function handleSetHeroPhoto(url: string) {
    try {
      const res = await fetch(`/api/projects/${project.id}/assets/gallery`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ heroImageUrl: url }),
      });
      const json = (await res.json()) as { project?: typeof project; error?: string };
      if (!res.ok || !json.project) throw new Error(json.error || "Update failed");
      setProject(json.project);
      setProjectData(json.project.project_data);
      showToast("ok", "Updated Hero cover image for Brochure, Microsite & Ads.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Failed to update hero");
    }
  }

  async function handleRemoveGalleryPhoto(url: string) {
    try {
      const res = await fetch(
        `/api/projects/${project.id}/assets/gallery?url=${encodeURIComponent(url)}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as {
        project?: typeof project;
        removedAssetId?: string | null;
        error?: string;
      };
      if (!res.ok || !json.project) throw new Error(json.error || "Delete failed");
      setProject(json.project);
      setProjectData(json.project.project_data);
      if (json.removedAssetId) {
        setAssets((prev) => prev.filter((a) => a.id !== json.removedAssetId));
      }
      showToast("ok", "Removed photo from Gallery.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Failed to remove photo");
    }
  }

  async function handleApprove() {
    setIsApproving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectData,
          unitTypes: unitTypes.map((u) => ({
            id: u.id,
            label: u.label,
            bhk: u.bhk,
            carpet_sqft: u.carpet_sqft,
            builtup_sqft: u.builtup_sqft,
            base_rate_sqft: u.base_rate_sqft,
            plan_geometry: u.plan_geometry,
          })),
        }),
      });
      const json = (await res.json()) as {
        bundle?: ProjectDetailBundle;
        copySource?: string;
        error?: string;
      };
      if (!res.ok || !json.bundle) throw new Error(json.error || "Approval failed");

      setProject(json.bundle.project);
      setProjectData(json.bundle.project.project_data);
      setUnitTypes(json.bundle.unitTypes);
      setIsReviewMode(false);
      setStudioTab("overview");
      showToast(
        "ok",
        `Project approved & copy bank generated (${json.copySource === "gemini" ? "Gemini 2.5 Flash" : "fallback templates"}).`
      );
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Approval failed");
    } finally {
      setIsApproving(false);
    }
  }

  function copyText(key: string, value: string) {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  const tabs: Array<{ id: StudioTab; label: string; icon: React.ElementType; badge?: string }> = [
    { id: "overview", label: "Overview & Intake", icon: ClipboardCheck },
    { id: "3d", label: "3D Studio", icon: Box },
    { id: "collateral", label: "Collateral & CP Kit", icon: FileSpreadsheet },
    { id: "social", label: "Social & Reels Kit", icon: Megaphone },
    { id: "uploads", label: `Uploads & Gallery (${assets.length})`, icon: FolderOpen },
    { id: "leads", label: `Leads (${leads.length})`, icon: Users },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Top Studio Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted/60 text-slate-700 hover:bg-slate-100"
              title="Back to Studio Home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate font-display text-xl font-bold text-slate-900 sm:text-2xl">
                  {projectData.identity.name || project.name}
                </h1>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
                    project.status === "ready"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  )}
                >
                  {project.status === "ready" ? "Ready" : "Review Gate"}
                </span>
              </div>
              <p className="flex items-center gap-2 truncate text-xs text-slate-500">
                <MapPin className="h-3 w-3 shrink-0" />
                {[projectData.location.locality, projectData.location.city]
                  .filter(Boolean)
                  .join(", ") || "Location pending"}
                {projectData.identity.reraNumber && (
                  <>
                    <span>•</span>
                    <span className="font-mono">RERA: {projectData.identity.reraNumber}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isReviewMode ? (
              <>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={isSavingDraft}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  {isSavingDraft ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={isApproving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  {isApproving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {isApproving
                    ? "Generating Copy Bank..."
                    : "Approve & Generate Launcher Kit"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsReviewMode(true);
                  setReviewSubTab("floorplan");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Layers className="h-3.5 w-3.5 text-amber-600" />
                Open 2D Editor / Review
              </button>
            )}
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="border-t border-border/60 bg-surface-muted/40">
          <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-1.5 sm:px-6">
            {isReviewMode ? (
              <>
                <button
                  type="button"
                  onClick={() => setReviewSubTab("details")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap",
                    reviewSubTab === "details"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-white"
                  )}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Tab A · Project Details Card
                </button>
                <button
                  type="button"
                  onClick={() => setReviewSubTab("floorplan")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap",
                    reviewSubTab === "floorplan"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-white"
                  )}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Tab B · 2D Floor Plan Editor ({unitTypes.length})
                </button>
                {project.status === "ready" && (
                  <button
                    type="button"
                    onClick={() => setIsReviewMode(false)}
                    className="ml-auto rounded-lg px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-white"
                  >
                    Back to Dashboard →
                  </button>
                )}
              </>
            ) : (
              tabs.map((t) => {
                const Icon = t.icon;
                const active = studioTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStudioTab(t.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition",
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-white"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                    {t.badge && (
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase",
                          active
                            ? "bg-white/15 text-amber-300"
                            : "bg-slate-200/80 text-slate-600"
                        )}
                      >
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {toast && (
          <div
            className={cn(
              "mb-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium",
              toast.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            )}
          >
            {toast.type === "ok" && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            {toast.text}
          </div>
        )}

        {isReviewMode ? (
          reviewSubTab === "details" ? (
            <ApprovalCard
              projectData={projectData}
              unitTypes={unitTypes}
              onChangeProjectData={setProjectData}
              onChangeUnitType={handleUpdateUnitLocal}
            />
          ) : (
            <div className="space-y-4">
              {unitTypes.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Unit Plan:</span>
                  {unitTypes.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedUnitId(u.id)}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                        activeUnit?.id === u.id
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:border-amber-500"
                      )}
                    >
                      {u.label} ({u.bhk})
                    </button>
                  ))}
                </div>
              )}

              {activeUnit ? (
                <FloorPlanEditor2D
                  geometry={activeUnit.plan_geometry}
                  sourcePlanUrl={activeUnit.source_plan_url}
                  onChange={(next: PlanGeometry) =>
                    handleUpdateUnitLocal(activeUnit.id, { plan_geometry: next })
                  }
                  onSave={handleSaveActivePlan}
                  isSaving={isSavingPlan}
                  onReExtract={handleReExtractActivePlan}
                  isReExtracting={isReExtracting}
                />
              ) : (
                <div className="rounded-2xl border border-border bg-white p-10 text-center text-sm text-slate-500">
                  No unit types found for this project.
                </div>
              )}
            </div>
          )
        ) : studioTab === "overview" ? (
          <div className="space-y-6">
            {/* Hero KPI Strip */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-border bg-white p-4 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Starting Price
                </p>
                <p className="mt-1 font-display text-3xl font-bold text-slate-900">
                  {formatLakhs(projectData.pricingRules.startingPriceLakhs)}
                </p>
                <p className="text-xs text-slate-500">
                  GST {projectData.pricingRules.gstPct}% · Stamp {projectData.pricingRules.stampDutyPct}%
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-white p-4 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Canonical Unit Plans
                </p>
                <p className="mt-1 font-display text-3xl font-bold text-slate-900">
                  {unitTypes.length}
                </p>
                <p className="text-xs text-slate-500">
                  {unitTypes.map((u) => u.bhk).join(", ") || "None"}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-white p-4 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Possession Target
                </p>
                <p className="mt-1 font-display text-3xl font-bold text-slate-900">
                  {projectData.identity.possessionDate || "TBD"}
                </p>
                <p className="text-xs text-slate-500">
                  Theme: {projectData.identity.interiorTheme.replace("_", " ")}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-white p-4 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Raw Assets Stored
                </p>
                <p className="mt-1 font-display text-3xl font-bold text-slate-900">
                  {assets.length}
                </p>
                <p className="text-xs text-slate-500">
                  Slug: <span className="font-mono">/p/{project.slug}</span>
                </p>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                    Canonical Project Summary
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setIsReviewMode(true);
                      setReviewSubTab("details");
                    }}
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    Edit Details →
                  </button>
                </div>
                <p className="text-sm leading-relaxed text-slate-700">
                  {projectData.identity.description}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {projectData.highlights.map((h, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 rounded-xl bg-surface-muted/60 px-3 py-2 text-xs text-slate-700"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{h}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Phase 1 Complete · Next
                </h2>
                <div className="space-y-2 text-xs">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                    <strong>Phase 1:</strong> Canonical JSON, Supabase schema, Gemini extraction &amp; 2D Editor ready.
                  </div>
                  <div className="rounded-xl border border-border bg-surface-muted/60 p-3 text-slate-700">
                    <strong>Phase 2 (Next):</strong> Three.js 3D Dollhouse, Walkthrough, Day/Night lighting &amp; Auto-Camera video export.
                  </div>
                  <div className="rounded-xl border border-border bg-surface-muted/60 p-3 text-slate-700">
                    <strong>Phase 3:</strong> Public Microsite, EMI Calc, Playwright PDFs &amp; Channel Partner kit.
                  </div>
                  <div className="rounded-xl border border-border bg-surface-muted/60 p-3 text-slate-700">
                    <strong>Phase 4:</strong> Static Ads, Remotion Reels &amp; Sarvam TTS voiceovers.
                  </div>
                </div>
              </div>
            </div>

            {/* Unit Plans quick list */}
            <div className="rounded-2xl border border-border bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Verified PlanGeometry Units
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setIsReviewMode(true);
                    setReviewSubTab("floorplan");
                  }}
                  className="text-xs font-semibold text-amber-700 hover:underline"
                >
                  Open 2D Editor →
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {unitTypes.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-xl border border-border bg-surface-muted/40 p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{u.label}</p>
                      <p className="text-xs text-slate-500">
                        {u.bhk} · {u.carpet_sqft ? `${u.carpet_sqft} sq.ft carpet` : "Carpet TBD"} ·{" "}
                        {u.base_rate_sqft ? `₹${u.base_rate_sqft}/sq.ft` : "Rate TBD"}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        {u.plan_geometry.widthM}m × {u.plan_geometry.depthM}m ·{" "}
                        {u.plan_geometry.rooms.length} rooms · {u.plan_geometry.walls.length} walls ·{" "}
                        {u.plan_geometry.openings.length} openings
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUnitId(u.id);
                        setIsReviewMode(true);
                        setReviewSubTab("floorplan");
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-amber-500"
                    >
                      Edit 2D
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : studioTab === "3d" ? (
          <div className="space-y-6">
            <PropertyViewer3D
              projectId={project.id}
              projectName={projectData.identity.name || project.name}
              reraNumber={projectData.identity.reraNumber || undefined}
              startingPriceLakhs={projectData.pricingRules.startingPriceLakhs}
              initialTheme={projectData.identity.interiorTheme}
              unitTypes={unitTypes}
              showExportControls
              onVideoSaved={(asset) => setAssets((prev) => [asset, ...prev])}
            />

            {/* Saved Walkthrough Video Assets */}
            {assets.some((a) => a.category === "walkthrough_video") && (
              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Saved Walkthrough Videos
                </h3>
                <div className="grid gap-4 md:grid-cols-2">
                  {assets
                    .filter((a) => a.category === "walkthrough_video" && a.public_url)
                    .map((vid) => (
                      <div
                        key={vid.id}
                        className="overflow-hidden rounded-xl border border-border bg-surface-muted/40"
                      >
                        <video
                          controls
                          src={vid.public_url!}
                          className="max-h-[280px] w-full bg-black object-contain"
                        />
                        <div className="flex items-center justify-between px-3 py-2 text-xs">
                          <span className="font-semibold text-slate-800">
                            {vid.label || "Walkthrough Video"}
                          </span>
                          <a
                            href={vid.public_url!}
                            download
                            className="font-semibold text-amber-700 hover:underline"
                          >
                            Download
                          </a>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        ) : studioTab === "collateral" ? (
          <div className="space-y-6">
            {/* Live Public Links & PDF Downloads */}
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2 text-emerald-700">
                  <Globe className="h-5 w-5" />
                  <h3 className="text-sm font-bold text-slate-900">Public Microsite</h3>
                </div>
                <p className="truncate rounded-lg bg-surface-muted px-2.5 py-1.5 font-mono text-xs text-slate-700">
                  /p/{project.slug}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/p/${project.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Open Live <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "microsite",
                        `${window.location.origin}/p/${project.slug}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    {copiedKey === "microsite" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2 text-amber-700">
                  <FileSpreadsheet className="h-5 w-5" />
                  <h3 className="text-sm font-bold text-slate-900">PDF Collateral (A4)</h3>
                </div>
                <p className="text-xs text-slate-500">
                  Rendered via Playwright Chromium directly from canonical JSON &amp; vector plans.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/pdf?projectId=${encodeURIComponent(project.id)}&type=brochure`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Download className="h-3.5 w-3.5" /> E-Brochure
                  </a>
                  <a
                    href={`/api/pdf?projectId=${encodeURIComponent(project.id)}&type=price-sheet`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Price Sheet
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2 text-indigo-700">
                  <Handshake className="h-5 w-5" />
                  <h3 className="text-sm font-bold text-slate-900">Broker Portal</h3>
                </div>
                <p className="text-xs text-slate-500">
                  Self-serve white-label link, broker PDF &amp; 5 co-branded WhatsApp Status PNGs.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/p/${project.slug}/partner`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    Open Portal <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "partner_portal",
                        `${window.location.origin}/p/${project.slug}/partner`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    {copiedKey === "partner_portal" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              </div>
            </div>

            {/* Registered Channel Partners Table */}
            <div className="rounded-2xl border border-border bg-white shadow-xs overflow-hidden">
              <div className="border-b border-border px-5 py-3.5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Registered Channel Partners ({channelPartners.length})
                </h3>
              </div>
              {channelPartners.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Share <span className="font-mono">/p/{project.slug}/partner</span> with brokers to generate white-labeled kits automatically.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface-muted text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5">Agency</th>
                        <th className="px-4 py-2.5">Broker</th>
                        <th className="px-4 py-2.5">Phone</th>
                        <th className="px-4 py-2.5">CP Code</th>
                        <th className="px-4 py-2.5">Kit Links</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {channelPartners.map((cp) => (
                        <tr key={cp.id}>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {cp.agency_name}
                          </td>
                          <td className="px-4 py-2.5">{cp.broker_name}</td>
                          <td className="px-4 py-2.5 font-mono">{cp.phone}</td>
                          <td className="px-4 py-2.5 font-mono text-amber-700">{cp.cp_code}</td>
                          <td className="px-4 py-2.5 flex gap-3">
                            <Link
                              href={`/p/${project.slug}?cp=${encodeURIComponent(cp.cp_code)}`}
                              target="_blank"
                              className="font-semibold text-emerald-700 hover:underline"
                            >
                              Microsite
                            </Link>
                            <a
                              href={`/api/pdf?projectId=${encodeURIComponent(project.id)}&type=brochure&cp=${encodeURIComponent(cp.cp_code)}`}
                              className="font-semibold text-amber-700 hover:underline"
                            >
                              Brochure PDF
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : studioTab === "social" ? (
          <SocialStudio
            project={{ ...project, project_data: projectData }}
            unitTypes={unitTypes}
            assets={assets}
            onAssetsAdded={(newOnes) => setAssets((prev) => [...newOnes, ...prev])}
            onProjectUpdated={(updated) => {
              setProject(updated);
              setProjectData(updated.project_data);
            }}
            onAssetRemoved={(assetId) =>
              setAssets((prev) => prev.filter((a) => a.id !== assetId))
            }
          />
        ) : studioTab === "uploads" ? (
          <div className="space-y-6">
            {/* Property Photos Gallery Manager */}
            <section className="rounded-3xl border border-border bg-white p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900">
                    Property Photo Gallery ({projectData.media.galleryUrls.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Upload your real exterior, living, bedroom, kitchen &amp; amenity photos here. They automatically power your Microsite, Brochure PDF, Static Ads &amp; Remotion Reels.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400">
                  {isUploadingGallery ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {isUploadingGallery ? "Uploading..." : "Upload Property Photos"}
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    disabled={isUploadingGallery}
                    onChange={(e) => {
                      void handleUploadGallery(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              {projectData.media.galleryUrls.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-surface-muted/40 p-10 text-center text-xs text-slate-500">
                  No gallery photos uploaded yet. Click <strong>Upload Property Photos</strong> to add real project images.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {projectData.media.galleryUrls.map((url, idx) => {
                    const isHero = projectData.media.heroImageUrl === url;
                    return (
                      <div
                        key={url}
                        className="overflow-hidden rounded-2xl border border-border bg-white shadow-xs"
                      >
                        <div className="relative aspect-[16/10] bg-slate-900">
                          <img src={url} alt={`Gallery ${idx + 1}`} className="h-full w-full object-cover" />
                          {isHero && (
                            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                              <Star className="h-3 w-3 fill-current" /> HERO
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between px-3 py-2 text-[11px]">
                          {isHero ? (
                            <span className="font-semibold text-amber-700">Cover Image</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleSetHeroPhoto(url)}
                              className="font-semibold text-slate-700 hover:text-amber-700"
                            >
                              Set as Hero
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemoveGalleryPhoto(url)}
                            className="text-slate-400 hover:text-rose-600"
                            title="Delete photo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* All Project Uploads & Generated Files Inspector */}
            <section className="rounded-3xl border border-border bg-white p-6 shadow-xs space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  All Uploaded &amp; Generated Files ({assets.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Inspect every floor plan, brochure PDF, voice note, logo, photo, ad PNG, voiceover WAV &amp; rendered Reel stored for this project.
                </p>
              </div>

              {assets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-surface-muted/40 p-10 text-center text-xs text-slate-500">
                  No files stored for this project yet.
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {assets.map((asset) => {
                    const meta = (asset.metadata ?? {}) as {
                      mimeType?: string;
                      sizeBytes?: number;
                      role?: string;
                      speakerUsed?: string;
                      modelUsed?: string;
                    };
                    const url = asset.public_url || "";
                    const isImage =
                      asset.category === "site_photo" ||
                      asset.category === "logo" ||
                      asset.category === "ad_png" ||
                      (meta.mimeType?.startsWith("image/") ?? false) ||
                      /\.(png|jpe?g|webp|gif)$/i.test(url);
                    const isAudio =
                      asset.category === "voiceover_wav" ||
                      (meta.mimeType?.startsWith("audio/") ?? false) ||
                      /\.(wav|mp3|m4a|ogg)$/i.test(url);
                    const isVideo =
                      asset.category === "walkthrough_video" ||
                      asset.category === "reel_mp4" ||
                      /\.(mp4|webm)$/i.test(url);

                    return (
                      <div
                        key={asset.id}
                        className="flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface-muted/30"
                      >
                        <div className="h-40 bg-slate-100 flex items-center justify-center overflow-hidden">
                          {isImage && url ? (
                            <img src={url} alt={asset.label || "Asset"} className="h-full w-full object-cover" />
                          ) : isVideo && url ? (
                            <video controls src={url} className="h-full w-full bg-black object-contain" />
                          ) : isAudio && url ? (
                            <div className="w-full px-4 space-y-2 text-center">
                              <Mic className="mx-auto h-6 w-6 text-amber-600" />
                              <audio controls src={url} className="h-8 w-full" />
                            </div>
                          ) : (
                            <div className="text-center text-slate-400">
                              {asset.category === "raw_upload" ? (
                                <FileText className="mx-auto h-9 w-9" />
                              ) : (
                                <ImageIcon className="mx-auto h-9 w-9" />
                              )}
                              <p className="mt-1 text-[10px] font-semibold uppercase">{meta.mimeType || asset.category}</p>
                            </div>
                          )}
                        </div>
                        <div className="p-3 bg-white space-y-1.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate font-bold text-slate-900">
                              {asset.label || asset.category}
                            </p>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-bold uppercase text-slate-600">
                              {meta.role || asset.category}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                            <span>
                              {meta.speakerUsed
                                ? `${meta.speakerUsed} · `
                                : ""}
                              {meta.sizeBytes
                                ? `${(meta.sizeBytes / 1024).toFixed(0)} KB`
                                : formatRelativeDate(asset.created_at)}
                            </span>
                            {url && (
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-amber-700 hover:underline"
                              >
                                Open <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-white shadow-xs overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                Captured Leads ({leads.length})
              </h2>
              <button
                type="button"
                onClick={async () => {
                  setRefreshingLeads(true);
                  try {
                    const res = await fetch(`/api/projects/${project.id}`);
                    const json = (await res.json()) as ProjectDetailBundle;
                    if (res.ok && json.leads) setLeads(json.leads);
                  } finally {
                    setRefreshingLeads(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", refreshingLeads && "animate-spin")} />
                Refresh
              </button>
            </div>
            {leads.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No leads yet. Share <span className="font-mono">/p/{project.slug}</span> or test the gated EMI Cost Sheet PDF download.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-muted text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Phone</th>
                      <th className="px-4 py-2.5">Unit</th>
                      <th className="px-4 py-2.5">Budget</th>
                      <th className="px-4 py-2.5">CP Code</th>
                      <th className="px-4 py-2.5">Source</th>
                      <th className="px-4 py-2.5">Webhook</th>
                      <th className="px-4 py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {leads.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{l.name}</td>
                        <td className="px-4 py-2.5 font-mono">{l.phone}</td>
                        <td className="px-4 py-2.5">{l.interested_unit || "—"}</td>
                        <td className="px-4 py-2.5 font-semibold">
                          {l.estimated_budget_lakhs ? formatLakhs(Number(l.estimated_budget_lakhs)) : "—"}
                        </td>
                        <td className="px-4 py-2.5">{l.cp_code || "Direct"}</td>
                        <td className="px-4 py-2.5">{l.source}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                              l.webhook_dispatched
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600"
                            )}
                          >
                            {l.webhook_dispatched ? "Sent" : "DB Only"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          {formatRelativeDate(l.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
