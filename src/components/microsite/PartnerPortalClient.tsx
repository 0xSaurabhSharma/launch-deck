"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Handshake,
  Loader2,
  MessageCircle,
  Sparkles,
  Upload,
} from "lucide-react";
import type { ChannelPartnerRow, ProjectRow } from "@/types/project";

interface GeneratedKit {
  partner: ChannelPartnerRow;
  micrositeUrl: string;
  brochurePdfUrl: string;
  statusImages: Array<{ id: string; label: string; publicUrl: string }>;
}

interface PartnerPortalClientProps {
  project: ProjectRow;
}

export function PartnerPortalClient({ project }: PartnerPortalClientProps) {
  const data = project.project_data;
  const [brokerName, setBrokerName] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [phone, setPhone] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kit, setKit] = useState<GeneratedKit | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setGenerating(true);
    try {
      const fd = new FormData();
      fd.append("projectId", project.id);
      fd.append("brokerName", brokerName.trim());
      fd.append("agencyName", agencyName.trim());
      fd.append("phone", phone.trim());
      if (logoFile) fd.append("logo", logoFile);

      const res = await fetch("/api/partner/kit", { method: "POST", body: fd });
      const json = (await res.json()) as GeneratedKit & { error?: string };
      if (!res.ok || !json.partner) {
        throw new Error(json.error || "Could not generate partner kit.");
      }
      setKit(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate kit.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="min-h-screen studio-grid-bg">
      <header className="border-b border-border bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href={`/p/${project.slug}`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted/60 text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                Channel Partner White-Label Portal
              </h1>
              <p className="text-xs text-slate-500">
                {data.identity.name} · {[data.location.locality, data.location.city].filter(Boolean).join(", ")}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
            Zero-Login Kit
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-8">
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-border bg-white p-6 shadow-xs space-y-5 sm:p-8"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Handshake className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Generate Your Co-Branded Sales Kit
              </h2>
              <p className="text-sm text-slate-600">
                Replaces the builder&apos;s direct phone with yours across the microsite, PDF e-brochure, and 5 WhatsApp Status creatives.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-700">Your Name *</label>
              <input
                required
                value={brokerName}
                onChange={(e) => setBrokerName(e.target.value)}
                placeholder="e.g. Rajesh Deshmukh"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Agency Name *</label>
              <input
                required
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                placeholder="e.g. Rajesh Estates"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">
                WhatsApp / Mobile Number *
              </label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98220 55501"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">
                Agency Logo (Optional)
              </label>
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-surface-muted/50 px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <Upload className="h-4 w-4 text-slate-500" />
                <span className="truncate">
                  {logoFile ? logoFile.name : "Upload PNG / JPG logo"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {generating ? (
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
            ) : (
              <Sparkles className="h-4 w-4 text-amber-400" />
            )}
            {generating
              ? "Rendering 5 Status Creatives & White-Label Kit..."
              : "Generate My Partner Kit"}
          </button>
        </form>

        {kit && (
          <div className="space-y-6">
            {/* Microsite link + Brochure PDF */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  1. Co-Branded Microsite Link
                </p>
                <p className="truncate rounded-xl border border-emerald-200 bg-white px-3 py-2 font-mono text-xs text-slate-800">
                  {kit.micrositeUrl}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(kit.micrositeUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied!" : "Copy Link"}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Explore *${data.identity.name}* in 3D & download the brochure: ${kit.micrositeUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Share on WhatsApp
                  </a>
                  <a
                    href={kit.micrositeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 flex flex-col justify-between space-y-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    2. White-Labeled E-Brochure PDF
                  </p>
                  <p className="mt-1 text-xs text-slate-700">
                    Builder direct phone is stripped and replaced with{" "}
                    <strong>{kit.partner.agency_name}</strong> ({kit.partner.phone}) on the back cover &amp; footer.
                  </p>
                </div>
                <a
                  href={kit.brochurePdfUrl}
                  className="inline-flex w-fit items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Download className="h-4 w-4" /> Download Co-Branded PDF
                </a>
              </div>
            </div>

            {/* 5 Status PNGs */}
            <div className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  3. 5 Co-Branded WhatsApp Status Creatives (9:16 PNG)
                </p>
                <p className="text-xs text-slate-500">
                  Stamped with your agency name, phone number, and project RERA QR code.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                {kit.statusImages.map((img) => (
                  <div
                    key={img.id}
                    className="overflow-hidden rounded-2xl border border-border bg-surface-muted/40"
                  >
                    <img
                      src={img.publicUrl}
                      alt={img.label}
                      className="aspect-[9/16] w-full object-cover"
                    />
                    <div className="flex items-center justify-between px-2.5 py-2 text-[11px]">
                      <span className="truncate font-semibold text-slate-800">
                        {img.label}
                      </span>
                      <a
                        href={img.publicUrl}
                        download
                        className="font-bold text-amber-700 hover:underline"
                      >
                        PNG
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
