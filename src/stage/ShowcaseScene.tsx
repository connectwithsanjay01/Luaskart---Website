import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, Vector3, type Group, type PerspectiveCamera } from 'three';
import { karts, type KartId } from '@/data/karts';
import { reducedMotion } from './capabilities';
import { ContactShadow } from './ContactShadow';
import { markReady, spin, useStage } from './store';
import { useKart } from './useKart';

export const START_YAW = 0.62;
const CAMERA = new Vector3(0, 1.75, 9);
const TARGET = new Vector3(0, 0.32, 0);
const ray = new Vector3();

interface Slot { x: number; y: number; scale: number }

/** Reads where the page has reserved space for a kart and converts it to a place in the 3D scene. */
function measure(name: string, camera: PerspectiveCamera, width: number, height: number): Slot | null {
  const frame = document.querySelector<HTMLElement>('[data-kart-stage]');
  const slot = document.querySelector<HTMLElement>(`[data-slot="${name}"]`);
  if (!frame || !slot || !slot.offsetWidth) return null;
  const a = frame.getBoundingClientRect();
  const b = slot.getBoundingClientRect();
  const project = (px: number, py: number) => {
    ray.set((px / width) * 2 - 1, 1 - (py / height) * 2, 0.5).unproject(camera).sub(camera.position);
    const distance = -camera.position.z / ray.z;
    return { x: camera.position.x + ray.x * distance, y: camera.position.y + ray.y * distance };
  };
  const left = b.left - a.left;
  const top = b.top - a.top;
  const centre = project(left + b.width / 2, top + b.height / 2);
  const right = project(left + b.width, top + b.height / 2);
  const bottom = project(left + b.width / 2, top + b.height);
  // A turning kart sweeps about 2.05 m across and needs about 1.4 m of height including its floor.
  const scale = Math.min(((right.x - centre.x) * 2) / 1.98, ((centre.y - bottom.y) * 2) / 1.42);
  return { x: centre.x, y: centre.y - 0.4 * scale, scale };
}

function useFloorTexture() {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d')!;
    const gradient = context.createRadialGradient(128, 128, 10, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(128,120,104,1)');
    gradient.addColorStop(0.45, 'rgba(62,58,51,.85)');
    gradient.addColorStop(1, 'rgba(10,10,11,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    return new CanvasTexture(canvas);
  }, []);
}

function ShowcaseKart({ id, index, active, floor }: { id: KartId; index: number; active: boolean; floor: CanvasTexture }) {
  const group = useRef<Group>(null);
  const model = useRef<Group>(null);
  const { size, camera } = useThree();
  const loadShowcase = useStage((s) => s.loadShowcase);
  const tier = useStage((s) => s.tier);
  const selected = useStage((s) => s.selected);
  const uncovered = useStage((s) => s.uncovered);
  const light = useKart(id, 'light', loadShowcase);
  const detail = useKart(id, 'detail', tier === 'detail' && selected === id);
  const kart = detail ?? light;
  const home = useRef<Slot | null>(null);
  const target = useRef<Slot | null>(null);
  const placed = useRef(false);
  const yaw = useRef(START_YAW);

  useEffect(() => {
    const update = () => {
      const lens = (camera as PerspectiveCamera).clone();
      aim(lens, size.width / size.height);
      home.current = measure(id, lens, size.width, size.height) ?? home.current;
      if (selected === id) target.current = measure('detail', lens, size.width, size.height) ?? target.current;
      else if (selected && home.current) {
        // Unselected karts leave the frame, keeping their left-to-right order.
        const side = index < karts.findIndex((k) => k.id === selected) ? -1 : 1;
        target.current = { ...home.current, x: home.current.x + side * 9 };
      } else target.current = home.current;
    };
    // The page is a separate React root, so wait until it has drawn the matching layout.
    const observer = new ResizeObserver(update);
    let waiting = requestAnimationFrame(function attach() {
      const name = selected === id ? 'detail' : selected ? null : id;
      if (name && !document.querySelector(`[data-slot="${name}"]`)) { waiting = requestAnimationFrame(attach); return; }
      update();
      document.querySelectorAll('[data-kart-stage], [data-slot]').forEach((element) => observer.observe(element));
    });
    return () => { cancelAnimationFrame(waiting); observer.disconnect(); };
  }, [camera, id, index, selected, size]);

  useEffect(() => {
    markReady(id, Boolean(light));
    if (light) yaw.current = START_YAW;
  }, [id, light]);

  useFrame((_, delta) => {
    const goal = target.current;
    if (!active || !group.current || !goal) return;
    const ease = !placed.current || reducedMotion() ? 1 : 1 - Math.exp(-delta * 4.2);
    placed.current = true;
    const { position, scale } = group.current;
    position.x += (goal.x - position.x) * ease;
    position.y += (goal.y - position.y) * ease;
    scale.setScalar(scale.x + (goal.scale - scale.x) * ease);
    group.current.visible = Boolean(kart) && Math.abs(position.x) < 8;

    const { hover, held, drag } = spin[id];
    if (!held && uncovered && !reducedMotion()) yaw.current += delta * (hover ? 0.75 : 0.26);
    if (model.current) model.current.rotation.y = yaw.current + drag;
  });

  return (
    <group ref={group} visible={false}>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.002}>
        <planeGeometry args={[3.1, 3.1]} />
        <meshBasicMaterial map={floor} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={model}>
        <ContactShadow opacity={0.95} />
        {kart && <primitive object={kart.root} />}
      </group>
    </group>
  );
}

function aim(camera: PerspectiveCamera, aspect: number) {
  camera.fov = aspect > 1 ? 20 : 26;
  camera.aspect = aspect;
  camera.position.copy(CAMERA);
  camera.up.set(0, 1, 0);
  camera.lookAt(TARGET);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

export function ShowcaseScene({ active }: { active: boolean }) {
  const { camera, size } = useThree();
  const floor = useFloorTexture();
  useFrame(() => { if (active) aim(camera as PerspectiveCamera, size.width / size.height); }, -1);
  return (
    <group visible={active}>
      {karts.map((kart, index) => <ShowcaseKart key={kart.id} id={kart.id} index={index} active={active} floor={floor} />)}
    </group>
  );
}
