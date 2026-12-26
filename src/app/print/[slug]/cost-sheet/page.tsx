import { notFound } from "next/navigation";
import { FloorPlanSvg } from "@/components/print/FloorPlanSvg";
import { getChannelPartnerByCode, getProjectBySlug } from "@/lib/db";
import { generateQrDataUrl, getReraQrTarget } from "@/lib/pdf/qr";
import { computeCostSheet } from "@/lib/pricing";
import { formatINR, formatLakhs } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PrintCostSheetPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    unitId?: string;
    floor?: string;
    downPct?: string;
    ratePct?: string;
    tenureYears?: string;
    buyerName?: string;
    buyerPhone?: string;
    cp?: string;
  }>;
}) {
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const bundle = await getProjectBySlug(slug);
  if (!bundle) notFound();

  const unit = bundle.unitTypes.find((u) => u.id === sp.unitId) ?? bundle.unitTypes[0];
  if (!unit) notFound();

  const partner = sp.cp ? await getChannelPartnerByCode(bundle.project.id, sp.cp) : null;
  const data = bundle.project.project_data;
  const primary = data.identity.brandPrimaryHex || "#0F172A";
  const accent = data.identity.brandAccentHex || "#D97706";

  const sheet = computeCostSheet({
    unit,
    pricingRules: data.pricingRules,
    floor: Number(sp.floor || 5),
    downPaymentPct: Number(sp.downPct || 20),
    interestRatePct: Number(sp.ratePct || data.pricingRules.defaultInterestRatePct),
    tenureYears: Number(sp.tenureYears || data.pricingRules.defaultTenureYears),
  });

  const qr = await generateQrDataUrl(
    getReraQrTarget(data.identity.reraWebsite, data.identity.reraNumber),
    primary
  );
  const contactName = partner ? partner.agency_name : data.identity.builderName;
  const contactPhone = partner ? partner.phone : data.identity.builderPhone;

  return (
    <div className="mx-auto w-[210mm] min-h-[297mm] bg-white p-[14mm] text-slate-900 flex flex-col justify-between">
      <style>{`
        @page { size: A4; margin: 0; }
        @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
      `}</style>

      <div className="space-y-6">
        <div
          className="relative overflow-hidden flex items-center justify-between rounded-2xl p-6 text-white"
          style={{ backgroundColor: primary }}
        >
          {data.media.heroImageUrl && (
            <img
              src={data.media.heroImageUrl}
              alt=""
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                opacity: 0.42,
              }}
            />
          )}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(110deg, ${primary}eb 0%, ${primary}99 100%)`,
            }}
          />
          <div className="relative z-10">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300">
              Personalized Buyer Cost Sheet
            </p>
            <h1 className="mt-1 font-display text-4xl font-bold">{data.identity.name}</h1>
            <p className="text-xs text-slate-200">
              Prepared for: <strong>{sp.buyerName || "Valued Homebuyer"}</strong>
              {sp.buyerPhone ? ` (${sp.buyerPhone})` : ""}
            </p>
          </div>
          <img src={qr} alt="RERA QR" className="relative z-10 h-18 w-18 rounded-xl bg-white p-1" />
        </div>

        <div className="grid grid-cols-[1.15fr_0.85fr] gap-5 items-center rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <FloorPlanSvg plan={unit.plan_geometry} className="w-full max-h-[220px] rounded-lg bg-white border border-slate-200" />
          <div className="space-y-2 text-xs">
            <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white" style={{ backgroundColor: primary }}>
              {unit.bhk} · Floor {sheet.floor}
            </span>
            <h2 className="font-display text-2xl font-bold">{unit.label}</h2>
            <p className="text-slate-600">{sheet.areaSqFt} sq.ft ({sheet.areaBasis} Area)</p>
            <div className="mt-3 rounded-xl bg-white border border-amber-300 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Estimated Monthly EMI</p>
              <p className="font-display text-3xl font-bold" style={{ color: accent }}>
                {formatINR(sheet.monthlyEmi)}
              </p>
              <p className="text-[10px] text-slate-500">
                {sheet.interestRatePct}% p.a. · {sheet.tenureYears} yrs · {100 - sheet.downPaymentPct}% LTV
              </p>
            </div>
          </div>
        </div>

        <table className="w-full border-collapse overflow-hidden rounded-xl border border-slate-200 text-xs">
          <tbody className="divide-y divide-slate-200">
            <CostRow label={`Base Cost (${sheet.areaSqFt} sq.ft × ${formatINR(sheet.baseRateSqFt)})`} value={formatINR(sheet.baseCost)} />
            <CostRow label={`Floor Rise Charges (Floor ${sheet.floor})`} value={formatINR(sheet.floorRiseCost)} />
            <CostRow label="Covered Car Parking" value={formatINR(sheet.parkingCost)} />
            <CostRow label="Clubhouse & Other Development Charges" value={formatINR(sheet.otherCharges)} />
            <tr className="bg-slate-100 font-bold text-slate-900">
              <td className="px-4 py-3">Agreement Value</td>
              <td className="px-4 py-3 text-right font-mono">{formatINR(sheet.agreementValue)}</td>
            </tr>
            <CostRow label={`GST (${sheet.gstPct}%)`} value={formatINR(sheet.gstAmount)} />
            <CostRow label={`Stamp Duty (${sheet.stampDutyPct}%)`} value={formatINR(sheet.stampDutyAmount)} />
            <CostRow label="Registration Charges" value={formatINR(sheet.registrationFee)} />
            <tr style={{ backgroundColor: primary }} className="text-white font-bold text-sm">
              <td className="px-4 py-4">All-Inclusive Total Cost ({formatLakhs(sheet.totalLakhs)})</td>
              <td className="px-4 py-4 text-right font-mono text-amber-300">
                {formatINR(sheet.totalAllInclusive)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Down Payment ({sheet.downPaymentPct}%)</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">{formatINR(sheet.downPaymentAmount)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Loan Amount</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">{formatINR(sheet.loanAmount)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5 text-center">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Total Interest</p>
            <p className="mt-1 font-mono text-base font-bold text-slate-900">{formatINR(sheet.totalInterestPayable)}</p>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4 text-[10px] text-slate-500 flex items-center justify-between">
        <div>
          <p className="font-bold text-slate-800">{contactName} · {contactPhone}</p>
          <p className="font-mono">MahaRERA: {data.identity.reraNumber || "Pending"} · {data.identity.reraWebsite}</p>
        </div>
        <p className="text-right max-w-xs">
          Generated from live project rules. Final statutory charges depend on applicable government notifications.
        </p>
      </div>
    </div>
  );
}

function CostRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td className="px-4 py-2.5 text-slate-700">{label}</td>
      <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">{value}</td>
    </tr>
  );
}
