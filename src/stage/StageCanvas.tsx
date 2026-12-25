import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Color, NeutralToneMapping, type DirectionalLight } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { makeSurroundings } from './lighting';
import { HeroScene } from './HeroScene';
import { road } from './drive';
import { ShowcaseScene } from './ShowcaseScene';
import { garage, useStage } from './store';

/** One pair of lights serves both scenes, so switching never recompiles the materials. */
const RIG = {
  hero: { environment: 0.55, sun: [0.9, 2.2, -9], sunColor: '#ffb066', sunPower: 7, key: [-4.5, 4, 3], keyColor: '#dfe6f5', keyPower: 2.1 },
  karts: { environment: 0.9, sun: [1.2, 6.5, -3.2], sunColor: '#eef3ff', sunPower: 4.2, key: [-3.4, 4.6, 7], keyColor: '#fff9f0', keyPower: 1.9 },
} as const;

function Lights({ mode, detail }: { mode: 'hero' | 'karts'; detail: boolean }) {
  const { scene, gl } = useThree();
  const sunset = useLoader(HDRLoader, '/images/track-light.hdr');
  const surroundings = useMemo(() => makeSurroundings(gl, sunset, detail ? 256 : 128), [gl, sunset, detail]);
  const sun = useRef<DirectionalLight>(null);
  const key = useRef<DirectionalLight>(null);
  const rig = RIG[mode];

  useEffect(() => { scene.background = new Color('#0A0A0B'); }, [scene]);
  useEffect(() => { scene.environment = surroundings[mode]; }, [scene, surroundings, mode]);
  // The sun keeps its direction but follows the kart, so the long shadow stays sharp while it drives.
  useFrame(() => {
    if (!sun.current || !key.current) return;
    const power = mode === 'hero' ? 1 : garage.power;
    const { x, z } = mode === 'hero' ? road.kart : { x: 0, z: 0 };
    sun.current.position.set(rig.sun[0] + x, rig.sun[1], rig.sun[2] + z);
    sun.current.target.position.set(x, 0, z);
    sun.current.target.updateMatrixWorld();
    sun.current.intensity = rig.sunPower * power;
    key.current.intensity = rig.keyPower * power;
    scene.environmentIntensity = rig.environment * power;
  });

  return (
    <>
      <directionalLight ref={sun} color={rig.sunColor}
        castShadow={detail} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.02}
        shadow-camera-left={-2.6} shadow-camera-right={2.6} shadow-camera-top={2.6} shadow-camera-bottom={-2.6} shadow-camera-near={1} shadow-camera-far={24} />
      <directionalLight ref={key} position={rig.key as unknown as [number, number, number]} color={rig.keyColor} />
    </>
  );
}

/** Reports the first drawn frame so still images can hand over without a gap. */
function FirstFrame({ onDrawn }: { onDrawn: () => void }) {
  const frames = useRef(0);
  useFrame(() => { if (++frames.current === 2) onDrawn(); });
  return null;
}

export default function StageCanvas({ onLive, onLost }: { onLive: () => void; onLost: (lost: boolean) => void }) {
  const scene = useStage((s) => s.scene);
  const tier = useStage((s) => s.tier);
  const [ratio, setRatio] = useState(() => Math.min(window.devicePixelRatio, tier === 'detail' ? 1.75 : 1.5));
  const lastScene = useRef<'hero' | 'karts'>('hero');
  if (scene !== 'none') lastScene.current = scene;
  const mode = lastScene.current;
  const floor = Math.min(window.devicePixelRatio, 0.8);

  return (
    <Canvas
      aria-hidden="true"
      dpr={ratio}
      // Measured by layout, not by its size on screen, which changes while the results slide over it.
      resize={{ offsetSize: true, scroll: false }}
      frameloop={scene === 'none' ? 'never' : 'always'}
      shadows={tier === 'detail' ? 'percentage' : false}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping, toneMappingExposure: 1.05 }}
      camera={{ near: 0.1, far: 220, fov: 31 }}
      style={{ pointerEvents: 'none' }}
      onCreated={({ gl }) => {
        // Asking for shader errors makes the browser wait for each shader. Only useful while developing.
        gl.debug.checkShaderErrors = import.meta.env.DEV;
        gl.domElement.addEventListener('webglcontextlost', (event) => { event.preventDefault(); onLost(true); });
        gl.domElement.addEventListener('webglcontextrestored', () => onLost(false));
      }}
    >
      <PerformanceMonitor bounds={() => [42, 200]} flipflops={2}
        onDecline={() => setRatio((value) => Math.max(floor, value * 0.8))}>
        <Suspense fallback={null}>
          <Lights mode={mode} detail={tier === 'detail'} />
          <HeroScene active={mode === 'hero'} />
          <ShowcaseScene active={mode === 'karts'} />
          <FirstFrame onDrawn={onLive} />
        </Suspense>
      </PerformanceMonitor>
    </Canvas>
  );
}
