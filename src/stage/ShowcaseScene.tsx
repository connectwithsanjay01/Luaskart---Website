import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, MathUtils, Vector3, type Group, type MeshBasicMaterial, type Object3D, type PerspectiveCamera } from 'three';
import { karts, type KartId } from '@/data/karts';
import { reducedMotion } from './capabilities';
import { ContactShadow } from './ContactShadow';
import { smooth } from './drive';
import { GarageFloor } from './GarageFloor';
import { garage, markReady, setStage, spin, useStage } from './store';
import { useKart, type LoadedKart } from './useKart';

export const START_YAW = 0.62;
const ray = new Vector3();
const point = new Vector3();

/** Where to look on the kart for each detail, and the angle that shows it best. */
const PARTS: Record<string, { nodes: string[]; lift: number; yaw: number }> = {
  Seats: { nodes: ['Headrest', 'Left_Backrest', 'Seat'], lift: 0.06, yaw: 0.42 },
  Livery: { nodes: ['Front_Bumper'], lift: 0.05, yaw: 0.2 },
  Wheels: { nodes: ['Front_Right_Wheel'], lift: 0, yaw: 0.98 },
};

interface Place { x: number; z: number; scale: number; tube: number }

/** The page reserves a space for each kart. This finds the spot on the garage floor that fills it. */
function measure(name: string, camera: PerspectiveCamera, width: number, height: number): Place | null {
  const frame = document.querySelector<HTMLElement>('[data-kart-stage]');
  const slot = document.querySelector<HTMLElement>(`[data-slot="${name}"]`);
  if (!frame || !slot || !slot.offsetWidth) return null;
  const a = frame.getBoundingClientRect();
  const b = slot.getBoundingClientRect();
  // A turning kart sweeps about 2 m across and needs about 1.4 m of height including its floor.
  const metre = Math.min(b.width / 1.98, b.height / 1.42);
  const x = b.left - a.left + b.width / 2;
  const y = b.top - a.top + b.height / 2 + metre * 0.4;
  ray.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).sub(camera.position);
  const reach = -camera.position.y / ray.y;
  if (reach <= 0) return null;
  point.copy(ray).multiplyScalar(reach).add(camera.position);
  const away = -point.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const pixelsPerMetre = height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * away);
  const place = { x: point.x, z: point.z, scale: metre / pixelsPerMetre, tube: 1.66 };
  // The light hangs above the kart, but never across the heading. Without room for it, it is left out.
  const heading = document.querySelector<HTMLElement>('#karts-title, .back')?.getBoundingClientRect();
  const limit = heading ? heading.bottom - a.top + Math.max(16, height * 0.045) : 0;
  while (place.tube > 1.3) {
    point.set(place.x, (place.tube + 0.05) * place.scale, place.z - 0.35 * place.scale).project(camera);
    if ((0.5 - point.y * 0.5) * height > limit) return place;
    place.tube -= 0.02;
  }
  return { ...place, tube: 0 };
}

/** Draws the line from a detail in the text to the part itself. */
function pointOut(kart: LoadedKart, part: string | null, camera: PerspectiveCamera, width: number, height: number) {
  const line = document.querySelector<SVGPathElement>('[data-leader]');
  const mark = document.querySelector<SVGGElement>('[data-leader-mark]');
  const row = part && document.querySelector<HTMLElement>(`[data-part="${part}"]`);
  const node = part && PARTS[part]?.nodes.map((name) => kart.root.getObjectByName(name)).find(Boolean) as Object3D | undefined;
  if (!line || !mark || !row || !node) return;
  node.getWorldPosition(point);
  point.y += PARTS[part].lift;
  point.project(camera);
  const x = (point.x * 0.5 + 0.5) * width;
  const y = (0.5 - point.y * 0.5) * height;
  const frame = line.ownerSVGElement!.getBoundingClientRect();
  const to = row.getBoundingClientRect();
  mark.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  // Beside the kart the line runs level from the row, then angles to the part. Below it, only the mark is shown.
  const endX = to.left - frame.left - 12, endY = to.top - frame.top + to.height / 2;
  line.setAttribute('d', endX > x + 40 ? `M${endX.toFixed(1)} ${endY.toFixed(1)}H${Math.max(x + 14, endX - Math.max(36, Math.abs(endY - y) * 0.42)).toFixed(1)}L${(x + 9).toFixed(1)} ${y.toFixed(1)}` : '');
}

const TUBE = new Color('#f7f9ff');
function Tube({ index }: { index: number }) {
  const hung = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  useFrame(() => {
    const { tube } = garage.karts[index];
    if (hung.current) { hung.current.position.y = tube; hung.current.visible = tube > 1.3; }
    material.current?.color.copy(TUBE).multiplyScalar(0.02 + 0.98 * garage.power);
  });
  return (
    <group ref={hung} position={[0, 1.66, -0.35]}>
      <mesh><boxGeometry args={[1.5, 0.028, 0.03]} /><meshBasicMaterial ref={material} toneMapped={false} /></mesh>
      <mesh position-y={0.032}><boxGeometry args={[1.58, 0.036, 0.09]} /><meshBasicMaterial color="#141416" /></mesh>
    </group>
  );
}

