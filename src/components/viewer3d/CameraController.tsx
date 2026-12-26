"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import type { ObstacleBox } from "@/lib/three/furniture-factory";
import { findWalkPath, type TourPath } from "@/lib/three/pathfinder";
import type { CameraPose2D } from "@/components/viewer3d/MiniMap";
import type { Opening, PlanGeometry, RoomZone, WallSegment } from "@/types/geometry";

export type ViewerMode = "dollhouse" | "walkthrough" | "autotour";

export type DpadAction =
  | "forward"
  | "back"
  | "left"
  | "right"
  | "turnLeft"
  | "turnRight";

const EYE_LEVEL_Y = 1.62;
const TOUR_DURATION_SEC = 28;
const CAMERA_RADIUS_M = 0.28;

interface SolidWallSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  halfThick: number;
}

/**
 * Splits every wall around floor-level openings (doors, arches, balcony sliders)
 * so the player collides smoothly with SOLID wall segments and slides right through doorways!
 */
function buildSolidWallSegments(plan: PlanGeometry): SolidWallSegment[] {
  const openingsByWall = new Map<string, Opening[]>();
  for (const op of plan.openings) {
    if (op.type === "window" || op.sillM > 0.4) continue;
    const arr = openingsByWall.get(op.wallId) ?? [];
    arr.push(op);
    openingsByWall.set(op.wallId, arr);
  }

  const out: SolidWallSegment[] = [];
  for (const w of plan.walls as WallSegment[]) {
    const dx = w.end[0] - w.start[0];
    const dz = w.end[1] - w.start[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const ux = dx / len;
    const uz = dz / len;
    const halfThick = Math.max(0.06, w.thicknessM / 2);

    const ops = (openingsByWall.get(w.id) ?? []).sort((a, b) => a.offsetM - b.offsetM);
    let cursor = 0;
    for (const op of ops) {
      const a = Math.max(0, Math.min(len, op.offsetM + 0.04));
      const b = Math.max(a, Math.min(len, op.offsetM + op.widthM - 0.04));
      if (a - cursor > 0.06) {
        out.push({
          x1: w.start[0] + ux * cursor,
          z1: w.start[1] + uz * cursor,
          x2: w.start[0] + ux * a,
          z2: w.start[1] + uz * a,
          halfThick,
        });
      }
      cursor = Math.max(cursor, b);
    }
    if (len - cursor > 0.06) {
      out.push({
        x1: w.start[0] + ux * cursor,
        z1: w.start[1] + uz * cursor,
        x2: w.end[0],
        z2: w.end[1],
        halfThick,
      });
    }
  }
  return out;
}

function resolveWallCollisions(
  x: number,
  z: number,
  segments: SolidWallSegment[],
  planW: number,
  planD: number
): [number, number] {
  let rx = Math.max(0.32, Math.min(planW - 0.32, x));
  let rz = Math.max(0.32, Math.min(planD - 0.32, z));

  // Two relaxation passes keep corners super crisp with zero jitter
  for (let pass = 0; pass < 2; pass++) {
    for (const seg of segments) {
      const sx = seg.x2 - seg.x1;
      const sz = seg.z2 - seg.z1;
      const lenSq = sx * sx + sz * sz;
      if (lenSq < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((rx - seg.x1) * sx + (rz - seg.z1) * sz) / lenSq));
      const cx = seg.x1 + t * sx;
      const cz = seg.z1 + t * sz;
      const dx = rx - cx;
      const dz = rz - cz;
      const dist = Math.hypot(dx, dz);
      const minDist = seg.halfThick + CAMERA_RADIUS_M;
      if (dist < minDist) {
        if (dist > 1e-4) {
          const push = minDist - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Perpendicular fallback nudge if sitting dead-on centerline
          const len = Math.sqrt(lenSq);
          rx += (-sz / len) * minDist;
          rz += (sx / len) * minDist;
        }
      }
    }
  }

  return [rx, rz];
}

interface CameraControllerProps {
  mode: ViewerMode;
  plan: PlanGeometry;
  obstacles: ObstacleBox[];
  tourPath: TourPath | null;
  jumpTarget: { room: RoomZone; nonce: number } | null;
  pointGlideTarget: { x: number; z: number; nonce: number } | null;
  activeDpadRef: React.MutableRefObject<Set<DpadAction>>;
  tourPlaying: boolean;
  onCameraPose?: (pose: CameraPose2D, roomId: string | null) => void;
  onTourProgress?: (progress: number, roomLabel: string) => void;
  onTourComplete?: () => void;
}

