import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Light, Mesh, PerspectiveCamera, Vector4, type Group, type Object3D } from 'three';
import { karts } from '@/data/karts';
import { useStage } from './store';

const LAYER = 31;
const eye = new PerspectiveCamera();
eye.layers.set(LAYER);
const view = new Vector4();

/**
 * Graphics drivers finish a shader or a model only when it is first drawn, which would stall the moment the garage lights come up.
 * So while the kart is still on the track, every part of the garage is drawn once: one part per frame, into one pixel that the real picture then covers.
 */
export function WarmUp({ of }: { of: RefObject<Group | null> }) {
  const { gl, camera, scene } = useThree();
  const loaded = useStage((s) => karts.filter(({ id }) => s.ready[id]).length);
  const queue = useRef<Mesh[]>([]);
  const seen = useRef(new WeakSet<Mesh>());

  useEffect(() => {
    let active = true;
    if (!of.current) return;
    gl.compileAsync(of.current, camera, scene).catch(() => undefined).then(() => {
      if (!active) return;
      of.current?.traverse((node) => {
        if (!(node instanceof Mesh) || seen.current.has(node)) return;
        seen.current.add(node);
        queue.current.push(node);
      });
    });
    return () => { active = false; };
  }, [loaded, of, gl, camera, scene]);

  useFrame(() => {
    const part = queue.current.shift();
    if (!part) return;
    const undo: (() => void)[] = [];
    scene.traverse((node) => { if (node instanceof Light) node.layers.enable(LAYER); });
    const { frustumCulled } = part;
    part.layers.enable(LAYER);
    part.frustumCulled = false;
    undo.push(() => { part.layers.disable(LAYER); part.frustumCulled = frustumCulled; });
    for (let node: Object3D | null = part; node; node = node.parent) {
      const shown = node;
      if (shown.visible) continue;
      shown.visible = true;
      undo.push(() => { shown.visible = false; });
    }
    const { autoUpdate } = gl.shadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.getViewport(view);
    gl.setViewport(0, 0, 1, 1);
    gl.render(scene, eye);
    gl.setViewport(view);
    gl.shadowMap.autoUpdate = autoUpdate;
    undo.forEach((step) => step());
  }, -2);
  return null;
}
