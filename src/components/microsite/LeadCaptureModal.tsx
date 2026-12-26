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
  title = "Book a Private Site Visit",
  subtitle,
  submitLabel = "Request Instant Callback",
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
      setError("Please enter your name and a valid 10-digit mobile number.");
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
      if (!res.ok) throw new Error(json.error || "Could not submit your request.");

      const msg =
        json.webhookStatus === "dispatched"
          ? "Confirmed! Our advisor will call you shortly."
          : "Thank you! Your inquiry has been registered with the sales team.";
      setDone(msg);
      onSubmitted?.({
        name: name.trim(),
        phone: phone.trim(),
        webhookStatus: json.webhookStatus ?? "skipped",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-3xl border border-border bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={() => {
            setDone(null);
            onClose();
          }}
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close modal"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {done ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h3 className="font-display text-2xl font-bold text-slate-900">
              You&apos;re All Set
            </h3>
            <p className="text-sm text-slate-600">{done}</p>
            <button
              type="button"
              onClick={() => {
                setDone(null);
                onClose();
              }}
              className="mt-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">
                {projectName}
              </p>
              <h3 className="mt-0.5 font-display text-2xl font-bold text-slate-900">
                {title}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {subtitle || "Get floor availability, exact payment schedule & callback details."}
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">Full Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Amit Kulkarni"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                Mobile / WhatsApp Number *
              </label>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98220 12345"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
              />
            </div>

            {source !== "emi_pdf_gate" && (
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="amit@example.com"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
                />
              </div>
            )}

            {error && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Submitting..." : submitLabel}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
