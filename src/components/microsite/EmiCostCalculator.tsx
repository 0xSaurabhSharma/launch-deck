"use client";

import React, { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { LeadCaptureModal } from "@/components/microsite/LeadCaptureModal";
import { computeCostSheet } from "@/lib/pricing";
import { formatINR, formatLakhs } from "@/lib/utils";
import type { ProjectData, UnitTypeRow } from "@/types/project";

interface EmiCostCalculatorProps {
  projectId: string;
  projectName: string;
  propId?: string;
  unitTypes: UnitTypeRow[];
  pricingRules: ProjectData["pricingRules"];
  cpCode?: string | null;
  accentHex: string;
  primaryHex: string;
}

export function EmiCostCalculator({
  projectId,
  projectName,
  propId,
  unitTypes,
  pricingRules,
  cpCode,
  accentHex,
}: EmiCostCalculatorProps) {
  const [unitId, setUnitId] = useState(unitTypes[0]?.id ?? "");
  const [floor, setFloor] = useState(5);
  const [downPct, setDownPct] = useState(20);
  const [ratePct, setRatePct] = useState(pricingRules.defaultInterestRatePct || 8.5);
  const [tenureYears, setTenureYears] = useState(pricingRules.defaultTenureYears || 20);
  const [gateOpen, setGateOpen] = useState(false);

  const selectedUnit = unitTypes.find((u) => u.id === unitId) ?? unitTypes[0];

  const breakdown = useMemo(() => {
    if (!selectedUnit) return null;
    return computeCostSheet({
      unit: selectedUnit,
      pricingRules,
      floor,
      downPaymentPct: downPct,
      interestRatePct: ratePct,
      tenureYears,
    });
  }, [selectedUnit, pricingRules, floor, downPct, ratePct, tenureYears]);

  if (!selectedUnit || !breakdown) return null;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-start">
      {/* Controls */}
      <div className="space-y-6 border-t border-border pt-6">
        <div>
          <p className="mb-2.5 text-[13px] font-medium text-foreground">
            Configuration
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {unitTypes.map((u) => {
              const active = u.id === selectedUnit.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setUnitId(u.id)}
                  className={`rounded-md border px-4 py-3 text-left transition ${
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-surface text-foreground hover:border-foreground/40"
                  }`}
                >
                  <p className="text-[14px] font-medium">{u.bhk}</p>
                  <p
                    className={`mt-0.5 text-[12px] tabular-nums ${
                      active ? "text-white/70" : "text-ink-secondary"
                    }`}
                  >
                    {u.label}
                    {u.carpet_sqft ? ` · ${u.carpet_sqft} sq.ft` : ""}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-5">
          <SliderField
            label="Floor"
            valueLabel={`Floor ${floor}`}
            min={1}
            max={20}
            step={1}
            value={floor}
            onChange={setFloor}
            note={`₹${selectedUnit.floor_rise_rate}/sq.ft rise above 1st floor`}
          />
          <SliderField
            label="Down payment"
            valueLabel={`${downPct}% (${formatLakhs(breakdown.downPaymentAmount / 100000)})`}
            min={10}
            max={60}
            step={5}
            value={downPct}
            onChange={setDownPct}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <SliderField
              label="Interest rate"
              valueLabel={`${ratePct.toFixed(1)}%`}
              min={7}
              max={12}
              step={0.1}
              value={ratePct}
              onChange={setRatePct}
            />
            <SliderField
              label="Tenure"
              valueLabel={`${tenureYears} yrs`}
              min={5}
              max={30}
              step={1}
              value={tenureYears}
              onChange={setTenureYears}
            />
          </div>
        </div>
      </div>

      {/* Output Ledger */}
      <div className="rounded-lg bg-[#111315] p-6 text-white sm:p-7">
        <div className="grid gap-4 border-b border-white/15 pb-5 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <p className="text-[12px] text-white/60">Total cost</p>
            <p className="mt-1 text-[32px] font-semibold tracking-tight tabular-nums leading-none">
              {formatINR(breakdown.totalAllInclusive)}
            </p>
            <p className="mt-1.5 text-[12px] text-white/60 tabular-nums">
              {formatLakhs(breakdown.totalLakhs)} · {breakdown.areaSqFt} sq.ft{" "}
              {breakdown.areaBasis}
            </p>
          </div>
          <div className="sm:border-l sm:border-white/15 sm:pl-5 sm:text-right">
            <p className="text-[12px] text-white/60">Monthly EMI</p>
            <p className="mt-1 text-[22px] font-semibold tabular-nums leading-none text-white">
              {formatINR(breakdown.monthlyEmi)}
            </p>
          </div>
        </div>

        <dl className="mt-5 space-y-2.5 text-[13px] tabular-nums">
          <Row
            label={`Base (${breakdown.areaSqFt} × ₹${breakdown.baseRateSqFt})`}
            value={formatINR(breakdown.baseCost)}
          />
          <Row
            label={`Floor rise (Floor ${breakdown.floor})`}
            value={formatINR(breakdown.floorRiseCost)}
          />
          <Row label="Parking" value={formatINR(breakdown.parkingCost)} />
          <Row label="Other charges" value={formatINR(breakdown.otherCharges)} />
          <div className="border-t border-white/10 pt-2.5">
            <Row
              label="Agreement value"
              value={formatINR(breakdown.agreementValue)}
              bold
            />
          </div>
          <Row
            label={`GST (${breakdown.gstPct}%)`}
            value={formatINR(breakdown.gstAmount)}
          />
          <Row
            label={`Stamp duty (${breakdown.stampDutyPct}%)`}
            value={formatINR(breakdown.stampDutyAmount)}
          />
          <Row
            label="Registration"
            value={formatINR(breakdown.registrationFee)}
          />
          <div className="border-t border-white/10 pt-2.5">
            <Row
              label={`Loan amount (${100 - breakdown.downPaymentPct}%)`}
              value={formatINR(breakdown.loanAmount)}
            />
          </div>
        </dl>

        <button
          type="button"
          onClick={() => setGateOpen(true)}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md px-5 py-3 text-[14px] font-medium text-white transition hover:opacity-90"
          style={{ backgroundColor: accentHex || "#A8622A" }}
        >
          <Download className="h-4 w-4" /> Download cost sheet
        </button>
      </div>

      <LeadCaptureModal
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        projectId={projectId}
        projectName={projectName}
        propId={propId}
        unitTypes={unitTypes}
        cpCode={cpCode}
        source="emi_pdf_gate"
        interestedUnit={`${selectedUnit.label} (Floor ${floor})`}
        estimatedBudgetLakhs={breakdown.totalLakhs}
        title="Download cost sheet"
        subtitle={`${selectedUnit.bhk}, Floor ${floor} · ${formatLakhs(breakdown.totalLakhs)}`}
        submitLabel="Download PDF"
        onSubmitted={({ name, phone }) => {
          const qs = new URLSearchParams({
            projectId,
            type: "cost-sheet",
            unitId: selectedUnit.id,
            floor: String(floor),
            downPct: String(downPct),
            ratePct: String(ratePct),
            tenureYears: String(tenureYears),
            buyerName: name,
            buyerPhone: phone,
          });
          if (cpCode) qs.set("cp", cpCode);
          window.open(`/api/pdf?${qs.toString()}`, "_blank", "noopener,noreferrer");
        }}
      />
    </div>
  );
}

function SliderField(props: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  note?: string;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[13px]">
        <span className="text-ink-secondary">{props.label}</span>
        <span className="font-medium text-foreground tabular-nums">
          {props.valueLabel}
        </span>
      </div>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-full accent-[#111315]"
      />
      {props.note && (
        <p className="mt-1 text-[12px] text-ink-muted tabular-nums">{props.note}</p>
      )}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div
      className={`flex items-center justify-between gap-4 ${
        bold ? "font-medium text-white" : "text-white/75"
      }`}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
