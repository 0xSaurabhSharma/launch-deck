import type { ProjectData } from "@/types/project";
import { formatLakhs } from "@/lib/utils";

export type AdAspect = "1:1" | "4:5" | "9:16";

export const AD_DIMENSIONS: Record<AdAspect, { width: number; height: number; label: string }> = {
  "1:1": { width: 1080, height: 1080, label: "Feed Square (1080×1080)" },
  "4:5": { width: 1080, height: 1350, label: "Portrait Ad (1080×1350)" },
  "9:16": { width: 1080, height: 1920, label: "Story / Status (1080×1920)" },
};

function esc(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildStaticAdHtml(input: {
  project: ProjectData;
  angleIndex: number;
  aspect: AdAspect;
  bhkSummary: string;
}): string {
  const { project, aspect, bhkSummary } = input;
  const angle =
    project.copyBank.adAngles[input.angleIndex] ??
    project.copyBank.adAngles[0] ?? {
      angleName: "Launch Price Reveal",
      headline: project.identity.name,
      subheadline: project.identity.tagline,
      cta: "Book Site Visit",
      badgeText: "Priority Launch",
    };

  const dim = AD_DIMENSIONS[aspect];
  const primary = project.identity.brandPrimaryHex || "#0F172A";
  const accent = project.identity.brandAccentHex || "#D97706";
  const priceLabel = formatLakhs(project.pricingRules.startingPriceLakhs);
  const localityCity = [project.location.locality, project.location.city]
    .filter(Boolean)
    .join(", ");
  const hero = project.media.heroImageUrl || project.media.galleryUrls[0];
  const topChips = [
    ...project.location.landmarks.slice(0, 2).map((l) => `${l.driveMins} min · ${l.name.split(" ").slice(0, 2).join(" ")}`),
    ...project.amenities.slice(0, 1),
  ].slice(0, 3);

  const isTall = aspect === "9:16";
  const isPortrait = aspect === "4:5";
  const pad = isTall ? "76px 68px" : isPortrait ? "64px 60px" : "54px 54px";
  const h1Size = isTall ? 84 : isPortrait ? 68 : 58;
  const subSize = isTall ? 32 : isPortrait ? 27 : 23;
  const priceSize = isTall ? 64 : isPortrait ? 52 : 44;

  const bgCss = hero
    ? `background: linear-gradient(180deg, ${primary}d8 0%, ${primary}a8 40%, #070b14f2 100%), url('${hero}') center/cover;`
    : `background: radial-gradient(circle at ${22 + input.angleIndex * 16}% 18%, ${accent}48 0%, transparent 45%), linear-gradient(155deg, ${primary} 0%, #090e1a 60%, #111827 100%);`;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${dim.width}px;
    height: ${dim.height}px;
    ${bgCss}
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
    padding: ${pad};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
  }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 20px; }
  .badge {
    background: ${accent};
    color: #0b0f17;
    font-weight: 800;
    font-size: ${isTall ? 22 : 18}px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    padding: ${isTall ? "13px 26px" : "10px 20px"};
    border-radius: 999px;
  }
  .logo {
    max-height: ${isTall ? 72 : 56}px;
    max-width: 180px;
    background: rgba(255,255,255,0.95);
    padding: 8px 12px;
    border-radius: 14px;
    object-fit: contain;
  }
  .brand-pill {
    font-size: ${isTall ? 20 : 16}px;
    font-weight: 700;
    color: #e2e8f0;
    background: rgba(255,255,255,0.12);
    border: 1px solid rgba(255,255,255,0.2);
    border-radius: 999px;
    padding: 9px 18px;
  }
  .mid { margin: auto 0; }
  .kicker {
    font-size: ${isTall ? 25 : 20}px;
    font-weight: 700;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: ${accent};
    margin-bottom: ${isTall ? 18 : 12}px;
  }
  h1 {
    font-family: Georgia, serif;
    font-size: ${h1Size}px;
    line-height: 1.05;
    font-weight: 700;
    margin-bottom: ${isTall ? 24 : 16}px;
    letter-spacing: -0.02em;
  }
  .sub {
    font-size: ${subSize}px;
    line-height: 1.38;
    color: #dbe4ef;
    max-width: 920px;
    margin-bottom: ${isTall ? 38 : 26}px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 20px;
    flex-wrap: wrap;
    margin-bottom: ${isTall ? 32 : 22}px;
  }
  .price-card {
    background: rgba(255,255,255,0.09);
    border: 2px solid ${accent}aa;
    border-radius: 24px;
    padding: ${isTall ? "22px 34px" : "16px 26px"};
  }
  .price-lbl { font-size: ${isTall ? 18 : 14}px; text-transform: uppercase; letter-spacing: 0.16em; color: #cbd5e1; }
  .price-val { font-size: ${priceSize}px; font-weight: 800; color: ${accent}; line-height: 1.05; }
  .cta {
    background: #ffffff;
    color: #0f172a;
    font-weight: 800;
    font-size: ${isTall ? 26 : 20}px;
    padding: ${isTall ? "22px 38px" : "16px 28px"};
    border-radius: 999px;
  }
  .chips { display: flex; flex-wrap: wrap; gap: 12px; }
  .chip {
    background: rgba(255,255,255,0.1);
    border: 1px solid rgba(255,255,255,0.2);
    border-radius: 14px;
    padding: ${isTall ? "12px 20px" : "9px 14px"};
    font-size: ${isTall ? 22 : 16}px;
    color: #f1f5f9;
    font-weight: 600;
  }
  .footer {
    border-top: 1px solid rgba(255,255,255,0.2);
    padding-top: ${isTall ? 24 : 18}px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    font-size: ${isTall ? 19 : 15}px;
    color: #cbd5e1;
  }
  .rera { font-family: ui-monospace, monospace; color: #fde68a; font-weight: 700; }
</style>
</head>
<body>
  <div class="top">
    <span class="badge">${esc(angle.badgeText)}</span>
    ${
      project.identity.logoUrl
        ? `<img class="logo" src="${esc(project.identity.logoUrl)}" />`
        : `<span class="brand-pill">${esc(bhkSummary)}</span>`
    }
  </div>

  <div class="mid">
    <div class="kicker">${esc(project.identity.name)} · ${esc(localityCity)}</div>
    <h1>${esc(angle.headline)}</h1>
    <p class="sub">${esc(angle.subheadline)}</p>

    <div class="row">
      <div class="price-card">
        <div class="price-lbl">Starting From</div>
        <div class="price-val">${esc(priceLabel)}</div>
      </div>
      <div class="cta">${esc(angle.cta)} →</div>
    </div>

    <div class="chips">
      ${topChips.map((c) => `<span class="chip">${esc(c)}</span>`).join("")}
    </div>
  </div>

  <div class="footer">
    <span>${esc(project.identity.builderName || project.identity.name)} · ${esc(project.identity.possessionDate || "")}</span>
    <span class="rera">${esc(project.identity.reraNumber ? `RERA: ${project.identity.reraNumber}` : project.identity.builderPhone)}</span>
  </div>
</body>
</html>`;
}