function pointInPolygon(x: number, z: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function CameraController({
  mode,
  plan,
  obstacles,
  tourPath,
  jumpTarget,
  pointGlideTarget,
  activeDpadRef,
  tourPlaying,
  onCameraPose,
  onTourProgress,
  onTourComplete,
}: CameraControllerProps) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const solidWalls = useMemo(() => buildSolidWallSegments(plan), [plan]);

  // Shared animation targets
  const desiredCamPos = useRef(new THREE.Vector3());
  const desiredLookAt = useRef(new THREE.Vector3());
  const currentLookAt = useRef(new THREE.Vector3(plan.widthM / 2, 0.8, plan.depthM / 2));
  const isTransitioning = useRef(false);

  // Walkthrough state (collision-free + smooth A* multi-waypoint queue!)
  const yawRef = useRef(0);
  const pitchRef = useRef(-0.04);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<[number, number]>([0, 0]);
  const keysRef = useRef<Set<string>>(new Set());
  const pathQueueRef = useRef<THREE.Vector3[]>([]);
  const finalYawTargetRef = useRef<number | null>(null);

  // Auto-tour state
  const tourTimeRef = useRef(0);
  const lastReportRef = useRef(0);
  const lastPoseReportRef = useRef(0);
  const completedRef = useRef(false);

  // Temp vectors
  const tmpForward = useRef(new THREE.Vector3());
  const tmpRight = useRef(new THREE.Vector3());
  const tmpMove = useRef(new THREE.Vector3());
  const tmpLook = useRef(new THREE.Vector3());
  const tmpDir = useRef(new THREE.Vector3());
  const tmpEuler = useRef(new THREE.Euler(0, 0, 0, "YXZ"));

  const cx = plan.widthM / 2;
  const cz = plan.depthM / 2;
  const maxSpan = Math.max(plan.widthM, plan.depthM, 9);

  // Reset camera cleanly on mode or plan change
  useEffect(() => {
    pathQueueRef.current = [];
    finalYawTargetRef.current = null;

    if (mode === "dollhouse") {
      desiredCamPos.current.set(cx + maxSpan * 0.44, maxSpan * 1.18, cz + maxSpan * 0.64);
      desiredLookAt.current.set(cx, 0.35, cz);
      isTransitioning.current = true;
    } else if (mode === "walkthrough") {
      const startRoom =
        plan.rooms.find((r) => r.id === plan.tourOrder[0]) ??
        plan.rooms.find((r) => r.type === "LIVING") ??
        plan.rooms[0];
      if (startRoom) {
        const [sx, sz] = resolveWallCollisions(
          startRoom.center[0],
          startRoom.center[1],
          solidWalls,
          plan.widthM,
          plan.depthM
        );
        camera.position.set(sx, EYE_LEVEL_Y, sz);
        const dx = startRoom.focalPoint[0] - sx;
        const dz = startRoom.focalPoint[1] - sz;
        yawRef.current = Math.hypot(dx, dz) > 0.1 ? Math.atan2(-dx, -dz) : 0;
        pitchRef.current = -0.05;
        tmpEuler.current.set(pitchRef.current, yawRef.current, 0, "YXZ");
        camera.quaternion.setFromEuler(tmpEuler.current);
      }
      isTransitioning.current = false;
    } else if (mode === "autotour") {
      tourTimeRef.current = 0;
      completedRef.current = false;
      isTransitioning.current = false;
      if (tourPath) {
        tourPath.curve.getPointAt(0, camera.position);
        tourPath.evaluateLookAt(0, currentLookAt.current);
        camera.lookAt(currentLookAt.current);
      }
    }
  }, [mode, plan, solidWalls, cx, cz, maxSpan, camera, tourPath]);

  // Helper to queue collision-free A* walk path in walkthrough mode
  function startSafeWalkTo(tx: number, tz: number, lookAtTarget?: [number, number]) {
    const waypoints = findWalkPath(
      plan,
      obstacles,
      camera.position.x,
      camera.position.z,
      tx,
      tz
    );
    pathQueueRef.current = waypoints.slice(1);
    if (pathQueueRef.current.length === 0 && waypoints.length > 0) {
      pathQueueRef.current = waypoints;
    }
    if (lookAtTarget) {
      const dx = lookAtTarget[0] - tx;
      const dz = lookAtTarget[1] - tz;
      finalYawTargetRef.current = Math.hypot(dx, dz) > 0.1 ? Math.atan2(-dx, -dz) : null;
    } else {
      finalYawTargetRef.current = null;
    }
  }

  // Handle explicit room jump (Dollhouse pin or Walkthrough bottom bar / prev-next)
  useEffect(() => {
    if (!jumpTarget) return;
    const { room } = jumpTarget;
    if (mode === "dollhouse") {
      desiredCamPos.current.set(room.center[0] + 3.0, 4.9, room.center[1] + 4.1);
      desiredLookAt.current.set(room.center[0], 0.65, room.center[1]);
      isTransitioning.current = true;
    } else if (mode === "walkthrough") {
      startSafeWalkTo(room.center[0], room.center[1], room.focalPoint);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTarget, mode]);

  // Handle floor tap or MiniMap click
  useEffect(() => {
    if (!pointGlideTarget) return;
    if (mode === "dollhouse") {
      desiredCamPos.current.set(pointGlideTarget.x + 2.8, 4.8, pointGlideTarget.z + 3.8);
      desiredLookAt.current.set(pointGlideTarget.x, 0.55, pointGlideTarget.z);
      isTransitioning.current = true;
    } else if (mode === "walkthrough") {
      startSafeWalkTo(pointGlideTarget.x, pointGlideTarget.z);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointGlideTarget, mode]);

  // Keyboard WASD + drag-look listeners
  useEffect(() => {
    if (mode !== "walkthrough") return;
    const dom = gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysRef.current.add(e.key.toLowerCase());
      pathQueueRef.current = [];
      finalYawTargetRef.current = null;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastPointerRef.current = [e.clientX, e.clientY];
      pathQueueRef.current = [];
      finalYawTargetRef.current = null;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const [lx, ly] = lastPointerRef.current;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lastPointerRef.current = [e.clientX, e.clientY];
      yawRef.current -= dx * 0.0042;
      pitchRef.current = Math.max(-0.6, Math.min(0.55, pitchRef.current - dy * 0.0036));
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [mode, gl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    if (mode === "dollhouse") {
      if (isTransitioning.current && controlsRef.current) {
        camera.position.lerp(desiredCamPos.current, Math.min(1, dt * 4.2));
        controlsRef.current.target.lerp(desiredLookAt.current, Math.min(1, dt * 4.2));
        controlsRef.current.update();
        if (
          camera.position.distanceTo(desiredCamPos.current) < 0.08 &&
          controlsRef.current.target.distanceTo(desiredLookAt.current) < 0.08
        ) {
          isTransitioning.current = false;
        }
      }
      // Report orbit target position on minimap
      const now = performance.now();
      if (onCameraPose && controlsRef.current && now - lastPoseReportRef.current > 75) {
        lastPoseReportRef.current = now;
        const t = controlsRef.current.target;
        const dx = t.x - camera.position.x;
        const dz = t.z - camera.position.z;
        const yaw = Math.atan2(-dx, -dz);
        const room = plan.rooms.find((r) => pointInPolygon(t.x, t.z, r.polygon)) ?? null;
        onCameraPose({ x: t.x, z: t.z, yaw }, room?.id ?? null);
      }
      return;
    }

    if (mode === "walkthrough") {
      const dpad = activeDpadRef.current;
      const turnSpeed = 1.65;
      if (dpad.has("turnLeft") || keysRef.current.has("q")) {
        yawRef.current += turnSpeed * dt;
        pathQueueRef.current = [];
      }
      if (dpad.has("turnRight") || keysRef.current.has("e")) {
        yawRef.current -= turnSpeed * dt;
        pathQueueRef.current = [];
      }

      const manualForward =
        keysRef.current.has("w") || keysRef.current.has("arrowup") || dpad.has("forward");
      const manualBack =
        keysRef.current.has("s") || keysRef.current.has("arrowdown") || dpad.has("back");
      const manualRight =
        keysRef.current.has("d") || keysRef.current.has("arrowright") || dpad.has("right");
      const manualLeft =
        keysRef.current.has("a") || keysRef.current.has("arrowleft") || dpad.has("left");

      if (manualForward || manualBack || manualRight || manualLeft) {
        pathQueueRef.current = [];
        finalYawTargetRef.current = null;
        tmpForward.current.set(0, 0, -1).applyEuler(new THREE.Euler(0, yawRef.current, 0));
        tmpRight.current.set(1, 0, 0).applyEuler(new THREE.Euler(0, yawRef.current, 0));
        tmpMove.current.set(0, 0, 0);
        if (manualForward) tmpMove.current.add(tmpForward.current);
        if (manualBack) tmpMove.current.sub(tmpForward.current);
        if (manualRight) tmpMove.current.add(tmpRight.current);
        if (manualLeft) tmpMove.current.sub(tmpRight.current);

        if (tmpMove.current.lengthSq() > 0) {
          const walkSpeed = 2.05; // calm realistic indoor walking pace
          tmpMove.current.normalize().multiplyScalar(walkSpeed * dt);
          const [nx, nz] = resolveWallCollisions(
            camera.position.x + tmpMove.current.x,
            camera.position.z + tmpMove.current.z,
            solidWalls,
            plan.widthM,
            plan.depthM
          );
          camera.position.x = nx;
          camera.position.z = nz;
          camera.position.y = EYE_LEVEL_Y;
        }
      } else if (pathQueueRef.current.length > 0) {
        // Follow A* multi-waypoint spline smoothly through doorways!
        const nextPt = pathQueueRef.current[0];
        tmpDir.current.set(nextPt.x - camera.position.x, 0, nextPt.z - camera.position.z);
        const dist = tmpDir.current.length();
        const glideSpeed = 2.25;
        if (dist <= 0.14) {
          pathQueueRef.current.shift();
        } else {
          tmpDir.current.normalize();
          const step = Math.min(dist, glideSpeed * dt);
          const [nx, nz] = resolveWallCollisions(
            camera.position.x + tmpDir.current.x * step,
            camera.position.z + tmpDir.current.z * step,
            solidWalls,
            plan.widthM,
            plan.depthM
          );
          camera.position.x = nx;
          camera.position.z = nz;
          camera.position.y = EYE_LEVEL_Y;

          // Gently steer camera yaw toward walking direction
          const desiredYaw = Math.atan2(-tmpDir.current.x, -tmpDir.current.z);
          let diff = desiredYaw - yawRef.current;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          yawRef.current += diff * Math.min(1, dt * 3.8);
        }
      } else if (finalYawTargetRef.current !== null) {
        let diff = finalYawTargetRef.current - yawRef.current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        yawRef.current += diff * Math.min(1, dt * 3.5);
        if (Math.abs(diff) < 0.02) finalYawTargetRef.current = null;
      }

      tmpEuler.current.set(pitchRef.current, yawRef.current, 0, "YXZ");
      camera.quaternion.setFromEuler(tmpEuler.current);

      const now = performance.now();
      if (onCameraPose && now - lastPoseReportRef.current > 60) {
        lastPoseReportRef.current = now;
        const room =
          plan.rooms.find((r) => pointInPolygon(camera.position.x, camera.position.z, r.polygon)) ??
          null;
        onCameraPose(
          { x: camera.position.x, z: camera.position.z, yaw: yawRef.current },
          room?.id ?? null
        );
      }
      return;
    }

    if (mode === "autotour" && tourPath && tourPlaying && !completedRef.current) {
      tourTimeRef.current = Math.min(TOUR_DURATION_SEC, tourTimeRef.current + dt);
      const rawT = tourTimeRef.current / TOUR_DURATION_SEC;
      const easedT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      tourPath.curve.getPointAt(easedT, desiredCamPos.current);
      desiredCamPos.current.y = EYE_LEVEL_Y + Math.sin(rawT * Math.PI * 5) * 0.012;
      camera.position.lerp(desiredCamPos.current, Math.min(1, dt * 6.5));

      tourPath.evaluateLookAt(easedT, tmpLook.current);
      currentLookAt.current.lerp(tmpLook.current, Math.min(1, dt * 3.4));
      camera.lookAt(currentLookAt.current);

      const now = performance.now();
      if (now - lastReportRef.current > 80) {
        lastReportRef.current = now;
        let currentRoomLabel = tourPath.roomStops[0]?.label ?? "";
        let activeId: string | null = tourPath.roomStops[0]?.roomId ?? null;
        for (const stop of tourPath.roomStops) {
          if (easedT >= stop.t - 0.03) {
            currentRoomLabel = stop.label;
            activeId = stop.roomId;
          }
        }
        onTourProgress?.(rawT, currentRoomLabel);
        const dx = currentLookAt.current.x - camera.position.x;
        const dz = currentLookAt.current.z - camera.position.z;
        onCameraPose?.(
          { x: camera.position.x, z: camera.position.z, yaw: Math.atan2(-dx, -dz) },
          activeId
        );
      }

      if (rawT >= 1) {
        completedRef.current = true;
        onTourProgress?.(1, tourPath.roomStops[tourPath.roomStops.length - 1]?.label ?? "");
        onTourComplete?.();
      }
    }
  });

  if (mode !== "dollhouse") return null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={3.2}
      maxDistance={maxSpan * 2.6}
      maxPolarAngle={Math.PI * 0.46}
      target={[cx, 0.45, cz]}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}
