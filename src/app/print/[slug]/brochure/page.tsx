import { notFound } from "next/navigation";
import { FloorPlanSvg } from "@/components/print/FloorPlanSvg";
import { getChannelPartnerByCode, getProjectBySlug } from "@/lib/db";
import { generateQrDataUrl, getReraQrTarget } from "@/lib/pdf/qr";
import { formatINR, formatLakhs } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PrintBrochurePage(props: {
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
  const localityCity = [data.location.locality, data.location.city].filter(Boolean).join(", ");

  const qr = await generateQrDataUrl(
    getReraQrTarget(data.identity.reraWebsite, data.identity.reraNumber),
    primary
  );

  // Partner white-label strictly strips builder phone when ?cp= is active!
  const contactName = partner ? partner.agency_name : data.identity.builderName;
  const contactSub = partner
    ? `Authorized Channel Partner · ${partner.broker_name}`
    : "Developer Direct Sales Desk";
  const contactPhone = partner ? partner.phone : data.identity.builderPhone;

  return (
    <div className="bg-white text-slate-900">
      <style>{`
        @page { size: A4; margin: 0; }
        .pdf-page {
          width: 210mm;
          min-height: 297mm;
          max-height: 297mm;
          padding: 18mm 16mm;
          position: relative;
          overflow: hidden;
          page-break-after: always;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
        }
        .pdf-page:last-child { page-break-after: auto; }
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      {/* PAGE 1: COVER */}
      <section
        className="pdf-page justify-between text-white"
        style={{
          background: data.media.heroImageUrl
            ? `linear-gradient(165deg, ${primary}eb 0%, ${primary}cc 55%, #070b14f2 100%), url('${data.media.heroImageUrl}') center/cover`
            : `radial-gradient(circle at 82% 20%, ${accent}45 0%, transparent 45%), linear-gradient(160deg, ${primary} 0%, #090e1a 100%)`,
        }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-amber-300">
              {partner ? `Presented by ${partner.agency_name}` : data.identity.builderName}
            </p>
            <p className="mt-1 text-xs text-slate-300">{localityCity}</p>
          </div>
          {partner?.logo_url ? (
            <img
              src={partner.logo_url}
              alt={partner.agency_name}
              className="h-14 w-auto max-w-[140px] rounded-xl bg-white p-1.5 object-contain"
            />
          ) : data.identity.logoUrl ? (
            <img
              src={data.identity.logoUrl}
              alt={data.identity.name}
              className="h-14 w-auto max-w-[140px] rounded-xl bg-white p-1.5 object-contain"
            />
          ) : null}
        </div>

        <div className="my-auto space-y-5">
          <div
            className="inline-block rounded-full px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-slate-950"
            style={{ backgroundColor: accent }}
          >
            {bundle.unitTypes.map((u) => u.bhk).join(" · ") || "Exclusive Residences"}
          </div>
          <h1 className="font-display text-6xl font-bold leading-[1.04]">
            {data.identity.name}
          </h1>
          <p className="font-display text-2xl italic text-amber-200 max-w-lg">
            {data.identity.tagline}
          </p>
          <div className="flex items-end gap-8 pt-6 border-t border-white/20">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-300">
                Starting Price
              </p>
              <p className="font-display text-4xl font-bold text-amber-300">
                {formatLakhs(data.pricingRules.startingPriceLakhs)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-300">
                Possession
              </p>
              <p className="font-display text-2xl font-bold text-white">
                {data.identity.possessionDate || "Scheduled"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-white p-4 text-slate-900">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-700">
              RERA Registered Project
            </p>
            <p className="font-mono text-sm font-bold">{data.identity.reraNumber || "Pending"}</p>
            <p className="text-[10px] text-slate-500">{data.identity.reraWebsite}</p>
          </div>
          <img src={qr} alt="RERA QR" className="h-20 w-20 rounded-lg" />
        </div>
      </section>

      {/* PAGE 2: PROJECT STORY & HIGHLIGHTS */}
      <section className="pdf-page justify-between bg-[#faf8f4]">
        <div className="space-y-6">
          <div className="border-b-2 pb-4" style={{ borderColor: accent }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: accent }}>
              01 · Project Vision
            </p>
            <h2 className="mt-1 font-display text-4xl font-bold" style={{ color: primary }}>
              Crafted for Elevated Urban Living
            </h2>
          </div>

          <p className="text-sm leading-7 text-slate-700">{data.identity.description}</p>

          <div className="grid grid-cols-2 gap-4 pt-2">
            {data.highlights.map((h, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                  Highlight 0{i + 1}
                </p>
                <p className="mt-1 text-xs leading-relaxed font-medium text-slate-800">{h}</p>
              </div>
            ))}
          </div>

          <div className="pt-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-600 mb-3">
              Signature Amenities
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              {data.amenities.map((a, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent }} />
                  {a}
                </div>
              ))}
            </div>
          </div>
        </div>

        <FooterStrip projectName={data.identity.name} rera={data.identity.reraNumber} contactLabel={`${contactName} · ${contactPhone}`} />
      </section>

      {/* PAGE 3: LOCATION & CONNECTIVITY */}
      <section className="pdf-page justify-between bg-white">
        <div className="space-y-6">
          <div className="border-b-2 pb-4" style={{ borderColor: accent }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: accent }}>
              02 · Connectivity
            </p>
            <h2 className="mt-1 font-display text-4xl font-bold" style={{ color: primary }}>
              At the Heart of {data.location.locality || data.location.city}
            </h2>
            <p className="mt-1 text-xs text-slate-600">{data.location.address}</p>
          </div>

          <table className="w-full border-collapse overflow-hidden rounded-xl border border-slate-200 text-xs">
            <thead>
              <tr style={{ backgroundColor: primary }} className="text-left text-white">
                <th className="px-4 py-3 font-semibold">Key Landmark</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold text-right">Distance</th>
                <th className="px-4 py-3 font-semibold text-right">Est. Drive</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.location.landmarks.map((lm, i) => (
                <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-slate-50"}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{lm.name}</td>
                  <td className="px-4 py-3 uppercase tracking-wider text-[10px] text-slate-500">
                    {lm.category}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">{lm.distanceKm} km</td>
                  <td className="px-4 py-3 text-right font-bold" style={{ color: accent }}>
                    {lm.driveMins} mins
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="rounded-2xl border border-slate-200 bg-[#faf8f4] p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-700">
              Construction-Linked Payment Schedule
            </h3>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              {data.pricingRules.paymentMilestones.map((m, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between border-b border-slate-200 py-1.5"
                >
                  <span className="text-slate-700">{m.stage}</span>
                  <span className="font-mono font-bold text-slate-900">{m.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <FooterStrip projectName={data.identity.name} rera={data.identity.reraNumber} contactLabel={`${contactName} · ${contactPhone}`} />
      </section>

      {/* PAGE 4: UNIT FLOOR PLANS */}
      <section className="pdf-page justify-between bg-[#faf8f4]">
        <div className="space-y-5">
          <div className="border-b-2 pb-4" style={{ borderColor: accent }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: accent }}>
              03 · Floor Plans
            </p>
            <h2 className="mt-1 font-display text-4xl font-bold" style={{ color: primary }}>
              Smart, Cross-Ventilated Layouts
            </h2>
          </div>

          <div className="space-y-5">
            {bundle.unitTypes.slice(0, 2).map((u) => (
              <div
                key={u.id}
                className="grid grid-cols-[1.2fr_0.8fr] gap-4 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <FloorPlanSvg plan={u.plan_geometry} className="w-full max-h-[245px] rounded-lg border border-slate-100 bg-white" />
                <div className="flex flex-col justify-between text-xs">
                  <div>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase text-white"
                      style={{ backgroundColor: primary }}
                    >
                      {u.bhk}
                    </span>
                    <h3 className="mt-2 font-display text-2xl font-bold text-slate-900">
                      {u.label}
                    </h3>
                    <dl className="mt-3 space-y-1.5 text-[11px]">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Carpet Area</dt>
                        <dd className="font-bold">{u.carpet_sqft ? `${u.carpet_sqft} sq.ft` : "—"}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Built-up Area</dt>
                        <dd className="font-bold">{u.builtup_sqft ? `${u.builtup_sqft} sq.ft` : "—"}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Base Rate</dt>
                        <dd className="font-mono font-bold">
                          {u.base_rate_sqft ? `${formatINR(u.base_rate_sqft)}/sq.ft` : "On Request"}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Footprint</dt>
                        <dd className="font-mono">
                          {u.plan_geometry.widthM}m × {u.plan_geometry.depthM}m
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {u.plan_geometry.rooms.length} zones · Interactive 3D tour available online
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <FooterStrip projectName={data.identity.name} rera={data.identity.reraNumber} contactLabel={`${contactName} · ${contactPhone}`} />
      </section>

      {/* PAGE 5: SPECIFICATIONS + WHITE-LABELED BACK COVER */}
      <section className="pdf-page justify-between bg-white">
        <div className="space-y-6">
          <div className="border-b-2 pb-4" style={{ borderColor: accent }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: accent }}>
              04 · Specifications
            </p>
            <h2 className="mt-1 font-display text-4xl font-bold" style={{ color: primary }}>
              Materiality &amp; Finishing Standards
            </h2>
          </div>

          <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 text-xs">
            {data.specifications.map((s, i) => (
              <div
                key={i}
                className={`grid grid-cols-[150px_1fr] gap-4 px-4 py-3 ${
                  i % 2 === 0 ? "bg-white" : "bg-slate-50"
                }`}
              >
                <dt className="font-bold text-slate-900">{s.category}</dt>
                <dd className="text-slate-700">{s.detail}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Contact Back Cover Card — ZERO builder phone if partner white-labeled */}
        <div
          className="mt-8 rounded-3xl p-8 text-white flex items-center justify-between gap-6"
          style={{ background: `linear-gradient(135deg, ${primary} 0%, #090e1a 100%)` }}
        >
          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300">
              {contactSub}
            </p>
            <h3 className="font-display text-3xl font-bold">{contactName}</h3>
            <p className="text-xl font-bold text-amber-300">{contactPhone}</p>
            <p className="text-[11px] text-slate-300 max-w-sm">{data.location.address}</p>
            <p className="pt-2 font-mono text-[10px] text-slate-400">
              MahaRERA: {data.identity.reraNumber || "Pending"} · {data.identity.reraWebsite}
            </p>
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3 text-slate-900 shrink-0">
            <img src={qr} alt="RERA QR" className="h-24 w-24" />
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-600">
              Scan to Verify
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

function FooterStrip(props: { projectName: string; rera: string; contactLabel: string }) {
  return (
    <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-3 text-[10px] text-slate-500">
      <span className="font-semibold text-slate-700">{props.projectName}</span>
      <span className="font-mono">RERA: {props.rera || "Registered"}</span>
      <span className="font-semibold text-slate-700">{props.contactLabel}</span>
    </div>
  );
}
