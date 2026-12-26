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
  bedLinen: string;
  cabinetColor: string;
  graniteColor: string;
  marbleBase: string;
  marbleVein: string;
  floorWoodBase: string;
  floorWoodGrain: string;
  bathTile: string;
  balconyTile: string;
  brassAccent: string;
}

export const THEME_PALETTES: Record<InteriorTheme, ThemePalette> = {
  modern_indian: {
    wallColor: "#f6f2ea",
    exteriorWallColor: "#dfd7ca",
    ceilingColor: "#fbfaf7",
    woodPrimary: "#6f4729",
    woodAccent: "#9a6b42",
    metalFrame: "#2b2f36",
    sofaFabric: "#cfc4b4",
    sofaAccent: "#b45309",
    rugColor: "#dfd4c3",
    bedLinen: "#f4efe6",
    cabinetColor: "#eae2d5",
    graniteColor: "#2e2d2b",
    marbleBase: "#f2eee6",
    marbleVein: "#d6cec0",
    floorWoodBase: "#9e734c",
    floorWoodGrain: "#7a5434",
    bathTile: "#cfd8dc",
    balconyTile: "#b5a692",
    brassAccent: "#d49a3a",
  },
  luxury_marble: {
    wallColor: "#f4f5f7",
    exteriorWallColor: "#d6dbe2",
    ceilingColor: "#ffffff",
    woodPrimary: "#333740",
    woodAccent: "#565e6d",
    metalFrame: "#1f242c",
    sofaFabric: "#d6d9df",
    sofaAccent: "#b08b4f",
    rugColor: "#e1e4e9",
    bedLinen: "#f8f9fa",
    cabinetColor: "#e6e8ec",
    graniteColor: "#20242a",
    marbleBase: "#f5f6f8",
    marbleVein: "#b8c0cc",
    floorWoodBase: "#7a6656",
    floorWoodGrain: "#5c4a3d",
    bathTile: "#dce3ea",
    balconyTile: "#adb3ba",
    brassAccent: "#c8a45d",
  },
  warm_minimal: {
    wallColor: "#f7f3ed",
    exteriorWallColor: "#e3dbd0",
    ceilingColor: "#fcfaf7",
    woodPrimary: "#8f6c4a",
    woodAccent: "#b89572",
    metalFrame: "#3b3532",
    sofaFabric: "#ddd4c8",
    sofaAccent: "#9a5b3c",
    rugColor: "#e8dfd2",
    bedLinen: "#faf7f2",
    cabinetColor: "#efe8dd",
    graniteColor: "#46403c",
    marbleBase: "#f1ece3",
    marbleVein: "#ddd3c4",
    floorWoodBase: "#ba946e",
    floorWoodGrain: "#9c7651",
    bathTile: "#dad6cf",
    balconyTile: "#b9afa0",
    brassAccent: "#b47d4d",
  },
};

