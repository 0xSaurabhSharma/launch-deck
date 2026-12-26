"use client";

import React, { useMemo, useState } from "react";
import { Loader2, PhoneCall } from "lucide-react";
import type { LeadSource, UnitTypeRow } from "@/types/project";

export interface BookVisitSuccess {
  ok: true;
  status?: string;
  attempt_id?: string | number;
  row_number?: number;
  property_name?: string;
  message: string;
}

interface BookVisitFormProps {
  projectId: string;
  projectName: string;
  propId?: string;
  unitTypes?: UnitTypeRow[];
  cpCode?: string | null;
  source?: LeadSource;
  defaultInterest?: string;
  estimatedBudgetLakhs?: number;
  submitLabel?: string;
  showEmail?: boolean;
  onSubmitted?: (buyer: {
    name: string;
    phone: string;
    webhookStatus: string;
  }) => void;
  onReset?: () => void;
  doneLabel?: string;
}

export function BookVisitForm({
  projectId,
  projectName,
  propId,
  unitTypes = [],
  cpCode,
  source = "microsite_form",
  defaultInterest,
  estimatedBudgetLakhs,
  submitLabel = "Book a visit & get a call",
  showEmail = true,
  onSubmitted,
  onReset,
  doneLabel = "Done",
}: BookVisitFormProps) {
  const interestOptions = useMemo(() => {
    const opts = unitTypes.map((u) =>
      u.label.toLowerCase().includes(u.bhk.toLowerCase())
        ? u.label
        : `${u.bhk} · ${u.label}`
    );
    if (defaultInterest && !opts.includes(defaultInterest)) {
      opts.unshift(defaultInterest);
    }
    opts.push("Site Visit / General Inquiry");
    return opts;
  }, [unitTypes, defaultInterest]);

  const [formData, setFormData] = useState({
    Name: "",
    Phone: "",
    Email: "",
    Initial_Interest: defaultInterest || interestOptions[0] || "Site Visit / General Inquiry",
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "validation" | "duplicate" | "failed";
    message: string;
  } | null>(null);
  const [success, setSuccess] = useState<BookVisitSuccess | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!formData.Name.trim() || formData.Phone.replace(/\D/g, "").length < 10) {
      setFeedback({
        kind: "validation",
        message: "Enter your name and a valid 10-digit mobile number.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          propertyId: propId || undefined,
          cpCode: cpCode || null,
          Name: formData.Name.trim(),
          Phone: formData.Phone.trim(),
          Email: formData.Email.trim(),
          Initial_Interest: formData.Initial_Interest,
          mvpSource: "Single Property MVP",
          estimatedBudgetLakhs: estimatedBudgetLakhs || null,
          source,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        status?: string;
        error?: string;
        attempt_id?: string | number;
        row_number?: number;
        property_name?: string;
        message?: string;
        webhookStatus?: string;
      };

      if (res.ok && data.ok) {
        setSuccess({
          ok: true,
          status: data.status,
          attempt_id: data.attempt_id,
          row_number: data.row_number,
          property_name: data.property_name || projectName,
          message: data.message || "Radhika is calling you now!",
        });
        onSubmitted?.({
          name: formData.Name.trim(),
          phone: formData.Phone.trim(),
          webhookStatus: data.webhookStatus ?? "dispatched",
        });
        return;
      }

      if (res.status === 429 || data.error === "duplicate_call") {
        setFeedback({
          kind: "duplicate",
          message:
            data.message ||
            "A call to this number is already in progress. Please wait a moment.",
        });
      } else if (res.status === 400 || data.error === "validation_error") {
        setFeedback({
          kind: "validation",
          message: data.message || "Please check your details and try again.",
        });
      } else {
        setFeedback({
          kind: "failed",
          message:
            data.message ||
            "Could not place the call right now. Your details have been saved.",
        });
        // Still allow gated PDF download if this form is the EMI cost sheet gate
        if (source === "emi_pdf_gate") {
          onSubmitted?.({
            name: formData.Name.trim(),
            phone: formData.Phone.trim(),
            webhookStatus: data.webhookStatus ?? "failed",
          });
        }
      }
    } catch {
      setFeedback({
        kind: "failed",
        message: "Network error. Please try again in a moment.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="space-y-3 py-4 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#0f6e56]/12 text-[#0f6e56]">
          <PhoneCall className="h-5 w-5" />
        </div>
        <h4 className="text-[19px] font-semibold tracking-tight text-foreground">
          {success.message}
        </h4>
        <p className="text-[13px] text-ink-secondary tabular-nums">
          {success.property_name || projectName}
          {success.attempt_id ? ` · Ref ${success.attempt_id}` : ""}
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => {
              setSuccess(null);
              setFormData((prev) => ({ ...prev, Name: "", Phone: "", Email: "" }));
              onReset?.();
            }}
            className="rounded-md bg-foreground px-5 py-2 text-[13px] font-medium text-background transition hover:opacity-90"
          >
            {doneLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor={`bv-name-${source}`} className="text-[13px] font-medium text-foreground">
          Name
        </label>
        <input
          id={`bv-name-${source}`}
          name="Name"
          required
          value={formData.Name}
          onChange={(e) => setFormData((p) => ({ ...p, Name: e.target.value }))}
          placeholder="Amit Kulkarni"
          className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-[14px] text-foreground focus:border-foreground focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor={`bv-phone-${source}`} className="text-[13px] font-medium text-foreground">
          Phone
        </label>
        <input
          id={`bv-phone-${source}`}
          name="Phone"
          required
          type="tel"
          value={formData.Phone}
          onChange={(e) => setFormData((p) => ({ ...p, Phone: e.target.value }))}
          placeholder="98220 12345"
          className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-[14px] tabular-nums text-foreground focus:border-foreground focus:outline-none"
        />
      </div>

      {showEmail && (
        <div>
          <label htmlFor={`bv-email-${source}`} className="text-[13px] font-medium text-foreground">
            Email
          </label>
          <input
            id={`bv-email-${source}`}
            name="Email"
            type="email"
            required={source !== "emi_pdf_gate"}
            value={formData.Email}
            onChange={(e) => setFormData((p) => ({ ...p, Email: e.target.value }))}
            placeholder="amit@example.com"
            className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-[14px] text-foreground focus:border-foreground focus:outline-none"
          />
        </div>
      )}

      <div>
        <label
          htmlFor={`bv-interest-${source}`}
          className="text-[13px] font-medium text-foreground"
        >
          Initial interest
        </label>
        <select
          id={`bv-interest-${source}`}
          name="Initial_Interest"
          value={formData.Initial_Interest}
          onChange={(e) =>
            setFormData((p) => ({ ...p, Initial_Interest: e.target.value }))
          }
          className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-[14px] text-foreground focus:border-foreground focus:outline-none"
        >
          {interestOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <p
          className={`rounded-md border px-3 py-2 text-[13px] ${
            feedback.kind === "duplicate"
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.message}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-foreground px-4 py-2.5 text-[14px] font-medium text-background transition hover:opacity-90 disabled:opacity-60"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
        {submitting ? "Connecting call..." : submitLabel}
      </button>
    </form>
  );
}
