import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three';
import { karts, type KartId } from '@/data/karts';
import { reducedMotion } from './capabilities';
import { ContactShadow } from './ContactShadow';
import { smooth } from './drive';
import { GarageFloor } from './GarageFloor';
import { GarageWall, LAMP, useLampMaterial } from './GarageWall';
import { follow, rest, spring } from './spring';
import { coast, garage, markReady, setStage, spin, useStage } from './store';
import { useKart, type LoadedKart } from './useKart';
import { WarmUp } from './WarmUp';

export const START_YAW = 0.62;
/** Seconds for a kart, its lamp and the camera to reach a new place together. */
const GLIDE = 1.15;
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
  // The page is drawn smaller while the next section slides over it. Undo that, or karts would be placed wrongly.
  const shrink = frame.getBoundingClientRect().width / frame.offsetWidth;
  const flat = (element: Element) => {
    const { left, top, bottom, width: w, height: h } = element.getBoundingClientRect();
    return { left: left / shrink, right: (left + w) / shrink, top: top / shrink, bottom: bottom / shrink, width: w / shrink, height: h / shrink };
  };
  const a = flat(frame);
  const b = flat(slot);
  // A turning kart sweeps about 2 m across and needs about 1.4 m of height including its floor.
  const metre = Math.min(b.width / 1.98, b.height / 1.42);
  const x = b.left - a.left + b.width / 2;
  // On a tall screen an opened kart stands lower in its space, close to its name.
  const low = name === 'detail' && height > width;
  const y = b.top - a.top + b.height / 2 + metre * (low ? 0.52 : 0.4);
  ray.set((x / width) * 2 - 1, 1 - (y / height) * 2, 0.5).unproject(camera).sub(camera.position);
  const reach = -camera.position.y / ray.y;
  if (reach <= 0) return null;
  point.copy(ray).multiplyScalar(reach).add(camera.position);
  const away = -point.clone().applyMatrix4(camera.matrixWorldInverse).z;
  const pixelsPerMetre = height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * away);
  const place = { x: point.x, z: point.z, scale: metre / pixelsPerMetre, tube: 1.66 };
  // The light hangs above the kart, below the navigation bar and never across the heading. Without room for it, it is left out.
  const title = document.querySelector('[data-karts-heading], .back');
  const heading = title && flat(title);
  point.set(place.x - 0.9 * place.scale, place.tube * place.scale, place.z - 0.35 * place.scale).project(camera);
  // The two outer lights keep one height.
  const beneath = heading && (name === 'performance' || (point.x * 0.5 + 0.5) * width < heading.right - a.left + 24);
  const limit = beneath ? heading.bottom - a.top + Math.max(14, height * 0.025) : parseFloat(getComputedStyle(frame).paddingTop) + height * 0.02;
  // The junior kart has no tall headrest, so its light can hang lower.
  const lowest = name === 'junior' ? 0.92 : 1.24;
  while (place.tube > lowest) {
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
  const panel = document.querySelector<HTMLElement>('[data-facts]');
  const node = part && PARTS[part]?.nodes.map((name) => kart.root.getObjectByName(name)).find(Boolean) as Object3D | undefined;
  if (!line || !mark || !row || !panel || !node) return;
  node.getWorldPosition(point);
  point.y += PARTS[part].lift;
  point.project(camera);
  const x = (point.x * 0.5 + 0.5) * width;
  const y = (0.5 - point.y * 0.5) * height;
  mark.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  // Beside the kart the line leaves the panel level with its row, then bends softly towards the part. Below it, only the mark is shown.
  const frame = line.ownerSVGElement!.getBoundingClientRect();
  const shrink = frame.width / width;
  const to = row.getBoundingClientRect();
  const endX = (panel.getBoundingClientRect().left - frame.left) / shrink, endY = (to.top - frame.top + to.height / 2) / shrink;
  if (endX <= x + 60) return line.setAttribute('d', '');
  const bend = Math.max(x + 14, endX - Math.max(40, Math.abs(endY - y) * 0.42));
  const length = Math.hypot(x - bend, y - endY) || 1;
  const across = (x - bend) / length, down = (y - endY) / length;
  const round = Math.min(22, length / 3, (endX - bend) * 0.7);
  const at = (value: number) => value.toFixed(1);
  line.setAttribute('d', `M${at(endX)} ${at(endY)}H${at(bend + round)}Q${at(bend)} ${at(endY)} ${at(bend + across * round)} ${at(endY + down * round)}L${at(x - across * 11)} ${at(y - down * 11)}`);
}

