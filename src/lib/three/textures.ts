import * as THREE from "three";
import type { InteriorTheme } from "@/types/project";

export interface ThemePalette {
  wallColor: string;
  exteriorWallColor: string;
  ceilingColor: string;
  woodPrimary: string;
  woodAccent: string;
  metalFrame: string;
  sofaFabric: string;
  sofaAccent: string;
  rugColor: string;
  rugAccent: string;
  bedLinen: string;
  cabinetColor: string;
  graniteColor: string;
  marbleBase: string;
  marbleVein: string;
  marbleVeinWarm: string;
  floorWoodBase: string;
  floorWoodGrain: string;
  bathTile: string;
  balconyTile: string;
  brassAccent: string;
  curtainColor: string;
}

export const THEME_PALETTES: Record<InteriorTheme, ThemePalette> = {
  modern_indian: {
    wallColor: "#f7f3ec",
    exteriorWallColor: "#e3dcd0",
    ceilingColor: "#fdfcfa",
    woodPrimary: "#5e3b22",
    woodAccent: "#8c5f3a",
    metalFrame: "#252930",
    sofaFabric: "#ddd3c3",
    sofaAccent: "#b45309",
    rugColor: "#e7decb",
    rugAccent: "#a47a4c",
    bedLinen: "#faf7f2",
    cabinetColor: "#ece4d7",
    graniteColor: "#2b2a28",
    marbleBase: "#f6f2eb",
    marbleVein: "#cfc5b5",
    marbleVeinWarm: "#b89f7c",
    floorWoodBase: "#9c7047",
    floorWoodGrain: "#6e4b2c",
    bathTile: "#e1e5e7",
    balconyTile: "#9e7c58",
    brassAccent: "#d49c3d",
    curtainColor: "#f2ebe0",
  },
  luxury_marble: {
    wallColor: "#f5f6f8",
    exteriorWallColor: "#d9dde3",
    ceilingColor: "#ffffff",
    woodPrimary: "#2e323b",
    woodAccent: "#565e6d",
    metalFrame: "#1b1f26",
    sofaFabric: "#dde0e5",
    sofaAccent: "#b58d4c",
    rugColor: "#e6e8ec",
    rugAccent: "#8b92a0",
    bedLinen: "#fafbfc",
    cabinetColor: "#e9ebef",
    graniteColor: "#1d2128",
    marbleBase: "#f8f9fb",
    marbleVein: "#adb6c4",
    marbleVeinWarm: "#cbb489",
    floorWoodBase: "#7c6858",
    floorWoodGrain: "#524236",
    bathTile: "#e4e9ee",
    balconyTile: "#9fa7af",
    brassAccent: "#caa45a",
    curtainColor: "#eceef2",
  },
  warm_minimal: {
    wallColor: "#f8f4ee",
    exteriorWallColor: "#e5ddd2",
    ceilingColor: "#fdfbf8",
    woodPrimary: "#876343",
    woodAccent: "#b5906d",
    metalFrame: "#3a3431",
    sofaFabric: "#e3dbd0",
    sofaAccent: "#9c5736",
    rugColor: "#ede4d7",
    rugAccent: "#9f846b",
    bedLinen: "#fcf9f5",
    cabinetColor: "#f1eae0",
    graniteColor: "#403a35",
    marbleBase: "#f4efe6",
    marbleVein: "#d6cab8",
    marbleVeinWarm: "#c2ab8c",
    floorWoodBase: "#b8916b",
    floorWoodGrain: "#946f4b",
    bathTile: "#e3dfd8",
    balconyTile: "#a89882",
    brassAccent: "#b67e4c",
    curtainColor: "#f6f0e7",
  },
};

