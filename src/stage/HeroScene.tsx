import { Suspense, useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { MathUtils, Quaternion, Vector3, type Group, type PerspectiveCamera } from 'three';
import { reducedMotion } from './capabilities';
import { ContactShadow } from './ContactShadow';
import { canDrive, driveAlong, planRoad, road, smooth, type RoadState } from './drive';
import { Road } from './Road';
import { coast, markReady, setStage, spin, useStage } from './store';
import { Track } from './Track';
import { useKart } from './useKart';

const REST = { x: 0.12, z: -4.7, yaw: 0.5 };
// The kart follows the straight in the photo, which vanishes 37 degrees left of the sun.
const HEADING = 0.65;
const RUN = 30;
const WHEEL_RADIUS = 0.135;

/** Frames the kart beside the text in wide windows and below it in tall or nearly square ones. */
function frame(camera: PerspectiveCamera, aspect: number, settle: number) {
  const wide = aspect > 0.9;
  // Nearly square windows step back and look up a little, which leaves room for the text above.
  const square = wide && aspect < 1.25;
  const vertical = square ? Math.max(35, 36 / aspect) : wide ? 31 : Math.min(66, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(15.5)) / aspect)));
  const half = Math.atan(Math.tan(MathUtils.degToRad(vertical / 2)) * aspect);
  const yaw = wide ? Math.atan((square ? 0.3 : Math.min(0.46, 0.2 + aspect * 0.14)) * Math.tan(half)) : -0.02;
  const pitch = MathUtils.degToRad(square ? -0.6 : wide ? -3.1 : vertical * 0.12);
  camera.fov = vertical + (1 - settle) * 6;
  camera.aspect = aspect;
  camera.position.set(-0.25 * (1 - settle), 0.94 - 0.42 * (1 - settle), 0.3 * (1 - settle));
  camera.rotation.set(pitch, yaw + (1 - settle) * 0.1, (1 - settle) * -0.025, 'YXZ');
  camera.updateProjectionMatrix();
}

const OVERHEAD_FOV = 26;
const from = new Vector3();
const inverse = new Quaternion();

/**
 * Lifts the camera from the opening view to straight above the kart.
 * The kart's place in the picture is what gets blended, so it never leaves the frame on the way.
 */