/** The lamp over one kart. It dims with the kart when another one has the attention. All three hang, or none. */
function Lamp({ index }: { index: number }) {
  const hung = useRef<Group>(null);
  const material = useLampMaterial();
  useFrame(() => {
    const { tube, light } = garage.karts[index];
    if (hung.current) { hung.current.position.y = tube; hung.current.visible = tube > 0 && garage.karts.every((kart) => kart.room); }
    // It fades as a kart is opened, because the camera then stands below it.
    material.uniforms.power.value = garage.power * light * (1 - garage.close);
  });
  return (
    <group ref={hung} position={[0, 1.66, -0.35]}>
      <mesh material={material} renderOrder={1}><planeGeometry args={[LAMP[0], LAMP[1]]} /></mesh>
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
  const motion = useRef({ x: spring(), z: spring(), scale: spring(1), tube: spring(), yaw: spring(START_YAW), light: spring(1) });

  useEffect(() => {
    const update = () => {
      const lens = (camera as PerspectiveCamera).clone();
      aim(lens, size.width / size.height, 0);
      home.current = measure(id, lens, size.width, size.height) ?? home.current;
      if (selected === id) {
        aim(lens, size.width / size.height, 1);
        target.current = measure('detail', lens, size.width, size.height) ?? target.current;
      } else if (selected && home.current) {
        // Unselected karts wait just outside the frame, keeping their left-to-right order.
        const side = index < karts.findIndex((k) => k.id === selected) ? -1 : 1;
        const edge = Math.tan(MathUtils.degToRad(lens.fov / 2)) * lens.aspect * (lens.position.z - home.current.z);
        target.current = { ...home.current, x: side * (edge + 1.6 * home.current.scale) };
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
    if (light) rest(motion.current.yaw, START_YAW);
  }, [id, light]);

  useFrame((_, delta) => {
    const goal = target.current;
    const state = garage.karts[index];
    const { x, z, scale, tube, yaw, light: glow } = motion.current;
    if (!active || !group.current || !goal) { state.light = 0; return; }
    const still = !placed.current || reducedMotion();
    placed.current = true;
    for (const [part, value] of [[x, goal.x], [z, goal.z], [scale, goal.scale]] as const) still ? rest(part, value) : follow(part, value, GLIDE, delta);
    state.x = x.value;
    state.z = z.value;
    state.scale = scale.value;
    state.room = Boolean(home.current?.tube);
    state.tube = still || !goal.tube || !tube.value ? rest(tube, goal.tube) : follow(tube, goal.tube, GLIDE, delta);
    group.current.position.set(state.x, 0, state.z);
    group.current.scale.setScalar(state.scale);
    // Out of sight and settled: nothing to draw.
    const inFrame = Boolean(kart) && (goal === home.current || selected === id || Math.abs(state.x - goal.x) > 0.02);
    group.current.visible = inFrame;

    // The light goes to the kart that has the pointer, a finger or the keyboard. The others step back into the dark.
    const watched = karts.some((other) => spin[other.id].hover);
    const share = follow(glow, selected || !watched || spin[id].hover ? 1 : 0.3, 0.5, delta);
    state.light = inFrame ? share : 0;
    if (kart) kart.light.value = share;

    // A detail in focus turns the kart to face it and holds it there. Dragging lets go.
    const turn = spin[id];
    if (turn.held && part) setStage({ part: null });
    if (part && PARTS[part] && !turn.held) {
      yaw.value += turn.drag;
      turn.drag = turn.speed = turn.idle = 0;
      const nearest = PARTS[part].yaw + Math.round((yaw.value - PARTS[part].yaw) / (Math.PI * 2)) * Math.PI * 2;
      if (reducedMotion()) rest(yaw, nearest); else follow(yaw, nearest, 0.9, delta);
    } else {
      coast(id, delta);
      if (uncovered && !reducedMotion() && !turn.held) yaw.value += delta * 0.26 * turn.idle;
      yaw.speed = 0;
    }
    const angle = yaw.value + turn.drag;
    if (turning.current) turning.current.rotation.y = angle;
    if (mirrored.current) mirrored.current.rotation.y = angle;
    if (kart && part) { group.current.updateMatrixWorld(true); pointOut(kart, part, camera as PerspectiveCamera, size.width, size.height); }
  });

  return (
    <group ref={group} visible={false}>
      {/* Stacked on a tall screen, one kart's lamp would cross the kart behind it. */}
      {size.width > size.height && <Lamp index={index} />}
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

/** The camera looks down on all three karts, then sinks to the height of a crouching photographer beside one of them. */
function aim(camera: PerspectiveCamera, aspect: number, close: number) {
  const wide = aspect > 1;
  camera.fov = wide ? 20 : 26;
  camera.aspect = aspect;
  camera.position.set(0, MathUtils.lerp(wide ? 2.35 : 3.7, wide ? 1.3 : 2.1, close), 9);
  camera.rotation.set(MathUtils.degToRad(MathUtils.lerp(wide ? -10.6 : -17, wide ? -4.6 : -9.5, close)), 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/** Lamps flicker once, then hold. */
const strike = (t: number) => (t < 0.1 ? t * 5 : t < 0.2 ? 0.12 : smooth(0.2, 0.9, t));

export function ShowcaseScene({ active }: { active: boolean }) {
  const { camera, size } = useThree();
  const tier = useStage((s) => s.tier);
  const loadShowcase = useStage((s) => s.loadShowcase);
  const uncovered = useStage((s) => s.uncovered);
  const selected = useStage((s) => s.selected);
  const lit = useRef(0);
  const close = useRef(spring());
  const group = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!active) { lit.current = 0; garage.power = 0; return; }
    garage.close = reducedMotion() ? rest(close.current, selected ? 1 : 0) : follow(close.current, selected ? 1 : 0, GLIDE, delta);
    aim(camera as PerspectiveCamera, size.width / size.height, garage.close);
    if (uncovered) lit.current += Math.min(delta, 0.05);
    garage.power = reducedMotion() ? 1 : strike(lit.current);
  }, -1);
  return (
    <group ref={group} visible={active}>
      {loadShowcase && <Suspense fallback={null}><GarageWall /><GarageFloor solid={tier !== 'detail'} /><WarmUp of={group} /></Suspense>}
      {karts.map((kart, index) => <ShowcaseKart key={kart.id} id={kart.id} index={index} active={active} />)}
    </group>
  );
}