function ShowcaseKart({ id, index, active }: { id: KartId; index: number; active: boolean }) {
  const group = useRef<Group>(null);
  const turning = useRef<Group>(null);
  const mirrored = useRef<Group>(null);
  const { size, camera } = useThree();
  const loadShowcase = useStage((s) => s.loadShowcase);
  const tier = useStage((s) => s.tier);
  const selected = useStage((s) => s.selected);
  const part = useStage((s) => (s.selected === id ? s.part : null));
  const uncovered = useStage((s) => s.uncovered);
  const light = useKart(id, 'light', loadShowcase);
  const detail = useKart(id, 'detail', tier === 'detail' && selected === id);
  const kart = detail ?? light;
  const reflection = useMemo(() => (tier === 'detail' && kart ? kart.root.clone() : null), [kart, tier]);
  const home = useRef<Place | null>(null);
  const target = useRef<Place | null>(null);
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
        target.current = { ...home.current, x: home.current.x + side * 9 * home.current.scale };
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
    const { hover, held } = spin[id];
    const state = garage.karts[index];
    if (!active || !group.current || !goal) { state.light = 0; return; }
    const ease = !placed.current || reducedMotion() ? 1 : 1 - Math.exp(-delta * 4.2);
    placed.current = true;
    state.x += (goal.x - state.x) * ease;
    state.z += (goal.z - state.z) * ease;
    state.scale += (goal.scale - state.scale) * ease;
    state.tube = goal.tube && state.tube ? state.tube + (goal.tube - state.tube) * ease : goal.tube;
    if (ease === 1) Object.assign(state, goal);
    group.current.position.set(state.x, 0, state.z);
    group.current.scale.setScalar(state.scale);
    const inFrame = Boolean(kart) && Math.abs(state.x) < 7 * state.scale;
    group.current.visible = inFrame;
    state.light = inFrame ? 1 : 0;

    // A detail in focus turns the kart to face it and holds it there. Dragging lets go.
    if (held && part) setStage({ part: null });
    if (part && PARTS[part] && !held) {
      yaw.current += spin[id].drag;
      spin[id].drag = 0;
      const nearest = PARTS[part].yaw + Math.round((yaw.current - PARTS[part].yaw) / (Math.PI * 2)) * Math.PI * 2;
      yaw.current += (nearest - yaw.current) * (reducedMotion() ? 1 : 1 - Math.exp(-delta * 5));
    } else if (!held && uncovered && !reducedMotion()) yaw.current += delta * (hover ? 0.75 : 0.26);
    const angle = yaw.current + spin[id].drag;
    if (turning.current) turning.current.rotation.y = angle;
    if (mirrored.current) mirrored.current.rotation.y = angle;
    if (kart && part) { group.current.updateMatrixWorld(true); pointOut(kart, part, camera as PerspectiveCamera, size.width, size.height); }
  });

  return (
    <group ref={group} visible={false}>
      {/* Stacked on a tall screen, one kart's tube would cross the kart behind it. */}
      {size.width > size.height && <Tube index={index} />}
      <group ref={turning}>
        <ContactShadow opacity={0.95} />
        {kart && <primitive object={kart.root} />}
      </group>
      {/* The sealed floor carries a faint reflection: the same kart upside down, seen through it. */}
      {reflection && (
        <group scale-y={-1}><group ref={mirrored}><primitive object={reflection} /></group></group>
      )}
    </group>
  );
}

function aim(camera: PerspectiveCamera, aspect: number) {
  const wide = aspect > 1;
  camera.fov = wide ? 20 : 26;
  camera.aspect = aspect;
  camera.position.set(0, wide ? 2.35 : 3.7, 9);
  camera.rotation.set(MathUtils.degToRad(wide ? -10.6 : -17), 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** Tubes flicker once, then hold. */
const strike = (t: number) => (t < 0.1 ? t * 5 : t < 0.2 ? 0.12 : smooth(0.2, 0.9, t));

/** Prepares the floor, lights and shadows while the kart is still on the track, so the garage appears without a stall. */
function Prepare({ garageRef }: { garageRef: RefObject<Group | null> }) {
  const { gl, camera, scene } = useThree();
  useEffect(() => { if (garageRef.current) gl.compileAsync(garageRef.current, camera, scene).catch(() => undefined); }, [garageRef, gl, camera, scene]);
  return null;
}

export function ShowcaseScene({ active }: { active: boolean }) {
  const { camera, size } = useThree();
  const tier = useStage((s) => s.tier);
  const loadShowcase = useStage((s) => s.loadShowcase);
  const uncovered = useStage((s) => s.uncovered);
  const selected = useStage((s) => s.selected);
  const lit = useRef(0);
  const group = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!active) { lit.current = 0; garage.power = 0; return; }
    aim(camera as PerspectiveCamera, size.width / size.height);
    if (uncovered) lit.current += Math.min(delta, 0.05);
    garage.power = reducedMotion() ? 1 : strike(lit.current);
    garage.close += ((selected ? 1 : 0) - garage.close) * (reducedMotion() ? 1 : 1 - Math.exp(-delta * 4.2));
  }, -1);
  return (
    <group ref={group} visible={active}>
      {loadShowcase && <Suspense fallback={null}><GarageFloor solid={tier !== 'detail'} /><Prepare garageRef={group} /></Suspense>}
      {karts.map((kart, index) => <ShowcaseKart key={kart.id} id={kart.id} index={index} active={active} />)}
    </group>
  );
}