export interface ProceduralTextureSet {
  marble: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  bathTile: THREE.CanvasTexture;
  balconyTile: THREE.CanvasTexture;
  granite: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function configureTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(theme: InteriorTheme): ProceduralTextureSet {
  const palette = THEME_PALETTES[theme];

  // 1. Marble / large-format vitrified tile
  const [mc, mctx] = makeCanvas(512);
  mctx.fillStyle = palette.marbleBase;
  mctx.fillRect(0, 0, 512, 512);
  mctx.strokeStyle = palette.marbleVein;
  for (let i = 0; i < 18; i++) {
    mctx.globalAlpha = 0.25 + (i % 4) * 0.08;
    mctx.lineWidth = 1 + (i % 3) * 1.4;
    mctx.beginPath();
    let x = (i * 47) % 512;
    let y = 0;
    mctx.moveTo(x, y);
    for (let s = 1; s <= 6; s++) {
      x += Math.sin(i * 1.7 + s * 1.1) * 44;
      y = (s / 6) * 512;
      mctx.lineTo(x, y);
    }
    mctx.stroke();
  }
  mctx.globalAlpha = 0.45;
  mctx.strokeStyle = "#b8b0a2";
  mctx.lineWidth = 2;
  // 2x2 tile grout lines
  mctx.strokeRect(1, 1, 254, 254);
  mctx.strokeRect(256, 1, 254, 254);
  mctx.strokeRect(1, 256, 254, 254);
  mctx.strokeRect(256, 256, 254, 254);
  const marble = configureTexture(mc, 0.55, 0.55, true);

  // 2. Oak / warm wood planks
  const [wc, wctx] = makeCanvas(512);
  wctx.fillStyle = palette.floorWoodBase;
  wctx.fillRect(0, 0, 512, 512);
  const plankCount = 8;
  const plankH = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    wctx.fillStyle = p % 2 === 0 ? palette.floorWoodBase : palette.floorWoodGrain;
    wctx.globalAlpha = p % 2 === 0 ? 0.3 : 0.16;
    wctx.fillRect(0, y0, 512, plankH);
    wctx.globalAlpha = 0.25;
    wctx.strokeStyle = palette.floorWoodGrain;
    wctx.lineWidth = 1.2;
    for (let g = 0; g < 6; g++) {
      const gy = y0 + 6 + g * ((plankH - 10) / 6);
      wctx.beginPath();
      wctx.moveTo(0, gy);
      wctx.bezierCurveTo(170, gy + Math.sin(p + g) * 4, 340, gy - Math.cos(p) * 3, 512, gy);
      wctx.stroke();
    }
    wctx.globalAlpha = 0.4;
    wctx.strokeStyle = "#4b3522";
    wctx.lineWidth = 1.5;
    wctx.beginPath();
    wctx.moveTo(0, y0);
    wctx.lineTo(512, y0);
    wctx.stroke();
    const jointX = ((p * 173 + 90) % 420) + 40;
    wctx.beginPath();
    wctx.moveTo(jointX, y0);
    wctx.lineTo(jointX, y0 + plankH);
    wctx.stroke();
  }
  const wood = configureTexture(wc, 0.7, 0.7, true);

  // 3. Anti-skid bathroom tile
  const [bc, bctx] = makeCanvas(256);
  bctx.fillStyle = palette.bathTile;
  bctx.fillRect(0, 0, 256, 256);
  bctx.strokeStyle = "#8a99a4";
  bctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const pos = i * 64;
    bctx.beginPath();
    bctx.moveTo(pos, 0);
    bctx.lineTo(pos, 256);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, pos);
    bctx.lineTo(256, pos);
    bctx.stroke();
  }
  const bathTile = configureTexture(bc, 0.9, 0.9, true);

  // 4. Outdoor balcony stone pavers
  const [sc, sctx] = makeCanvas(256);
  sctx.fillStyle = palette.balconyTile;
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const rx = (i * 73) % 256;
    const ry = (i * 139) % 256;
    sctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#5e5346";
    sctx.globalAlpha = 0.08;
    sctx.fillRect(rx, ry, 3, 3);
  }
  sctx.globalAlpha = 0.35;
  sctx.strokeStyle = "#6c6052";
  sctx.lineWidth = 3;
  sctx.strokeRect(2, 2, 124, 124);
  sctx.strokeRect(130, 2, 124, 124);
  sctx.strokeRect(2, 130, 124, 124);
  sctx.strokeRect(130, 130, 124, 124);
  const balconyTile = configureTexture(sc, 0.95, 0.95, true);

  // 5. Speckled granite / kitchen floor
  const [gc, gctx] = makeCanvas(256);
  gctx.fillStyle = palette.graniteColor;
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const rx = (i * 59) % 256;
    const ry = (i * 97) % 256;
    gctx.fillStyle = i % 3 === 0 ? "#b8b4ae" : i % 3 === 1 ? "#6f6b65" : "#181817";
    gctx.globalAlpha = 0.32;
    gctx.fillRect(rx, ry, 2, 2);
  }
  const granite = configureTexture(gc, 0.85, 0.85, true);

  // 6. Subtle plaster bump map for walls
  const [pc, pctx] = makeCanvas(256);
  pctx.fillStyle = "#808080";
  pctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const rx = (i * 41) % 256;
    const ry = (i * 83) % 256;
    pctx.fillStyle = i % 2 === 0 ? "#8d8d8d" : "#737373";
    pctx.fillRect(rx, ry, 2, 2);
  }
  const plasterBump = configureTexture(pc, 2, 2, false);

  return {
    marble,
    wood,
    bathTile,
    balconyTile,
    granite,
    plasterBump,
    dispose: () => {
      marble.dispose();
      wood.dispose();
      bathTile.dispose();
      balconyTile.dispose();
      granite.dispose();
      plasterBump.dispose();
    },
  };
}
