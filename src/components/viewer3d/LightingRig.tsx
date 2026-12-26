"use client";

import React, { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, Sky } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import * as THREE from "three";
import type { LampLightAnchor } from "@/lib/three/furniture-factory";

interface LightingRigProps {
  isNight: boolean;
  /** Optional 0..1 override during Day->Night Auto-Tour recording */
  nightOverride?: number | null;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  lampAnchors: LampLightAnchor[];
  planWidth: number;
  planDepth: number;
}

const DAY_BG = new THREE.Color("#dbeafe");
const NIGHT_BG = new THREE.Color("#070c17");
const DAY_SUN_COLOR = new THREE.Color("#fff5e0");
const NIGHT_MOON_COLOR = new THREE.Color("#7aa2e3");
const DAY_HEMI_SKY = new THREE.Color("#eef6ff");
const NIGHT_HEMI_SKY = new THREE.Color("#1f2e4d");
const DAY_HEMI_GROUND = new THREE.Color("#a89b8a");
const NIGHT_HEMI_GROUND = new THREE.Color("#141820");

export function LightingRig({
  isNight,
  nightOverride = null,
  emissiveMaterials,
  lampAnchors,
  planWidth,
  planDepth,
}: LightingRigProps) {
  const { scene } = useThree();
  const nightRef = useRef(isNight ? 1 : 0);
  const sunRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const pointRefs = useRef<Array<THREE.PointLight | null>>([]);
  const bloomRef = useRef<{ intensity: number } | null>(null);

  const tmpColor = useMemo(() => new THREE.Color(), []);
  const bgColor = useMemo(() => new THREE.Color("#dbeafe"), []);

  const maxSpan = Math.max(planWidth, planDepth, 10);
  const cx = planWidth / 2;
  const cz = planDepth / 2;

  // Limit active dynamic point lights to keep mobile/laptop GPUs silky smooth
  const activeAnchors = useMemo(() => lampAnchors.slice(0, 10), [lampAnchors]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const target = nightOverride !== null ? nightOverride : isNight ? 1 : 0;
    nightRef.current = THREE.MathUtils.lerp(nightRef.current, target, Math.min(1, dt * 3.2));
    const n = nightRef.current;

    // Sky/background color & fog
    bgColor.copy(DAY_BG).lerp(NIGHT_BG, n);
    scene.background = bgColor;
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(bgColor);
    }

    // Hemisphere ambient fill
    if (hemiRef.current) {
      hemiRef.current.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, n);
      hemiRef.current.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, n);
      hemiRef.current.intensity = THREE.MathUtils.lerp(0.85, 0.24, n);
    }

    // Directional sun <-> moon
    if (sunRef.current) {
      sunRef.current.color.copy(DAY_SUN_COLOR).lerp(NIGHT_MOON_COLOR, n);
      sunRef.current.intensity = THREE.MathUtils.lerp(2.2, 0.35, n);
      sunRef.current.position.set(
        THREE.MathUtils.lerp(cx + maxSpan * 0.9, cx - maxSpan * 0.7, n),
        THREE.MathUtils.lerp(maxSpan * 1.15, maxSpan * 0.85, n),
        THREE.MathUtils.lerp(cz + maxSpan * 0.75, cz - maxSpan * 0.8, n)
      );
    }

    // Interior practical warm lamps & ceiling lights
    for (let i = 0; i < activeAnchors.length; i++) {
      const light = pointRefs.current[i];
      if (!light) continue;
      const anchor = activeAnchors[i];
      light.intensity = THREE.MathUtils.lerp(anchor.intensityDay, anchor.intensityNight, n);
    }

    // Emissive lampshades, cove strips, recessed spots
    const emissiveVal = THREE.MathUtils.lerp(0.28, 2.4, n);
    for (const mat of emissiveMaterials) {
      mat.emissiveIntensity = emissiveVal;
    }

    // Subtle bloom intensity rises gracefully at night
    if (bloomRef.current) {
      bloomRef.current.intensity = THREE.MathUtils.lerp(0.08, 0.42, n);
    }

    // Avoid unused warning
    tmpColor.copy(bgColor);
  });

  const effectiveNight = nightOverride !== null ? nightOverride : isNight ? 1 : 0;

  return (
    <>
      <fog attach="fog" args={[effectiveNight > 0.5 ? "#070c17" : "#dbeafe", 28, 85]} />

      {effectiveNight < 0.7 && (
        <Sky
          distance={4500}
          sunPosition={[cx + maxSpan * 0.9, maxSpan * 1.0, cz + maxSpan * 0.7]}
          inclination={0.48}
          azimuth={0.25}
          turbidity={4.5}
          rayleigh={0.85}
        />
      )}

      <Environment
        resolution={256}
        frames={1}
        environmentIntensity={THREE.MathUtils.lerp(0.65, 0.2, effectiveNight)}
      >
        <Lightformer
          form="rect"
          intensity={2.2}
          position={[0, 10, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[18, 18, 1]}
          color="#fff9ef"
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          position={[10, 4, 8]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={[10, 5, 1]}
          color="#dbeafe"
        />
        <Lightformer
          form="rect"
          intensity={1.1}
          position={[-10, 4, -8]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[10, 5, 1]}
          color="#fde68a"
        />
      </Environment>

      <hemisphereLight ref={hemiRef} args={["#eef6ff", "#a89b8a", 0.85]} />

      <directionalLight
        ref={sunRef}
        position={[cx + maxSpan * 0.9, maxSpan * 1.15, cz + maxSpan * 0.75]}
        intensity={2.2}
        color="#fff5e0"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-maxSpan}
        shadow-camera-right={maxSpan}
        shadow-camera-top={maxSpan}
        shadow-camera-bottom={-maxSpan}
        shadow-camera-near={1}
        shadow-camera-far={maxSpan * 4.5}
      />

      <directionalLight
        position={[cx - maxSpan, maxSpan * 0.55, cz - maxSpan * 0.8]}
        intensity={effectiveNight > 0.6 ? 0.12 : 0.45}
        color="#c7d8ff"
      />

      {activeAnchors.map((anchor, idx) => (
        <pointLight
          key={idx}
          ref={(el) => {
            pointRefs.current[idx] = el;
          }}
          position={anchor.position}
          color={anchor.color}
          intensity={effectiveNight > 0.5 ? anchor.intensityNight : anchor.intensityDay}
          distance={anchor.distance}
          decay={2}
        />
      ))}

      <EffectComposer multisampling={4}>
        <Bloom
          ref={bloomRef as React.RefObject<never>}
          mipmapBlur
          luminanceThreshold={0.95}
          intensity={0.22}
        />
      </EffectComposer>
    </>
  );
}
