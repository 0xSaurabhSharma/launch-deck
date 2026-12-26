import * as THREE from "three";
import { THEME_PALETTES, type ProceduralTextureSet } from "@/lib/three/textures";
import type { Opening, PlanGeometry, RoomType, WallSegment } from "@/types/geometry";
import type { InteriorTheme } from "@/types/project";

export interface BuiltArchitecture {
  root: THREE.Group;
  wallsGroup: THREE.Group;
  floorsGroup: THREE.Group;
  ceilingGroup: THREE.Group;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  glassMaterials: THREE.MeshPhysicalMaterial[];
  dispose: () => void;
}

function makeRoomFloorMaterial(
  roomType: RoomType,
  textures: ProceduralTextureSet,
  theme: InteriorTheme
): THREE.MeshStandardMaterial {
  const palette = THEME_PALETTES[theme];
  switch (roomType) {
    case "MASTER_BED":
    case "BEDROOM":
      return new THREE.MeshStandardMaterial({
        map: textures.wood,
        roughness: 0.48,
        metalness: 0.04,
      });
    case "BATHROOM":
      return new THREE.MeshStandardMaterial({
        map: textures.bathTile,
        roughness: 0.62,
        metalness: 0.05,
      });
    case "BALCONY":
      return new THREE.MeshStandardMaterial({
        map: textures.balconyTile,
        roughness: 0.82,
        metalness: 0.02,
      });
    case "KITCHEN":
      return new THREE.MeshStandardMaterial({
        map: textures.marble,
        color: new THREE.Color(palette.cabinetColor),
        roughness: 0.35,
        metalness: 0.06,
      });
    default:
      return new THREE.MeshStandardMaterial({
        map: textures.marble,
        roughness: 0.22,
        metalness: 0.08,
      });
  }
}

