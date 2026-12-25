import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { MathUtils, type Group, type PerspectiveCamera } from 'three';
import { reducedMotion } from './capabilities';
import { ContactShadow } from './ContactShadow';
import { markReady, spin, useStage } from './store';
import { Track } from './Track';
import { useKart } from './useKart';

const REST = { x: 0.12, z: -4.7, yaw: 0.5 };
// The kart follows the straight in the photo, which vanishes 37 degrees left of the sun.
const HEADING = 0.65;
const RUN = 30;
const WHEEL_RADIUS = 0.135;

/** Frames the kart beside the text in wide windows and below it in tall or nearly square ones. */
function frame(camera: PerspectiveCamera, aspect: number, scroll: number, settle: number) {
  const wide = aspect > 0.9;
  // Nearly square windows step back and look up a little, which leaves room for the text above.
  const square = wide && aspect < 1.25;
  const vertical = square ? Math.max(35, 36 / aspect) : wide ? 31 : Math.min(66, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(15.5)) / aspect)));
  const half = Math.atan(Math.tan(MathUtils.degToRad(vertical / 2)) * aspect);
  const yaw = wide ? Math.atan((square ? 0.3 : Math.min(0.46, 0.2 + aspect * 0.14)) * Math.tan(half)) : -0.02;
  const pitch = MathUtils.degToRad(square ? -0.6 : wide ? -3.1 : vertical * 0.12);
  camera.fov = vertical + (1 - settle) * 6;
  camera.aspect = aspect;
  camera.position.set(-0.25 * (1 - settle), 0.94 - 0.42 * (1 - settle) + scroll * 0.35, 0.3 * (1 - settle));
  camera.rotation.set(pitch - scroll * 0.07, yaw + (1 - settle) * 0.1, (1 - settle) * -0.025, 'YXZ');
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
  useEffect(() => setHasDetail(Boolean(detail)), [detail]);

  useEffect(() => {
    if (!light || !introDone) return;
    const still = reducedMotion();
    if (still || settled.current) {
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

  useFrame((_, delta) => {
    if (!active) return;
    const { travel, slide, settle } = pose.current;
    const scroll = Math.min(1, window.scrollY / Math.max(1, size.height));
    frame(camera, size.width / size.height, scroll, settle);
    if (!group.current || !kart) return;

    const remaining = (1 - travel) * RUN;
    group.current.visible = introDone && (travel > 0.001 || settled.current);
    group.current.position.set(
      REST.x - Math.sin(HEADING) * remaining,
      0,
      REST.z - Math.cos(HEADING) * remaining,
    );
    if (settled.current && !reducedMotion() && !spin['single-seater'].held) {
      pose.current.turn += delta * 0.22;
    }
    group.current.rotation.y = MathUtils.lerp(HEADING, REST.yaw, travel) + slide * 0.32 + pose.current.turn + spin['single-seater'].drag;
    kart.roll(-remaining / WHEEL_RADIUS);
  });

  return (
    <group visible={active}>
      <Track small={tier === 'light' && size.width < 700} />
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
