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

  // Pick distinct bright architectural photo for each ad angle!
  const pool =
    project.media.galleryUrls.length > 0
      ? project.media.galleryUrls
      : project.media.heroImageUrl
        ? [project.media.heroImageUrl]
        : [];
  const hero = pool.length > 0 ? pool[input.angleIndex % pool.length] : null;

  const topChips = [
    ...project.location.landmarks
      .slice(0, 2)
      .map((l) => `${l.driveMins}m · ${l.name.split(" ").slice(0, 2).join(" ")}`),
    ...project.amenities.slice(0, 1),
  ].slice(0, 3);

  const isTall = aspect === "9:16";
  const isPortrait = aspect === "4:5";
  const pad = isTall ? "64px 58px" : isPortrait ? "54px 52px" : "46px 46px";
  const h1Size = isTall ? 78 : isPortrait ? 64 : 52;
  const subSize = isTall ? 29 : isPortrait ? 24 : 21;
  const priceSize = isTall ? 58 : isPortrait ? 48 : 42;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${dim.width}px;
    height: ${dim.height}px;
    position: relative;
    background: ${primary};
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .bg-photo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: 0;
  }
  .bg-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(9,14,26,0.52) 0%,
      rgba(9,14,26,0.08) 32%,
      rgba(9,14,26,0.18) 50%,
      rgba(9,14,26,0.88) 78%,
      rgba(9,14,26,0.96) 100%
    );
    z-index: 1;
  }
  .content {
    position: relative;
    z-index: 2;
    width: 100%;
    height: 100%;
    padding: ${pad};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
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
    box-shadow: 0 10px 24px rgba(0,0,0,0.3);
  }
  .logo {
    max-height: ${isTall ? 70 : 54}px;
    max-width: 180px;
    background: rgba(255,255,255,0.96);
    padding: 8px 12px;
    border-radius: 14px;
    object-fit: contain;
  }
  .brand-pill {
    font-size: ${isTall ? 20 : 16}px;
    font-weight: 800;
    color: #ffffff;
    background: rgba(9,14,26,0.68);
    border: 1px solid rgba(255,255,255,0.3);
    border-radius: 999px;
    padding: 9px 18px;
  }
  .bottom { display: flex; flex-direction: column; gap: ${isTall ? 20 : 14}px; }
  .kicker {
    font-size: ${isTall ? 23 : 18}px;
    font-weight: 800;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: ${accent};
  }
  h1 {
    font-family: Georgia, serif;
    font-size: ${h1Size}px;
    line-height: 1.04;
    font-weight: 700;
    text-shadow: 0 6px 24px rgba(0,0,0,0.45);
  }
  .sub {
    font-size: ${subSize}px;
    line-height: 1.35;
    color: #e2e8f0;
    max-width: 900px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
    padding-top: 4px;
  }
  .price-card {
    background: rgba(15,23,42,0.78);
    border: 2px solid ${accent};
    border-radius: 22px;
    padding: ${isTall ? "18px 28px" : "14px 22px"};
  }
  .price-lbl { font-size: ${isTall ? 15 : 12}px; text-transform: uppercase; letter-spacing: 0.16em; color: #cbd5e1; }
  .price-val { font-size: ${priceSize}px; font-weight: 800; color: ${accent}; line-height: 1.05; }
  .cta {
    background: #ffffff;
    color: #0f172a;
    font-weight: 800;
    font-size: ${isTall ? 25 : 19}px;
    padding: ${isTall ? "20px 34px" : "15px 26px"};
    border-radius: 999px;
    box-shadow: 0 12px 26px rgba(0,0,0,0.35);
  }
  .chips { display: flex; flex-wrap: wrap; gap: 10px; }
  .chip {
    background: rgba(255,255,255,0.14);
    border: 1px solid rgba(255,255,255,0.28);
    border-radius: 12px;
    padding: ${isTall ? "10px 18px" : "8px 13px"};
    font-size: ${isTall ? 19 : 15}px;
    color: #f8fafc;
    font-weight: 600;
  }
  .footer {
    border-top: 1px solid rgba(255,255,255,0.25);
    padding-top: ${isTall ? 18 : 13}px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: ${isTall ? 18 : 14}px;
    color: #cbd5e1;
  }
  .rera { font-family: ui-monospace, monospace; color: #fde68a; font-weight: 700; }
</style>
</head>
<body>
  ${hero ? `<img class="bg-photo" src="${esc(hero)}" />` : ""}
  <div class="bg-scrim"></div>
  <div class="content">
    <div class="top">
      <span class="badge">${esc(angle.badgeText)}</span>
      ${
        project.identity.logoUrl
          ? `<img class="logo" src="${esc(project.identity.logoUrl)}" />`
          : `<span class="brand-pill">${esc(bhkSummary)}</span>`
      }
    </div>

    <div class="bottom">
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

      <div class="footer">
        <span>${esc(project.identity.builderName || project.identity.name)} · ${esc(project.identity.possessionDate || "")}</span>
        <span class="rera">${esc(project.identity.reraNumber ? `RERA: ${project.identity.reraNumber}` : project.identity.builderPhone)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}