export function buildArchitectureGroup(
  plan: PlanGeometry,
  theme: InteriorTheme,
  textures: ProceduralTextureSet
): BuiltArchitecture {
  const palette = THEME_PALETTES[theme];
  const root = new THREE.Group();
  root.name = "architecture_root";

  const wallsGroup = new THREE.Group();
  wallsGroup.name = "walls_group";
  const floorsGroup = new THREE.Group();
  floorsGroup.name = "floors_group";
  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = "ceiling_group";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const glassMaterials: THREE.MeshPhysicalMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared materials
  const extWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.exteriorWallColor,
      bumpMap: textures.plasterBump,
      bumpScale: 0.008,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const intWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.wallColor,
      bumpMap: textures.plasterBump,
      bumpScale: 0.005,
      roughness: 0.82,
      metalness: 0.01,
    })
  );
  const woodFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.woodPrimary,
      roughness: 0.48,
      metalness: 0.08,
    })
  );
  const metalFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.metalFrame,
      roughness: 0.32,
      metalness: 0.72,
    })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.brassAccent,
      roughness: 0.25,
      metalness: 0.88,
    })
  );
  const sillMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.graniteColor,
      roughness: 0.25,
      metalness: 0.15,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: "#d4eefc",
      transparent: true,
      opacity: 0.28,
      roughness: 0.06,
      metalness: 0.08,
      reflectivity: 0.85,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glassMaterials.push(glassMat);

  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.ceilingColor,
      roughness: 0.9,
      metalness: 0.01,
      side: THREE.DoubleSide,
    })
  );

  const coveGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fff3d6",
      emissive: new THREE.Color("#ffcf7a"),
      emissiveIntensity: 0.4,
      roughness: 0.2,
    })
  );
  emissiveMaterials.push(coveGlowMat);

  const spotGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fff7e8",
      emissive: new THREE.Color("#ffd89b"),
      emissiveIntensity: 0.5,
      roughness: 0.15,
    })
  );
  emissiveMaterials.push(spotGlowMat);

  // Exterior plinth slab so dollhouse reads as a premium architectural model
  const padMargin = 1.4;
  const plinthGeo = trackGeo(
    new THREE.BoxGeometry(plan.widthM + padMargin * 2, 0.24, plan.depthM + padMargin * 2)
  );
  const plinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#222933",
      roughness: 0.72,
      metalness: 0.1,
    })
  );
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.set(plan.widthM / 2, -0.14, plan.depthM / 2);
  plinth.receiveShadow = true;
  root.add(plinth);

  // Group openings by parent wallId
  const openingsByWall = new Map<string, Opening[]>();
  for (const op of plan.openings) {
    const arr = openingsByWall.get(op.wallId) ?? [];
    arr.push(op);
    openingsByWall.set(op.wallId, arr);
  }

  // Helper to detect whether an exterior opening touches a balcony room
  const balconyRooms = plan.rooms.filter((r) => r.type === "BALCONY");
  const isNearBalcony = (x: number, z: number): boolean => {
    for (const r of balconyRooms) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [px, pz] of r.polygon) {
        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        minZ = Math.min(minZ, pz);
        maxZ = Math.max(maxZ, pz);
      }
      if (x >= minX - 0.3 && x <= maxX + 0.3 && z >= minZ - 0.3 && z <= maxZ + 0.3) {
        return true;
      }
    }
    return false;
  };

  // 1. Extrude each wall with REAL THREE.Path holes for openings
  for (const wall of plan.walls) {
    const dx = wall.end[0] - wall.start[0];
    const dz = wall.end[1] - wall.start[1];
    const length = Math.hypot(dx, dz);
    if (length < 0.08) continue;

    const wallShape = new THREE.Shape();
    wallShape.moveTo(0, 0);
    wallShape.lineTo(length, 0);
    wallShape.lineTo(length, plan.ceilingHeightM);
    wallShape.lineTo(0, plan.ceilingHeightM);
    wallShape.closePath();

    const rawOps = openingsByWall.get(wall.id) ?? [];
    const safeOps: Opening[] = [];

    for (const op of rawOps) {
      const x0 = Math.max(0.04, Math.min(length - 0.14, op.offsetM));
      const x1 = Math.max(x0 + 0.1, Math.min(length - 0.04, op.offsetM + op.widthM));
      // Leave tiny 0.01m bottom threshold only for floor-level doors so Shape hole stays valid inside boundary
      const y0 = op.sillM <= 0.02 ? 0.01 : Math.min(plan.ceilingHeightM - 0.25, op.sillM);
      const y1 = Math.min(plan.ceilingHeightM - 0.04, op.sillM + op.heightM);
      if (x1 - x0 < 0.2 || y1 - y0 < 0.2) continue;

      const hole = new THREE.Path();
      hole.moveTo(x0, y0);
      hole.lineTo(x1, y0);
      hole.lineTo(x1, y1);
      hole.lineTo(x0, y1);
      hole.closePath();
      wallShape.holes.push(hole);

      safeOps.push({
        ...op,
        offsetM: x0,
        widthM: x1 - x0,
        sillM: y0,
        heightM: y1 - y0,
      });
    }

    const wallGeo = trackGeo(
      new THREE.ExtrudeGeometry(wallShape, {
        depth: wall.thicknessM,
        bevelEnabled: false,
        curveSegments: 1,
      })
    );
    wallGeo.translate(0, 0, -wall.thicknessM / 2);

    const wallContainer = new THREE.Group();
    wallContainer.name = `wall_${wall.id}`;
    wallContainer.position.set(wall.start[0], 0, wall.start[1]);
    wallContainer.rotation.y = -Math.atan2(dz, dx);

    const wallMesh = new THREE.Mesh(wallGeo, wall.isExterior ? extWallMat : intWallMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    wallContainer.add(wallMesh);

    // Subtle interior baseboard skirting segments along solid parts of wall
    const skirtHeight = 0.09;
    const skirtDepth = wall.thicknessM + 0.018;
    const floorBlockers = safeOps
      .filter((o) => o.sillM <= 0.05)
      .sort((a, b) => a.offsetM - b.offsetM);

    let cursor = 0;
    const addSkirt = (from: number, to: number) => {
      if (to - from < 0.15) return;
      const sGeo = trackGeo(new THREE.BoxGeometry(to - from, skirtHeight, skirtDepth));
      const sMesh = new THREE.Mesh(sGeo, woodFrameMat);
      sMesh.position.set((from + to) / 2, skirtHeight / 2, 0);
      sMesh.receiveShadow = true;
      wallContainer.add(sMesh);
    };
    for (const blk of floorBlockers) {
      addSkirt(cursor, blk.offsetM);
      cursor = Math.max(cursor, blk.offsetM + blk.widthM);
    }
    addSkirt(cursor, length);

    // 2. Build Frames, Mullions, Glass, Ajar Doors & Balcony Railings
    const t = wall.thicknessM;
    for (const op of safeOps) {
      const cx = op.offsetM + op.widthM / 2;
      const cy = op.sillM + op.heightM / 2;
      const midWorldX = wall.start[0] + (dx / length) * cx;
      const midWorldZ = wall.start[1] + (dz / length) * cx;

      if (op.type === "door") {
        const fw = 0.05;
        const fDepth = t + 0.03;
        // Left & right jambs + top lintel
        const jambGeo = trackGeo(new THREE.BoxGeometry(fw, op.heightM, fDepth));
        const lintelGeo = trackGeo(new THREE.BoxGeometry(op.widthM + fw, fw, fDepth));
        const leftJamb = new THREE.Mesh(jambGeo, woodFrameMat);
        leftJamb.position.set(op.offsetM + fw / 2, cy, 0);
        const rightJamb = new THREE.Mesh(jambGeo, woodFrameMat);
        rightJamb.position.set(op.offsetM + op.widthM - fw / 2, cy, 0);
        const topFrame = new THREE.Mesh(lintelGeo, woodFrameMat);
        topFrame.position.set(cx, op.sillM + op.heightM - fw / 2, 0);
        wallContainer.add(leftJamb, rightJamb, topFrame);

        // Open ajar teak door leaf (swung 72° so walkthrough camera glides freely)
        const leafWidth = Math.max(0.5, op.widthM - fw * 2);
        const pivot = new THREE.Group();
        pivot.position.set(op.offsetM + fw, 0.02, -t / 2);
        pivot.rotation.y = Math.PI * 0.42;
        const leafGeo = trackGeo(new THREE.BoxGeometry(leafWidth, op.heightM - 0.05, 0.042));
        const leafMesh = new THREE.Mesh(leafGeo, woodFrameMat);
        leafMesh.position.set(leafWidth / 2, (op.heightM - 0.05) / 2, 0);
        leafMesh.castShadow = true;
        pivot.add(leafMesh);
        // Brass lever handle
        const handleGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.025, 0.08));
        const handle = new THREE.Mesh(handleGeo, brassMat);
        handle.position.set(leafWidth - 0.1, 1.0, 0);
        pivot.add(handle);
        wallContainer.add(pivot);
      } else if (op.type === "arch") {
        const fw = 0.04;
        const fDepth = t + 0.02;
        const jambGeo = trackGeo(new THREE.BoxGeometry(fw, op.heightM, fDepth));
        const lintelGeo = trackGeo(new THREE.BoxGeometry(op.widthM + fw, fw, fDepth));
        const leftJ = new THREE.Mesh(jambGeo, woodFrameMat);
        leftJ.position.set(op.offsetM + fw / 2, cy, 0);
        const rightJ = new THREE.Mesh(jambGeo, woodFrameMat);
        rightJ.position.set(op.offsetM + op.widthM - fw / 2, cy, 0);
        const topJ = new THREE.Mesh(lintelGeo, woodFrameMat);
        topJ.position.set(cx, op.sillM + op.heightM - fw / 2, 0);
        wallContainer.add(leftJ, rightJ, topJ);
      } else if (op.type === "balcony_slider") {
        const fw = 0.045;
        const frameDepth = t * 0.72;
        const jambGeo = trackGeo(new THREE.BoxGeometry(fw, op.heightM, frameDepth));
        const railGeo = trackGeo(new THREE.BoxGeometry(op.widthM, fw, frameDepth));
        const lj = new THREE.Mesh(jambGeo, metalFrameMat);
        lj.position.set(op.offsetM + fw / 2, cy, 0);
        const rj = new THREE.Mesh(jambGeo, metalFrameMat);
        rj.position.set(op.offsetM + op.widthM - fw / 2, cy, 0);
        const topR = new THREE.Mesh(railGeo, metalFrameMat);
        topR.position.set(cx, op.sillM + op.heightM - fw / 2, 0);
        const botR = new THREE.Mesh(railGeo, metalFrameMat);
        botR.position.set(cx, op.sillM + fw / 2, 0);
        wallContainer.add(lj, rj, topR, botR);

        // Two sliding glass leaves shifted apart so center stays airy for walkthrough
        const paneW = op.widthM * 0.34;
        const paneH = op.heightM - fw * 2;
        const paneGeo = trackGeo(new THREE.PlaneGeometry(paneW, paneH));
        const leftPane = new THREE.Mesh(paneGeo, glassMat);
        leftPane.position.set(op.offsetM + paneW / 2 + fw, cy, 0.02);
        const rightPane = new THREE.Mesh(paneGeo, glassMat);
        rightPane.position.set(op.offsetM + op.widthM - paneW / 2 - fw, cy, -0.02);
        wallContainer.add(leftPane, rightPane);
      } else if (op.type === "window") {
        const balconyRail = wall.isExterior && op.sillM >= 0.9 && isNearBalcony(midWorldX, midWorldZ);
        if (balconyRail) {
          // Open balcony glass balustrade + sleek metal handrail
          const railGeo = trackGeo(new THREE.BoxGeometry(op.widthM, 0.045, 0.06));
          const handrail = new THREE.Mesh(railGeo, metalFrameMat);
          handrail.position.set(cx, op.sillM + 0.14, 0);
          wallContainer.add(handrail);

          const balGlassGeo = trackGeo(new THREE.PlaneGeometry(op.widthM - 0.06, 0.16));
          const balGlass = new THREE.Mesh(balGlassGeo, glassMat);
          balGlass.position.set(cx, op.sillM + 0.06, 0);
          wallContainer.add(balGlass);

          // Posts
          const postCount = Math.max(2, Math.round(op.widthM / 1.1) + 1);
          const postGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.18, 0.04));
          for (let i = 0; i < postCount; i++) {
            const px = op.offsetM + (op.widthM * i) / (postCount - 1);
            const post = new THREE.Mesh(postGeo, metalFrameMat);
            post.position.set(px, op.sillM + 0.08, 0);
            wallContainer.add(post);
          }
        } else {
          // Standard recessed aluminum window + mullions + sill
          const fw = 0.04;
          const jambGeo = trackGeo(new THREE.BoxGeometry(fw, op.heightM, t * 0.65));
          const railGeo = trackGeo(new THREE.BoxGeometry(op.widthM, fw, t * 0.65));
          const lj = new THREE.Mesh(jambGeo, metalFrameMat);
          lj.position.set(op.offsetM + fw / 2, cy, 0);
          const rj = new THREE.Mesh(jambGeo, metalFrameMat);
          rj.position.set(op.offsetM + op.widthM - fw / 2, cy, 0);
          const topR = new THREE.Mesh(railGeo, metalFrameMat);
          topR.position.set(cx, op.sillM + op.heightM - fw / 2, 0);
          const botR = new THREE.Mesh(railGeo, metalFrameMat);
          botR.position.set(cx, op.sillM + fw / 2, 0);
          wallContainer.add(lj, rj, topR, botR);

          // Center mullion if wide window
          if (op.widthM >= 1.2) {
            const mullGeo = trackGeo(new THREE.BoxGeometry(0.03, op.heightM - fw * 2, 0.04));
            const mull = new THREE.Mesh(mullGeo, metalFrameMat);
            mull.position.set(cx, cy, 0);
            wallContainer.add(mull);
          }

          // Glass pane
          const glassGeo = trackGeo(new THREE.PlaneGeometry(op.widthM - fw, op.heightM - fw));
          const glass = new THREE.Mesh(glassGeo, glassMat);
          glass.position.set(cx, cy, 0);
          wallContainer.add(glass);

          // Marble/granite sill ledge
          const sillGeo = trackGeo(new THREE.BoxGeometry(op.widthM + 0.08, 0.035, t + 0.08));
          const sill = new THREE.Mesh(sillGeo, sillMat);
          sill.position.set(cx, op.sillM - 0.01, 0);
          wallContainer.add(sill);
        }
      }
    }

    wallsGroup.add(wallContainer);
  }

  // 3. Room Floors (exact polygon mapping with world Z alignment)
  for (const room of plan.rooms) {
    if (room.polygon.length < 3) continue;
    const shape = new THREE.Shape();
    room.polygon.forEach(([x, z], idx) => {
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const floorGeo = trackGeo(new THREE.ShapeGeometry(shape));
    const floorMat = trackMat(makeRoomFloorMaterial(room.type, textures, theme));
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = room.type === "BALCONY" ? -0.015 : 0.002;
    floorMesh.receiveShadow = true;
    floorMesh.name = `floor_${room.id}`;
    floorMesh.userData = { roomId: room.id, roomLabel: room.label, walkable: true };
    floorsGroup.add(floorMesh);

    // Ceiling panel + recessed LED spotlight / cove strip per room
    if (room.type !== "BALCONY") {
      const ceilGeo = trackGeo(new THREE.ShapeGeometry(shape));
      const ceilMesh = new THREE.Mesh(ceilGeo, ceilingMat);
      ceilMesh.rotation.x = -Math.PI / 2;
      ceilMesh.position.y = plan.ceilingHeightM;
      ceilingGroup.add(ceilMesh);

      // Recessed LED downlights
      const [cx, cz] = room.center;
      const isLarge = room.type === "LIVING" || room.type === "MASTER_BED" || room.type === "DINING";
      const spotOffsets: Array<[number, number]> = isLarge
        ? [
            [-0.9, -0.7],
            [0.9, -0.7],
            [-0.9, 0.7],
            [0.9, 0.7],
          ]
        : [[0, 0]];

      const spotGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.025, 16));
      for (const [ox, oz] of spotOffsets) {
        const spot = new THREE.Mesh(spotGeo, spotGlowMat);
        spot.position.set(cx + ox, plan.ceilingHeightM - 0.015, cz + oz);
        ceilingGroup.add(spot);
      }

      // Warm floating cove perimeter tray in Living / Master Bed
      if (room.type === "LIVING" || room.type === "MASTER_BED") {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [px, pz] of room.polygon) {
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minZ = Math.min(minZ, pz);
          maxZ = Math.max(maxZ, pz);
        }
        const inset = 0.55;
        const cw = Math.max(1.2, maxX - minX - inset * 2);
        const cd = Math.max(1.2, maxZ - minZ - inset * 2);
        const barH = 0.03;
        const barT = 0.05;
        const coveY = plan.ceilingHeightM - 0.07;

        const northBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw, barH, barT)), coveGlowMat);
        northBar.position.set((minX + maxX) / 2, coveY, minZ + inset);
        const southBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw, barH, barT)), coveGlowMat);
        southBar.position.set((minX + maxX) / 2, coveY, maxZ - inset);
        const westBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(barT, barH, cd)), coveGlowMat);
        westBar.position.set(minX + inset, coveY, (minZ + maxZ) / 2);
        const eastBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(barT, barH, cd)), coveGlowMat);
        eastBar.position.set(maxX - inset, coveY, (minZ + maxZ) / 2);
        ceilingGroup.add(northBar, southBar, westBar, eastBar);
      }
    }
  }

  root.add(floorsGroup, wallsGroup, ceilingGroup);

  return {
    root,
    wallsGroup,
    floorsGroup,
    ceilingGroup,
    emissiveMaterials,
    glassMaterials,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export function getWallMidpoint(wall: WallSegment, op: Opening): [number, number] {
  const dx = wall.end[0] - wall.start[0];
  const dz = wall.end[1] - wall.start[1];
  const len = Math.hypot(dx, dz) || 1;
  const dist = op.offsetM + op.widthM / 2;
  return [wall.start[0] + (dx / len) * dist, wall.start[1] + (dz / len) * dist];
}