export interface ProceduralTextureSet {
  marble: THREE.CanvasTexture;
  marbleRoughness: THREE.CanvasTexture;
  marbleBump: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  flutedWood: THREE.CanvasTexture;
  flutedWoodBump: THREE.CanvasTexture;
  bathTile: THREE.CanvasTexture;
  balconyTile: THREE.CanvasTexture;
  granite: THREE.CanvasTexture;
  backsplash: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  rug: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  lawn: THREE.CanvasTexture;
  artworkA: THREE.CanvasTexture;
  artworkB: THREE.CanvasTexture;
  tvScene: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 512, height = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function configureArtTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createProceduralTextures(theme: InteriorTheme): ProceduralTextureSet {
  const palette = THEME_PALETTES[theme];
  const rand = seededRand(42);

  // 1. High-res 1024px Calacatta / Statuario Marble + Roughness + Bump
  const [mc, mctx] = makeCanvas(1024);
  const [mrc, mrctx] = makeCanvas(512);
  const [mbc, mbctx] = makeCanvas(512);

  mctx.fillStyle = palette.marbleBase;
  mctx.fillRect(0, 0, 1024, 1024);
  mrctx.fillStyle = "#363636"; // polished ~0.21 roughness
  mrctx.fillRect(0, 0, 512, 512);
  mbctx.fillStyle = "#888888";
  mbctx.fillRect(0, 0, 512, 512);

  // Soft cloudy stone mottling
  for (let i = 0; i < 48; i++) {
    const gx = rand() * 1024;
    const gy = rand() * 1024;
    const r = 90 + rand() * 220;
    const g = mctx.createRadialGradient(gx, gy, 0, gx, gy, r);
    g.addColorStop(0, i % 2 === 0 ? `${palette.marbleVein}22` : `${palette.marbleVeinWarm}18`);
    g.addColorStop(1, "transparent");
    mctx.fillStyle = g;
    mctx.fillRect(0, 0, 1024, 1024);
  }

  // Organic layered marble veins
  for (let v = 0; v < 26; v++) {
    const warm = v % 4 === 0;
    mctx.strokeStyle = warm ? palette.marbleVeinWarm : palette.marbleVein;
    mctx.globalAlpha = warm ? 0.24 : 0.34;
    mctx.lineWidth = 1.2 + rand() * 4.2;
    mctx.beginPath();
    let x = rand() * 1024;
    let y = 0;
    mctx.moveTo(x, y);
    for (let s = 1; s <= 12; s++) {
      x += (rand() - 0.42) * 110;
      y = (s / 12) * 1024;
      mctx.quadraticCurveTo(x + (rand() - 0.5) * 45, y - 40, x, y);
    }
    mctx.stroke();

    // Subtle matte vein variation on roughness map
    mrctx.strokeStyle = "#5a5a5a";
    mrctx.globalAlpha = 0.18;
    mrctx.lineWidth = 2;
    mrctx.beginPath();
    mrctx.moveTo(x * 0.5, 0);
    mrctx.lineTo((x - 120) * 0.5, 512);
    mrctx.stroke();
  }

  // Crisp large-format 2x2 tile grout lines
  mctx.globalAlpha = 0.52;
  mctx.strokeStyle = "#afa696";
  mctx.lineWidth = 3;
  [0, 512].forEach((ox) => {
    [0, 512].forEach((oy) => {
      mctx.strokeRect(ox + 1.5, oy + 1.5, 509, 509);
    });
  });
  mrctx.globalAlpha = 0.9;
  mrctx.strokeStyle = "#c8c8c8"; // grout is rougher
  mrctx.lineWidth = 3;
  mrctx.strokeRect(1, 1, 254, 254);
  mrctx.strokeRect(256, 1, 254, 254);
  mrctx.strokeRect(1, 256, 254, 254);
  mrctx.strokeRect(256, 256, 254, 254);
  mbctx.strokeStyle = "#484848"; // recessed grout seam
  mbctx.lineWidth = 3;
  mbctx.strokeRect(1, 1, 254, 254);
  mbctx.strokeRect(256, 1, 254, 254);
  mbctx.strokeRect(1, 256, 254, 254);
  mbctx.strokeRect(256, 256, 254, 254);

  const marble = configureTexture(mc, 0.5, 0.5, true);
  const marbleRoughness = configureTexture(mrc, 0.5, 0.5, false);
  const marbleBump = configureTexture(mbc, 0.5, 0.5, false);

  // 2. High-res 1024px Warm Oak / Teak Wood Planks + Bump
  const [wc, wctx] = makeCanvas(1024);
  const [wbc, wbctx] = makeCanvas(512);
  wctx.fillStyle = palette.floorWoodBase;
  wctx.fillRect(0, 0, 1024, 1024);
  wbctx.fillStyle = "#888888";
  wbctx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankH = 1024 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const toneShift = (rand() - 0.5) * 0.2;
    wctx.fillStyle = toneShift > 0 ? palette.woodAccent : palette.floorWoodGrain;
    wctx.globalAlpha = Math.abs(toneShift) + 0.08;
    wctx.fillRect(0, y0, 1024, plankH);

    // Rich organic grain fibers
    for (let g = 0; g < 18; g++) {
      const gy = y0 + 4 + (g / 18) * (plankH - 8);
      wctx.globalAlpha = 0.14 + rand() * 0.18;
      wctx.strokeStyle = g % 3 === 0 ? palette.woodPrimary : palette.floorWoodGrain;
      wctx.lineWidth = 1 + rand() * 2;
      wctx.beginPath();
      wctx.moveTo(0, gy);
      wctx.bezierCurveTo(
        340,
        gy + (rand() - 0.5) * 14,
        680,
        gy + (rand() - 0.5) * 14,
        1024,
        gy
      );
      wctx.stroke();

      wbctx.globalAlpha = 0.22;
      wbctx.strokeStyle = g % 2 === 0 ? "#a0a0a0" : "#6c6c6c";
      wbctx.lineWidth = 1;
      wbctx.beginPath();
      wbctx.moveTo(0, gy * 0.5);
      wbctx.lineTo(512, gy * 0.5);
      wbctx.stroke();
    }

    // Subtle knot
    if (p % 3 === 1) {
      const kx = 180 + rand() * 640;
      const ky = y0 + plankH * 0.5;
      const kg = wctx.createRadialGradient(kx, ky, 2, kx, ky, 24);
      kg.addColorStop(0, `${palette.woodPrimary}88`);
      kg.addColorStop(1, "transparent");
      wctx.globalAlpha = 0.45;
      wctx.fillStyle = kg;
      wctx.fillRect(kx - 28, ky - 20, 56, 40);
    }

    // Beveled seams
    wctx.globalAlpha = 0.55;
    wctx.strokeStyle = "#3b2818";
    wctx.lineWidth = 2.5;
    wctx.beginPath();
    wctx.moveTo(0, y0);
    wctx.lineTo(1024, y0);
    wctx.stroke();
    const jointX = Math.floor(((p * 347 + 160) % 820) + 100);
    wctx.beginPath();
    wctx.moveTo(jointX, y0);
    wctx.lineTo(jointX, y0 + plankH);
    wctx.stroke();

    wbctx.globalAlpha = 0.9;
    wbctx.strokeStyle = "#303030";
    wbctx.lineWidth = 2;
    wbctx.beginPath();
    wbctx.moveTo(0, y0 * 0.5);
    wbctx.lineTo(512, y0 * 0.5);
    wbctx.stroke();
  }
  const wood = configureTexture(wc, 0.55, 0.55, true);
  const woodBump = configureTexture(wbc, 0.55, 0.55, false);

