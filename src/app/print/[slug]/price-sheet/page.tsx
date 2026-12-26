import { notFound } from "next/navigation";
import { getChannelPartnerByCode, getProjectBySlug } from "@/lib/db";
import { generateQrDataUrl, getReraQrTarget } from "@/lib/pdf/qr";
import { computeCostSheet } from "@/lib/pricing";
import { formatINR } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PrintPriceSheetPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ cp?: string }>;
}) {
  const { slug } = await props.params;
  const { cp } = await props.searchParams;
  const bundle = await getProjectBySlug(slug);
  if (!bundle) notFound();

  const partner = cp ? await getChannelPartnerByCode(bundle.project.id, cp) : null;
  const data = bundle.project.project_data;
  const primary = data.identity.brandPrimaryHex || "#0F172A";
  const accent = data.identity.brandAccentHex || "#D97706";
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
              Approved Price Sheet · Indicative
            </p>
            <h1 className="mt-1 font-display text-4xl font-bold">{data.identity.name}</h1>
            <p className="text-xs text-slate-200">
              {[data.location.locality, data.location.city].filter(Boolean).join(", ")} · Possession: {data.identity.possessionDate || "Scheduled"}
            </p>
          </div>
          <img src={qr} alt="RERA QR" className="relative z-10 h-18 w-18 rounded-xl bg-white p-1" />
        </div>

        <table className="w-full border-collapse overflow-hidden rounded-xl border border-slate-200 text-xs">
          <thead>
            <tr className="bg-slate-100 text-left text-slate-700">
              <th className="px-3 py-3 font-bold">Configuration</th>
              <th className="px-3 py-3 font-bold text-right">Carpet</th>
              <th className="px-3 py-3 font-bold text-right">Built-up</th>
              <th className="px-3 py-3 font-bold text-right">Base Rate</th>
              <th className="px-3 py-3 font-bold text-right">Parking</th>
              <th className="px-3 py-3 font-bold text-right">Est. Total (1st Flr)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {bundle.unitTypes.map((u) => {
              const sheet = computeCostSheet({
                unit: u,
                pricingRules: data.pricingRules,
                floor: 1,
                downPaymentPct: 20,
                interestRatePct: data.pricingRules.defaultInterestRatePct,
                tenureYears: data.pricingRules.defaultTenureYears,
              });
              return (
                <tr key={u.id}>
                  <td className="px-3 py-3">
                    <p className="font-bold text-slate-900">{u.label}</p>
                    <p className="text-[10px] text-slate-500">{u.bhk}</p>
                  </td>
                  <td className="px-3 py-3 text-right font-mono">{u.carpet_sqft ?? "—"} sq.ft</td>
                  <td className="px-3 py-3 text-right font-mono">{u.builtup_sqft ?? "—"} sq.ft</td>
                  <td className="px-3 py-3 text-right font-mono">{formatINR(sheet.baseRateSqFt)}/sq.ft</td>
                  <td className="px-3 py-3 text-right font-mono">{formatINR(u.parking_cost)}</td>
                  <td className="px-3 py-3 text-right font-mono font-bold" style={{ color: accent }}>
                    {formatINR(sheet.totalAllInclusive)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
            <h2 className="font-bold uppercase tracking-wider text-slate-700">
              Statutory &amp; Other Charges
            </h2>
            <div className="flex justify-between"><span>GST</span><span className="font-mono font-bold">{data.pricingRules.gstPct}%</span></div>
            <div className="flex justify-between"><span>Stamp Duty</span><span className="font-mono font-bold">{data.pricingRules.stampDutyPct}%</span></div>
            <div className="flex justify-between"><span>Registration Fee</span><span className="font-mono font-bold">{formatINR(data.pricingRules.registrationFee)}</span></div>
            <div className="flex justify-between"><span>Floor Rise Rate</span><span className="font-mono font-bold">₹25–₹30 / sq.ft / flr</span></div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
            <h2 className="font-bold uppercase tracking-wider text-slate-700">
              Payment Milestones
            </h2>
            {data.pricingRules.paymentMilestones.map((m, i) => (
              <div key={i} className="flex justify-between">
                <span className="text-slate-700">{m.stage}</span>
                <span className="font-mono font-bold">{m.pct}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4 text-[10px] text-slate-500 flex items-center justify-between">
        <div>
          <p className="font-bold text-slate-800">{contactName} · {contactPhone}</p>
          <p className="font-mono">MahaRERA: {data.identity.reraNumber || "Pending"} · {data.identity.reraWebsite}</p>
        </div>
        <p className="text-right max-w-xs">
          Prices are indicative and subject to change without prior notice. Exact agreement value applies at booking.
        </p>
      </div>
    </div>
  );
}
