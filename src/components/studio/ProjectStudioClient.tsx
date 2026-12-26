"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  RefreshCw,
  Save,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { ApprovalCard } from "@/components/intake/ApprovalCard";
import { FloorPlanEditor2D } from "@/components/intake/FloorPlanEditor2D";
import { SocialStudio } from "@/components/social/SocialStudio";
import type { PlanGeometry } from "@/types/geometry";
import type {
  AssetRow,
  ProjectData,
  ProjectDetailBundle,
  UnitTypeRow,
} from "@/types/project";
import { cn, formatLakhs, formatRelativeDate } from "@/lib/utils";

const PropertyViewer3D = dynamic(
  () => import("@/components/viewer3d/PropertyViewer3D").then((m) => m.PropertyViewer3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[540px] items-center justify-center rounded-lg bg-[#111315] text-sm text-white/60">
        Loading 3D viewer...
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
      showToast("ok", "Draft saved.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Save failed");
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
      if (!res.ok || !json.unitType) throw new Error(json.error || "Save failed");
      handleUpdateUnitLocal(activeUnit.id, {
        ...json.unitType,
        plan_geometry: json.unitType.plan_geometry,
      });
      showToast("ok", `Saved ${activeUnit.label}.`);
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
      if (!res.ok || !json.unitType) throw new Error(json.error || "Re-extract failed");
      handleUpdateUnitLocal(activeUnit.id, {
        ...json.unitType,
        plan_geometry: json.unitType.plan_geometry,
      });
      showToast("ok", json.note || "Floor plan updated.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Re-extract failed");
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
      showToast("ok", `Added ${files.length} photo(s).`);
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
      showToast("ok", "Cover image updated.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Update failed");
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
      showToast("ok", "Photo removed.");
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Remove failed");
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
        error?: string;
      };
      if (!res.ok || !json.bundle) throw new Error(json.error || "Approval failed");

      setProject(json.bundle.project);
      setProjectData(json.bundle.project.project_data);
      setUnitTypes(json.bundle.unitTypes);
      setIsReviewMode(false);
      setStudioTab("overview");
      showToast("ok", "Project approved.");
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

  const tabs: Array<{ id: StudioTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "3d", label: "3D" },
    { id: "collateral", label: "Assets" },
    { id: "social", label: "Social" },
    { id: "uploads", label: `Files (${assets.length})` },
    { id: "leads", label: `Leads (${leads.length})` },
  ];

  const locationLine = [projectData.location.locality, projectData.location.city]
    .filter(Boolean)
    .join(", ");

  const walkthroughVideos = assets.filter(
    (a) => a.category === "walkthrough_video" && a.public_url
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Calm Studio Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border text-ink-secondary transition hover:text-foreground"
              aria-label="Back to projects"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="truncate text-[17px] font-semibold tracking-tight text-foreground">
                  {projectData.identity.name || project.name}
                </h1>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] text-ink-secondary">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      project.status === "ready" ? "bg-[#0f6e56]" : "bg-accent"
                    )}
                  />
                  {project.status === "ready" ? "Ready" : "Review"}
                </span>
              </div>
              <p className="truncate text-[12px] text-ink-muted tabular-nums">
                {[locationLine, projectData.identity.reraNumber]
                  .filter(Boolean)
                  .join(" · ") || "Pending details"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isReviewMode ? (
              <>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={isSavingDraft}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3.5 py-1.5 text-[13px] font-medium text-foreground transition hover:border-foreground/40 disabled:opacity-60"
                >
                  {isSavingDraft ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save draft
                </button>
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={isApproving}
                  className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-4 py-1.5 text-[13px] font-medium text-background transition hover:opacity-90 disabled:opacity-60"
                >
                  {isApproving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isApproving ? "Approving..." : "Approve project"}
                </button>
              </>
            ) : (
              <>
                <Link
                  href={`/p/${project.slug}`}
                  target="_blank"
                  className="hidden items-center gap-1 px-2.5 py-1.5 text-[13px] text-ink-secondary transition hover:text-foreground sm:inline-flex"
                >
                  Live site <ExternalLink className="h-3 w-3" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setIsReviewMode(true);
                    setReviewSubTab("floorplan");
                  }}
                  className="rounded-md border border-border bg-surface px-3.5 py-1.5 text-[13px] font-medium text-foreground transition hover:border-foreground/40"
                >
                  Edit plan
                </button>
              </>
            )}
          </div>
        </div>

        {/* Quiet underline tab bar */}
        <div className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto px-5 sm:px-8">
          {isReviewMode ? (
            <>
              <button
                type="button"
                onClick={() => setReviewSubTab("details")}
                className={cn(
                  "border-b-2 py-2.5 text-[13px] font-medium whitespace-nowrap transition",
                  reviewSubTab === "details"
                    ? "border-foreground text-foreground"
                    : "border-transparent text-ink-secondary hover:text-foreground"
                )}
              >
                Details
              </button>
              <button
                type="button"
                onClick={() => setReviewSubTab("floorplan")}
                className={cn(
                  "border-b-2 py-2.5 text-[13px] font-medium whitespace-nowrap transition tabular-nums",
                  reviewSubTab === "floorplan"
                    ? "border-foreground text-foreground"
                    : "border-transparent text-ink-secondary hover:text-foreground"
                )}
              >
                Floor plan ({unitTypes.length})
              </button>
              {project.status === "ready" && (
                <button
                  type="button"
                  onClick={() => setIsReviewMode(false)}
                  className="ml-auto py-2.5 text-[13px] font-medium text-ink-secondary whitespace-nowrap transition hover:text-foreground"
                >
                  Back to overview
                </button>
              )}
            </>
          ) : (
            tabs.map((t) => {
              const active = studioTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudioTab(t.id)}
                  className={cn(
                    "border-b-2 py-2.5 text-[13px] font-medium whitespace-nowrap transition tabular-nums",
                    active
                      ? "border-foreground text-foreground"
                      : "border-transparent text-ink-secondary hover:text-foreground"
                  )}
                >
                  {t.label}
                </button>
              );
            })
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
        {toast && (
          <div
            className={cn(
              "mb-6 flex items-center gap-2 rounded-md border px-4 py-2.5 text-[13px]",
              toast.type === "ok"
                ? "border-[#0f6e56]/25 bg-[#0f6e56]/8 text-[#0f6e56]"
                : "border-rose-200 bg-rose-50 text-rose-800"
            )}
          >
            {toast.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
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
            <div className="space-y-5">
              {unitTypes.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  {unitTypes.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedUnitId(u.id)}
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-[13px] font-medium transition",
                        activeUnit?.id === u.id
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-surface text-ink-secondary hover:text-foreground"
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
                <p className="border-t border-border py-12 text-center text-[14px] text-ink-secondary">
                  No floor plans found.
                </p>
              )}
            </div>
          )
        ) : studioTab === "overview" ? (
          <div className="space-y-12">
            {/* Hero Snapshot + Core Metrics */}
            <section className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-start">
              <div className="space-y-5">
                {projectData.media.heroImageUrl ? (
                  <img
                    src={projectData.media.heroImageUrl}
                    alt={projectData.identity.name}
                    className="aspect-[16/9] w-full rounded-lg object-cover bg-surface-muted"
                  />
                ) : null}
                {projectData.identity.description && (
                  <p className="max-w-2xl text-[15px] leading-relaxed text-ink-secondary">
                    {projectData.identity.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-4 text-[13px]">
                  <Link
                    href={`/p/${project.slug}`}
                    target="_blank"
                    className="rounded-md bg-foreground px-4 py-2 font-medium text-background transition hover:opacity-90"
                  >
                    Open live site
                  </Link>
                  <a
                    href={`/api/pdf?projectId=${encodeURIComponent(project.id)}&type=brochure`}
                    className="rounded-md border border-border bg-surface px-4 py-2 font-medium text-foreground transition hover:border-foreground/40"
                  >
                    Download brochure
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setIsReviewMode(true);
                      setReviewSubTab("details");
                    }}
                    className="px-1 py-2 text-ink-secondary underline underline-offset-4 transition hover:text-foreground"
                  >
                    Edit details
                  </button>
                </div>
              </div>

              <div className="space-y-0 border-b border-border">
                <MetricRow
                  label="Starting price"
                  value={formatLakhs(projectData.pricingRules.startingPriceLakhs)}
                  sub={`GST ${projectData.pricingRules.gstPct}% · Stamp ${projectData.pricingRules.stampDutyPct}%`}
                />
                <MetricRow
                  label="Configurations"
                  value={unitTypes.map((u) => u.bhk).join(", ") || "None"}
                  sub={`${unitTypes.length} floor plan${unitTypes.length === 1 ? "" : "s"}`}
                />
                <MetricRow
                  label="Possession"
                  value={projectData.identity.possessionDate || "TBD"}
                  sub={
                    projectData.identity.interiorTheme
                      .split("_")
                      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                      .join(" ")
                  }
                />
                <MetricRow
                  label="Files"
                  value={String(assets.length)}
                  sub={`/p/${project.slug}`}
                />
                <MetricRow
                  label="Leads"
                  value={String(leads.length)}
                  sub={`${channelPartners.length} channel partner${channelPartners.length === 1 ? "" : "s"}`}
                />
              </div>
            </section>

            {/* Unit Plans Table */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-semibold tracking-tight text-foreground">
                  Floor plans
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setIsReviewMode(true);
                    setReviewSubTab("floorplan");
                  }}
                  className="text-[13px] font-medium text-ink-secondary underline underline-offset-4 transition hover:text-foreground"
                >
                  Open editor
                </button>
              </div>
              <div className="overflow-x-auto border-b border-border">
                <table className="w-full min-w-[580px] text-left text-[13px]">
                  <tbody className="divide-y divide-border border-t border-border">
                    {unitTypes.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3.5 pr-4 font-medium text-foreground">
                          {u.label}
                        </td>
                        <td className="py-3.5 pr-4 text-ink-secondary">{u.bhk}</td>
                        <td className="py-3.5 pr-4 tabular-nums text-ink-secondary">
                          {u.carpet_sqft ? `${u.carpet_sqft} sq.ft` : "—"}
                        </td>
                        <td className="py-3.5 pr-4 tabular-nums text-ink-secondary">
                          {u.base_rate_sqft ? `₹${u.base_rate_sqft}/sq.ft` : "—"}
                        </td>
                        <td className="py-3.5 pr-4 tabular-nums text-ink-muted">
                          {u.plan_geometry.rooms.length} rooms · {u.plan_geometry.walls.length} walls
                        </td>
                        <td className="py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUnitId(u.id);
                              setIsReviewMode(true);
                              setReviewSubTab("floorplan");
                            }}
                            className="font-medium text-foreground underline underline-offset-4 transition hover:opacity-70"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Highlights */}
            {projectData.highlights.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-[18px] font-semibold tracking-tight text-foreground">
                  Highlights
                </h2>
                <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
                  {projectData.highlights.map((h, i) => (
                    <li
                      key={i}
                      className="border-t border-border py-3 text-[14px] text-foreground"
                    >
                      {h}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        ) : studioTab === "3d" ? (
          <div className="space-y-10">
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

            {walkthroughVideos.length > 0 && (
              <section className="space-y-4 border-t border-border pt-8">
                <h3 className="text-[18px] font-semibold tracking-tight text-foreground">
                  Saved videos
                </h3>
                <div className="grid gap-6 md:grid-cols-2">
                  {walkthroughVideos.map((vid) => (
                    <div key={vid.id} className="space-y-2">
                      <video
                        controls
                        src={vid.public_url!}
                        className="aspect-video w-full rounded-lg bg-[#111315] object-contain"
                      />
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="truncate font-medium text-foreground">
                          {vid.label || "Walkthrough"}
                        </span>
                        <a
                          href={vid.public_url!}
                          download
                          className="text-accent underline underline-offset-4"
                        >
                          Download
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : studioTab === "collateral" ? (
          <div className="space-y-12">
            {/* Open 3-column links */}
            <div className="grid gap-8 md:grid-cols-3">
              <div className="space-y-4 border-t border-border pt-5">
                <div>
                  <h3 className="text-[17px] font-semibold text-foreground">
                    Microsite
                  </h3>
                  <p className="mt-1 truncate font-mono text-[12px] text-ink-muted">
                    /p/{project.slug}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/p/${project.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-2 text-[13px] font-medium text-background"
                  >
                    Open site <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      copyText("microsite", `${window.location.origin}/p/${project.slug}`)
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-3 py-2 text-[13px] font-medium text-foreground"
                  >
                    {copiedKey === "microsite" ? (
                      <Check className="h-3.5 w-3.5 text-[#0f6e56]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              </div>

              <div className="space-y-4 border-t border-border pt-5">
                <div>
                  <h3 className="text-[17px] font-semibold text-foreground">
                    Print PDFs
                  </h3>
                  <p className="mt-1 text-[13px] text-ink-secondary">
                    A4 brochure and price sheet with RERA QR.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/pdf?projectId=${encodeURIComponent(project.id)}&type=brochure`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-2 text-[13px] font-medium text-background"
                  >
                    <Download className="h-3.5 w-3.5" /> Brochure
                  </a>
                  <a
                    href={`/api/pdf?projectId=${encodeURIComponent(project.id)}&type=price-sheet`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3.5 py-2 text-[13px] font-medium text-foreground"
                  >
                    <Download className="h-3.5 w-3.5" /> Price sheet
                  </a>
                </div>
              </div>

              <div className="space-y-4 border-t border-border pt-5">
                <div>
                  <h3 className="text-[17px] font-semibold text-foreground">
                    Partner portal
                  </h3>
                  <p className="mt-1 text-[13px] text-ink-secondary">
                    White-label link, PDF, and 5 status PNGs.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/p/${project.slug}/partner`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-2 text-[13px] font-medium text-background"
                  >
                    Open portal <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "partner_portal",
                        `${window.location.origin}/p/${project.slug}/partner`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-3 py-2 text-[13px] font-medium text-foreground"
                  >
                    {copiedKey === "partner_portal" ? (
                      <Check className="h-3.5 w-3.5 text-[#0f6e56]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy
                  </button>
                </div>
              </div>
            </div>

            {/* Channel Partners Table */}
            <section className="space-y-4">
              <h3 className="text-[18px] font-semibold tracking-tight text-foreground">
                Channel partners ({channelPartners.length})
              </h3>
              {channelPartners.length === 0 ? (
                <p className="border-t border-border py-8 text-[14px] text-ink-secondary">
                  None yet. Share{" "}
                  <span className="font-mono text-[13px] text-foreground">
                    /p/{project.slug}/partner
                  </span>{" "}
                  with brokers.
                </p>
              ) : (
                <div className="overflow-x-auto border-b border-border">
                  <table className="w-full min-w-[600px] text-left text-[13px]">
                    <thead className="border-t border-border text-[12px] text-ink-muted">
                      <tr>
                        <th className="py-2.5 pr-4 font-medium">Agency</th>
                        <th className="py-2.5 pr-4 font-medium">Broker</th>
                        <th className="py-2.5 pr-4 font-medium">Phone</th>
                        <th className="py-2.5 pr-4 font-medium">Code</th>
                        <th className="py-2.5 font-medium text-right">Links</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border border-t border-border">
                      {channelPartners.map((cp) => (
                        <tr key={cp.id}>
                          <td className="py-3 pr-4 font-medium text-foreground">
                            {cp.agency_name}
                          </td>
                          <td className="py-3 pr-4 text-ink-secondary">
                            {cp.broker_name}
                          </td>
                          <td className="py-3 pr-4 tabular-nums text-ink-secondary">
                            {cp.phone}
                          </td>
                          <td className="py-3 pr-4 font-mono text-[12px] text-accent">
                            {cp.cp_code}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap space-x-4">
                            <Link
                              href={`/p/${project.slug}?cp=${encodeURIComponent(cp.cp_code)}`}
                              target="_blank"
                              className="underline underline-offset-4 text-foreground"
                            >
                              Site
                            </Link>
                            <a
                              href={`/api/pdf?projectId=${encodeURIComponent(project.id)}&type=brochure&cp=${encodeURIComponent(cp.cp_code)}`}
                              className="underline underline-offset-4 text-accent"
                            >
                              PDF
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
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
          <div className="space-y-12">
            {/* Property Photos */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-[22px] font-semibold tracking-tight text-foreground">
                    Property photos ({projectData.media.galleryUrls.length})
                  </h2>
                  <p className="mt-0.5 text-[13px] text-ink-secondary">
                    Used across the microsite, PDFs, static ads, and reels.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-foreground px-4 py-2 text-[13px] font-medium text-background transition hover:opacity-90">
                  {isUploadingGallery ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {isUploadingGallery ? "Uploading..." : "Add photos"}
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
                <div className="rounded-lg border border-dashed border-border py-12 text-center text-[13px] text-ink-secondary">
                  No property photos uploaded yet.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {projectData.media.galleryUrls.map((url, idx) => {
                    const isHero = projectData.media.heroImageUrl === url;
                    return (
                      <div key={url} className="space-y-2">
                        <div className="relative aspect-[16/10] overflow-hidden rounded-md bg-surface-muted">
                          <img
                            src={url}
                            alt={`Gallery ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[12px]">
                          {isHero ? (
                            <span className="inline-flex items-center gap-1 font-medium text-accent">
                              <Star className="h-3.5 w-3.5 fill-current" /> Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleSetHeroPhoto(url)}
                              className="text-ink-secondary underline underline-offset-4 transition hover:text-foreground"
                            >
                              Set cover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemoveGalleryPhoto(url)}
                            className="text-ink-muted transition hover:text-rose-600"
                            aria-label="Remove photo"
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

            {/* All Stored Assets */}
            <section className="space-y-5 border-t border-border pt-10">
              <h2 className="text-[22px] font-semibold tracking-tight text-foreground">
                All files ({assets.length})
              </h2>

              {assets.length === 0 ? (
                <p className="py-8 text-[14px] text-ink-secondary">No files stored yet.</p>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {assets.map((asset) => {
                    const meta = (asset.metadata ?? {}) as {
                      mimeType?: string;
                      sizeBytes?: number;
                      role?: string;
                      speakerUsed?: string;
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
                      <div key={asset.id} className="space-y-2.5 border-b border-border pb-4">
                        <div className="flex h-40 items-center justify-center overflow-hidden rounded-md bg-surface-muted">
                          {isImage && url ? (
                            <img
                              src={url}
                              alt={asset.label || "Asset"}
                              className="h-full w-full object-cover"
                            />
                          ) : isVideo && url ? (
                            <video
                              controls
                              src={url}
                              className="h-full w-full bg-[#111315] object-contain"
                            />
                          ) : isAudio && url ? (
                            <div className="w-full space-y-2 px-4 text-center">
                              <Mic className="mx-auto h-5 w-5 text-ink-secondary" />
                              <audio controls src={url} className="h-8 w-full" />
                            </div>
                          ) : (
                            <div className="text-center text-ink-muted">
                              {asset.category === "raw_upload" ? (
                                <FileText className="mx-auto h-8 w-8" />
                              ) : (
                                <ImageIcon className="mx-auto h-8 w-8" />
                              )}
                              <p className="mt-1 text-[11px]">
                                {meta.mimeType || asset.category}
                              </p>
                            </div>
                          )}
                        </div>
                        <div className="space-y-1 text-[13px]">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate font-medium text-foreground">
                              {asset.label || asset.category}
                            </p>
                            <span className="shrink-0 text-[12px] text-ink-muted">
                              {meta.role || asset.category.replace("_", " ")}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[12px] text-ink-muted tabular-nums">
                            <span className="truncate">
                              {meta.speakerUsed ? `${meta.speakerUsed} · ` : ""}
                              {meta.sizeBytes
                                ? `${(meta.sizeBytes / 1024).toFixed(0)} KB`
                                : formatRelativeDate(asset.created_at)}
                            </span>
                            {url && (
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 text-foreground underline underline-offset-4"
                              >
                                Open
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
          <section className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[22px] font-semibold tracking-tight text-foreground">
                Leads ({leads.length})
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
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-[13px] font-medium text-foreground transition hover:border-foreground/40"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", refreshingLeads && "animate-spin")}
                />
                Refresh
              </button>
            </div>

            {leads.length === 0 ? (
              <p className="border-t border-border py-12 text-center text-[14px] text-ink-secondary">
                No inquiries yet. Share{" "}
                <span className="font-mono text-[13px] text-foreground">
                  /p/{project.slug}
                </span>
                .
              </p>
            ) : (
              <div className="overflow-x-auto border-b border-border">
                <table className="w-full min-w-[700px] text-left text-[13px]">
                  <thead className="border-t border-border text-[12px] text-ink-muted">
                    <tr>
                      <th className="py-2.5 pr-4 font-medium">Name</th>
                      <th className="py-2.5 pr-4 font-medium">Phone</th>
                      <th className="py-2.5 pr-4 font-medium">Unit</th>
                      <th className="py-2.5 pr-4 font-medium">Budget</th>
                      <th className="py-2.5 pr-4 font-medium">Partner</th>
                      <th className="py-2.5 pr-4 font-medium">Source</th>
                      <th className="py-2.5 pr-4 font-medium">Webhook</th>
                      <th className="py-2.5 font-medium text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border border-t border-border">
                    {leads.map((l) => (
                      <tr key={l.id}>
                        <td className="py-3 pr-4 font-medium text-foreground">
                          {l.name}
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-ink-secondary">
                          {l.phone}
                        </td>
                        <td className="py-3 pr-4 text-ink-secondary">
                          {l.interested_unit || "—"}
                        </td>
                        <td className="py-3 pr-4 tabular-nums font-medium text-foreground">
                          {l.estimated_budget_lakhs
                            ? formatLakhs(Number(l.estimated_budget_lakhs))
                            : "—"}
                        </td>
                        <td className="py-3 pr-4 text-ink-secondary">
                          {l.cp_code || "Direct"}
                        </td>
                        <td className="py-3 pr-4 text-ink-secondary">
                          {l.source.replace(/_/g, " ")}
                        </td>
                        <td className="py-3 pr-4 text-ink-secondary">
                          {l.webhook_dispatched ? "Sent" : "Saved"}
                        </td>
                        <td className="py-3 text-right tabular-nums text-ink-muted">
                          {formatRelativeDate(l.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function MetricRow({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-border py-4">
      <div className="min-w-0">
        <p className="text-[13px] text-ink-secondary">{label}</p>
        {sub && <p className="mt-0.5 truncate text-[12px] text-ink-muted">{sub}</p>}
      </div>
      <p className="shrink-0 text-right text-[20px] font-semibold tracking-tight tabular-nums text-foreground">
        {value}
      </p>
    </div>
  );
}
