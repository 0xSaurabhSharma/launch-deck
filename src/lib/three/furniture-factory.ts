import * as THREE from "three";
import { getWallMidpoint } from "@/lib/three/geometry-builder";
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

  // Shared PBR Materials
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.woodPrimary, roughness: 0.45, metalness: 0.08 })
  );
  const woodLightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.woodAccent, roughness: 0.5, metalness: 0.04 })
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.metalFrame, roughness: 0.3, metalness: 0.78 })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.brassAccent, roughness: 0.22, metalness: 0.9 })
  );
  const sofaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.sofaFabric, roughness: 0.88, metalness: 0.02 })
  );
  const cushionMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.sofaAccent, roughness: 0.85, metalness: 0.02 })
  );
  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.rugColor, roughness: 0.96, metalness: 0 })
  );
  const linenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.bedLinen, roughness: 0.9, metalness: 0 })
  );
  const marbleTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.marble,
      color: "#ffffff",
      roughness: 0.16,
      metalness: 0.1,
    })
  );
  const graniteMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.granite, roughness: 0.24, metalness: 0.12 })
  );
  const cabinetMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.cabinetColor, roughness: 0.42, metalness: 0.05 })
  );
  const ceramicMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#f6f7f9", roughness: 0.2, metalness: 0.08 })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#adb5bd", roughness: 0.28, metalness: 0.82 })
  );
  const screenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#0b0f17", roughness: 0.15, metalness: 0.3 })
  );
  const potMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#9c563a", roughness: 0.78, metalness: 0.02 })
  );
  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#3d6b46", roughness: 0.72, metalness: 0.02 })
  );
  const leafBrightMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#528255", roughness: 0.68, metalness: 0.02 })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: "#d4eefc",
      transparent: true,
      opacity: 0.34,
      roughness: 0.06,
      clearcoat: 1,
      side: THREE.DoubleSide,
    })
  );
  const mirrorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#e5ecf2", roughness: 0.08, metalness: 0.92 })
  );
  const lampShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fff2d4",
      emissive: new THREE.Color("#ffb85c"),
      emissiveIntensity: 0.45,
      roughness: 0.5,
    })
  );
  lampEmissiveMaterials.push(lampShadeMat);

  const wallMap = new Map<string, WallSegment>();
  plan.walls.forEach((w) => wallMap.set(w.id, w));

  // Precompute all floor-level door/arch/slider midpoints for clearance buffer
  const doorMidpoints: Array<[number, number]> = [];
  for (const op of plan.openings as Opening[]) {
    if (op.type === "window") continue;
    const w = wallMap.get(op.wallId);
    if (!w) continue;
    doorMidpoints.push(getWallMidpoint(w, op));
  }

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

  const addPlant = (parent: THREE.Object3D, x: number, z: number, scale = 1) => {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    p.scale.setScalar(scale);
    const pot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.13, 0.34, 12)), potMat);
    pot.position.y = 0.17;
    pot.castShadow = true;
    p.add(pot);
    const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.03, 0.5, 6)), woodMat);
    stem.position.y = 0.55;
    p.add(stem);
    const leafGeo = trackGeo(new THREE.SphereGeometry(0.19, 10, 8));
    const offsets: Array<[number, number, number, number]> = [
      [0, 0.92, 0, 1.0],
      [-0.14, 0.78, 0.08, 0.8],
      [0.14, 0.8, -0.08, 0.85],
      [0.08, 0.72, 0.14, 0.72],
      [-0.08, 0.75, -0.14, 0.72],
    ];
    offsets.forEach(([lx, ly, lz, s], idx) => {
      const m = new THREE.Mesh(leafGeo, idx % 2 === 0 ? leafMat : leafBrightMat);
      m.position.set(lx, ly, lz);
      m.scale.set(s, s * 1.15, s);
      m.castShadow = true;
      p.add(m);
    });
    parent.add(p);
  };

  const addLamp = (parent: THREE.Object3D, x: number, y: number, z: number, floorLamp = false) => {
    if (floorLamp) {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 16)), brassMat);
      base.position.set(x, 0.02, z);
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.022, 1.48, 8)), brassMat);
      pole.position.set(x, 0.76, z);
      const shade = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 0.28, 16, 1, false)),
        lampShadeMat
      );
      shade.position.set(x, 1.54, z);
      parent.add(base, pole, shade);
      lampAnchors.push({
        position: [x, 1.52, z],
        color: "#ffbe6b",
        intensityDay: 0.4,
        intensityNight: 7.5,
        distance: 6.5,
      });
    } else {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.04, 12)), brassMat);
      base.position.set(x, y + 0.02, z);
      const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.025, 0.18, 8)), brassMat);
      neck.position.set(x, y + 0.12, z);
      const shade = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 0.2, 14)),
        lampShadeMat
      );
      shade.position.set(x, y + 0.26, z);
      parent.add(base, neck, shade);
      lampAnchors.push({
        position: [x, y + 0.28, z],
        color: "#ffbf70",
        intensityDay: 0.25,
        intensityNight: 4.2,
        distance: 4.5,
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
      // Scale comfortably to fit smaller or grand living rooms
      const scale = Math.min(1.08, Math.max(0.75, Math.min(b.w / 5.0, b.d / 3.9)));
      const westX = b.minX + 0.65 * scale;
      const centerZ = b.cz - 0.1 * scale;

      // Woven area rug
      addBox(roomGroup, 2.5 * scale, 0.018, 1.9 * scale, westX + 1.1 * scale, 0.01, centerZ + 0.1, rugMat, false);

      // L-shaped sofa along west side facing East toward TV console
      const sofaX = westX;
      const sofaD = 2.4 * scale;
      const sofaW = 0.85 * scale;
      addBox(roomGroup, sofaW, 0.42, sofaD, sofaX, 0.21, centerZ, sofaMat);
      addBox(roomGroup, 0.18, 0.72, sofaD, sofaX - sofaW / 2 + 0.09, 0.42, centerZ, sofaMat);
      // Chaise return
      addBox(roomGroup, 1.35 * scale, 0.42, 0.78 * scale, sofaX + 0.55 * scale, 0.21, centerZ - sofaD / 2 + 0.39 * scale, sofaMat);
      // Throw cushions
      addBox(roomGroup, 0.14, 0.32, 0.38, sofaX - 0.18, 0.58, centerZ - 0.65 * scale, cushionMat);
      addBox(roomGroup, 0.14, 0.32, 0.38, sofaX - 0.18, 0.58, centerZ + 0.55 * scale, cushionMat);
      pushObstacle(room.id, "sofa_main", sofaX, centerZ, sofaW + 0.08, sofaD + 0.08);

      // Marble coffee table
      const ctX = sofaX + 1.15 * scale;
      const ctZ = centerZ + 0.18 * scale;
      addBox(roomGroup, 0.68 * scale, 0.05, 1.18 * scale, ctX, 0.39, ctZ, marbleTopMat);
      addBox(roomGroup, 0.52 * scale, 0.36, 0.9 * scale, ctX, 0.18, ctZ, brassMat);
      pushObstacle(room.id, "coffee_table", ctX, ctZ, 0.7 * scale, 1.2 * scale);

      // TV Console along East wall (shifted clear of hallway arch)
      const tvX = b.maxX - 0.34;
      const tvZ = b.minZ + Math.min(1.45, b.d * 0.38);
      if (!isTooCloseToDoor(tvX, tvZ, doorMidpoints, 0.55)) {
        addBox(roomGroup, 0.42, 0.46, 1.8 * scale, tvX, 0.23, tvZ, woodMat);
        addBox(roomGroup, 0.06, 0.92, 1.55 * scale, tvX + 0.14, 1.22, tvZ, screenMat);
        pushObstacle(room.id, "tv_console", tvX, tvZ, 0.45, 1.82 * scale);
      }

      // Warm floor lamp & indoor plant
      addLamp(roomGroup, b.minX + 0.48, 0, b.maxZ - 0.55, true);
      addPlant(roomGroup, b.maxX - 0.58, b.minZ + 0.48, 0.95);

      // Compact dining table tucked nicely if room is deep enough
      if (b.w >= 4.4 && b.d >= 3.6) {
        const dtX = b.minX + b.w * 0.58;
        const dtZ = b.maxZ - 0.95;
        if (!isTooCloseToDoor(dtX, dtZ, doorMidpoints, 0.65)) {
          addBox(roomGroup, 1.45, 0.06, 0.85, dtX, 0.74, dtZ, marbleTopMat);
          addBox(roomGroup, 0.08, 0.72, 0.08, dtX - 0.55, 0.36, dtZ - 0.28, woodMat);
          addBox(roomGroup, 0.08, 0.72, 0.08, dtX + 0.55, 0.36, dtZ - 0.28, woodMat);
          addBox(roomGroup, 0.08, 0.72, 0.08, dtX - 0.55, 0.36, dtZ + 0.28, woodMat);
          addBox(roomGroup, 0.08, 0.72, 0.08, dtX + 0.55, 0.36, dtZ + 0.28, woodMat);
          // 4 dining chairs
          for (const side of [-1, 1]) {
            for (const col of [-0.36, 0.36]) {
              addBox(roomGroup, 0.4, 0.06, 0.4, dtX + col, 0.45, dtZ + side * 0.48, woodLightMat);
              addBox(roomGroup, 0.4, 0.42, 0.06, dtX + col, 0.68, dtZ + side * 0.66, woodMat);
            }
          }
          pushObstacle(room.id, "dining_set", dtX, dtZ, 1.5, 1.15);
        }
      }

      // Main ambient ceiling anchor
      lampAnchors.push({
        position: [b.cx, plan.ceilingHeightM - 0.35, b.cz],
        color: "#ffd9a0",
        intensityDay: 0.6,
        intensityNight: 9.0,
        distance: 9.0,
      });
    } else if (room.type === "DINING") {
      const s = Math.min(1, Math.min(b.w / 2.8, b.d / 2.4));
      addBox(roomGroup, 1.8 * s, 0.06, 0.95 * s, b.cx, 0.74, b.cz, marbleTopMat);
      addBox(roomGroup, 0.1 * s, 0.72, 0.65 * s, b.cx - 0.55 * s, 0.36, b.cz, woodMat);
      addBox(roomGroup, 0.1 * s, 0.72, 0.65 * s, b.cx + 0.55 * s, 0.36, b.cz, woodMat);
      pushObstacle(room.id, "dining_table", b.cx, b.cz, 1.8 * s, 1.1 * s);
      lampAnchors.push({
        position: [b.cx, plan.ceilingHeightM - 0.5, b.cz],
        color: "#ffd599",
        intensityDay: 0.4,
        intensityNight: 6.5,
        distance: 6.0,
      });
    } else if (room.type === "MASTER_BED" || room.type === "BEDROOM") {
      const isMaster = room.type === "MASTER_BED";
      const bedW = Math.min(isMaster ? 1.85 : 1.55, b.w - 1.1);
      const bedL = Math.min(isMaster ? 2.05 : 1.9, b.d - 0.95);
      // Place headboard on North wall for Master Bed, East wall for secondary compact rooms
      const northClear = b.d >= 3.2;
      if (northClear) {
        const bx = b.cx + (isMaster ? 0.35 : 0);
        const bz = b.minZ + 0.2 + bedL / 2;
        addBox(roomGroup, bedW + 0.1, 0.28, bedL + 0.08, bx, 0.14, bz, woodMat);
        addBox(roomGroup, bedW, 0.26, bedL, bx, 0.39, bz, linenMat);
        // Folded accent throw
        addBox(roomGroup, bedW + 0.02, 0.06, bedL * 0.35, bx, 0.53, bz + bedL * 0.28, cushionMat);
        // Headboard
        addBox(roomGroup, bedW + 0.2, 1.1, 0.12, bx, 0.55, b.minZ + 0.18, woodLightMat);
        // Two pillows
        addBox(roomGroup, bedW * 0.36, 0.14, 0.38, bx - bedW * 0.24, 0.58, bz - bedL * 0.33, linenMat);
        addBox(roomGroup, bedW * 0.36, 0.14, 0.38, bx + bedW * 0.24, 0.58, bz - bedL * 0.33, linenMat);
        pushObstacle(room.id, "bed", bx, bz, bedW + 0.12, bedL + 0.12);

        // Bedside tables + glowing lamps
        for (const side of [-1, 1]) {
          const sx = bx + side * (bedW / 2 + 0.34);
          const sz = b.minZ + 0.42;
          if (sx > b.minX + 0.2 && sx < b.maxX - 0.2 && !isTooCloseToDoor(sx, sz, doorMidpoints, 0.45)) {
            addBox(roomGroup, 0.46, 0.46, 0.42, sx, 0.23, sz, woodMat);
            addLamp(roomGroup, sx, 0.46, sz, false);
          }
        }

        // Sliding Wardrobe against opposite/side wall
        if (b.w >= 3.2) {
          const wx = b.minX + 0.36;
          const wz = b.cz - 0.15;
          if (!isTooCloseToDoor(wx, wz, doorMidpoints, 0.65)) {
            addBox(roomGroup, 0.56, 2.25, Math.min(2.1, b.d - 1.2), wx, 1.125, wz, cabinetMat);
            addBox(roomGroup, 0.58, 0.08, Math.min(2.1, b.d - 1.2), wx, 2.25, wz, woodMat);
            pushObstacle(room.id, "wardrobe", wx, wz, 0.6, Math.min(2.1, b.d - 1.2));
          }
        }
      } else {
        // Compact room orientation: headboard along South/East wall
        const bx = b.maxX - 0.2 - bedL / 2;
        const bz = b.cz + 0.15;
        addBox(roomGroup, bedL, 0.28, bedW, bx, 0.14, bz, woodMat);
        addBox(roomGroup, bedL - 0.08, 0.24, bedW - 0.08, bx, 0.38, bz, linenMat);
        addBox(roomGroup, 0.12, 1.05, bedW + 0.12, b.maxX - 0.18, 0.525, bz, woodLightMat);
        addBox(roomGroup, 0.34, 0.14, bedW * 0.36, b.maxX - 0.48, 0.56, bz - bedW * 0.22, linenMat);
        addBox(roomGroup, 0.34, 0.14, bedW * 0.36, b.maxX - 0.48, 0.56, bz + bedW * 0.22, linenMat);
        pushObstacle(room.id, "bed_compact", bx, bz, bedL, bedW);
      }

      // Rug underneath foot of bed + room ceiling light anchor
      addBox(roomGroup, Math.min(2.4, b.w - 0.8), 0.015, Math.min(1.6, b.d - 1.2), b.cx, 0.01, b.cz + 0.2, rugMat, false);
      lampAnchors.push({
        position: [b.cx, plan.ceilingHeightM - 0.35, b.cz],
        color: "#ffd69c",
        intensityDay: 0.45,
        intensityNight: 6.5,
        distance: 7.0,
      });
    } else if (room.type === "KITCHEN") {
      // L-shaped granite countertop along West & South walls
      const depth = 0.62;
      const westLen = Math.max(1.2, b.d - 0.4);
      addBox(roomGroup, depth, 0.85, westLen, b.minX + depth / 2 + 0.12, 0.425, b.cz, cabinetMat);
      addBox(roomGroup, depth + 0.03, 0.05, westLen + 0.02, b.minX + depth / 2 + 0.12, 0.87, b.cz, graniteMat);
      // Upper cabinets
      addBox(roomGroup, 0.36, 0.72, westLen * 0.82, b.minX + 0.3, 1.92, b.cz, woodLightMat);
      // Hob glass plate
      addBox(roomGroup, 0.42, 0.02, 0.66, b.minX + depth / 2 + 0.12, 0.9, b.cz - 0.25, screenMat);
      // South counter wing
      const southLen = Math.max(1.0, b.w - depth - 0.3);
      addBox(roomGroup, southLen, 0.85, depth, b.minX + depth + 0.12 + southLen / 2, 0.425, b.maxZ - depth / 2 - 0.12, cabinetMat);
      addBox(roomGroup, southLen + 0.02, 0.05, depth + 0.03, b.minX + depth + 0.12 + southLen / 2, 0.87, b.maxZ - depth / 2 - 0.12, graniteMat);
      // SS Sink basin
      addBox(roomGroup, 0.56, 0.03, 0.4, b.cx + 0.2, 0.9, b.maxZ - depth / 2 - 0.12, steelMat);
      // Tall refrigerator at East corner
      const fx = b.maxX - 0.42;
      const fz = b.minZ + 0.55;
      if (!isTooCloseToDoor(fx, fz, doorMidpoints, 0.45)) {
        addBox(roomGroup, 0.66, 1.85, 0.68, fx, 0.925, fz, steelMat);
        pushObstacle(room.id, "fridge", fx, fz, 0.7, 0.7);
      }
      pushObstacle(room.id, "counter_w", b.minX + depth / 2 + 0.12, b.cz, depth, westLen);
      pushObstacle(room.id, "counter_s", b.cx, b.maxZ - depth / 2 - 0.12, b.w - 0.2, depth);
      lampAnchors.push({
        position: [b.cx, plan.ceilingHeightM - 0.35, b.cz],
        color: "#ffe4bc",
        intensityDay: 0.4,
        intensityNight: 5.5,
        distance: 5.5,
      });
    } else if (room.type === "BATHROOM") {
      // Vanity + LED Mirror + WC + Glass Shower Partition
      const vx = b.maxX - 0.35;
      const vz = b.minZ + 0.48;
      if (!isTooCloseToDoor(vx, vz, doorMidpoints, 0.4)) {
        addBox(roomGroup, 0.48, 0.5, 0.72, vx, 0.55, vz, woodMat);
        addBox(roomGroup, 0.5, 0.05, 0.74, vx, 0.82, vz, ceramicMat);
        addBox(roomGroup, 0.04, 0.75, 0.66, b.maxX - 0.14, 1.48, vz, mirrorMat);
      }
      // Glass shower divider
      addBox(roomGroup, Math.min(0.85, b.w * 0.45), 2.0, 0.03, b.maxX - 0.5, 1.0, b.maxZ - 0.9, glassMat, false);
      // Compact WC
      const tx = b.minX + 0.42;
      const tz = b.maxZ - 0.4;
      addBox(roomGroup, 0.42, 0.42, 0.56, tx, 0.21, tz, ceramicMat);
      addBox(roomGroup, 0.4, 0.42, 0.2, tx, 0.55, b.maxZ - 0.22, ceramicMat);
    } else if (room.type === "BALCONY") {
      // Two wicker/teak accent chairs + round tea table + greenery planters
      const cY = 0;
      const leftX = b.cx - Math.min(0.95, b.w * 0.2);
      const rightX = b.cx + Math.min(0.95, b.w * 0.2);
      const cz = b.minZ + Math.min(0.68, b.d * 0.45);
      // Chairs
      for (const xPos of [leftX, rightX]) {
        addBox(roomGroup, 0.56, 0.4, 0.54, xPos, cY + 0.2, cz, woodLightMat);
        addBox(roomGroup, 0.56, 0.36, 0.08, xPos, cY + 0.52, cz - 0.23, sofaMat);
        addBox(roomGroup, 0.46, 0.08, 0.44, xPos, cY + 0.42, cz + 0.02, cushionMat);
      }
      // Tea table
      const teaTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 18)), marbleTopMat);
      teaTop.position.set(b.cx, 0.46, cz);
      const teaLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.14, 0.44, 12)), metalMat);
      teaLeg.position.set(b.cx, 0.22, cz);
      roomGroup.add(teaTop, teaLeg);
      pushObstacle(room.id, "balcony_table", b.cx, cz, 0.6, 0.6);

      // Planters at corners
      addPlant(roomGroup, b.minX + 0.42, b.minZ + 0.42, 0.85);
      addPlant(roomGroup, b.maxX - 0.42, b.minZ + 0.42, 0.85);
    } else if (room.type === "ENTRY" || room.type === "POOJA") {
      // Sleek foyer console or Vastu Mandir niche with warm brass accent glow
      const cx = room.type === "POOJA" ? b.cx : b.minX + 0.32;
      const cz = room.type === "POOJA" ? b.maxZ - 0.35 : b.cz;
      addBox(roomGroup, room.type === "POOJA" ? 0.85 : 0.36, 0.82, room.type === "POOJA" ? 0.42 : 0.95, cx, 0.41, cz, woodMat);
      addLamp(roomGroup, cx, 0.82, cz, false);
      if (room.type === "ENTRY") {
        addPlant(roomGroup, b.maxX - 0.42, b.maxZ - 0.45, 0.72);
      }
    }
  }

  return {
    group,
    obstacles,
    lampEmissiveMaterials,
    lampAnchors,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
