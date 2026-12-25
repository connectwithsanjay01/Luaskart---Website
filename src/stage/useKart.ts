import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { Mesh, Quaternion, Texture, Vector3, type Group, type MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { ModelId } from './store';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const WHEELS = ['Front_Left_Wheel', 'Front_Right_Wheel', 'Rear_Left_Wheel', 'Rear_Right_Wheel'];
const AXLE = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);
const turn = new Quaternion();
const aim = new Quaternion();

export interface LoadedKart {
  root: Group;
  /** Rolls all four wheels to an angle in radians and turns the front pair. */
  roll: (angle: number, steer?: number) => void;
  /** How much of the light reaches this kart, from 0 to 1. */
  light: { value: number };
}

function dispose(root: Object3D) {
  // Hidden first, so a frame drawn before React updates cannot upload freed textures again.
  root.visible = false;
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat()) {
      material.visible = false; // Its reflection shares this material.
      for (const value of Object.values(material)) if (value instanceof Texture) {
        (value.source.data as ImageBitmap | undefined)?.close?.();
        value.dispose();
      }
      material.dispose();
    }
  });
}

/** Loads one model, prepares it on the GPU before showing it, and frees it when no longer needed. */
export function useKart(id: ModelId, variant: 'light' | 'detail', enabled: boolean): LoadedKart | null {
  const { gl, camera, scene } = useThree();
  const [kart, setKart] = useState<LoadedKart | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let root: Group | undefined;
    loader.loadAsync(`/models/${id}.${variant}.glb`).then(async (gltf) => {
      root = gltf.scene;
      if (!active) return dispose(root);
      const light = { value: 1 };
      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.castShadow = true;
        const material = node.material as MeshStandardMaterial;
        material.onBeforeCompile = (shader) => {
          shader.uniforms.kartLight = light;
          shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', 'uniform float kartLight;\nvoid main() {')
            .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb *= kartLight;');
        };
        material.customProgramCacheKey = () => 'kart';
        if (material.map && (material.map.image as ImageBitmap).width > 64) material.map.anisotropy = 8;
      });
      const wheels = WHEELS.map((name) => root!.getObjectByName(name)).filter((w): w is Object3D => Boolean(w));
      const rest = wheels.map((wheel) => wheel.quaternion.clone());
      await gl.compileAsync(root, camera, scene).catch(() => undefined);
      // Send the pictures to the graphics card one per frame, so that the first view of the kart does not stall.
      const textures = new Set<Texture>();
      root.traverse((node) => { if (node instanceof Mesh) for (const value of Object.values(node.material)) if (value instanceof Texture) textures.add(value); });
      for (const texture of textures) {
        if (!active) break;
        gl.initTexture(texture);
        await new Promise((next) => setTimeout(next, 16));
      }
      if (!active) return dispose(root);
      setKart({
        root,
        light,
        roll: (angle, steer = 0) => {
          turn.setFromAxisAngle(AXLE, angle);
          aim.setFromAxisAngle(UP, steer);
          wheels.forEach((wheel, i) => {
            wheel.quaternion.copy(rest[i]).multiply(turn);
            if (steer && wheel.name.startsWith('Front')) wheel.quaternion.premultiply(aim);
          });
        },
      });
    }).catch((error) => console.warn(`The ${id} model could not be loaded. A still image is shown instead.`, error));
    return () => {
      active = false;
      setKart(null);
      if (root) dispose(root);
    };
  }, [id, variant, enabled, gl, camera, scene]);

  return kart;
}
