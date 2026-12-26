import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { getWallMidpoint } from "@/lib/three/geometry-builder";
import type { ModelSlot } from "@/lib/three/model-library";
import { THEME_PALETTES, type ProceduralTextureSet } from "@/lib/three/textures";
import type { Opening, PlanGeometry, RoomZone, WallSegment } from "@/types/geometry";
import type { InteriorTheme } from "@/types/project";

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  roomId: string;
  label: string;
}

export interface LampLightAnchor {
  position: [number, number, number];
  color: string;
  intensityDay: number;
  intensityNight: number;
  distance: number;
}

export interface BuiltFurniture {
  group: THREE.Group;
  obstacles: ObstacleBox[];
  lampEmissiveMaterials: THREE.MeshStandardMaterial[];
  lampAnchors: LampLightAnchor[];
  fanRotors: THREE.Object3D[];
  modelSlots: ModelSlot[];
  dispose: () => void;
}

interface RoomBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  w: number;
  d: number;
  cx: number;
  cz: number;
}

function getRoomBounds(room: RoomZone): RoomBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of room.polygon) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    w: Math.max(0.5, maxX - minX),
    d: Math.max(0.5, maxZ - minZ),
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
  };
}

function isTooCloseToDoor(
  x: number,
  z: number,
  doors: Array<[number, number]>,
  clearance = 0.65
): boolean {
  for (const [dx, dz] of doors) {
    if (Math.hypot(x - dx, z - dz) < clearance) return true;
  }
  return false;
}

