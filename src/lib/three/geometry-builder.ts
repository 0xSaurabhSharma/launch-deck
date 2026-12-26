import * as THREE from "three";
import { getScannedPbrMaps } from "@/lib/three/pbr-loader";
import { THEME_PALETTES, type ProceduralTextureSet } from "@/lib/three/textures";
import type { Opening, PlanGeometry, RoomType, WallSegment } from "@/types/geometry";
import type { InteriorTheme } from "@/types/project";

export interface BuiltArchitecture {
  root: THREE.Group;
  wallsGroup: THREE.Group;
  floorsGroup: THREE.Group;
  ceilingGroup: THREE.Group;
  wallCapsGroup: THREE.Group;
  surroundingsGroup: THREE.Group;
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
    case "BEDROOM": {
      const pbr = getScannedPbrMaps("herringbone_parquet", 0.55, 0.55);
      return new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: pbr.roughnessMap,
        roughness: 0.62,
        metalness: 0.04,
      });
    }
    case "BATHROOM":
      return new THREE.MeshStandardMaterial({
        map: textures.bathTile,
        roughness: 0.44,
        metalness: 0.06,
      });
    case "BALCONY":
      return new THREE.MeshStandardMaterial({
        map: textures.balconyTile,
        bumpMap: textures.woodBump,
        bumpScale: 0.016,
        roughness: 0.68,
        metalness: 0.03,
      });
    case "KITCHEN": {
      const pbr = getScannedPbrMaps("marble_01", 0.45, 0.45);
      return new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughnessMap: pbr.roughnessMap,
        color: new THREE.Color(palette.cabinetColor),
        roughness: 0.48,
        metalness: 0.05,
      });
    }
    default: {
      const pbr = getScannedPbrMaps("marble_01", 0.42, 0.42);
      return new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughnessMap: pbr.roughnessMap,
        roughness: 0.36,
        metalness: 0.08,
      });
    }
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
  const wallCapsGroup = new THREE.Group();
  wallCapsGroup.name = "wall_caps_group";
  const surroundingsGroup = new THREE.Group();
  surroundingsGroup.name = "surroundings_group";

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

  // Shared Architectural Materials (real scanned clay plaster normal/roughness!)
  const plasterPbr = getScannedPbrMaps("clay_plaster", 0.55, 0.55);
  const extWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.exteriorWallColor,
      normalMap: plasterPbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: plasterPbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const intWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.wallColor,
      normalMap: plasterPbr.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: plasterPbr.roughnessMap,
      roughness: 0.82,
      metalness: 0.01,
    })
  );
  const woodFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.woodPrimary,
      bumpMap: textures.woodBump,
      bumpScale: 0.008,
      roughness: 0.42,
      metalness: 0.06,
    })
  );
  const metalFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.metalFrame,
      roughness: 0.28,
      metalness: 0.78,
    })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.brassAccent,
      roughness: 0.22,
      metalness: 0.9,
    })
  );
  const sillMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.granite,
      roughness: 0.22,
      metalness: 0.14,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: "#d4eefc",
      transparent: true,
      opacity: 0.26,
      roughness: 0.05,
      metalness: 0.1,
      reflectivity: 0.9,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glassMaterials.push(glassMat);

  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.curtainColor,
      bumpMap: textures.fabricBump,
      bumpScale: 0.01,
      roughness: 0.9,
      metalness: 0,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    })
  );

  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.ceilingColor,
      roughness: 0.88,
      metalness: 0.01,
      side: THREE.DoubleSide,
    })
  );
  const moldingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#ece8e0",
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  // Crisp architectural studio cutaway wall-cap material (visible in Dollhouse mode)
  const wallCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#22262e",
      roughness: 0.7,
      metalness: 0.1,
    })
  );
  // Baked-style soft crevice ambient occlusion gradient strip (wall-floor & wall-ceiling)
  const aoCanvas = document.createElement("canvas");
  aoCanvas.width = 4;
  aoCanvas.height = 128;
  const aoCtx = aoCanvas.getContext("2d")!;
  const aoGrad = aoCtx.createLinearGradient(0, 0, 0, 128);
  aoGrad.addColorStop(0, "rgba(22, 18, 14, 0)");
  aoGrad.addColorStop(0.55, "rgba(22, 18, 14, 0.08)");
  aoGrad.addColorStop(1, "rgba(22, 18, 14, 0.28)");
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 4, 128);
  const aoTex = new THREE.CanvasTexture(aoCanvas);
  const aoStripMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const coveGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fff4db",
      emissive: new THREE.Color("#ffc971"),
      emissiveIntensity: 0.45,
      roughness: 0.2,
    })
  );
  emissiveMaterials.push(coveGlowMat);

  const spotGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fff9ec",
      emissive: new THREE.Color("#ffdca2"),
      emissiveIntensity: 0.55,
      roughness: 0.15,
    })
  );
  emissiveMaterials.push(spotGlowMat);

  // Exterior Landscaped Architectural Environment (no void outside windows!)
  const cx = plan.widthM / 2;
  const cz = plan.depthM / 2;

  // Sleek stone architectural plinth under the unit
  const padMargin = 1.6;
  const plinth = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(plan.widthM + padMargin * 2, 0.34, plan.depthM + padMargin * 2)),
    trackMat(new THREE.MeshStandardMaterial({ color: "#2b3038", roughness: 0.65, metalness: 0.12 }))
  );
  plinth.position.set(cx, -0.19, cz);
  plinth.receiveShadow = true;
  root.add(plinth);

  // Brass edge reveal strip around plinth top
  const trimThickness = 0.035;
  const trimW = plan.widthM + padMargin * 2 + 0.04;
  const trimD = plan.depthM + padMargin * 2 + 0.04;
  const trimN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(trimW, trimThickness, 0.04)), brassMat);
  trimN.position.set(cx, -0.02, cz - trimD / 2);
  const trimS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(trimW, trimThickness, 0.04)), brassMat);
  trimS.position.set(cx, -0.02, cz + trimD / 2);
  const trimE = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, trimThickness, trimD)), brassMat);
  trimE.position.set(cx + trimW / 2, -0.02, cz);
  const trimWMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, trimThickness, trimD)), brassMat);
  trimWMesh.position.set(cx - trimW / 2, -0.02, cz);
  root.add(trimN, trimS, trimE, trimWMesh);

  // Podium landscaped lawn terrace + stone apron extending outward
  const lawnMesh = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(42, 48)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.lawn, roughness: 0.94, metalness: 0 }))
  );
  lawnMesh.rotation.x = -Math.PI / 2;
  lawnMesh.position.set(cx, -0.37, cz);
  lawnMesh.receiveShadow = true;
  surroundingsGroup.add(lawnMesh);

  // Ornamental outdoor trees visible cleanly through windows & balcony
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: "#59412e", roughness: 0.9 }));
  const canopyDark = trackMat(new THREE.MeshStandardMaterial({ color: "#2f5732", roughness: 0.78 }));
  const canopyMid = trackMat(new THREE.MeshStandardMaterial({ color: "#447344", roughness: 0.74 }));
  const canopyLight = trackMat(new THREE.MeshStandardMaterial({ color: "#5c8e50", roughness: 0.72 }));

  const addTree = (tx: number, tz: number, s = 1) => {
    const t = new THREE.Group();
    t.position.set(tx, -0.36, tz);
    t.scale.setScalar(s);
    // Tapered sculptural main trunk + 3 natural secondary branches
    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.22, 2.3, 12)),
      trunkMat
    );
    trunk.position.y = 1.15;
    trunk.castShadow = true;
    t.add(trunk);
    const branchSpecs: Array<[number, number, number, number, number, number]> = [
      [0.32, 2.0, 0.14, 0.055, 0.95, -0.45],
      [-0.28, 2.15, -0.18, 0.05, 0.85, 0.42],
      [0.05, 2.25, 0.34, 0.045, 0.8, 0.35],
    ];
    branchSpecs.forEach(([bx, by, bz, r, len, tilt]) => {
      const br = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r * 0.6, r, len, 8)), trunkMat);
      br.position.set(bx, by, bz);
      br.rotation.z = tilt;
      br.rotation.x = tilt * 0.45;
      t.add(br);
    });
    // Layered organic botanical canopy cards/clusters (smoother, less lollipop!)
    const puffs: Array<[number, number, number, number, number, number, THREE.Material]> = [
      [0, 3.15, 0, 1.35, 0.82, 1.25, canopyMid],
      [-0.82, 2.68, 0.38, 1.0, 0.65, 0.92, canopyDark],
      [0.86, 2.75, -0.22, 1.05, 0.68, 0.96, canopyLight],
      [0.12, 3.68, 0.12, 0.95, 0.62, 0.9, canopyLight],
      [0.38, 2.48, 0.78, 0.9, 0.56, 0.82, canopyDark],
      [-0.36, 3.35, -0.65, 0.88, 0.6, 0.85, canopyDark],
    ];
    puffs.forEach(([px, py, pz, sx, sy, sz, mat]) => {
      const m = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.82, 14, 10)), mat);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      t.add(m);
    });
    surroundingsGroup.add(t);
  };

  const treeCoords: Array<[number, number, number]> = [
    [cx - plan.widthM * 0.75, -5.2, 1.25],
    [cx + plan.widthM * 0.1, -6.4, 1.4],
    [cx + plan.widthM * 0.78, -4.6, 1.15],
    [-4.8, cz - 1.5, 1.2],
    [-5.4, cz + 3.8, 1.05],
    [plan.widthM + 4.8, cz - 2.2, 1.3],
    [plan.widthM + 5.2, cz + 3.4, 1.15],
    [cx - 3.6, plan.depthM + 5.6, 1.1],
    [cx + 4.2, plan.depthM + 6.2, 1.25],
  ];
  treeCoords.forEach(([x, z, s]) => addTree(x, z, s));

  // Subtle garden hedge boxes & warm bollard glow along terrace edge
  const hedgeGeo = trackGeo(new THREE.BoxGeometry(2.8, 0.68, 0.55));
  const hedgeMat = trackMat(new THREE.MeshStandardMaterial({ color: "#365e38", roughness: 0.85 }));
  const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.72, 10));
  const bollardCapGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 10));
  [
    [-0.9, -2.5],
    [cx, -2.5],
    [plan.widthM + 0.9, -2.5],
  ].forEach(([hx, hz]) => {
    const h = new THREE.Mesh(hedgeGeo, hedgeMat);
    h.position.set(hx, -0.02, hz);
    h.castShadow = true;
    surroundingsGroup.add(h);
    const bPost = new THREE.Mesh(bollardGeo, metalFrameMat);
    bPost.position.set(hx + 1.65, 0, hz);
    const bGlow = new THREE.Mesh(bollardCapGeo, coveGlowMat);
    bGlow.position.set(hx + 1.65, 0.34, hz);
    surroundingsGroup.add(bPost, bGlow);
  });

  // Distant atmospheric residential skyline silhouettes (soft depth outside windows)
  const skylineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.9, metalness: 0.05 })
  );
  const skylineSpecs: Array<[number, number, number, number, number]> = [
    [-22, -26, 7, 14, 6],
    [-11, -30, 8, 18, 7],
    [4, -32, 9, 12, 8],
    [19, -28, 7, 20, 6],
    [28, -14, 6, 15, 9],
    [-26, 2, 6, 13, 8],
    [26, 12, 7, 16, 7],
  ];
  skylineSpecs.forEach(([sx, sz, sw, sh, sd]) => {
    const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sw, sh, sd)), skylineMat);
    b.position.set(cx + sx, sh / 2 - 0.5, cz + sz);
    surroundingsGroup.add(b);
  });

  // Group openings by parent wallId
  const openingsByWall = new Map<string, Opening[]>();
  for (const op of plan.openings) {
    const arr = openingsByWall.get(op.wallId) ?? [];
    arr.push(op);
    openingsByWall.set(op.wallId, arr);
  }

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

  // Helper to build pleated floor-to-ceiling sheer drapes beside windows & balcony sliders
  const addPleatedCurtain = (
    parent: THREE.Group,
    anchorX: number,
    heightM: number,
    side: -1 | 1,
    zOffset: number
  ) => {
    const g = new THREE.Group();
    const foldCount = 4;
    const pleatGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.055, heightM, 10));
    for (let i = 0; i < foldCount; i++) {
      const m = new THREE.Mesh(pleatGeo, curtainMat);
      m.position.set(anchorX + side * (i * 0.072), heightM / 2, zOffset + (i % 2 === 0 ? 0.025 : -0.02));
      m.castShadow = true;
      g.add(m);
    }
    parent.add(g);
  };

  // 1. Extrude each wall with REAL THREE.Path cutouts + rich trim, moldings, drapes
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

    // Subtle interior crown molding strip near ceiling
    const crownMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(length, 0.06, wall.thicknessM + 0.04)),
      moldingMat
    );
    crownMesh.position.set(length / 2, plan.ceilingHeightM - 0.03, 0);
    wallContainer.add(crownMesh);

    // Architectural studio cutaway wall cap (only shown in Dollhouse mode)
    const capWrap = new THREE.Group();
    capWrap.position.set(wall.start[0], plan.ceilingHeightM + 0.008, wall.start[1]);
    capWrap.rotation.y = -Math.atan2(dz, dx);
    const capMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(length + 0.02, 0.022, wall.thicknessM + 0.015)),
      wallCapMat
    );
    capMesh.position.set(length / 2, 0, 0);
    capWrap.add(capMesh);
    wallCapsGroup.add(capWrap);

    // Baseboard skirting + baked-style ambient occlusion gradient strip along wall bottom
    const skirtHeight = 0.095;
    const skirtDepth = wall.thicknessM + 0.022;
    const floorBlockers = safeOps
      .filter((o) => o.sillM <= 0.05)
      .sort((a, b) => a.offsetM - b.offsetM);

    let cursor = 0;
    const addSkirt = (from: number, to: number) => {
      if (to - from < 0.15) return;
      const segW = to - from;
      const segCx = (from + to) / 2;
      const sMesh = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(segW, skirtHeight, skirtDepth)),
        woodFrameMat
      );
      sMesh.position.set(segCx, skirtHeight / 2, 0);
      sMesh.receiveShadow = true;
      wallContainer.add(sMesh);

      // Soft contact AO gradient strips on both wall faces (floor junction darkening)
      const aoH = 0.28;
      const aoGeo = trackGeo(new THREE.PlaneGeometry(segW, aoH));
      const aoFront = new THREE.Mesh(aoGeo, aoStripMat);
      aoFront.position.set(segCx, skirtHeight + aoH / 2 - 0.01, wall.thicknessM / 2 + 0.004);
      const aoBack = new THREE.Mesh(aoGeo, aoStripMat);
      aoBack.position.set(segCx, skirtHeight + aoH / 2 - 0.01, -wall.thicknessM / 2 - 0.004);
      aoBack.rotation.y = Math.PI;
      wallContainer.add(aoFront, aoBack);
    };
    for (const blk of floorBlockers) {
      addSkirt(cursor, blk.offsetM);
      cursor = Math.max(cursor, blk.offsetM + blk.widthM);
    }
    addSkirt(cursor, length);

    // Determine which side points inward toward room center for drapes
    const midWallX = wall.start[0] + dx / 2;
    const midWallZ = wall.start[1] + dz / 2;
    const nx = -dz / length;
    const nz = dx / length;
    const dotToCenter = (cx - midWallX) * nx + (cz - midWallZ) * nz;
    const inwardSign = dotToCenter >= 0 ? 1 : -1;

    const t = wall.thicknessM;
    for (const op of safeOps) {
      const wcx = op.offsetM + op.widthM / 2;
      const wcy = op.sillM + op.heightM / 2;
      const midWorldX = wall.start[0] + (dx / length) * wcx;
      const midWorldZ = wall.start[1] + (dz / length) * wcx;

      if (op.type === "door") {
        const fw = 0.055;
        const fDepth = t + 0.04;
        const jambGeo = trackGeo(new THREE.BoxGeometry(fw, op.heightM, fDepth));
        const lintelGeo = trackGeo(new THREE.BoxGeometry(op.widthM + fw * 1.4, fw, fDepth));
        const lj = new THREE.Mesh(jambGeo, woodFrameMat);
        lj.position.set(op.offsetM + fw / 2, wcy, 0);
        const rj = new THREE.Mesh(jambGeo, woodFrameMat);
        rj.position.set(op.offsetM + op.widthM - fw / 2, wcy, 0);
        const tj = new THREE.Mesh(lintelGeo, woodFrameMat);
        tj.position.set(wcx, op.sillM + op.heightM - fw / 2, 0);
        wallContainer.add(lj, rj, tj);

        // Paneled ajar teak door leaf (swung wide 78° so walkthrough glides through unobstructed!)
        const leafWidth = Math.max(0.5, op.widthM - fw * 2);
        const pivot = new THREE.Group();
        pivot.position.set(op.offsetM + fw, 0.02, -t / 2);
        pivot.rotation.y = Math.PI * 0.44;
        const leaf = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(leafWidth, op.heightM - 0.05, 0.044)),
          woodFrameMat
        );
        leaf.position.set(leafWidth / 2, (op.heightM - 0.05) / 2, 0);
        leaf.castShadow = true;
        pivot.add(leaf);
        // Brass inlay trim strips on door
        [0.45, 1.05, 1.65].forEach((hy) => {
          const strip = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(leafWidth * 0.72, 0.012, 0.049)),
            brassMat
          );
          strip.position.set(leafWidth / 2, hy, 0);
          pivot.add(strip);
        });
        const handle = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.11, 0.025, 0.095)),
          brassMat
        );
        handle.position.set(leafWidth - 0.1, 1.0, 0);
        pivot.add(handle);
        wallContainer.add(pivot);
      } else if (op.type === "arch") {
        const fw = 0.05;
        const fDepth = t + 0.032;
        const jambGeo = trackGeo(new THREE.BoxGeometry(fw, op.heightM, fDepth));
        const lintelGeo = trackGeo(new THREE.BoxGeometry(op.widthM + fw * 1.2, fw, fDepth));
        const lj = new THREE.Mesh(jambGeo, woodFrameMat);
        lj.position.set(op.offsetM + fw / 2, wcy, 0);
        const rj = new THREE.Mesh(jambGeo, woodFrameMat);
        rj.position.set(op.offsetM + op.widthM - fw / 2, wcy, 0);
        const tj = new THREE.Mesh(lintelGeo, woodFrameMat);
        tj.position.set(wcx, op.sillM + op.heightM - fw / 2, 0);
        wallContainer.add(lj, rj, tj);
      } else if (op.type === "balcony_slider") {
        const fw = 0.048;
        const frameDepth = t * 0.78;
        const jambGeo = trackGeo(new THREE.BoxGeometry(fw, op.heightM, frameDepth));
        const railGeo = trackGeo(new THREE.BoxGeometry(op.widthM, fw, frameDepth));
        const lj = new THREE.Mesh(jambGeo, metalFrameMat);
        lj.position.set(op.offsetM + fw / 2, wcy, 0);
        const rj = new THREE.Mesh(jambGeo, metalFrameMat);
        rj.position.set(op.offsetM + op.widthM - fw / 2, wcy, 0);
        const tr = new THREE.Mesh(railGeo, metalFrameMat);
        tr.position.set(wcx, op.sillM + op.heightM - fw / 2, 0);
        const br = new THREE.Mesh(railGeo, metalFrameMat);
        br.position.set(wcx, op.sillM + fw / 2, 0);
        wallContainer.add(lj, rj, tr, br);

        // Two slid-apart glass panes + thin slim mullions
        const paneW = op.widthM * 0.3;
        const paneH = op.heightM - fw * 2;
        const paneGeo = trackGeo(new THREE.PlaneGeometry(paneW, paneH));
        const lp = new THREE.Mesh(paneGeo, glassMat);
        lp.position.set(op.offsetM + paneW / 2 + fw, wcy, 0.025);
        const rp = new THREE.Mesh(paneGeo, glassMat);
        rp.position.set(op.offsetM + op.widthM - paneW / 2 - fw, wcy, -0.025);
        wallContainer.add(lp, rp);

        // Floor-to-ceiling sheer linen drapes on interior face (+inwardSign points INTO room!)
        const drapeZ = inwardSign * (t / 2 + 0.13);
        addPleatedCurtain(wallContainer, op.offsetM + 0.06, plan.ceilingHeightM - 0.08, 1, drapeZ);
        addPleatedCurtain(wallContainer, op.offsetM + op.widthM - 0.06, plan.ceilingHeightM - 0.08, -1, drapeZ);
      } else if (op.type === "window") {
        const balconyRail = wall.isExterior && op.sillM >= 0.9 && isNearBalcony(midWorldX, midWorldZ);
        if (balconyRail) {
          // Sleek frameless glass balcony balustrade + matte black top handrail
          const rail = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(op.widthM, 0.05, 0.07)),
            metalFrameMat
          );
          rail.position.set(wcx, op.sillM + 0.18, 0);
          const balGlass = new THREE.Mesh(
            trackGeo(new THREE.PlaneGeometry(op.widthM - 0.04, 0.2)),
            glassMat
          );
          balGlass.position.set(wcx, op.sillM + 0.08, 0);
          wallContainer.add(rail, balGlass);
          const postCount = Math.max(2, Math.round(op.widthM / 1.15) + 1);
          const postGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.22, 0.045));
          for (let i = 0; i < postCount; i++) {
            const px = op.offsetM + (op.widthM * i) / (postCount - 1);
            const post = new THREE.Mesh(postGeo, metalFrameMat);
            post.position.set(px, op.sillM + 0.1, 0);
            wallContainer.add(post);
          }
        } else {
          const fw = 0.042;
          const jambGeo = trackGeo(new THREE.BoxGeometry(fw, op.heightM, t * 0.72));
          const railGeo = trackGeo(new THREE.BoxGeometry(op.widthM, fw, t * 0.72));
          const lj = new THREE.Mesh(jambGeo, metalFrameMat);
          lj.position.set(op.offsetM + fw / 2, wcy, 0);
          const rj = new THREE.Mesh(jambGeo, metalFrameMat);
          rj.position.set(op.offsetM + op.widthM - fw / 2, wcy, 0);
          const tr = new THREE.Mesh(railGeo, metalFrameMat);
          tr.position.set(wcx, op.sillM + op.heightM - fw / 2, 0);
          const br = new THREE.Mesh(railGeo, metalFrameMat);
          br.position.set(wcx, op.sillM + fw / 2, 0);
          wallContainer.add(lj, rj, tr, br);

          if (op.widthM >= 1.15) {
            const mull = new THREE.Mesh(
              trackGeo(new THREE.BoxGeometry(0.032, op.heightM - fw * 2, 0.045)),
              metalFrameMat
            );
            mull.position.set(wcx, wcy, 0);
            wallContainer.add(mull);
          }

          const glass = new THREE.Mesh(
            trackGeo(new THREE.PlaneGeometry(op.widthM - fw, op.heightM - fw)),
            glassMat
          );
          glass.position.set(wcx, wcy, 0);
          wallContainer.add(glass);

          // Granite sill ledge
          const sill = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(op.widthM + 0.12, 0.042, t + 0.12)),
            sillMat
          );
          sill.position.set(wcx, op.sillM - 0.015, 0);
          wallContainer.add(sill);

          // Floor-length linen curtains flanking wide bedroom & living windows (inside room!)
          if (op.widthM >= 1.35) {
            const drapeZ = inwardSign * (t / 2 + 0.12);
            addPleatedCurtain(wallContainer, op.offsetM + 0.03, plan.ceilingHeightM - 0.12, 1, drapeZ);
            addPleatedCurtain(wallContainer, op.offsetM + op.widthM - 0.03, plan.ceilingHeightM - 0.12, -1, drapeZ);
          }
        }
      }
    }

    wallsGroup.add(wallContainer);
  }

  // 2. Room Floors + Stepped POP False Ceiling Tray with Cove Lighting
  for (const room of plan.rooms) {
    if (room.polygon.length < 3) continue;
    const shape = new THREE.Shape();
    room.polygon.forEach(([x, z], idx) => {
      if (idx === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const floorMesh = new THREE.Mesh(
      trackGeo(new THREE.ShapeGeometry(shape)),
      trackMat(makeRoomFloorMaterial(room.type, textures, theme))
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = room.type === "BALCONY" ? -0.015 : 0.002;
    floorMesh.receiveShadow = true;
    floorMesh.name = `floor_${room.id}`;
    floorMesh.userData = { roomId: room.id, roomLabel: room.label, walkable: true };
    floorsGroup.add(floorMesh);

    if (room.type !== "BALCONY") {
      const ceilMesh = new THREE.Mesh(trackGeo(new THREE.ShapeGeometry(shape)), ceilingMat);
      ceilMesh.rotation.x = -Math.PI / 2;
      ceilMesh.position.y = plan.ceilingHeightM;
      ceilingGroup.add(ceilMesh);

      const [rcx, rcz] = room.center;
      const isLarge = room.type === "LIVING" || room.type === "MASTER_BED" || room.type === "DINING";
      const spotOffsets: Array<[number, number]> = isLarge
        ? [
            [-1.15, -0.85],
            [1.15, -0.85],
            [-1.15, 0.85],
            [1.15, 0.85],
          ]
        : [[0, 0]];

      const bezelGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 18));
      const bulbGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 16));
      for (const [ox, oz] of spotOffsets) {
        const bezel = new THREE.Mesh(bezelGeo, metalFrameMat);
        bezel.position.set(rcx + ox, plan.ceilingHeightM - 0.012, rcz + oz);
        const bulb = new THREE.Mesh(bulbGeo, spotGlowMat);
        bulb.position.set(rcx + ox, plan.ceilingHeightM - 0.018, rcz + oz);
        ceilingGroup.add(bezel, bulb);
      }

      // Stepped POP ceiling tray + glowing recessed warm cove strip
      if (room.type === "LIVING" || room.type === "MASTER_BED" || room.type === "BEDROOM") {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [px, pz] of room.polygon) {
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minZ = Math.min(minZ, pz);
          maxZ = Math.max(maxZ, pz);
        }
        const inset = room.type === "LIVING" ? 0.52 : 0.44;
        const cw = Math.max(1.2, maxX - minX - inset * 2);
        const cd = Math.max(1.2, maxZ - minZ - inset * 2);
        const trayY = plan.ceilingHeightM - 0.09;
        const coveY = plan.ceilingHeightM - 0.065;

        // Glow LED strips
        const barH = 0.028;
        const barT = 0.045;
        const nb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw, barH, barT)), coveGlowMat);
        nb.position.set((minX + maxX) / 2, coveY, minZ + inset);
        const sb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw, barH, barT)), coveGlowMat);
        sb.position.set((minX + maxX) / 2, coveY, maxZ - inset);
        const wb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(barT, barH, cd)), coveGlowMat);
        wb.position.set(minX + inset, coveY, (minZ + maxZ) / 2);
        const eb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(barT, barH, cd)), coveGlowMat);
        eb.position.set(maxX - inset, coveY, (minZ + maxZ) / 2);

        // Plaster drop border lip around cove
        const lipH = 0.09;
        const lipT = 0.1;
        const nl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw + 0.16, lipH, lipT)), moldingMat);
        nl.position.set((minX + maxX) / 2, trayY, minZ + inset - 0.06);
        const sl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw + 0.16, lipH, lipT)), moldingMat);
        sl.position.set((minX + maxX) / 2, trayY, maxZ - inset + 0.06);
        const wl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(lipT, lipH, cd + 0.16)), moldingMat);
        wl.position.set(minX + inset - 0.06, trayY, (minZ + maxZ) / 2);
        const el = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(lipT, lipH, cd + 0.16)), moldingMat);
        el.position.set(maxX - inset + 0.06, trayY, (minZ + maxZ) / 2);

        ceilingGroup.add(nb, sb, wb, eb, nl, sl, wl, el);
      }
    }
  }

  root.add(surroundingsGroup, floorsGroup, wallsGroup, wallCapsGroup, ceilingGroup);

  return {
    root,
    wallsGroup,
    floorsGroup,
    ceilingGroup,
    wallCapsGroup,
    surroundingsGroup,
    emissiveMaterials,
    glassMaterials,
    dispose: () => {
      aoTex.dispose();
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