  // 3. Fluted Walnut Wood Paneling (for TV feature wall, headboard & mandir!)
  const [fc, fctx] = makeCanvas(512);
  const [fbc, fbctx] = makeCanvas(512);
  const slatCount = 16;
  const slatW = 512 / slatCount;
  for (let i = 0; i < slatCount; i++) {
    const x0 = i * slatW;
    const grad = fctx.createLinearGradient(x0, 0, x0 + slatW, 0);
    grad.addColorStop(0, "#23150b");
    grad.addColorStop(0.18, palette.woodPrimary);
    grad.addColorStop(0.55, palette.woodAccent);
    grad.addColorStop(0.88, palette.woodPrimary);
    grad.addColorStop(1, "#1e1209");
    fctx.fillStyle = grad;
    fctx.fillRect(x0, 0, slatW, 512);

    const bGrad = fbctx.createLinearGradient(x0, 0, x0 + slatW, 0);
    bGrad.addColorStop(0, "#101010");
    bGrad.addColorStop(0.2, "#d8d8d8");
    bGrad.addColorStop(0.8, "#d8d8d8");
    bGrad.addColorStop(1, "#101010");
    fbctx.fillStyle = bGrad;
    fbctx.fillRect(x0, 0, slatW, 512);
  }
  const flutedWood = configureTexture(fc, 1.8, 1.0, true);
  const flutedWoodBump = configureTexture(fbc, 1.8, 1.0, false);