export function buildFurnitureGroup(
  plan: PlanGeometry,
  theme: InteriorTheme,
  textures: ProceduralTextureSet
): BuiltFurniture {
  const palette = THEME_PALETTES[theme];
  const group = new THREE.Group();
  group.name = "furniture_root";

  const obstacles: ObstacleBox[] = [];
  const lampAnchors: LampLightAnchor[] = [];
  const fanRotors: THREE.Object3D[] = [];
  const modelSlots: ModelSlot[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const lampEmissiveMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Rich PBR Materials
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.woodPrimary,
      bumpMap: textures.woodBump,
      bumpScale: 0.008,
      roughness: 0.42,
      metalness: 0.08,
    })
  );
  const woodLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.woodAccent,
      bumpMap: textures.woodBump,
      bumpScale: 0.006,
      roughness: 0.46,
      metalness: 0.05,
    })
  );
  const flutedMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.flutedWood,
      bumpMap: textures.flutedWoodBump,
      bumpScale: 0.032,
      roughness: 0.48,
      metalness: 0.06,
    })
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.metalFrame, roughness: 0.28, metalness: 0.82 })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#d5dce2", roughness: 0.16, metalness: 0.94 })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.brassAccent, roughness: 0.2, metalness: 0.92 })
  );
  const sofaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.sofaFabric,
      bumpMap: textures.fabricBump,
      bumpScale: 0.014,
      roughness: 0.88,
      metalness: 0.01,
    })
  );
  const cushionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.sofaAccent,
      bumpMap: textures.fabricBump,
      bumpScale: 0.016,
      roughness: 0.86,
      metalness: 0.01,
    })
  );
  const cushionAltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#3f5349",
      bumpMap: textures.fabricBump,
      bumpScale: 0.015,
      roughness: 0.88,
      metalness: 0.01,
    })
  );
  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.rug,
      bumpMap: textures.fabricBump,
      bumpScale: 0.018,
      roughness: 0.96,
      metalness: 0,
    })
  );
  const linenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.bedLinen,
      bumpMap: textures.fabricBump,
      bumpScale: 0.01,
      roughness: 0.92,
      metalness: 0,
    })
  );
  const marbleTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.marble,
      roughnessMap: textures.marbleRoughness,
      color: "#ffffff",
      roughness: 0.22,
      metalness: 0.1,
    })
  );
  const graniteMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.granite, roughness: 0.22, metalness: 0.14 })
  );
  const backsplashMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.backsplash, roughness: 0.28, metalness: 0.06 })
  );
  const cabinetMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.cabinetColor, roughness: 0.36, metalness: 0.06 })
  );
  const ceramicMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#fafbfc", roughness: 0.18, metalness: 0.08 })
  );
  const vaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#c99672", roughness: 0.45, metalness: 0.06 })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#9da6b0", roughness: 0.26, metalness: 0.85 })
  );
  const screenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.tvScene,
      emissive: new THREE.Color("#ffd090"),
      emissiveMap: textures.tvScene,
      emissiveIntensity: 0.32,
      roughness: 0.12,
      metalness: 0.2,
    })
  );
  lampEmissiveMaterials.push(screenMat);

  const artAMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.artworkA, roughness: 0.6 }));
  const artBMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.artworkB, roughness: 0.6 }));
  const potMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#a45e40", roughness: 0.72, metalness: 0.03 })
  );
  const ceramicPotMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#e6dfd4", roughness: 0.4, metalness: 0.05 })
  );
  const leafDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#2d5935", roughness: 0.68, metalness: 0.02 })
  );
  const leafMidMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#437544", roughness: 0.64, metalness: 0.02 })
  );
  const leafBrightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#5e9156", roughness: 0.62, metalness: 0.02 })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: "#d4eefc",
      transparent: true,
      opacity: 0.32,
      roughness: 0.05,
      clearcoat: 1,
      side: THREE.DoubleSide,
    })
  );
  const mirrorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#edf2f7", roughness: 0.05, metalness: 0.96 })
  );
  const lampShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fff3d6",
      emissive: new THREE.Color("#ffbe69"),
      emissiveIntensity: 0.5,
      roughness: 0.45,
    })
  );
  lampEmissiveMaterials.push(lampShadeMat);

  const wallMap = new Map<string, WallSegment>();
  plan.walls.forEach((w) => wallMap.set(w.id, w));

  const doorMidpoints: Array<[number, number]> = [];
  for (const op of plan.openings as Opening[]) {
    if (op.type === "window") continue;
    const w = wallMap.get(op.wallId);
    if (!w) continue;
    doorMidpoints.push(getWallMidpoint(w, op));
  }

  const addRoundedBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    radius = 0.04,
    castShadow = true
  ) => {
    const r = Math.min(radius, w * 0.25, h * 0.25, d * 0.25);
    const geo = trackGeo(new RoundedBoxGeometry(w, h, d, 3, r));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true
  ) => {
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addFramedArt = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
    mat: THREE.Material
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.036)), brassMat);
    frame.castShadow = true;
    const art = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), mat);
    art.position.z = 0.02;
    g.add(frame, art);
    parent.add(g);
  };

  const addVaseDecor = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const vase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.055, 0.085, 0.22, 16)),
      vaseMat
    );
    vase.position.y = 0.11;
    vase.castShadow = true;
    g.add(vase);
    parent.add(g);
    modelSlots.push({
      key: "brass_vase_01",
      position: [x, y, z],
      fitHeight: 0.26,
      fallbackObject: g,
    });
  };

  const addCoffeeBooks = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    addRoundedBox(parent, 0.26, 0.03, 0.2, x, y + 0.015, z, cushionAltMat, 0.005);
    addRoundedBox(parent, 0.22, 0.026, 0.17, x + 0.01, y + 0.042, z - 0.01, linenMat, 0.004);
  };

  const addPlant = (parent: THREE.Object3D, x: number, z: number, scale = 1, ceramic = false) => {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    p.scale.setScalar(scale);
    const pot = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.2, 0.14, 0.38, 16)),
      ceramic ? ceramicPotMat : potMat
    );
    pot.position.y = 0.19;
    pot.castShadow = true;
    p.add(pot);
    // Brass planter stand ring
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.01, 8, 20)), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.22;
    p.add(ring);

    const soil = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.185, 14)), woodMat);
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = 0.375;
    p.add(soil);

    // Multi-branch fiddle-leaf fig foliage
    const branchAngles = [0, 1.3, 2.5, 3.8, 5.0];
    branchAngles.forEach((ang, idx) => {
      const h = 0.42 + (idx % 3) * 0.14;
      const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.02, h, 6)), woodMat);
      stem.position.set(Math.cos(ang) * 0.06, 0.38 + h / 2, Math.sin(ang) * 0.06);
      stem.rotation.z = Math.cos(ang) * 0.22;
      stem.rotation.x = -Math.sin(ang) * 0.22;
      p.add(stem);

      const leaf = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.14 + (idx % 2) * 0.04, 10, 8)),
        idx % 3 === 0 ? leafDarkMat : idx % 3 === 1 ? leafMidMat : leafBrightMat
      );
      leaf.position.set(Math.cos(ang) * 0.16, 0.38 + h + 0.05, Math.sin(ang) * 0.16);
      leaf.scale.set(1.3, 0.52, 0.9);
      leaf.rotation.y = ang;
      leaf.castShadow = true;
      p.add(leaf);
    });
    const topCrown = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 10, 8)), leafBrightMat);
    topCrown.position.set(0, 1.04, 0);
    topCrown.scale.set(1.1, 0.65, 1.1);
    topCrown.castShadow = true;
    p.add(topCrown);

    parent.add(p);
    modelSlots.push({
      key: "potted_plant_02",
      position: [x, 0, z],
      rotationY: (x * 1.7 + z * 2.3) % (Math.PI * 2),
      fitHeight: 1.05 * scale,
      fallbackObject: p,
    });
  };

  const addCeilingFan = (parent: THREE.Object3D, x: number, z: number, ceilingH: number) => {
    const downRod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 10)), metalMat);
    downRod.position.set(x, ceilingH - 0.14, z);
    const canopy = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.06, 0.06, 14)), brassMat);
    canopy.position.set(x, ceilingH - 0.03, z);
    parent.add(downRod, canopy);

    const rotor = new THREE.Group();
    rotor.position.set(x, ceilingH - 0.28, z);
    const motor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.1, 0.09, 18)), brassMat);
    rotor.add(motor);
    for (let i = 0; i < 3; i++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.y = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(0.62, 0.018, 0.13, 2, 0.008)), woodMat);
      blade.position.set(0.38, 0, 0);
      blade.rotation.x = 0.08; // realistic blade pitch
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }
    const ledBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.075, 0.025, 16)), lampShadeMat);
    ledBase.position.y = -0.05;
    rotor.add(ledBase);

    parent.add(rotor);
    fanRotors.push(rotor);
  };

  const addLamp = (parent: THREE.Object3D, x: number, y: number, z: number, floorLamp = false) => {
    if (floorLamp) {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.21, 0.04, 18)), marbleTopMat);
      base.position.set(x, 0.02, z);
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.022, 1.56, 10)), brassMat);
      pole.position.set(x, 0.8, z);
      const shade = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.15, 0.24, 0.3, 18)),
        lampShadeMat
      );
      shade.position.set(x, 1.6, z);
      parent.add(base, pole, shade);
      lampAnchors.push({
        position: [x, 1.56, z],
        color: "#ffbe6b",
        intensityDay: 0.45,
        intensityNight: 8.5,
        distance: 7.0,
      });
    } else {
      const base = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 14, 12)), ceramicPotMat);
      base.scale.set(1, 0.85, 1);
      base.position.set(x, y + 0.075, z);
      const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.032, 0.07, 10)), brassMat);
      collar.position.set(x, y + 0.16, z);
      const shade = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.1, 0.145, 0.2, 16)),
        lampShadeMat
      );
      shade.position.set(x, y + 0.27, z);
      parent.add(base, collar, shade);
      lampAnchors.push({
        position: [x, y + 0.3, z],
        color: "#ffbf70",
        intensityDay: 0.3,
        intensityNight: 4.8,
        distance: 4.8,
      });
    }
  };

  const pushObstacle = (
    roomId: string,
    label: string,
    cx: number,
    cz: number,
    w: number,
    d: number
  ) => {
    obstacles.push({
      roomId,
      label,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
    });
  };

  for (const room of plan.rooms) {
    const b = getRoomBounds(room);
    const roomGroup = new THREE.Group();
    roomGroup.name = `furn_${room.id}`;
    group.add(roomGroup);

    if (room.type === "LIVING") {
      const scale = Math.min(1.06, Math.max(0.76, Math.min(b.w / 5.0, b.d / 3.9)));
      const westX = b.minX + 0.68 * scale;
      const centerZ = b.cz - 0.12 * scale;

      // Patterned woven area rug
      addBox(roomGroup, 2.7 * scale, 0.016, 2.2 * scale, westX + 1.15 * scale, 0.009, centerZ + 0.08, rugMat, false);

      // Plush rounded L-shaped sectional sofa (swapped live with real CC0 Poly Haven sofa_03!)
      const sofaX = westX;
      const sofaD = 2.48 * scale;
      const sofaW = 0.88 * scale;
      const sofaFallback = new THREE.Group();
      roomGroup.add(sofaFallback);
      // Timber plinth base + 4 tapered legs
      addRoundedBox(sofaFallback, sofaW, 0.11, sofaD, sofaX, 0.14, centerZ, woodMat, 0.02);
      const legOffsets: Array<[number, number]> = [
        [-sofaW * 0.38, -sofaD * 0.44],
        [sofaW * 0.38, -sofaD * 0.44],
        [-sofaW * 0.38, sofaD * 0.44],
        [sofaW * 0.38, sofaD * 0.44],
      ];
      legOffsets.forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.015, 0.12, 8)), brassMat);
        leg.position.set(sofaX + lx, 0.06, centerZ + lz);
        sofaFallback.add(leg);
      });
      // Segmented plush seat cushions (3 segments!)
      const segD = (sofaD - 0.16) / 3;
      for (let i = 0; i < 3; i++) {
        const sz = centerZ - sofaD / 2 + 0.08 + segD * (i + 0.5);
        addRoundedBox(sofaFallback, sofaW - 0.06, 0.21, segD - 0.02, sofaX + 0.02, 0.3, sz, sofaMat, 0.05);
        addRoundedBox(sofaFallback, 0.2, 0.42, segD - 0.03, sofaX - sofaW / 2 + 0.14, 0.57, sz, sofaMat, 0.055);
      }
      // Rounded armrests
      addRoundedBox(sofaFallback, sofaW, 0.42, 0.14, sofaX, 0.41, centerZ + sofaD / 2 + 0.02, sofaMat, 0.05);
      // Chaise lounge return
      addRoundedBox(sofaFallback, 1.38 * scale, 0.2, 0.78 * scale, sofaX + 0.6 * scale, 0.29, centerZ - sofaD / 2 + 0.39 * scale, sofaMat, 0.055);
      addRoundedBox(sofaFallback, 1.38 * scale, 0.1, 0.78 * scale, sofaX + 0.6 * scale, 0.14, centerZ - sofaD / 2 + 0.39 * scale, woodMat, 0.02);
      // Accent throw cushions
      addRoundedBox(sofaFallback, 0.14, 0.34, 0.38, sofaX - 0.16, 0.56, centerZ - sofaD * 0.34, cushionMat, 0.055).rotation.y = 0.2;
      addRoundedBox(sofaFallback, 0.14, 0.32, 0.36, sofaX - 0.14, 0.55, centerZ - 0.05, cushionAltMat, 0.055).rotation.y = -0.15;
      addRoundedBox(sofaFallback, 0.14, 0.34, 0.38, sofaX - 0.16, 0.56, centerZ + sofaD * 0.32, cushionMat, 0.055).rotation.y = -0.22;
      modelSlots.push({
        key: "sofa_03",
        position: [sofaX + 0.08, 0, centerZ],
        rotationY: Math.PI / 2,
        fitWidth: sofaD * 0.96,
        fallbackObject: sofaFallback,
      });
      pushObstacle(room.id, "sofa_main", sofaX, centerZ, sofaW + 0.1, sofaD + 0.1);

      // Designer accent armchair angled near sofa for a lived-in architectural living layout
      if (b.w >= 4.4) {
        modelSlots.push({
          key: "modern_arm_chair_01",
          position: [sofaX + 1.15 * scale, 0, centerZ - 1.12 * scale],
          rotationY: Math.PI * 0.22,
          fitHeight: 0.82 * scale,
        });
      }

      // Framed modern Indian gallery art behind sofa on West wall
      addFramedArt(roomGroup, 1.25 * scale, 0.85 * scale, b.minX + 0.1, 1.65, centerZ, Math.PI / 2, artAMat);

      // Sculptural coffee table (swapped live with Poly Haven modern_coffee_table_01!)
      const ctX = sofaX + 1.18 * scale;
      const ctZ = centerZ + 0.22 * scale;
      const ctFallback = new THREE.Group();
      roomGroup.add(ctFallback);
      const ctTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.48 * scale, 0.48 * scale, 0.042, 32)), marbleTopMat);
      ctTop.position.set(ctX, 0.39, ctZ);
      ctTop.castShadow = true;
      ctTop.receiveShadow = true;
      const ctRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.48 * scale, 0.015, 10, 32)), brassMat);
      ctRim.rotation.x = Math.PI / 2;
      ctRim.position.set(ctX, 0.39, ctZ);
      const ctPed = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18 * scale, 0.24 * scale, 0.36, 20)), flutedMat);
      ctPed.position.set(ctX, 0.18, ctZ);
      ctPed.castShadow = true;
      ctFallback.add(ctTop, ctRim, ctPed);
      modelSlots.push({
        key: "modern_coffee_table_01",
        position: [ctX, 0, ctZ],
        rotationY: 0,
        fitWidth: 1.05 * scale,
        fallbackObject: ctFallback,
      });
      addVaseDecor(roomGroup, ctX - 0.14, 0.44, ctZ - 0.06);
      addCoffeeBooks(roomGroup, ctX + 0.14, 0.44, ctZ + 0.1);
      pushObstacle(room.id, "coffee_table", ctX, ctZ, 0.96 * scale, 0.96 * scale);

      // Fluted Walnut TV Feature Wall + Soundbar + Designer Cabinet + 4K TV
      const tvX = b.maxX - 0.34;
      const tvZ = b.minZ + Math.min(1.48, b.d * 0.38);
      if (!isTooCloseToDoor(tvX, tvZ, doorMidpoints, 0.52)) {
        addBox(roomGroup, 0.06, 2.35, 2.05 * scale, b.maxX - 0.11, 1.32, tvZ, flutedMat);
        const tvConsoleFallback = new THREE.Group();
        roomGroup.add(tvConsoleFallback);
        addRoundedBox(tvConsoleFallback, 0.42, 0.36, 1.95 * scale, tvX, 0.38, tvZ, woodMat, 0.025);
        addBox(tvConsoleFallback, 0.02, 0.02, 1.2 * scale, tvX - 0.22, 0.4, tvZ, brassMat);
        modelSlots.push({
          key: "modern_wooden_cabinet",
          position: [tvX, 0, tvZ],
          rotationY: -Math.PI / 2,
          fitWidth: 1.85 * scale,
          fallbackObject: tvConsoleFallback,
        });
        // TV bezel & cinematic glowing display
        addBox(roomGroup, 0.055, 0.98, 1.72 * scale, b.maxX - 0.17, 1.34, tvZ, metalMat);
        const screen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.62 * scale, 0.9)), screenMat);
        screen.position.set(b.maxX - 0.2, 1.34, tvZ);
        screen.rotation.y = -Math.PI / 2;
        roomGroup.add(screen);
        // Soundbar below TV
        addRoundedBox(roomGroup, 0.09, 0.065, 0.96 * scale, b.maxX - 0.22, 0.72, tvZ, metalMat, 0.015);
        pushObstacle(room.id, "tv_console", tvX, tvZ, 0.46, 2.0 * scale);
      }

      // Floor lamp, ceramic fiddle-leaf figs & ceiling fan
      addLamp(roomGroup, b.minX + 0.52, 0, b.maxZ - 0.58, true);
      addPlant(roomGroup, b.maxX - 0.6, b.minZ + 0.5, 1.0, true);
      addCeilingFan(roomGroup, b.cx - 0.25, b.minZ + b.d * 0.42, plan.ceilingHeightM);

      // 4-6 seater dining table with rounded-back upholstered chairs & brass pendant
      if (b.w >= 4.3 && b.d >= 3.5) {
        const dtX = b.minX + b.w * 0.58;
        const dtZ = b.maxZ - 0.95;
        if (!isTooCloseToDoor(dtX, dtZ, doorMidpoints, 0.62)) {
          addRoundedBox(roomGroup, 1.54, 0.055, 0.88, dtX, 0.75, dtZ, marbleTopMat, 0.02);
          [-0.56, 0.56].forEach((ox) => {
            [-0.28, 0.28].forEach((oz) => {
              const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.02, 0.74, 10)), woodMat);
              leg.position.set(dtX + ox, 0.37, dtZ + oz);
              leg.castShadow = true;
              roomGroup.add(leg);
            });
          });
          addVaseDecor(roomGroup, dtX, 0.78, dtZ);

          // 4 real sculpted dining chairs (Poly Haven dining_chair_02!)
          for (const side of [-1, 1]) {
            for (const col of [-0.38, 0.38]) {
              const chairFb = new THREE.Group();
              roomGroup.add(chairFb);
              addRoundedBox(chairFb, 0.42, 0.07, 0.42, dtX + col, 0.46, dtZ + side * 0.48, cushionAltMat, 0.03);
              addRoundedBox(chairFb, 0.4, 0.36, 0.065, dtX + col, 0.69, dtZ + side * 0.67, sofaMat, 0.028);
              [-0.15, 0.15].forEach((lx) => {
                [-0.15, 0.15].forEach((lz) => {
                  const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.012, 0.45, 8)), brassMat);
                  leg.position.set(dtX + col + lx, 0.225, dtZ + side * 0.48 + lz);
                  chairFb.add(leg);
                });
              });
              modelSlots.push({
                key: "dining_chair_02",
                position: [dtX + col, 0, dtZ + side * 0.52],
                rotationY: side === -1 ? 0 : Math.PI,
                fitHeight: 0.84,
                fallbackObject: chairFb,
              });
            }
          }
          // Real sculpted pendant ceiling lamp hanging over dining table!
          const lampFb = new THREE.Group();
          roomGroup.add(lampFb);
          const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.95, 6)), metalMat);
          cord.position.set(dtX, plan.ceilingHeightM - 0.48, dtZ);
          const dome = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 0.14, 24)), brassMat);
          dome.position.set(dtX, plan.ceilingHeightM - 0.98, dtZ);
          const glow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 14, 10)), lampShadeMat);
          glow.position.set(dtX, plan.ceilingHeightM - 1.04, dtZ);
          lampFb.add(cord, dome, glow);
          modelSlots.push({
            key: "modern_ceiling_lamp_01",
            position: [dtX, plan.ceilingHeightM - 0.02, dtZ],
            fitHeight: 1.05,
            hangFromTop: true,
            fallbackObject: lampFb,
          });

          pushObstacle(room.id, "dining_set", dtX, dtZ, 1.56, 1.2);
        }
      }

      lampAnchors.push({
        position: [b.cx, plan.ceilingHeightM - 0.38, b.cz],
        color: "#ffd9a0",
        intensityDay: 0.75,
        intensityNight: 10.5,
        distance: 10.0,
      });
    } else if (room.type === "DINING") {
      const s = Math.min(1, Math.min(b.w / 2.8, b.d / 2.4));
      addRoundedBox(roomGroup, 1.8 * s, 0.06, 0.95 * s, b.cx, 0.74, b.cz, marbleTopMat, 0.025);
      addVaseDecor(roomGroup, b.cx, 0.77, b.cz);
      pushObstacle(room.id, "dining_table", b.cx, b.cz, 1.8 * s, 1.1 * s);
      lampAnchors.push({
        position: [b.cx, plan.ceilingHeightM - 0.45, b.cz],
        color: "#ffd599",
        intensityDay: 0.5,
        intensityNight: 7.0,
        distance: 6.5,
      });
    } else if (room.type === "MASTER_BED" || room.type === "BEDROOM") {
      const isMaster = room.type === "MASTER_BED";
      const bedW = Math.min(isMaster ? 1.88 : 1.56, b.w - 1.1);
      const bedL = Math.min(isMaster ? 2.08 : 1.92, b.d - 0.95);
      const northClear = b.d >= 3.2;

      if (northClear) {
        const bx = b.cx + (isMaster ? 0.32 : 0);
        const bz = b.minZ + 0.2 + bedL / 2;

        // Rug under bed foot
        addBox(roomGroup, Math.min(2.6, b.w - 0.8), 0.015, Math.min(1.65, b.d - 1.2), bx, 0.008, bz + 0.42, rugMat, false);

        // Tall fluted upholstered channel headboard panel
        addBox(roomGroup, bedW + 0.85, 1.65, 0.06, bx, 0.83, b.minZ + 0.14, flutedMat);
        addRoundedBox(roomGroup, bedW + 0.22, 1.12, 0.13, bx, 0.62, b.minZ + 0.2, cushionMat, 0.05);

        // Timber frame + plush rounded mattress + folded duvet + accent throw runner
        addRoundedBox(roomGroup, bedW + 0.12, 0.26, bedL + 0.08, bx, 0.14, bz, woodMat, 0.03);
        addRoundedBox(roomGroup, bedW, 0.26, bedL, bx, 0.39, bz, linenMat, 0.055);
        addRoundedBox(roomGroup, bedW + 0.02, 0.075, bedL * 0.36, bx, 0.535, bz + bedL * 0.28, isMaster ? cushionAltMat : cushionMat, 0.03);

        // 4 Layered Plump Pillows (2 tall euro shams + 2 front pillows)
        [-1, 1].forEach((side) => {
          addRoundedBox(roomGroup, bedW * 0.36, 0.24, 0.24, bx + side * bedW * 0.24, 0.64, bz - bedL * 0.36, linenMat, 0.06);
          addRoundedBox(roomGroup, bedW * 0.3, 0.16, 0.32, bx + side * bedW * 0.24, 0.58, bz - bedL * 0.25, cushionMat, 0.05);
        });

        // Framed art above headboard
        addFramedArt(roomGroup, 0.95, 0.62, bx, 1.98, b.minZ + 0.16, 0, artBMat);

        pushObstacle(room.id, "bed", bx, bz, bedW + 0.12, bedL + 0.12);

        // Rounded wooden bedside tables + sculpted ceramic lamps
        for (const side of [-1, 1]) {
          const sx = bx + side * (bedW / 2 + 0.36);
          const sz = b.minZ + 0.42;
          if (sx > b.minX + 0.22 && sx < b.maxX - 0.22 && !isTooCloseToDoor(sx, sz, doorMidpoints, 0.42)) {
            addRoundedBox(roomGroup, 0.48, 0.46, 0.42, sx, 0.23, sz, woodMat, 0.025);
            addBox(roomGroup, 0.34, 0.015, 0.02, sx, 0.34, sz + 0.215, brassMat);
            addLamp(roomGroup, sx, 0.46, sz, false);
          }
        }

        // Floor-to-ceiling sliding mirrored wardrobe
        if (b.w >= 3.2) {
          const wx = b.minX + 0.36;
          const wz = b.cz - 0.12;
          const wl = Math.min(2.2, b.d - 1.25);
          if (!isTooCloseToDoor(wx, wz, doorMidpoints, 0.6)) {
            addBox(roomGroup, 0.58, 2.35, wl, wx, 1.175, wz, cabinetMat);
            addBox(roomGroup, 0.6, 0.06, wl, wx, 2.36, wz, woodMat);
            addBox(roomGroup, 0.02, 2.08, wl * 0.44, wx + 0.295, 1.14, wz - wl * 0.24, mirrorMat);
            addBox(roomGroup, 0.02, 0.45, 0.025, wx + 0.3, 1.1, wz + wl * 0.06, brassMat);
            pushObstacle(room.id, "wardrobe", wx, wz, 0.62, wl);
          }
        }

        if (isMaster) {
          addPlant(roomGroup, b.maxX - 0.52, b.maxZ - 0.55, 0.85, true);
          addCeilingFan(roomGroup, bx, bz + 0.25, plan.ceilingHeightM);
        }
      } else {
        const bx = b.maxX - 0.2 - bedL / 2;
        const bz = b.cz + 0.12;
        addRoundedBox(roomGroup, bedL, 0.26, bedW, bx, 0.14, bz, woodMat, 0.03);
        addRoundedBox(roomGroup, bedL - 0.06, 0.24, bedW - 0.06, bx, 0.38, bz, linenMat, 0.05);
        addRoundedBox(roomGroup, bedL * 0.34, 0.06, bedW, bx - bedL * 0.26, 0.52, bz, cushionMat, 0.025);
        addRoundedBox(roomGroup, 0.12, 1.08, bedW + 0.12, b.maxX - 0.18, 0.54, bz, cushionAltMat, 0.045);
        addRoundedBox(roomGroup, 0.3, 0.16, bedW * 0.34, b.maxX - 0.48, 0.56, bz - bedW * 0.22, linenMat, 0.05);
        addRoundedBox(roomGroup, 0.3, 0.16, bedW * 0.34, b.maxX - 0.48, 0.56, bz + bedW * 0.22, linenMat, 0.05);
        pushObstacle(room.id, "bed_compact", bx, bz, bedL, bedW);
      }

      lampAnchors.push({
        position: [b.cx, plan.ceilingHeightM - 0.38, b.cz],
        color: "#ffd69c",
        intensityDay: 0.55,
        intensityNight: 7.2,
        distance: 7.5,
      });
    } else if (room.type === "KITCHEN") {
      const depth = 0.62;
      const westLen = Math.max(1.2, b.d - 0.36);

      // West modular lower + granite top + backsplash + upper cabinets + under-cabinet LED
      addBox(roomGroup, depth, 0.85, westLen, b.minX + depth / 2 + 0.12, 0.425, b.cz, cabinetMat);
      addBox(roomGroup, depth + 0.04, 0.055, westLen + 0.02, b.minX + depth / 2 + 0.12, 0.875, b.cz, graniteMat);
      addBox(roomGroup, 0.03, 0.65, westLen, b.minX + 0.13, 1.23, b.cz, backsplashMat, false);
      addBox(roomGroup, 0.36, 0.74, westLen * 0.84, b.minX + 0.3, 1.94, b.cz, woodLightMat);
      addBox(roomGroup, 0.04, 0.02, westLen * 0.78, b.minX + 0.44, 1.56, b.cz, lampShadeMat, false);

      // 3-burner glass hob + chimney range hood overhead!
      addRoundedBox(roomGroup, 0.44, 0.024, 0.68, b.minX + depth / 2 + 0.12, 0.91, b.cz - 0.25, metalMat, 0.008);
      addBox(roomGroup, 0.44, 0.16, 0.68, b.minX + 0.36, 1.72, b.cz - 0.25, steelMat);
      addBox(roomGroup, 0.22, 0.68, 0.22, b.minX + 0.26, 2.14, b.cz - 0.25, steelMat);

      // South wing + under-mount sink + curved gooseneck chrome faucet
      const southLen = Math.max(1.0, b.w - depth - 0.28);
      addBox(roomGroup, southLen, 0.85, depth, b.minX + depth + 0.12 + southLen / 2, 0.425, b.maxZ - depth / 2 - 0.12, cabinetMat);
      addBox(roomGroup, southLen + 0.02, 0.055, depth + 0.04, b.minX + depth + 0.12 + southLen / 2, 0.875, b.maxZ - depth / 2 - 0.12, graniteMat);
      addBox(roomGroup, 0.56, 0.03, 0.4, b.cx + 0.2, 0.91, b.maxZ - depth / 2 - 0.12, steelMat);
      // Curved faucet neck
      const faucet = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.018, 0.28, 10)), chromeMat);
      faucet.position.set(b.cx + 0.2, 1.04, b.maxZ - 0.2);
      const spout = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 10)), chromeMat);
      spout.rotation.x = Math.PI / 2;
      spout.position.set(b.cx + 0.2, 1.18, b.maxZ - 0.28);
      roomGroup.add(faucet, spout);

      // Tall double-door matte steel fridge with chrome pulls
      const fx = b.maxX - 0.42;
      const fz = b.minZ + 0.56;
      if (!isTooCloseToDoor(fx, fz, doorMidpoints, 0.42)) {
        addRoundedBox(roomGroup, 0.68, 1.88, 0.72, fx, 0.94, fz, steelMat, 0.03);
        addBox(roomGroup, 0.02, 0.95, 0.03, fx - 0.35, 1.22, fz - 0.04, chromeMat);
        addBox(roomGroup, 0.02, 0.95, 0.03, fx - 0.35, 1.22, fz + 0.04, chromeMat);
        pushObstacle(room.id, "fridge", fx, fz, 0.72, 0.74);
      }

      pushObstacle(room.id, "counter_w", b.minX + depth / 2 + 0.12, b.cz, depth, westLen);
      pushObstacle(room.id, "counter_s", b.cx, b.maxZ - depth / 2 - 0.12, b.w - 0.2, depth);
      lampAnchors.push({
        position: [b.cx, plan.ceilingHeightM - 0.35, b.cz],
        color: "#ffe4bc",
        intensityDay: 0.5,
        intensityNight: 6.2,
        distance: 6.0,
      });
    } else if (room.type === "BATHROOM") {
      const vx = b.maxX - 0.36;
      const vz = b.minZ + 0.48;
      if (!isTooCloseToDoor(vx, vz, doorMidpoints, 0.38)) {
        addRoundedBox(roomGroup, 0.5, 0.48, 0.74, vx, 0.56, vz, woodMat, 0.025);
        addBox(roomGroup, 0.52, 0.05, 0.76, vx, 0.82, vz, marbleTopMat);
        // Sculpted vessel sink basin
        const basin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.13, 0.12, 20)), ceramicMat);
        basin.position.set(vx, 0.9, vz);
        roomGroup.add(basin);
        // Sculpted backlit circular halo LED mirror!
        const halo = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.41, 0.41, 0.028, 36)), lampShadeMat);
        halo.rotation.z = Math.PI / 2;
        halo.position.set(b.maxX - 0.135, 1.52, vz);
        const mirrorDisk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.036, 36)), mirrorMat);
        mirrorDisk.rotation.z = Math.PI / 2;
        mirrorDisk.position.set(b.maxX - 0.145, 1.52, vz);
        roomGroup.add(halo, mirrorDisk);
      }
      // Rain shower column + glass partition
      addBox(roomGroup, Math.min(0.88, b.w * 0.46), 2.08, 0.028, b.maxX - 0.52, 1.04, b.maxZ - 0.92, glassMat, false);
      const showerPipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.6, 8)), chromeMat);
      showerPipe.position.set(b.maxX - 0.22, 1.45, b.maxZ - 0.36);
      const showerHead = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 18)), chromeMat);
      showerHead.position.set(b.maxX - 0.42, 2.24, b.maxZ - 0.36);
      roomGroup.add(showerPipe, showerHead);

      // Modern WC
      const tx = b.minX + 0.42;
      const tz = b.maxZ - 0.42;
      addRoundedBox(roomGroup, 0.42, 0.4, 0.56, tx, 0.22, tz, ceramicMat, 0.08);
      addRoundedBox(roomGroup, 0.38, 0.42, 0.2, tx, 0.54, b.maxZ - 0.22, ceramicMat, 0.04);
    } else if (room.type === "BALCONY") {
      const leftX = b.cx - Math.min(1.05, b.w * 0.22);
      const rightX = b.cx + Math.min(1.05, b.w * 0.22);
      const cz = b.minZ + Math.min(0.68, b.d * 0.46);
      for (const xPos of [leftX, rightX]) {
        const chairFb = new THREE.Group();
        roomGroup.add(chairFb);
        addRoundedBox(chairFb, 0.62, 0.09, 0.58, xPos, 0.36, cz, woodLightMat, 0.02);
        addRoundedBox(chairFb, 0.56, 0.1, 0.52, xPos, 0.44, cz, linenMat, 0.04);
        addRoundedBox(chairFb, 0.56, 0.38, 0.1, xPos, 0.64, cz - 0.23, cushionMat, 0.045);
        [-0.26, 0.26].forEach((lx) => {
          [-0.24, 0.24].forEach((lz) => {
            const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.016, 0.36, 8)), woodMat);
            leg.position.set(xPos + lx, 0.18, cz + lz);
            chairFb.add(leg);
          });
        });
        modelSlots.push({
          key: "mid_century_lounge_chair",
          position: [xPos, 0, cz],
          rotationY: xPos < b.cx ? Math.PI * 0.18 : -Math.PI * 0.18,
          fitHeight: 0.78,
          fallbackObject: chairFb,
        });
      }
      const teaTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 24)), marbleTopMat);
      teaTop.position.set(b.cx, 0.48, cz);
      const teaLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.15, 0.46, 14)), brassMat);
      teaLeg.position.set(b.cx, 0.23, cz);
      roomGroup.add(teaTop, teaLeg);
      modelSlots.push({
        key: "brass_diya_lantern",
        position: [b.cx, 0.5, cz],
        fitHeight: 0.28,
      });
      pushObstacle(room.id, "balcony_table", b.cx, cz, 0.62, 0.62);

      addPlant(roomGroup, b.minX + 0.44, b.minZ + 0.44, 0.92, false);
      addPlant(roomGroup, b.maxX - 0.44, b.minZ + 0.44, 0.92, false);
    } else if (room.type === "ENTRY" || room.type === "POOJA") {
      const cx = room.type === "POOJA" ? b.cx : b.minX + 0.34;
      const cz = room.type === "POOJA" ? b.maxZ - 0.36 : b.cz;
      addBox(roomGroup, room.type === "POOJA" ? 0.9 : 0.06, 2.0, room.type === "POOJA" ? 0.06 : 1.0, cx, 1.05, cz, flutedMat);
      addRoundedBox(
        roomGroup,
        room.type === "POOJA" ? 0.88 : 0.38,
        0.82,
        room.type === "POOJA" ? 0.42 : 0.98,
        cx,
        0.41,
        cz,
        woodMat,
        0.025
      );
      addLamp(roomGroup, cx, 0.82, cz, false);
      modelSlots.push({
        key: "brass_diya_lantern",
        position: [cx, 0.82, cz + (room.type === "POOJA" ? 0 : 0.24)],
        fitHeight: 0.24,
      });
      if (room.type === "ENTRY") {
        addPlant(roomGroup, b.maxX - 0.42, b.maxZ - 0.46, 0.78, true);
      }
    }
  }

  return {
    group,
    obstacles,
    lampEmissiveMaterials,
    lampAnchors,
    fanRotors,
    modelSlots,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
