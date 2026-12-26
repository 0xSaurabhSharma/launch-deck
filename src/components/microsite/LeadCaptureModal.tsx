"use client";

import React from "react";
import { X } from "lucide-react";
import { BookVisitForm } from "@/components/microsite/BookVisitForm";
import type { LeadSource, UnitTypeRow } from "@/types/project";

interface LeadCaptureModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
  propId?: string;
  unitTypes?: UnitTypeRow[];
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
  propId,
  unitTypes = [],
  cpCode,
  source = "microsite_form",
  interestedUnit,
  estimatedBudgetLakhs,
  title = "Book a visit",
  subtitle = "Our AI advisor will call you right away.",
  submitLabel = "Request call",
  onSubmitted,
}: LeadCaptureModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111315]/60 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-lg border border-border bg-surface p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded p-1 text-ink-muted transition hover:text-foreground"
          aria-label="Close"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        <div className="mb-5 pr-6">
          <p className="text-[12px] text-ink-muted">{projectName}</p>
          <h3 className="mt-0.5 text-[22px] font-semibold tracking-tight text-foreground">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-1 text-[13px] text-ink-secondary">{subtitle}</p>
          )}
        </div>

        <BookVisitForm
          projectId={projectId}
          projectName={projectName}
          propId={propId}
          unitTypes={unitTypes}
          cpCode={cpCode}
          source={source}
          defaultInterest={interestedUnit}
          estimatedBudgetLakhs={estimatedBudgetLakhs}
          submitLabel={submitLabel}
          showEmail={source !== "emi_pdf_gate"}
          onSubmitted={onSubmitted}
          onReset={onClose}
          doneLabel="Close"
        />
      </div>
    </div>
  );
}
