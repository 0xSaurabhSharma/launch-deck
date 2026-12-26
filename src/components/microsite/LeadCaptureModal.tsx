"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, X } from "lucide-react";
import type { LeadSource } from "@/types/project";

interface LeadCaptureModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
  cpCode?: string | null;
  source?: LeadSource;
  interestedUnit?: string;
  estimatedBudgetLakhs?: number;
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  onSubmitted?: (buyer: { name: string; phone: string; webhookStatus: string }) => void;
}

export function LeadCaptureModal({
  open,
  onClose,
  projectId,
  projectName,
  cpCode,
  source = "microsite_form",
  interestedUnit,
  estimatedBudgetLakhs,
  title = "Book site visit",
  subtitle,
  submitLabel = "Request callback",
  onSubmitted,
}: LeadCaptureModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || phone.replace(/\D/g, "").length < 10) {
      setError("Enter your name and a 10-digit mobile number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          cpCode: cpCode || null,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          interestedUnit: interestedUnit || null,
          estimatedBudgetLakhs: estimatedBudgetLakhs || null,
          source,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        webhookStatus?: string;
      };
      if (!res.ok) throw new Error(json.error || "Request failed.");

      const msg =
        json.webhookStatus === "dispatched"
          ? "Confirmed. An advisor will call shortly."
          : "Saved. The sales team has your request.";
      setDone(msg);
      onSubmitted?.({
        name: name.trim(),
        phone: phone.trim(),
        webhookStatus: json.webhookStatus ?? "skipped",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111315]/60 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-lg border border-border bg-surface p-6">
        <button
          type="button"
          onClick={() => {
            setDone(null);
            onClose();
          }}
          className="absolute right-4 top-4 rounded p-1 text-ink-muted transition hover:text-foreground"
          aria-label="Close"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {done ? (
          <div className="space-y-3 py-6 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-[#0f6e56]" />
            <h3 className="text-[20px] font-semibold text-foreground">
              Request sent
            </h3>
            <p className="text-[14px] text-ink-secondary">{done}</p>
            <button
              type="button"
              onClick={() => {
                setDone(null);
                onClose();
              }}
              className="mt-2 rounded-md bg-foreground px-5 py-2 text-[13px] font-medium text-background"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="pr-6">
              <p className="text-[12px] text-ink-muted">{projectName}</p>
              <h3 className="mt-0.5 text-[22px] font-semibold tracking-tight text-foreground">
                {title}
              </h3>
              {subtitle && (
                <p className="mt-1 text-[13px] text-ink-secondary">{subtitle}</p>
              )}
            </div>

            <div>
              <label className="text-[13px] font-medium text-foreground">Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Amit Kulkarni"
                className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-[14px] focus:border-foreground focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[13px] font-medium text-foreground">Mobile</label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98220 12345"
                className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-[14px] tabular-nums focus:border-foreground focus:outline-none"
              />
            </div>

            {source !== "emi_pdf_gate" && (
              <div>
                <label className="text-[13px] font-medium text-foreground">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="amit@example.com"
                  className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-[14px] focus:border-foreground focus:outline-none"
                />
              </div>
            )}

            {error && (
              <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-800">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-foreground px-4 py-2.5 text-[14px] font-medium text-background transition hover:opacity-90 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Sending..." : submitLabel}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
