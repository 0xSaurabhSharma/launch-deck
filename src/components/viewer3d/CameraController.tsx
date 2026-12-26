"use client";

import React, { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import type { TourPath } from "@/lib/three/pathfinder";
import type { PlanGeometry, RoomZone } from "@/types/geometry";

export type ViewerMode = "dollhouse" | "walkthrough" | "autotour";

const EYE_LEVEL_Y = 1.62;
const TOUR_DURATION_SEC = 26;

interface CameraControllerProps {
  mode: ViewerMode;
  plan: PlanGeometry;
  tourPath: TourPath | null;
  jumpTarget: { room: RoomZone; nonce: number } | null;
  floorGlideTarget: { x: number; z: number; nonce: number } | null;
  tourPlaying: boolean;
  onTourProgress?: (progress: number, roomLabel: string) => void;
  onTourComplete?: () => void;
}

export function CameraController({
  mode,
  plan,
  tourPath,
  jumpTarget,
  floorGlideTarget,
  tourPlaying,
  onTourProgress,
  onTourComplete,
}: CameraControllerProps) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  // Shared animation targets
  const desiredCamPos = useRef(new THREE.Vector3());
  const desiredLookAt = useRef(new THREE.Vector3());
  const currentLookAt = useRef(new THREE.Vector3(plan.widthM / 2, 0.8, plan.depthM / 2));
  const isTransitioning = useRef(false);

  // First-person walkthrough state
  const yawRef = useRef(0);
  const pitchRef = useRef(-0.04);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<[number, number]>([0, 0]);
  const keysRef = useRef<Set<string>>(new Set());
  const walkGlideRef = useRef<THREE.Vector3 | null>(null);

  // Auto-tour state
  const tourTimeRef = useRef(0);
  const lastReportRef = useRef(0);
  const completedRef = useRef(false);

  // Temp vectors
  const tmpForward = useRef(new THREE.Vector3());
  const tmpRight = useRef(new THREE.Vector3());
  const tmpMove = useRef(new THREE.Vector3());
  const tmpLook = useRef(new THREE.Vector3());
  const tmpEuler = useRef(new THREE.Euler(0, 0, 0, "YXZ"));

  const cx = plan.widthM / 2;
  const cz = plan.depthM / 2;
  const maxSpan = Math.max(plan.widthM, plan.depthM, 9);

  // Reset camera cleanly on mode or plan change
  useEffect(() => {
    walkGlideRef.current = null;

    if (mode === "dollhouse") {
      desiredCamPos.current.set(cx + maxSpan * 0.65, maxSpan * 0.92, cz + maxSpan * 0.95);
      desiredLookAt.current.set(cx, 0.4, cz);
      isTransitioning.current = true;
    } else if (mode === "walkthrough") {
      const startRoom =
        plan.rooms.find((r) => r.id === plan.tourOrder[0]) ??
        plan.rooms.find((r) => r.type === "LIVING") ??
        plan.rooms[0];
      if (startRoom) {
        camera.position.set(startRoom.center[0], EYE_LEVEL_Y, startRoom.center[1]);
        const dx = startRoom.focalPoint[0] - startRoom.center[0];
        const dz = startRoom.focalPoint[1] - startRoom.center[1];
        if (Math.hypot(dx, dz) > 0.1) {
          yawRef.current = Math.atan2(-dx, -dz);
        } else {
          yawRef.current = 0;
        }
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
  }, [mode, plan, cx, cz, maxSpan, camera, tourPath]);

  // Handle explicit room jump (Dollhouse pin or Walkthrough bottom bar pill)
  useEffect(() => {
    if (!jumpTarget) return;
    const { room } = jumpTarget;
    if (mode === "dollhouse") {
      desiredCamPos.current.set(room.center[0] + 3.2, 5.2, room.center[1] + 4.4);
      desiredLookAt.current.set(room.center[0], 0.6, room.center[1]);
      isTransitioning.current = true;
    } else if (mode === "walkthrough") {
      walkGlideRef.current = new THREE.Vector3(room.center[0], EYE_LEVEL_Y, room.center[1]);
      const dx = room.focalPoint[0] - room.center[0];
      const dz = room.focalPoint[1] - room.center[1];
      if (Math.hypot(dx, dz) > 0.1) {
        yawRef.current = Math.atan2(-dx, -dz);
      }
      pitchRef.current = -0.05;
    }
  }, [jumpTarget, mode]);

  // Handle tap/click on floor to glide in walkthrough mode
  useEffect(() => {
    if (!floorGlideTarget || mode !== "walkthrough") return;
    walkGlideRef.current = new THREE.Vector3(
      Math.max(0.45, Math.min(plan.widthM - 0.45, floorGlideTarget.x)),
      EYE_LEVEL_Y,
      Math.max(0.45, Math.min(plan.depthM - 0.45, floorGlideTarget.z))
    );
  }, [floorGlideTarget, mode, plan.widthM, plan.depthM]);

  // Desktop keyboard WASD + pointer drag look in walkthrough mode
  useEffect(() => {
    if (mode !== "walkthrough") return;
    const dom = gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      keysRef.current.add(e.key.toLowerCase());
      walkGlideRef.current = null;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onPointerDown = (e: PointerEvent) => {
      draggingRef.current = true;
      lastPointerRef.current = [e.clientX, e.clientY];
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const [lx, ly] = lastPointerRef.current;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lastPointerRef.current = [e.clientX, e.clientY];
      yawRef.current -= dx * 0.0045;
      pitchRef.current = Math.max(-0.65, Math.min(0.65, pitchRef.current - dy * 0.0038));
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

    if (mode === "dollhouse" && isTransitioning.current && controlsRef.current) {
      camera.position.lerp(desiredCamPos.current, Math.min(1, dt * 4.5));
      controlsRef.current.target.lerp(desiredLookAt.current, Math.min(1, dt * 4.5));
      controlsRef.current.update();
      if (
        camera.position.distanceTo(desiredCamPos.current) < 0.08 &&
        controlsRef.current.target.distanceTo(desiredLookAt.current) < 0.08
      ) {
        isTransitioning.current = false;
      }
      return;
    }

    if (mode === "walkthrough") {
      tmpEuler.current.set(pitchRef.current, yawRef.current, 0, "YXZ");
      camera.quaternion.setFromEuler(tmpEuler.current);

      if (walkGlideRef.current) {
        camera.position.lerp(walkGlideRef.current, Math.min(1, dt * 5));
        if (camera.position.distanceTo(walkGlideRef.current) < 0.06) {
          walkGlideRef.current = null;
        }
      } else if (keysRef.current.size > 0) {
        tmpForward.current.set(0, 0, -1).applyEuler(new THREE.Euler(0, yawRef.current, 0));
        tmpRight.current.set(1, 0, 0).applyEuler(new THREE.Euler(0, yawRef.current, 0));
        tmpMove.current.set(0, 0, 0);

        if (keysRef.current.has("w") || keysRef.current.has("arrowup")) {
          tmpMove.current.add(tmpForward.current);
        }
        if (keysRef.current.has("s") || keysRef.current.has("arrowdown")) {
          tmpMove.current.sub(tmpForward.current);
        }
        if (keysRef.current.has("d") || keysRef.current.has("arrowright")) {
          tmpMove.current.add(tmpRight.current);
        }
        if (keysRef.current.has("a") || keysRef.current.has("arrowleft")) {
          tmpMove.current.sub(tmpRight.current);
        }

        if (tmpMove.current.lengthSq() > 0) {
          tmpMove.current.normalize().multiplyScalar(2.6 * dt);
          camera.position.x = Math.max(0.4, Math.min(plan.widthM - 0.4, camera.position.x + tmpMove.current.x));
          camera.position.z = Math.max(0.4, Math.min(plan.depthM - 0.4, camera.position.z + tmpMove.current.z));
          camera.position.y = EYE_LEVEL_Y;
        }
      }
      return;
    }

    if (mode === "autotour" && tourPath && tourPlaying && !completedRef.current) {
      tourTimeRef.current = Math.min(TOUR_DURATION_SEC, tourTimeRef.current + dt);
      const rawT = tourTimeRef.current / TOUR_DURATION_SEC;
      // Gentle cinematic ease-in / ease-out curve
      const easedT = rawT < 0.5
        ? 2 * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      tourPath.curve.getPointAt(easedT, desiredCamPos.current);
      // Slight gentle architectural sway for cinematic breathing
      desiredCamPos.current.y = EYE_LEVEL_Y + Math.sin(rawT * Math.PI * 6) * 0.018;
      camera.position.lerp(desiredCamPos.current, Math.min(1, dt * 8));

      tourPath.evaluateLookAt(easedT, tmpLook.current);
      currentLookAt.current.lerp(tmpLook.current, Math.min(1, dt * 3.8));
      camera.lookAt(currentLookAt.current);

      // Update UI progress smoothly (~12Hz)
      const now = performance.now();
      if (onTourProgress && now - lastReportRef.current > 85) {
        lastReportRef.current = now;
        let currentRoomLabel = tourPath.roomStops[0]?.label ?? "";
        for (const stop of tourPath.roomStops) {
          if (easedT >= stop.t - 0.03) currentRoomLabel = stop.label;
        }
        onTourProgress(rawT, currentRoomLabel);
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
      maxDistance={maxSpan * 2.5}
      maxPolarAngle={Math.PI * 0.46}
      target={[cx, 0.4, cz]}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}
