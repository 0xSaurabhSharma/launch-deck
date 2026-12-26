"use client";

import React, { Suspense, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, Sky } from "@react-three/drei";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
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

const DAY_BG = new THREE.Color("#dbe8f5");
const NIGHT_BG = new THREE.Color("#070c17");
const DAY_SUN_COLOR = new THREE.Color("#ffe7c2"); // Golden-hour warm architectural sunlight!
const NIGHT_MOON_COLOR = new THREE.Color("#7aa2e3");
const DAY_HEMI_SKY = new THREE.Color("#eaf3ff");
const NIGHT_HEMI_SKY = new THREE.Color("#1f2e4d");
const DAY_HEMI_GROUND = new THREE.Color("#9e8b74");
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

  const bgColor = useMemo(() => new THREE.Color("#dbe8f5"), []);

  const maxSpan = Math.max(planWidth, planDepth, 10);
  const cx = planWidth / 2;
  const cz = planDepth / 2;

  const activeAnchors = useMemo(() => lampAnchors.slice(0, 10), [lampAnchors]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const target = nightOverride !== null ? nightOverride : isNight ? 1 : 0;
    nightRef.current = THREE.MathUtils.lerp(nightRef.current, target, Math.min(1, dt * 3.2));
    const n = nightRef.current;

    bgColor.copy(DAY_BG).lerp(NIGHT_BG, n);
    scene.background = bgColor;
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(bgColor);
    }

    if (hemiRef.current) {
      hemiRef.current.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, n);
      hemiRef.current.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, n);
      hemiRef.current.intensity = THREE.MathUtils.lerp(0.72, 0.22, n);
    }

    // Lower golden-hour angle pours warm diagonal sunbeams through real window cutouts!
    if (sunRef.current) {
      sunRef.current.color.copy(DAY_SUN_COLOR).lerp(NIGHT_MOON_COLOR, n);
      sunRef.current.intensity = THREE.MathUtils.lerp(2.75, 0.35, n);
      sunRef.current.position.set(
        THREE.MathUtils.lerp(cx + maxSpan * 1.1, cx - maxSpan * 0.7, n),
        THREE.MathUtils.lerp(maxSpan * 0.72, maxSpan * 0.85, n),
        THREE.MathUtils.lerp(cz + maxSpan * 0.92, cz - maxSpan * 0.8, n)
      );
    }

    for (let i = 0; i < activeAnchors.length; i++) {
      const light = pointRefs.current[i];
      if (!light) continue;
      const anchor = activeAnchors[i];
      light.intensity = THREE.MathUtils.lerp(anchor.intensityDay, anchor.intensityNight, n);
    }

    const emissiveVal = THREE.MathUtils.lerp(0.32, 2.5, n);
    for (const mat of emissiveMaterials) {
      mat.emissiveIntensity = emissiveVal;
    }

    if (bloomRef.current) {
      bloomRef.current.intensity = THREE.MathUtils.lerp(0.12, 0.45, n);
    }
  });

  const effectiveNight = nightOverride !== null ? nightOverride : isNight ? 1 : 0;
  const hdriFile =
    effectiveNight > 0.5 ? "/hdri/courtyard_night.hdr" : "/hdri/hotel_rooftop_balcony.hdr";

  return (
    <>
      <fog attach="fog" args={[effectiveNight > 0.5 ? "#070c17" : "#dbe8f5", 26, 85]} />

      {effectiveNight < 0.7 && (
        <Sky
          distance={4500}
          sunPosition={[cx + maxSpan * 1.1, maxSpan * 0.58, cz + maxSpan * 0.9]}
          inclination={0.44}
          azimuth={0.28}
          turbidity={5.5}
          rayleigh={0.95}
        />
      )}

      {/* Real Poly Haven CC0 studio HDRIs for physical marble/brass/glass reflections */}
      <Suspense
        fallback={
          <Environment resolution={128} frames={1} environmentIntensity={0.55}>
            <Lightformer form="rect" intensity={2} position={[0, 10, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[18, 18, 1]} color="#fff7ea" />
          </Environment>
        }
      >
        <Environment
          key={hdriFile}
          files={hdriFile}
          environmentIntensity={THREE.MathUtils.lerp(0.88, 0.28, effectiveNight)}
        />
      </Suspense>

      <hemisphereLight ref={hemiRef} args={["#eaf3ff", "#9e8b74", 0.72]} />

      <directionalLight
        ref={sunRef}
        position={[cx + maxSpan * 1.1, maxSpan * 0.72, cz + maxSpan * 0.92]}
        intensity={2.75}
        color="#ffe7c2"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00035}
        shadow-normalBias={0.025}
        shadow-radius={3}
        shadow-camera-left={-maxSpan}
        shadow-camera-right={maxSpan}
        shadow-camera-top={maxSpan}
        shadow-camera-bottom={-maxSpan}
        shadow-camera-near={1}
        shadow-camera-far={maxSpan * 4.5}
      />

      {/* Cool sky bounce fill from opposite azimuth for rich warm-vs-cool contrast */}
      <directionalLight
        position={[cx - maxSpan * 1.0, maxSpan * 0.52, cz - maxSpan * 0.8]}
        intensity={effectiveNight > 0.6 ? 0.14 : 0.52}
        color="#b8d0f5"
      />

      {/* Soft GI-style floor contact shadows planting every sofa, table, bed, and planter */}
      <ContactShadows
        position={[cx, 0.008, cz]}
        opacity={effectiveNight > 0.5 ? 0.45 : 0.34}
        scale={Math.max(planWidth, planDepth) + 2}
        blur={2.1}
        far={2.4}
        resolution={256}
        frames={1}
        color="#1d1812"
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

      {/* Cinematic post-processing: subtle bloom + gentle lens vignette + ACES filmic tone mapping */}
      <EffectComposer multisampling={0}>
        <Bloom
          ref={bloomRef as React.RefObject<never>}
          mipmapBlur
          luminanceThreshold={0.96}
          intensity={0.18}
        />
        <Vignette eskil={false} offset={0.28} darkness={0.28} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  );
}