  // 4. Marble-look Spa Bathroom Tile
  const [bc, bctx] = makeCanvas(512);
  bctx.fillStyle = palette.bathTile;
  bctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    bctx.strokeStyle = "#bcc5ce";
    bctx.globalAlpha = 0.25;
    bctx.lineWidth = 1.5;
    bctx.beginPath();
    bctx.moveTo(rand() * 512, 0);
    bctx.lineTo(rand() * 512, 512);
    bctx.stroke();
  }
  bctx.globalAlpha = 0.65;
  bctx.strokeStyle = "#95a1ab";
  bctx.lineWidth = 2.5;
  for (let i = 0; i <= 4; i++) {
    const pos = i * 128;
    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, 512);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, pos);
    bctx.lineTo(512, pos);
    bctx.stroke();
  }
  const bathTile = configureTexture(bc, 0.85, 0.85, true);

  // 5. Warm Teak Deck / Outdoor Balcony Pavers
  const [sc, sctx] = makeCanvas(512);
  sctx.fillStyle = palette.balconyTile;
  sctx.fillRect(0, 0, 512, 512);
  const deckRows = 6;
  const dh = 512 / deckRows;
  for (let i = 0; i < deckRows; i++) {
    const y = i * dh;
    sctx.fillStyle = i % 2 === 0 ? "#b8956f" : "#8f6d4a";
    sctx.globalAlpha = 0.22;
    sctx.fillRect(0, y, 512, dh - 4);
    sctx.globalAlpha = 0.65;
    sctx.fillStyle = "#3f2e1f";
    sctx.fillRect(0, y + dh - 5, 512, 5);
  }
  const balconyTile = configureTexture(sc, 0.9, 0.9, true);

  // 6. Speckled Dark Granite
  const [gc, gctx] = makeCanvas(512);
  gctx.fillStyle = palette.graniteColor;
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    gctx.fillStyle = i % 3 === 0 ? "#c9c4bc" : i % 3 === 1 ? "#78736c" : "#141414";
    gctx.globalAlpha = 0.28;
    gctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 2, 2);
  }
  const granite = configureTexture(gc, 0.9, 0.9, true);

  // 7. Luxury Geometric Kitchen Backsplash Tile
  const [bsc, bsctx] = makeCanvas(512);
  bsctx.fillStyle = "#f4efe8";
  bsctx.fillRect(0, 0, 512, 512);
  bsctx.strokeStyle = "#d5cbbe";
  bsctx.lineWidth = 2.5;
  for (let r = 0; r < 8; r++) {
    const offset = r % 2 === 0 ? 0 : 64;
    for (let c = -1; c < 5; c++) {
      bsctx.strokeRect(c * 128 + offset, r * 64, 128, 64);
    }
  }
  const backsplash = configureTexture(bsc, 2.2, 0.8, true);

  // 8. Bouclé / Woven Linen Fabric Bump
  const [fabc, fabctx] = makeCanvas(256);
  fabctx.fillStyle = "#808080";
  fabctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const bright = (x + y) % 8 === 0 ? "#9d9d9d" : "#646464";
      fabctx.fillStyle = bright;
      fabctx.fillRect(x, y, 3, 3);
    }
  }
  const fabricBump = configureTexture(fabc, 3.5, 3.5, false);

  // 9. Woven Designer Area Rug with Border
  const [rc, rctx] = makeCanvas(512);
  rctx.fillStyle = palette.rugColor;
  rctx.fillRect(0, 0, 512, 512);
  // Subtle geometric diamond pattern
  rctx.strokeStyle = palette.rugAccent;
  rctx.globalAlpha = 0.25;
  rctx.lineWidth = 3;
  for (let y = 32; y < 480; y += 64) {
    for (let x = 32; x < 480; x += 64) {
      rctx.beginPath();
      rctx.moveTo(x + 32, y);
      rctx.lineTo(x + 64, y + 32);
      rctx.lineTo(x + 32, y + 64);
      rctx.lineTo(x, y + 32);
      rctx.closePath();
      rctx.stroke();
    }
  }
  rctx.globalAlpha = 0.65;
  rctx.strokeRect(18, 18, 476, 476);
  rctx.lineWidth = 8;
  rctx.strokeStyle = palette.sofaAccent;
  rctx.globalAlpha = 0.22;
  rctx.strokeRect(30, 30, 452, 452);
  const rug = configureArtTexture(rc);

  // 10. Subtle plaster bump map for interior walls
  const [pc, pctx] = makeCanvas(256);
  pctx.fillStyle = "#808080";
  pctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    pctx.fillStyle = i % 2 === 0 ? "#8a8a8a" : "#767676";
    pctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  const plasterBump = configureTexture(pc, 2.5, 2.5, false);

  // 11. Landscaped Podium Lawn & Stone Texture
  const [lc, lctx] = makeCanvas(512);
  lctx.fillStyle = "#486841";
  lctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3800; i++) {
    lctx.fillStyle = i % 3 === 0 ? "#5a7f4f" : i % 3 === 1 ? "#3e5938" : "#6c8f59";
    lctx.globalAlpha = 0.45;
    lctx.fillRect(rand() * 512, rand() * 512, 3, 5);
  }
  const lawn = configureTexture(lc, 14, 14, true);

  // 12. Abstract Modern Indian Gallery Art A & B
  const [aa, aactx] = makeCanvas(512, 384);
  aactx.fillStyle = "#f2eadf";
  aactx.fillRect(0, 0, 512, 384);
  aactx.fillStyle = "#c97a3a";
  aactx.beginPath();
  aactx.arc(190, 210, 120, 0, Math.PI * 2);
  aactx.fill();
  aactx.fillStyle = "#1f2937";
  aactx.beginPath();
  aactx.arc(340, 170, 88, 0, Math.PI * 2);
  aactx.fill();
  aactx.strokeStyle = "#d49c3d";
  aactx.lineWidth = 8;
  aactx.beginPath();
  aactx.moveTo(90, 310);
  aactx.bezierCurveTo(220, 120, 310, 290, 440, 95);
  aactx.stroke();
  const artworkA = configureArtTexture(aa);

  const [ab, abctx] = makeCanvas(512, 384);
  abctx.fillStyle = "#1e293b";
  abctx.fillRect(0, 0, 512, 384);
  const skyGrad = abctx.createLinearGradient(0, 0, 0, 384);
  skyGrad.addColorStop(0, "#102138");
  skyGrad.addColorStop(0.55, "#c58b52");
  skyGrad.addColorStop(1, "#f2d6a6");
  abctx.fillStyle = skyGrad;
  abctx.fillRect(28, 28, 456, 328);
  abctx.fillStyle = "#2b3942";
  abctx.beginPath();
  abctx.moveTo(28, 290);
  abctx.lineTo(180, 195);
  abctx.lineTo(310, 255);
  abctx.lineTo(484, 175);
  abctx.lineTo(484, 356);
  abctx.lineTo(28, 356);
  abctx.closePath();
  abctx.fill();
  const artworkB = configureArtTexture(ab);

  // 13. Cinematic 4K TV Screen Texture (warm sunlit coastal horizon)
  const [tc, tctx] = makeCanvas(640, 360);
  const tGrad = tctx.createLinearGradient(0, 0, 0, 360);
  tGrad.addColorStop(0, "#0f2027");
  tGrad.addColorStop(0.45, "#2c5364");
  tGrad.addColorStop(0.7, "#d99252");
  tGrad.addColorStop(1, "#2a1f1b");
  tctx.fillStyle = tGrad;
  tctx.fillRect(0, 0, 640, 360);
  tctx.fillStyle = "#ffe6a7";
  tctx.beginPath();
  tctx.arc(320, 200, 48, 0, Math.PI * 2);
  tctx.fill();
  tctx.fillStyle = "rgba(255,255,255,0.18)";
  tctx.fillRect(0, 232, 640, 3);
  const tvScene = configureArtTexture(tc);

  return {
    marble,
    marbleRoughness,
    marbleBump,
    wood,
    woodBump,
    flutedWood,
    flutedWoodBump,
    bathTile,
    balconyTile,
    granite,
    backsplash,
    fabricBump,
    rug,
    plasterBump,
    lawn,
    artworkA,
    artworkB,
    tvScene,
    dispose: () => {
      [
        marble,
        marbleRoughness,
        marbleBump,
        wood,
        woodBump,
        flutedWood,
        flutedWoodBump,
        bathTile,
        balconyTile,
        granite,
        backsplash,
        fabricBump,
        rug,
        plasterBump,
        lawn,
        artworkA,
        artworkB,
        tvScene,
      ].forEach((t) => t.dispose());
    },
  };
}
