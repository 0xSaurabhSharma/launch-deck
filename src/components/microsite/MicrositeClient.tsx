"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Box,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  Handshake,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { ConnectivityMap } from "@/components/microsite/ConnectivityMap";
import { EmiCostCalculator } from "@/components/microsite/EmiCostCalculator";
import { LeadCaptureModal } from "@/components/microsite/LeadCaptureModal";
import { toWhatsAppNumber } from "@/lib/pricing";
import { formatLakhs } from "@/lib/utils";
import type {
  AssetRow,
  ChannelPartnerRow,
  ProjectRow,
  UnitTypeRow,
} from "@/types/project";

const PropertyViewer3D = dynamic(
  () => import("@/components/viewer3d/PropertyViewer3D").then((m) => m.PropertyViewer3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[520px] items-center justify-center rounded-3xl bg-slate-900 text-sm text-amber-300">
        Loading Interactive 3D Tour...
      </div>
    ),
  }
);

interface MicrositeClientProps {
  project: ProjectRow;
  unitTypes: UnitTypeRow[];
  walkthroughVideos: AssetRow[];
  partner: ChannelPartnerRow | null;
  reraQrDataUrl: string;
}

export function MicrositeClient({
  project,
  unitTypes,
  walkthroughVideos,
  partner,
  reraQrDataUrl,
}: MicrositeClientProps) {
  const data = project.project_data;
  const primaryHex = data.identity.brandPrimaryHex || "#0F172A";
  const accentHex = data.identity.brandAccentHex || "#D97706";

  // Channel partner attribution strictly overrides phone & WhatsApp everywhere!
  const contactPhone = partner ? partner.phone : data.identity.builderPhone;
  const contactWhatsapp = partner
    ? partner.phone
    : data.identity.builderWhatsapp || data.identity.builderPhone;
  const waHref = `https://wa.me/${toWhatsAppNumber(contactWhatsapp)}?text=${encodeURIComponent(
    `Hi, I'm interested in ${data.identity.name} (${data.location.locality || data.location.city}). Please share availability & brochure.`
  )}`;

  const cpQuery = partner ? `&cp=${encodeURIComponent(partner.cp_code)}` : "";
  const brochureHref = `/api/pdf?projectId=${encodeURIComponent(project.id)}&type=brochure${cpQuery}`;
  const priceSheetHref = `/api/pdf?projectId=${encodeURIComponent(project.id)}&type=price-sheet${cpQuery}`;

  const [showcaseTab, setShowcaseTab] = useState<"3d" | "video">("3d");
  const [leadModalOpen, setLeadModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      {/* Top RERA + Partner Strip */}
      <div
        className="text-white text-[11px]"
        style={{ backgroundColor: primaryHex }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              MahaRERA: {data.identity.reraNumber || "Registered"}
            </span>
            <a
              href={data.identity.reraWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1 text-slate-300 hover:text-white sm:inline-flex"
            >
              Verify <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          {partner ? (
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-amber-200">
              Presented by {partner.agency_name}
            </span>
          ) : (
            <Link
              href={`/p/${project.slug}/partner`}
              className="inline-flex items-center gap-1 font-semibold text-slate-200 hover:text-amber-300"
            >
              <Handshake className="h-3.5 w-3.5" /> Channel Partner Kit
            </Link>
          )}
        </div>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            {partner?.logo_url ? (
              <img
                src={partner.logo_url}
                alt={partner.agency_name}
                className="h-9 w-9 rounded-lg border border-border object-contain bg-white p-0.5"
              />
            ) : data.identity.logoUrl ? (
              <img
                src={data.identity.logoUrl}
                alt={data.identity.name}
                className="h-9 w-9 rounded-lg border border-border object-contain bg-white p-0.5"
              />
            ) : null}
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-bold text-slate-900">
                {data.identity.name}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {partner ? `Authorized Partner · ${partner.agency_name}` : data.identity.builderName}
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <a
              href={`tel:${contactPhone}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Phone className="h-3.5 w-3.5 text-emerald-700" />
              {contactPhone}
            </a>
            <button
              type="button"
              onClick={() => setLeadModalOpen(true)}
              className="rounded-xl px-4 py-2 text-xs font-bold text-slate-950 transition hover:opacity-90"
              style={{ backgroundColor: accentHex }}
            >
              Book Site Visit
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        className="relative overflow-hidden text-white"
        style={{
          background: data.media.heroImageUrl
            ? `linear-gradient(125deg, ${primaryHex}ee 0%, ${primaryHex}cc 55%, #090e1ad9 100%), url('${data.media.heroImageUrl}') center/cover`
            : `radial-gradient(circle at 80% 25%, ${accentHex}40 0%, transparent 45%), linear-gradient(135deg, ${primaryHex} 0%, #090e1a 100%)`,
        }}
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-[1.35fr_0.65fr] md:py-20">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-950"
                style={{ backgroundColor: accentHex }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {unitTypes.map((u) => u.bhk).join(" & ") || "Residences"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold">
                <MapPin className="h-3 w-3 text-amber-300" />
                {[data.location.locality, data.location.city].filter(Boolean).join(", ")}
              </span>
              {data.identity.possessionDate && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold">
                  <Calendar className="h-3 w-3 text-amber-300" />
                  Possession: {data.identity.possessionDate}
                </span>
              )}
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.06] sm:text-6xl">
              {data.identity.name}
            </h1>
            <p className="font-display text-xl italic text-amber-200 sm:text-2xl">
              {data.identity.tagline}
            </p>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
              {data.identity.description}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="#tour-3d"
                className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-slate-950 shadow-lg transition hover:opacity-95"
                style={{ backgroundColor: accentHex }}
              >
                <Box className="h-4 w-4" /> Explore 3D Tour
              </a>
              <a
                href={brochureHref}
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs hover:bg-white/20"
              >
                <Download className="h-4 w-4" /> Download E-Brochure
              </a>
              <button
                type="button"
                onClick={() => setLeadModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-transparent px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
              >
                Book Site Visit
              </button>
            </div>
          </div>

          {/* Right Hero Card: Starting Price + RERA QR */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-md">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
                Starting From
              </p>
              <p className="mt-1 font-display text-5xl font-bold text-white">
                {formatLakhs(data.pricingRules.startingPriceLakhs)}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Onwards · Plus statutory taxes
              </p>
            </div>

            <div className="mt-6 flex items-center gap-4 rounded-2xl bg-white p-3 text-slate-900">
              <img
                src={reraQrDataUrl}
                alt="RERA Verification QR Code"
                className="h-20 w-20 shrink-0 rounded-lg"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Verified Registration
                </p>
                <p className="truncate font-mono text-xs font-bold text-slate-900">
                  {data.identity.reraNumber || "MahaRERA"}
                </p>
                <a
                  href={priceSheetHref}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline"
                >
                  <Download className="h-3 w-3" /> Price Sheet PDF
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-16 px-4 py-14 sm:px-6">
        {/* Highlights Strip */}
        <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {data.highlights.map((h, i) => (
            <div
              key={i}
              className="flex items-start gap-2.5 rounded-2xl border border-border bg-white p-4 shadow-xs"
            >
              <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
              <p className="text-sm font-medium text-slate-800">{h}</p>
            </div>
          ))}
        </section>

        {/* Interactive 3D Tour & Walkthrough Video */}
        <section id="tour-3d" className="scroll-mt-20 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">
                Interactive Experience
              </p>
              <h2 className="font-display text-3xl font-bold text-slate-900 sm:text-4xl">
                3D Dollhouse &amp; Walkthrough
              </h2>
            </div>

            {walkthroughVideos.length > 0 && (
              <div className="inline-flex rounded-xl border border-border bg-white p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setShowcaseTab("3d")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                    showcaseTab === "3d" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  <Box className="h-3.5 w-3.5" /> Interactive 3D
                </button>
                <button
                  type="button"
                  onClick={() => setShowcaseTab("video")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                    showcaseTab === "video" ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  <Video className="h-3.5 w-3.5" /> Walkthrough Video ({walkthroughVideos.length})
                </button>
              </div>
            )}
          </div>

          {showcaseTab === "3d" ? (
            <PropertyViewer3D
              projectId={project.id}
              projectName={data.identity.name}
              reraNumber={data.identity.reraNumber}
              startingPriceLakhs={data.pricingRules.startingPriceLakhs}
              initialTheme={data.identity.interiorTheme}
              unitTypes={unitTypes}
              showExportControls={false}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {walkthroughVideos.map((v) => (
                <div
                  key={v.id}
                  className="overflow-hidden rounded-3xl border border-border bg-slate-950 shadow-lg"
                >
                  <video
                    controls
                    src={v.public_url!}
                    className="max-h-[420px] w-full bg-black object-contain"
                  />
                  <div className="flex items-center justify-between bg-white px-4 py-3 text-xs">
                    <span className="font-semibold text-slate-900">{v.label}</span>
                    <a
                      href={v.public_url!}
                      download
                      className="font-bold text-amber-700 hover:underline"
                    >
                      Download
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live Cost Sheet & EMI Calculator */}
        <section id="calculator" className="scroll-mt-20 space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">
              Transparent Pricing
            </p>
            <h2 className="font-display text-3xl font-bold text-slate-900 sm:text-4xl">
              Live Cost Sheet &amp; EMI Calculator
            </h2>
          </div>
          <EmiCostCalculator
            projectId={project.id}
            projectName={data.identity.name}
            unitTypes={unitTypes}
            pricingRules={data.pricingRules}
            cpCode={partner?.cp_code}
            accentHex={accentHex}
            primaryHex={primaryHex}
          />
        </section>

        {/* Connectivity Map */}
        <section id="location" className="scroll-mt-20 space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">
              Neighborhood
            </p>
            <h2 className="font-display text-3xl font-bold text-slate-900 sm:text-4xl">
              Connected to What Matters
            </h2>
          </div>
          <ConnectivityMap
            location={data.location}
            projectName={data.identity.name}
            accentHex={accentHex}
            primaryHex={primaryHex}
          />
        </section>

        {/* Amenities & Specifications */}
        <section className="grid gap-8 lg:grid-cols-2">
          <div className="rounded-3xl border border-border bg-white p-6 shadow-xs space-y-4">
            <h2 className="font-display text-3xl font-bold text-slate-900">
              Curated Amenities
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {data.amenities.map((a, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 rounded-xl bg-surface-muted/70 px-3.5 py-2.5 text-xs font-semibold text-slate-800"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{a}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-border bg-white p-6 shadow-xs space-y-4">
            <h2 className="font-display text-3xl font-bold text-slate-900">
              Specifications
            </h2>
            <dl className="divide-y divide-border text-xs">
              {data.specifications.map((s, i) => (
                <div key={i} className="grid grid-cols-[120px_1fr] gap-3 py-2.5">
                  <dt className="font-bold text-slate-900">{s.category}</dt>
                  <dd className="text-slate-600">{s.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      {/* Footer with RERA QR & Attribution */}
      <footer className="border-t border-border bg-slate-950 text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <p className="font-display text-2xl font-bold text-white">
              {data.identity.name}
            </p>
            <p className="text-xs text-slate-400">
              {partner
                ? `Presented by ${partner.agency_name} (${partner.broker_name}) · ${partner.phone}`
                : `Developed by ${data.identity.builderName} · ${contactPhone}`}
            </p>
            <p className="font-mono text-[11px] text-amber-300">
              RERA Reg: {data.identity.reraNumber || "Pending"} · {data.identity.reraWebsite}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <a
              href={brochureHref}
              className="rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              Download Brochure PDF
            </a>
            <img
              src={reraQrDataUrl}
              alt="RERA QR"
              className="h-16 w-16 rounded-lg bg-white p-1"
            />
          </div>
        </div>
      </footer>

      {/* Sticky Mobile Bottom Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-slate-200 bg-white/95 p-2.5 backdrop-blur-md md:hidden">
        <a
          href={`tel:${contactPhone}`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white"
        >
          <Phone className="h-4 w-4 text-amber-400" /> Call Now
        </a>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white"
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </a>
      </div>

      <LeadCaptureModal
        open={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        projectId={project.id}
        projectName={data.identity.name}
        cpCode={partner?.cp_code}
        source={partner ? "partner_link" : "microsite_form"}
      />
    </div>
  );
}
