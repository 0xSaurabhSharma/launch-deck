"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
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
        throw new Error(json.error || "Could not create partner kit.");
      }
      setKit(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create partner kit.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={`/p/${project.slug}`}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-ink-secondary transition hover:text-foreground"
              aria-label="Back to project"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-[16px] font-semibold text-foreground">
                Partner kit
              </h1>
              <p className="truncate text-[12px] text-ink-secondary">
                {data.identity.name}
              </p>
            </div>
          </div>
          <Link
            href={`/p/${project.slug}`}
            className="shrink-0 text-[13px] text-ink-secondary transition hover:text-foreground"
          >
            View project
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-12 px-5 py-12 sm:px-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <h2 className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              White-label sales kit
            </h2>
            <p className="mt-1.5 text-[14px] text-ink-secondary">
              Replaces the builder phone with yours on the microsite, brochure PDF, and 5 WhatsApp status images.
            </p>
          </div>

          <div className="grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
            <div>
              <label className="text-[13px] font-medium text-foreground">Your name</label>
              <input
                required
                value={brokerName}
                onChange={(e) => setBrokerName(e.target.value)}
                placeholder="Rajesh Deshmukh"
                className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-[14px] focus:border-foreground focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[13px] font-medium text-foreground">Agency name</label>
              <input
                required
                value={agencyName}
                onChange={(e) => setAgencyName(e.target.value)}
                placeholder="Rajesh Estates"
                className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-[14px] focus:border-foreground focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[13px] font-medium text-foreground">
                WhatsApp / mobile
              </label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98220 55501"
                className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-[14px] tabular-nums focus:border-foreground focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[13px] font-medium text-foreground">
                Agency logo (optional)
              </label>
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border bg-surface px-3 py-2 text-[13px] text-ink-secondary transition hover:border-foreground/40">
                <Upload className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {logoFile ? logoFile.name : "Upload PNG or JPG"}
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
            <p className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2 text-[13px] text-rose-800">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-md bg-foreground px-5 py-2.5 text-[14px] font-medium text-background transition hover:opacity-90 disabled:opacity-60"
          >
            {generating && <Loader2 className="h-4 w-4 animate-spin" />}
            {generating ? "Creating kit..." : "Create partner kit"}
          </button>
        </form>

        {kit && (
          <div className="space-y-10 border-t border-border pt-10">
            <div className="grid gap-8 md:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-[16px] font-semibold text-foreground">
                  Microsite link
                </h3>
                <p className="truncate rounded-md border border-border bg-surface px-3 py-2 font-mono text-[12px] text-foreground">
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
                    className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3.5 py-2 text-[13px] font-medium text-background"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy link"}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Explore *${data.identity.name}* in 3D: ${kit.micrositeUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0f6e56] px-3.5 py-2 text-[13px] font-medium text-white"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Share
                  </a>
                  <a
                    href={kit.micrositeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-3 py-2 text-[13px] font-medium text-foreground"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-[16px] font-semibold text-foreground">
                  Co-branded brochure
                </h3>
                <p className="text-[13px] text-ink-secondary">
                  Shows {kit.partner.agency_name} ({kit.partner.phone}) across the footer and back cover.
                </p>
                <a
                  href={kit.brochurePdfUrl}
                  className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2 text-[13px] font-medium text-foreground transition hover:border-foreground"
                >
                  <Download className="h-4 w-4" /> Download PDF
                </a>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-[16px] font-semibold text-foreground">
                WhatsApp status images (9:16)
              </h3>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                {kit.statusImages.map((img) => (
                  <div key={img.id} className="space-y-2">
                    <img
                      src={img.publicUrl}
                      alt={img.label}
                      className="aspect-[9/16] w-full rounded-md border border-border object-cover bg-surface-muted"
                    />
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="truncate text-ink-secondary">{img.label}</span>
                      <a
                        href={img.publicUrl}
                        download
                        className="shrink-0 font-medium text-foreground underline underline-offset-4"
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
