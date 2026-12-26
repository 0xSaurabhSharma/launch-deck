import * as THREE from "three";

const texLoader = new THREE.TextureLoader();
const pbrCache = new Map<string, THREE.Texture>();

function loadTex(url: string, repeatX: number, repeatY: number, isColor: boolean): THREE.Texture {
  const key = `${url}|${repeatX}|${repeatY}|${isColor ? 1 : 0}`;
  const cached = pbrCache.get(key);
  if (cached) return cached;

  const tex = texLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  pbrCache.set(key, tex);
  return tex;
}

export interface ScannedPbrMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

export function getScannedPbrMaps(
  id: "marble_01" | "herringbone_parquet" | "clay_plaster",
  repeatX: number,
  repeatY: number
): ScannedPbrMaps {
  const base = `/textures/${id}`;
  return {
    map: loadTex(`${base}/diff.jpg`, repeatX, repeatY, true),
    normalMap: loadTex(`${base}/nor.jpg`, repeatX, repeatY, false),
    roughnessMap: loadTex(`${base}/rough.jpg`, repeatX, repeatY, false),
  };
}
