"use client";

import React, { useMemo, useState } from "react";
import { Calculator, Download } from "lucide-react";
import { LeadCaptureModal } from "@/components/microsite/LeadCaptureModal";
import { computeCostSheet } from "@/lib/pricing";
import { formatINR, formatLakhs } from "@/lib/utils";
import type { ProjectData, UnitTypeRow } from "@/types/project";

interface EmiCostCalculatorProps {
  projectId: string;
  projectName: string;
  unitTypes: UnitTypeRow[];
  pricingRules: ProjectData["pricingRules"];
  cpCode?: string | null;
  accentHex: string;
  primaryHex: string;
}

export function EmiCostCalculator({
  projectId,
  projectName,
  unitTypes,
  pricingRules,
  cpCode,
  accentHex,
  primaryHex,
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
    <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
      {/* Controls */}
      <div className="rounded-3xl border border-border bg-white p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-2xl font-bold text-slate-900">
              All-Inclusive Cost &amp; EMI
            </h3>
            <p className="text-xs text-slate-500">
              Instant estimate with GST, Stamp Duty, Registration &amp; floor rise
            </p>
          </div>
        </div>

        {/* Unit selector */}
        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Select Configuration
          </label>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {unitTypes.map((u) => {
              const active = u.id === selectedUnit.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setUnitId(u.id)}
                  className="rounded-xl border px-3.5 py-2.5 text-left transition"
                  style={
                    active
                      ? { backgroundColor: primaryHex, borderColor: primaryHex, color: "#fff" }
                      : undefined
                  }
                >
                  <p className={`text-sm font-bold ${active ? "text-white" : "text-slate-900"}`}>
                    {u.bhk}
                  </p>
                  <p className={`text-[11px] ${active ? "text-slate-300" : "text-slate-500"}`}>
                    {u.label} · {u.carpet_sqft ? `${u.carpet_sqft} sq.ft carpet` : ""}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sliders */}
        <div className="space-y-4">
          <SliderField
            label="Preferred Floor"
            valueLabel={`Floor ${floor}`}
            min={1}
            max={20}
            step={1}
            value={floor}
            onChange={setFloor}
            note={`+₹${selectedUnit.floor_rise_rate}/sq.ft per floor above 1st`}
          />
          <SliderField
            label="Down Payment"
            valueLabel={`${downPct}% (${formatLakhs(breakdown.downPaymentAmount / 100000)})`}
            min={10}
            max={60}
            step={5}
            value={downPct}
            onChange={setDownPct}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SliderField
              label="Loan Interest Rate"
              valueLabel={`${ratePct.toFixed(1)}% p.a.`}
              min={7}
              max={12}
              step={0.1}
              value={ratePct}
              onChange={setRatePct}
            />
            <SliderField
              label="Loan Tenure"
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

      {/* Live Output Breakdown */}
      <div
        className="flex flex-col justify-between rounded-3xl p-6 text-white shadow-xl"
        style={{ background: `linear-gradient(155deg, ${primaryHex} 0%, #090e1a 100%)` }}
      >
        <div>
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/15 pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
                All-Inclusive Total Cost
              </p>
              <p className="mt-1 font-display text-4xl font-bold">
                {formatINR(breakdown.totalAllInclusive)}
              </p>
              <p className="text-xs text-slate-300">
                {formatLakhs(breakdown.totalLakhs)} · {breakdown.areaSqFt} sq.ft {breakdown.areaBasis}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-400/40 bg-white/10 px-4 py-2.5 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Monthly EMI
              </p>
              <p className="font-display text-2xl font-bold text-white">
                {formatINR(breakdown.monthlyEmi)}
              </p>
            </div>
          </div>

          <dl className="mt-4 space-y-2 text-xs">
            <Row label={`Base Cost (${breakdown.areaSqFt} × ₹${breakdown.baseRateSqFt})`} value={formatINR(breakdown.baseCost)} />
            <Row label={`Floor Rise (Floor ${breakdown.floor})`} value={formatINR(breakdown.floorRiseCost)} />
            <Row label="Covered Parking" value={formatINR(breakdown.parkingCost)} />
            <Row label="Clubhouse & Other Charges" value={formatINR(breakdown.otherCharges)} />
            <div className="border-t border-white/10 pt-2">
              <Row label="Agreement Value" value={formatINR(breakdown.agreementValue)} bold />
            </div>
            <Row label={`GST (${breakdown.gstPct}%)`} value={formatINR(breakdown.gstAmount)} />
            <Row label={`Stamp Duty (${breakdown.stampDutyPct}%)`} value={formatINR(breakdown.stampDutyAmount)} />
            <Row label="Registration Fee" value={formatINR(breakdown.registrationFee)} />
            <div className="border-t border-white/10 pt-2">
              <Row label={`Loan Principal (${100 - breakdown.downPaymentPct}%)`} value={formatINR(breakdown.loanAmount)} />
            </div>
          </dl>
        </div>

        <button
          type="button"
          onClick={() => setGateOpen(true)}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold text-slate-950 shadow-md transition hover:opacity-95"
          style={{ backgroundColor: accentHex }}
        >
          <Download className="h-4 w-4" />
          Download My Personalized Cost Sheet (PDF)
        </button>
      </div>

      <LeadCaptureModal
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        projectId={projectId}
        projectName={projectName}
        cpCode={cpCode}
        source="emi_pdf_gate"
        interestedUnit={`${selectedUnit.label} (Floor ${floor})`}
        estimatedBudgetLakhs={breakdown.totalLakhs}
        title="Unlock Personalized Cost Sheet PDF"
        subtitle={`Receive your custom ${selectedUnit.bhk} Floor ${floor} breakdown (${formatLakhs(breakdown.totalLakhs)}) as an instant A4 PDF.`}
        submitLabel="Download Cost Sheet PDF"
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
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700">{props.label}</span>
        <span className="font-bold text-slate-900">{props.valueLabel}</span>
      </div>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-full accent-amber-600"
      />
      {props.note && <p className="mt-0.5 text-[11px] text-slate-400">{props.note}</p>}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${bold ? "font-bold text-amber-200" : "text-slate-200"}`}>
      <span>{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}