function lift(camera: PerspectiveCamera, height: number, scale: number, amount: number, kart: { x: number; z: number }) {
  if (amount <= 0) return;
  from.set(REST.x, 0, REST.z).sub(camera.position).applyQuaternion(inverse.copy(camera.quaternion).invert());
  const { x: pitch, y: yaw } = camera.rotation;
  const fov = MathUtils.lerp(camera.fov, OVERHEAD_FOV, amount);
  const altitude = height / (2 * scale * Math.tan(MathUtils.degToRad(OVERHEAD_FOV / 2)));
  from.set(
    // Sideways first, so the kart is in its own lane before the text beside it arrives.
    MathUtils.lerp(from.x, kart.x - road.centre.x, smooth(0, 0.7, amount)),
    MathUtils.lerp(from.y, road.centre.z - kart.z, amount),
    MathUtils.lerp(from.z, -altitude, amount),
  );
  camera.rotation.set(MathUtils.lerp(pitch, -Math.PI / 2, amount), yaw * (1 - amount), 0, 'YXZ');
  camera.position.set(kart.x, 0, kart.z).sub(from.applyQuaternion(camera.quaternion));
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

export function HeroScene({ active }: { active: boolean }) {
  const tier = useStage((s) => s.tier);
  const introDone = useStage((s) => s.introDone);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const group = useRef<Group>(null);
  const settled = useRef(false);
  const pose = useRef({ travel: 0, slide: 0, settle: 0, turn: 0 });

  // The smaller model drives in. The full one replaces it afterwards on capable devices.
  const entered = useStage((s) => Boolean(s.ready['single-seater']));
  const [hasDetail, setHasDetail] = useState(false);
  const light = useKart('single-seater', 'light', !hasDetail);
  const detail = useKart('single-seater', 'detail', tier === 'detail' && entered);
  const kart = detail ?? light;
  useEffect(() => {
    setHasDetail(Boolean(detail));
    if (!detail) return;
    // Capable devices fetch the garage while the reader looks at the opening view, so scrolling later has nothing to wait for.
    const timer = setTimeout(() => setStage({ loadShowcase: true }), 2500);
    return () => clearTimeout(timer);
  }, [detail]);

  useEffect(() => {
    if (!light || !introDone) return;
    const still = reducedMotion();
    if (still || settled.current || window.scrollY > size.height * 0.3) {
      pose.current = { ...pose.current, travel: 1, slide: 0, settle: 1 };
      settled.current = true;
      markReady('single-seater', true);
      return;
    }
    const timeline = gsap.timeline({ onComplete: () => { settled.current = true; markReady('single-seater', true); } });
    timeline
      .to(pose.current, { travel: 1, duration: 2.5, ease: 'power3.out' }, 0)
      .to(pose.current, { settle: 1, duration: 2.8, ease: 'power2.inOut' }, 0)
      .to(pose.current, { slide: 1, duration: 0.6, ease: 'power2.out' }, 0.75)
      .to(pose.current, { slide: 0, duration: 1.1, ease: 'power2.inOut' }, 1.35);
    return () => { timeline.kill(); };
  }, [light, introDone]);

  // The page layout decides where the road, the boxes on it and the kart go.
  useEffect(() => {
    if (!canDrive()) return;
    const section = document.querySelector('#vision')!;
    const plan = () => { road.plan = planRoad(); };
    const observer = new ResizeObserver(plan);
    observer.observe(section);
    observer.observe(document.querySelector('#home')!);
    plan();
    return () => { observer.disconnect(); road.plan = null; };
  }, [size]);

  useFrame((_, delta) => {
    if (!active) return;
    const { travel, slide, settle } = pose.current;
    frame(camera, size.width / size.height, settle);

    const { plan } = road;
    let drive: RoadState | null = null;
    road.kart.x = REST.x;
    road.kart.z = REST.z;
    if (plan) {
      drive = driveAlong(plan, window.scrollY);
      road.scroll = window.scrollY;
      road.opacity = smooth(0.2, 0.62, drive.lift);
      road.centre.x = REST.x - (plan.first.x - size.width / 2) / plan.scale;
      road.centre.z = REST.z;
      road.kart.x = road.centre.x + (drive.x - size.width / 2) / plan.scale;
      road.kart.z += ((drive.y - road.scroll - size.height / 2) / plan.scale) * smooth(0, 1, drive.lift);
      lift(camera, size.height, plan.scale, drive.lift, road.kart);
    }
    if (!group.current || !kart) return;

    const remaining = (1 - travel) * RUN;
    const lifted = drive?.lift ?? 0;
    group.current.visible = introDone && (travel > 0.001 || settled.current);
    group.current.position.set(road.kart.x - Math.sin(HEADING) * remaining, 0, road.kart.z - Math.cos(HEADING) * remaining);
    coast('single-seater', delta);
    if (settled.current && !reducedMotion() && !lifted) pose.current.turn += delta * 0.22 * spin['single-seater'].idle;

    const display = MathUtils.lerp(HEADING, REST.yaw, travel) + slide * 0.32 + pose.current.turn + spin['single-seater'].drag;
    // Lifting off turns the kart the short way round until it points down the page.
    const down = Math.round(display / (Math.PI * 2)) * Math.PI * 2 + (drive?.heading ?? 0);
    group.current.rotation.y = MathUtils.lerp(display, down, smooth(0, 0.7, lifted));
    const driven = plan && drive ? (drive.y - plan.top + innerHeight / 2) / plan.scale : 0;
    kart.roll((driven - remaining) / WHEEL_RADIUS, (drive?.steer ?? 0) * lifted);
  });

  return (
    <group visible={active}>
      <Track small={tier === 'light' && size.width < 700} />
      {entered && canDrive() && <Suspense fallback={null}><Road active={active} /></Suspense>}
      <group ref={group} visible={false}>
        <ContactShadow />
        {kart && <primitive object={kart.root} />}
      </group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, -4]} receiveShadow visible={tier === 'detail'}>
        <planeGeometry args={[24, 24]} />
        <shadowMaterial transparent opacity={0.6} depthWrite={false} />
      </mesh>
    </group>
  );
}
