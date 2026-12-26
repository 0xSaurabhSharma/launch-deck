import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type ModelKey =
  | "sofa_03"
  | "modern_coffee_table_01"
  | "modern_arm_chair_01"
  | "modern_wooden_cabinet"
  | "potted_plant_02"
  | "brass_vase_01"
  | "brass_diya_lantern"
  | "modern_ceiling_lamp_01"
  | "mid_century_lounge_chair"
  | "dining_chair_02";

export interface ModelSlot {
  key: ModelKey;
  /** World [x, y, z] where model's bottom-center (or top-center when hangFromTop=true) rests */
  position: [number, number, number];
  rotationY?: number;
  /** Desired uniform scale based on largest horizontal span (X/Z) or exact height */
  fitWidth?: number;
  fitHeight?: number;
  hangFromTop?: boolean;
  /** Optional placeholder mesh/group hidden once real glTF finishes loading */
  fallbackObject?: THREE.Object3D;
}

const MODEL_PATHS: Record<ModelKey, string> = {
  sofa_03: "/models/sofa_03/sofa_03_1k.gltf",
  modern_coffee_table_01: "/models/modern_coffee_table_01/modern_coffee_table_01_1k.gltf",
  modern_arm_chair_01: "/models/modern_arm_chair_01/modern_arm_chair_01_1k.gltf",
  modern_wooden_cabinet: "/models/modern_wooden_cabinet/modern_wooden_cabinet_1k.gltf",
  potted_plant_02: "/models/potted_plant_02/potted_plant_02_1k.gltf",
  brass_vase_01: "/models/brass_vase_01/brass_vase_01_1k.gltf",
  brass_diya_lantern: "/models/brass_diya_lantern/brass_diya_lantern_1k.gltf",
  modern_ceiling_lamp_01: "/models/modern_ceiling_lamp_01/modern_ceiling_lamp_01_1k.gltf",
  mid_century_lounge_chair: "/models/mid_century_lounge_chair/mid_century_lounge_chair_1k.gltf",
  dining_chair_02: "/models/dining_chair_02/dining_chair_02_1k.gltf",
};

const loader = new GLTFLoader();
const templateCache = new Map<ModelKey, Promise<THREE.Group>>();

function loadTemplate(key: ModelKey): Promise<THREE.Group> {
  const existing = templateCache.get(key);
  if (existing) return existing;

  const promise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      MODEL_PATHS[key],
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                m.envMapIntensity = key.startsWith("brass") ? 1.35 : 0.9;
                if (m.map) m.map.anisotropy = 8;
              }
            }
          }
        });
        resolve(root);
      },
      undefined,
      (err) => {
        templateCache.delete(key);
        reject(err);
      }
    );
  });

  templateCache.set(key, promise);
  return promise;
}

/**
 * Loads CC0 Poly Haven glTF models into `parentGroup`, normalizing scale & bottom-center
 * pivot automatically, and hiding procedural fallbacks only after each mesh succeeds.
 */
export function mountModelSlots(
  parentGroup: THREE.Group,
  slots: ModelSlot[]
): () => void {
  let cancelled = false;
  const mounted: THREE.Object3D[] = [];

  for (const slot of slots) {
    void loadTemplate(slot.key)
      .then((template) => {
        if (cancelled) return;

        const clone = template.clone(true);
        const wrapper = new THREE.Group();
        wrapper.name = `gltf_${slot.key}`;
        wrapper.add(clone);

        // Compute raw bounding box to normalize scale & pivot accurately
        const rawBox = new THREE.Box3().setFromObject(clone);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        rawBox.getSize(size);
        rawBox.getCenter(center);

        let scale = 1;
        if (slot.fitHeight && size.y > 0.001) {
          scale = slot.fitHeight / size.y;
        } else if (slot.fitWidth) {
          const maxHoriz = Math.max(size.x, size.z, 0.001);
          scale = slot.fitWidth / maxHoriz;
        }

        clone.scale.setScalar(scale);
        clone.position.set(
          -center.x * scale,
          slot.hangFromTop ? -rawBox.max.y * scale : -rawBox.min.y * scale,
          -center.z * scale
        );

        wrapper.position.set(slot.position[0], slot.position[1], slot.position[2]);
        wrapper.rotation.y = slot.rotationY ?? 0;

        parentGroup.add(wrapper);
        mounted.push(wrapper);

        if (slot.fallbackObject) {
          slot.fallbackObject.visible = false;
        }
      })
      .catch((err) => {
        // Keep procedural fallback visible silently if a model fails to load
        console.warn(`[model-library] Could not load ${slot.key}:`, err);
      });
  }

  return () => {
    cancelled = true;
    for (const obj of mounted) {
      parentGroup.remove(obj);
    }
    slots.forEach((s) => {
      if (s.fallbackObject) s.fallbackObject.visible = true;
    });
  };
}
