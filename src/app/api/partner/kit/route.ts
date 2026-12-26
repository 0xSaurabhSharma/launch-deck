import { NextRequest, NextResponse } from "next/server";
import { getProjectBundle, insertAsset, upsertChannelPartner } from "@/lib/db";
import { generateQrDataUrl, getReraQrTarget } from "@/lib/pdf/qr";
import { renderHtmlListToPngs } from "@/lib/pdf/render-pdf";
import { normalizeIndianPhone } from "@/lib/pricing";
import { uploadAssetBuffer } from "@/lib/storage";
import { formatLakhs, slugify, stripEnvComment } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 90;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPartnerStatusHtml(input: {
  headline: string;
  subheadline: string;
  badge: string;
  bullets: string[];
  projectName: string;
  localityCity: string;
  priceLabel: string;
  possessionDate: string;
  reraNumber: string;
  primaryHex: string;
  accentHex: string;
  agencyName: string;
  brokerName: string;
  brokerPhone: string;
  brokerLogoUrl?: string | null;
  heroImageUrl?: string | null;
  qrDataUrl: string;
  index: number;
}): string {
  const bgStyle = input.heroImageUrl
    ? `background: linear-gradient(180deg, ${input.primaryHex}dd 0%, ${input.primaryHex}b8 42%, #070c17f5 100%), url('${input.heroImageUrl}') center/cover;`
    : `background: radial-gradient(circle at ${20 + input.index * 16}% 20%, ${input.accentHex}44 0%, transparent 45%), linear-gradient(160deg, ${input.primaryHex} 0%, #090e1a 60%, #111827 100%);`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1080px;
    height: 1920px;
    ${bgStyle}
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 72px 68px;
    overflow: hidden;
  }
  .top { display: flex; justify-content: space-between; align-items: flex-start; }
  .badge {
    display: inline-block;
    background: ${input.accentHex};
    color: #0b0f17;
    font-weight: 800;
    font-size: 24px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    padding: 14px 28px;
    border-radius: 999px;
  }
  .rera-chip {
    background: rgba(255,255,255,0.12);
    border: 1px solid rgba(255,255,255,0.22);
    border-radius: 18px;
    padding: 12px 18px;
    font-size: 20px;
    color: #e2e8f0;
  }
  .center { margin: auto 0; }
  .project-label {
    font-size: 28px;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: ${input.accentHex};
    font-weight: 700;
    margin-bottom: 18px;
  }
  h1 {
    font-family: Georgia, serif;
    font-size: 92px;
    line-height: 1.05;
    font-weight: 700;
    margin-bottom: 28px;
    letter-spacing: -0.02em;
  }
  .sub {
    font-size: 36px;
    line-height: 1.4;
    color: #dbe4ef;
    margin-bottom: 48px;
    max-width: 900px;
  }
  .price-box {
    display: inline-flex;
    flex-direction: column;
    background: rgba(255,255,255,0.08);
    border: 2px solid ${input.accentHex}88;
    border-radius: 28px;
    padding: 28px 42px;
    margin-bottom: 44px;
  }
  .price-k { font-size: 22px; text-transform: uppercase; letter-spacing: 0.18em; color: #cbd5e1; }
  .price-v { font-size: 72px; font-weight: 800; color: ${input.accentHex}; margin-top: 6px; }
  .bullets { list-style: none; display: flex; flex-direction: column; gap: 20px; }
  .bullets li {
    font-size: 30px;
    color: #f1f5f9;
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .dot {
    width: 14px; height: 14px; border-radius: 99px;
    background: ${input.accentHex}; flex-shrink: 0;
  }
  .footer {
    background: #ffffff;
    color: #0f172a;
    border-radius: 32px;
    padding: 34px 38px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.45);
  }
  .broker-left { display: flex; align-items: center; gap: 22px; }
  .broker-logo {
    width: 88px; height: 88px; border-radius: 20px; object-fit: contain;
    border: 2px solid #e2e8f0; background: #f8fafc; padding: 6px;
  }
  .broker-init {
    width: 88px; height: 88px; border-radius: 20px;
    background: ${input.primaryHex}; color: ${input.accentHex};
    display: flex; align-items: center; justify-content: center;
    font-size: 36px; font-weight: 800;
  }
  .agency { font-size: 34px; font-weight: 800; color: #0f172a; line-height: 1.15; }
  .broker { font-size: 22px; color: #475569; margin-top: 4px; }
  .phone { font-size: 32px; font-weight: 800; color: #047857; margin-top: 8px; }
  .qr-wrap { text-align: center; }
  .qr-wrap img { width: 112px; height: 112px; border-radius: 12px; }
  .qr-wrap span { display: block; font-size: 14px; font-weight: 700; color: #64748b; margin-top: 4px; }
</style>
</head>
<body>
  <div class="top">
    <span class="badge">${escapeHtml(input.badge)}</span>
    <span class="rera-chip">${escapeHtml(input.reraNumber ? `RERA: ${input.reraNumber}` : input.possessionDate)}</span>
  </div>
  <div class="center">
    <div class="project-label">${escapeHtml(input.projectName)} · ${escapeHtml(input.localityCity)}</div>
    <h1>${escapeHtml(input.headline)}</h1>
    <p class="sub">${escapeHtml(input.subheadline)}</p>
    <div class="price-box">
      <span class="price-k">Starting Price</span>
      <span class="price-v">${escapeHtml(input.priceLabel)}</span>
    </div>
    <ul class="bullets">
      ${input.bullets.map((b) => `<li><span class="dot"></span><span>${escapeHtml(b)}</span></li>`).join("")}
    </ul>
  </div>
  <div class="footer">
    <div class="broker-left">
      ${
        input.brokerLogoUrl
          ? `<img class="broker-logo" src="${escapeHtml(input.brokerLogoUrl)}" />`
          : `<div class="broker-init">${escapeHtml(input.agencyName.slice(0, 2).toUpperCase())}</div>`
      }
      <div>
        <div class="agency">${escapeHtml(input.agencyName)}</div>
        <div class="broker">Authorized Partner · ${escapeHtml(input.brokerName)}</div>
        <div class="phone">Call / WA: ${escapeHtml(input.brokerPhone)}</div>
      </div>
    </div>
    <div class="qr-wrap">
      <img src="${input.qrDataUrl}" />
      <span>Verify RERA</span>
    </div>
  </div>
</body>
</html>`;
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let projectId = "";
    let brokerName = "";
    let agencyName = "";
    let phoneRaw = "";
    let logoFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      projectId = String(fd.get("projectId") ?? "").trim();
      brokerName = String(fd.get("brokerName") ?? "").trim();
      agencyName = String(fd.get("agencyName") ?? "").trim();
      phoneRaw = String(fd.get("phone") ?? "").trim();
      const l = fd.get("logo");
      if (l instanceof File && l.size > 0) logoFile = l;
    } else {
      const json = (await req.json()) as {
        projectId?: string;
        brokerName?: string;
        agencyName?: string;
        phone?: string;
      };
      projectId = (json.projectId ?? "").trim();
      brokerName = (json.brokerName ?? "").trim();
      agencyName = (json.agencyName ?? "").trim();
      phoneRaw = (json.phone ?? "").trim();
    }

    if (!projectId || !brokerName || !agencyName || !phoneRaw) {
      return NextResponse.json(
        { error: "Project, broker name, agency name, and phone are required." },
        { status: 400 }
      );
    }

    const bundle = await getProjectBundle(projectId);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const phone = normalizeIndianPhone(phoneRaw);
    const cpCode = slugify(agencyName) || slugify(brokerName) || `cp-${Date.now().toString(36)}`;

    let logoUrl: string | null = null;
    if (logoFile) {
      const buf = Buffer.from(await logoFile.arrayBuffer());
      const uploadedLogo = await uploadAssetBuffer({
        pathPrefix: `partner-kits/${projectId}/${cpCode}`,
        fileName: logoFile.name,
        buffer: buf,
        contentType: logoFile.type || "image/png",
      });
      logoUrl = uploadedLogo.publicUrl;
    }

    const partner = await upsertChannelPartner({
      project_id: projectId,
      cp_code: cpCode,
      broker_name: brokerName,
      agency_name: agencyName,
      phone,
      logo_url: logoUrl,
    });

    const data = bundle.project.project_data;
    const appOrigin =
      req.nextUrl.origin ||
      stripEnvComment(process.env.NEXT_PUBLIC_APP_URL) ||
      "http://localhost:3000";
    const qrDataUrl = await generateQrDataUrl(
      getReraQrTarget(data.identity.reraWebsite, data.identity.reraNumber),
      data.identity.brandPrimaryHex || "#0F172A"
    );
    const localityCity = [data.location.locality, data.location.city].filter(Boolean).join(", ");
    const priceLabel = formatLakhs(data.pricingRules.startingPriceLakhs);

    // 5 Co-branded 9:16 WhatsApp Status Creatives
    const slides = [
      {
        id: "status-1-launch",
        badge: "Priority Launch",
        headline: data.copyBank.adAngles[0]?.headline || `${data.identity.name} Is Now Open`,
        subheadline:
          data.copyBank.adAngles[0]?.subheadline ||
          `Spacious residences in ${localityCity} · Possession ${data.identity.possessionDate || "Soon"}`,
        bullets: data.highlights.slice(0, 3),
      },
      {
        id: "status-2-connectivity",
        badge: "Prime Connectivity",
        headline: data.location.landmarks[0]
          ? `${data.location.landmarks[0].driveMins} Mins to ${data.location.landmarks[0].name}`
          : `Heart of ${data.location.locality || data.location.city}`,
        subheadline: data.location.address || `Strategically positioned at ${localityCity}.`,
        bullets: data.location.landmarks
          .slice(0, 4)
          .map((l) => `${l.name} — ${l.distanceKm} km (${l.driveMins} mins)`),
      },
      {
        id: "status-3-amenities",
        badge: "Curated Lifestyle",
        headline: "Designed for Elevated Family Living",
        subheadline: `Modern comforts, open greens & 24×7 security at ${data.identity.name}.`,
        bullets: data.amenities.slice(0, 4),
      },
      {
        id: "status-4-configurations",
        badge: "Floor Plans",
        headline: bundle.unitTypes.map((u) => u.bhk).join(" & ") || "Smart Residences",
        subheadline: `Cross-ventilated layouts crafted for zero wasted space.`,
        bullets: bundle.unitTypes.map(
          (u) => `${u.label} — ${u.carpet_sqft ? `${u.carpet_sqft} sq.ft carpet` : u.bhk}`
        ),
      },
      {
        id: "status-5-site-visit",
        badge: "Book Private Tour",
        headline: "Walk Through Your Future Home in 3D",
        subheadline: "Schedule a guided site visit this weekend with exclusive partner support.",
        bullets: [
          `Possession: ${data.identity.possessionDate || "Scheduled"}`,
          `Easy Financing: ${data.pricingRules.defaultInterestRatePct}% avg · ${data.pricingRules.defaultTenureYears} yrs`,
          data.identity.reraNumber ? `MahaRERA: ${data.identity.reraNumber}` : "Instant Cost Sheet Available",
        ],
      },
    ];

    const galleryPool =
      data.media.galleryUrls.length > 0
        ? data.media.galleryUrls
        : data.media.heroImageUrl
          ? [data.media.heroImageUrl]
          : [];

    const htmlList = slides.map((s, idx) => ({
      id: s.id,
      html: buildPartnerStatusHtml({
        headline: s.headline,
        subheadline: s.subheadline,
        badge: s.badge,
        bullets: s.bullets.length > 0 ? s.bullets : ["Interactive 3D Tour Available"],
        projectName: data.identity.name,
        localityCity: localityCity || "India",
        priceLabel,
        possessionDate: data.identity.possessionDate || "Scheduled",
        reraNumber: data.identity.reraNumber,
        primaryHex: data.identity.brandPrimaryHex || "#0F172A",
        accentHex: data.identity.brandAccentHex || "#D97706",
        agencyName: partner.agency_name,
        brokerName: partner.broker_name,
        brokerPhone: partner.phone,
        brokerLogoUrl: partner.logo_url,
        heroImageUrl:
          galleryPool.length > 0
            ? galleryPool[idx % galleryPool.length]
            : data.media.heroImageUrl,
        qrDataUrl,
        index: idx,
      }),
    }));

    const pngBuffers = await renderHtmlListToPngs({
      items: htmlList,
      width: 1080,
      height: 1920,
    });

    const statusImages = await Promise.all(
      pngBuffers.map(async (png, idx) => {
        const uploaded = await uploadAssetBuffer({
          pathPrefix: `partner-kits/${projectId}/${cpCode}`,
          fileName: `${png.id}.png`,
          buffer: png.buffer,
          contentType: "image/png",
        });
        await insertAsset({
          project_id: projectId,
          category: "ad_png",
          label: `${partner.agency_name} Status ${idx + 1} (${slides[idx].badge})`,
          storage_path: uploaded.storagePath,
          public_url: uploaded.publicUrl,
          metadata: { cpCode, aspect: "9:16", badge: slides[idx].badge },
        });
        return {
          id: png.id,
          label: slides[idx].badge,
          publicUrl: uploaded.publicUrl,
        };
      })
    );

    const micrositeUrl = `${appOrigin}/p/${bundle.project.slug}?cp=${encodeURIComponent(cpCode)}`;
    const brochurePdfUrl = `/api/pdf?projectId=${encodeURIComponent(projectId)}&type=brochure&cp=${encodeURIComponent(cpCode)}`;

    return NextResponse.json({
      partner,
      micrositeUrl,
      brochurePdfUrl,
      statusImages,
    });
  } catch (err) {
    console.error("[/api/partner/kit] failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate partner kit" },
      { status: 500 }
    );
  }
}
