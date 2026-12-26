"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Box,
  Download,
  ExternalLink,
  MessageCircle,
  Phone,
  Video,
} from "lucide-react";
import { BookVisitForm } from "@/components/microsite/BookVisitForm";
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
      <div className="flex h-[520px] items-center justify-center rounded-lg bg-[#111315] text-sm text-white/60">
        Loading 3D viewer...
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
  const primaryHex = data.identity.brandPrimaryHex || "#111315";
  const accentHex = data.identity.brandAccentHex || "#A8622A";

  // Channel partner attribution strictly overrides phone & WhatsApp everywhere.
  const contactPhone = partner ? partner.phone : data.identity.builderPhone;
  const contactWhatsapp = partner
    ? partner.phone
    : data.identity.builderWhatsapp || data.identity.builderPhone;
  const waHref = `https://wa.me/${toWhatsAppNumber(contactWhatsapp)}?text=${encodeURIComponent(
    `Hi, I'm interested in ${data.identity.name} (${data.location.locality || data.location.city}). Please share availability and brochure.`
  )}`;

  const cpQuery = partner ? `&cp=${encodeURIComponent(partner.cp_code)}` : "";
  const brochureHref = `/api/pdf?projectId=${encodeURIComponent(project.id)}&type=brochure${cpQuery}`;
  const priceSheetHref = `/api/pdf?projectId=${encodeURIComponent(project.id)}&type=price-sheet${cpQuery}`;

  const [showcaseTab, setShowcaseTab] = useState<"3d" | "video">("3d");
  const [leadModalOpen, setLeadModalOpen] = useState(false);

  const locationLine = [data.location.locality, data.location.city]
    .filter(Boolean)
    .join(", ");
  const bhkLine = unitTypes.map((u) => u.bhk).join(" & ");
  const galleryPhotos = (data.media.galleryUrls ?? []).filter(
    (url) => Boolean(url) && url !== data.media.heroImageUrl
  );

  const keyFacts = [
    bhkLine || "Residences",
    locationLine,
    data.identity.possessionDate ? `Possession ${data.identity.possessionDate}` : "",
    data.pricingRules.startingPriceLakhs
      ? `From ${formatLakhs(data.pricingRules.startingPriceLakhs)}`
      : "",
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-background text-foreground pb-16 md:pb-0">
      {/* Slim RERA & attribution bar */}
      <div className="bg-[#111315] text-[12px] text-white/75">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <span className="truncate tabular-nums">
              MahaRERA {data.identity.reraNumber || "Registered"}
            </span>
            {data.identity.reraWebsite && (
              <a
                href={data.identity.reraWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden items-center gap-1 text-white/60 transition hover:text-white sm:inline-flex"
              >
                Verify <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          {partner ? (
            <span className="shrink-0 text-white/90">
              Presented by {partner.agency_name}
            </span>
          ) : (
            <Link
              href={`/p/${project.slug}/partner`}
              className="shrink-0 text-white/70 transition hover:text-white"
            >
              Partner kit
            </Link>
          )}
        </div>
      </div>

      {/* Main Navigation */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            {(partner?.logo_url || data.identity.logoUrl) && (
              <img
                src={partner?.logo_url || data.identity.logoUrl}
                alt={partner ? partner.agency_name : data.identity.name}
                className="h-8 w-8 rounded object-contain border border-border bg-surface p-0.5"
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                {data.identity.name}
              </p>
              <p className="truncate text-[12px] text-ink-secondary">
                {partner ? partner.agency_name : data.identity.builderName}
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-6 text-[13px] text-ink-secondary lg:flex">
            <a href="#tour-3d" className="transition hover:text-foreground">
              3D tour
            </a>
            {galleryPhotos.length > 0 && (
              <a href="#gallery" className="transition hover:text-foreground">
                Photos
              </a>
            )}
            <a href="#calculator" className="transition hover:text-foreground">
              Pricing
            </a>
            <a href="#location" className="transition hover:text-foreground">
              Location
            </a>
            <a href="#book-visit" className="transition hover:text-foreground">
              Visit
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <a
              href={`tel:${contactPhone}`}
              className="text-[13px] font-medium tabular-nums text-ink-secondary transition hover:text-foreground"
            >
              {contactPhone}
            </a>
            <button
              type="button"
              onClick={() => setLeadModalOpen(true)}
              className="rounded-md bg-foreground px-4 py-2 text-[13px] font-medium text-background transition hover:opacity-90"
            >
              Book visit
            </button>
          </div>
        </div>
      </header>

      {/* Full-bleed Opening Hero */}
      <section className="relative flex min-h-[72svh] items-end overflow-hidden bg-[#111315] text-white">
        {data.media.heroImageUrl ? (
          <img
            src={data.media.heroImageUrl}
            alt={data.identity.name}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(155deg, ${primaryHex} 0%, #111315 100%)`,
            }}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(17,19,21,0.18) 0%, rgba(17,19,21,0.45) 52%, rgba(17,19,21,0.88) 100%)",
          }}
        />

        <div className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-12 pt-28 sm:px-8 sm:pb-16">
          <p className="text-[14px] text-white/85 tabular-nums">
            {keyFacts.join(" · ")}
          </p>
          <h1 className="mt-2 max-w-3xl text-[clamp(2.4rem,5.5vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-white">
            {data.identity.name}
          </h1>
          {data.identity.tagline && (
            <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-white/80">
              {data.identity.tagline}
            </p>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a
              href="#tour-3d"
              className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-2.5 text-[14px] font-medium text-[#111315] transition hover:bg-white/90"
            >
              <Box className="h-4 w-4" /> Explore 3D
            </a>
            <a
              href={brochureHref}
              className="inline-flex items-center gap-2 rounded-md border border-white/35 bg-white/10 px-5 py-2.5 text-[14px] font-medium text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <Download className="h-4 w-4" /> Download brochure
            </a>
            <button
              type="button"
              onClick={() => setLeadModalOpen(true)}
              className="px-3 py-2.5 text-[14px] font-medium text-white/85 underline decoration-white/35 underline-offset-4 transition hover:text-white"
            >
              Book site visit
            </button>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-5 sm:px-8">
        {/* Summary & Key Highlights */}
        <section className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[1fr_1.2fr]">
          <div className="space-y-4">
            <h2 className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              About the project
            </h2>
            {data.identity.description && (
              <p className="max-w-lg text-[15px] leading-relaxed text-ink-secondary">
                {data.identity.description}
              </p>
            )}
            <div className="flex flex-wrap gap-6 pt-2 text-[13px]">
              <a
                href={priceSheetHref}
                className="font-medium text-accent underline underline-offset-4 transition hover:opacity-80"
              >
                Download price sheet
              </a>
              <a
                href={brochureHref}
                className="font-medium text-foreground underline underline-offset-4 transition hover:opacity-70"
              >
                Download brochure
              </a>
            </div>
          </div>

          <ul className="grid gap-x-8 gap-y-0 sm:grid-cols-2">
            {data.highlights.slice(0, 6).map((h, i) => (
              <li
                key={i}
                className="border-t border-border py-3.5 text-[14px] leading-snug text-foreground"
              >
                {h}
              </li>
            ))}
          </ul>
        </section>

        {/* Interactive 3D Tour & Walkthrough Video */}
        <section
          id="tour-3d"
          className="scroll-mt-20 border-t border-border py-16 sm:py-20"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              3D tour
            </h2>

            {walkthroughVideos.length > 0 && (
              <div className="flex items-center gap-5 border-b border-border text-[13px]">
                <button
                  type="button"
                  onClick={() => setShowcaseTab("3d")}
                  className={`inline-flex items-center gap-1.5 border-b-2 pb-2 font-medium transition ${
                    showcaseTab === "3d"
                      ? "border-foreground text-foreground"
                      : "border-transparent text-ink-secondary hover:text-foreground"
                  }`}
                >
                  <Box className="h-3.5 w-3.5" /> Interactive model
                </button>
                <button
                  type="button"
                  onClick={() => setShowcaseTab("video")}
                  className={`inline-flex items-center gap-1.5 border-b-2 pb-2 font-medium transition ${
                    showcaseTab === "video"
                      ? "border-foreground text-foreground"
                      : "border-transparent text-ink-secondary hover:text-foreground"
                  }`}
                >
                  <Video className="h-3.5 w-3.5" /> Video ({walkthroughVideos.length})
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
            <div className="grid gap-6 md:grid-cols-2">
              {walkthroughVideos.map((v) => (
                <div key={v.id} className="space-y-2">
                  <video
                    controls
                    src={v.public_url!}
                    className="aspect-video w-full rounded-lg bg-[#111315] object-contain"
                  />
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-medium text-foreground">{v.label}</span>
                    <a
                      href={v.public_url!}
                      download
                      className="text-accent underline underline-offset-4"
                    >
                      Download
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Property Photo Gallery */}
        {galleryPhotos.length > 0 && (
          <section
            id="gallery"
            className="scroll-mt-20 border-t border-border py-16 sm:py-20"
          >
            <h2 className="mb-6 text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              Photos
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {galleryPhotos.map((url, idx) => (
                <img
                  key={url}
                  src={url}
                  alt={`${data.identity.name} view ${idx + 1}`}
                  className={`w-full rounded-lg object-cover bg-surface-muted ${
                    idx === 0 ? "sm:col-span-2 aspect-[16/10]" : "aspect-[4/3]"
                  }`}
                />
              ))}
            </div>
          </section>
        )}

        {/* Cost & EMI Calculator */}
        <section
          id="calculator"
          className="scroll-mt-20 border-t border-border py-16 sm:py-20"
        >
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              Cost &amp; EMI
            </h2>
            <p className="text-[13px] text-ink-secondary">
              Includes GST, stamp duty, registration, and floor rise.
            </p>
          </div>
          <EmiCostCalculator
            projectId={project.id}
            projectName={data.identity.name}
            propId={data.identity.propId}
            unitTypes={unitTypes}
            pricingRules={data.pricingRules}
            cpCode={partner?.cp_code}
            accentHex={accentHex}
            primaryHex={primaryHex}
          />
        </section>

        {/* Location & Connectivity */}
        <section
          id="location"
          className="scroll-mt-20 border-t border-border py-16 sm:py-20"
        >
          <h2 className="mb-6 text-[28px] font-semibold tracking-[-0.02em] text-foreground">
            Location
          </h2>
          <ConnectivityMap
            location={data.location}
            projectName={data.identity.name}
            accentHex={accentHex}
            primaryHex={primaryHex}
          />
        </section>

        {/* Amenities & Specifications */}
        <section className="grid gap-12 border-t border-border py-16 sm:py-20 lg:grid-cols-2">
          <div>
            <h2 className="mb-5 text-[24px] font-semibold tracking-[-0.02em] text-foreground">
              Amenities
            </h2>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {data.amenities.map((a, i) => (
                <li
                  key={i}
                  className="border-t border-border py-3 text-[14px] text-foreground"
                >
                  {a}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="mb-5 text-[24px] font-semibold tracking-[-0.02em] text-foreground">
              Specifications
            </h2>
            <dl>
              {data.specifications.map((s, i) => (
                <div
                  key={i}
                  className="grid grid-cols-[120px_1fr] gap-4 border-t border-border py-3 text-[13px]"
                >
                  <dt className="font-medium text-foreground">{s.category}</dt>
                  <dd className="text-ink-secondary">{s.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Inline Book a Visit Section */}
        <section
          id="book-visit"
          className="scroll-mt-20 grid gap-10 border-t border-border py-16 sm:py-20 lg:grid-cols-[1fr_1fr] lg:items-start"
        >
          <div className="space-y-4">
            <h2 className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              Book a visit
            </h2>
            <p className="max-w-md text-[15px] leading-relaxed text-ink-secondary">
              Leave your details and our AI advisor calls you right away to answer questions and schedule your site visit.
            </p>
            <div className="flex flex-wrap gap-6 pt-2 text-[13px]">
              <a
                href={`tel:${contactPhone}`}
                className="font-medium tabular-nums text-foreground underline underline-offset-4"
              >
                {contactPhone}
              </a>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#0f6e56] underline underline-offset-4"
              >
                WhatsApp
              </a>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface p-6">
            <BookVisitForm
              projectId={project.id}
              projectName={data.identity.name}
              propId={data.identity.propId}
              unitTypes={unitTypes}
              cpCode={partner?.cp_code}
              source={partner ? "partner_link" : "microsite_form"}
              submitLabel="Book a visit"
              doneLabel="Done"
            />
          </div>
        </section>
      </main>

      {/* Minimal Footer with Mandatory RERA QR */}
      <footer className="bg-[#111315] text-white/75">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <p className="text-[20px] font-semibold tracking-tight text-white">
              {data.identity.name}
            </p>
            <p className="text-[13px] text-white/70 tabular-nums">
              {partner
                ? `${partner.agency_name} · ${partner.broker_name} · ${partner.phone}`
                : `${data.identity.builderName} · ${contactPhone}`}
            </p>
            <p className="text-[12px] text-white/55 tabular-nums">
              MahaRERA {data.identity.reraNumber || "Pending"}
              {data.identity.reraWebsite ? ` · ${data.identity.reraWebsite}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-5">
            <a
              href={brochureHref}
              className="rounded-md border border-white/25 px-4 py-2 text-[13px] font-medium text-white transition hover:bg-white/10"
            >
              Download brochure
            </a>
            <img
              src={reraQrDataUrl}
              alt="RERA verification QR code"
              className="h-16 w-16 rounded bg-white p-1"
            />
          </div>
        </div>
      </footer>

      {/* Sticky Mobile Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-border bg-surface p-2.5 md:hidden">
        <a
          href={`tel:${contactPhone}`}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-foreground py-2.5 text-[13px] font-medium text-background"
        >
          <Phone className="h-4 w-4" /> Call
        </a>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#0f6e56] py-2.5 text-[13px] font-medium text-white"
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </a>
      </div>

      <LeadCaptureModal
        open={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        projectId={project.id}
        projectName={data.identity.name}
        propId={data.identity.propId}
        unitTypes={unitTypes}
        cpCode={partner?.cp_code}
        source={partner ? "partner_link" : "microsite_form"}
      />
    </div>
  );
}
