import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import { getStage } from './store';

// These angles match the crop made in scripts/optimize-images.mjs.
const AZIMUTH = (62 * Math.PI) / 180;
const ELEVATION = [(-52 * Math.PI) / 180, (30 * Math.PI) / 180];
const TRIPOD_HEIGHT = 1.6;
const RADIUS = 90;

/** A dome whose lower half is pressed flat onto the ground, so the photo becomes a surface the kart can stand on. */
function groundedDome() {
  const geometry = new SphereGeometry(RADIUS, 96, 64);
  const position = geometry.attributes.position;
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    if (point.y < -TRIPOD_HEIGHT) point.multiplyScalar(-TRIPOD_HEIGHT / point.y);
    position.setXYZ(i, point.x, point.y + TRIPOD_HEIGHT, point.z);
  }
  return geometry;
}

export function Track({ small }: { small: boolean }) {
  const texture = useLoader(TextureLoader, small ? '/images/track-small.webp' : '/images/track.webp');
  const invalidate = useThree((state) => state.invalidate);
  const geometry = useMemo(groundedDome, []);
  const exposure = useRef(getStage().introDone ? 1 : 0.35);

  const material = useMemo(() => {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return new ShaderMaterial({
      depthWrite: false,
      side: 1,
      uniforms: { map: { value: texture }, exposure: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec3 vRay;
        void main() {
          vRay = position - vec3(0.0, ${TRIPOD_HEIGHT.toFixed(2)}, 0.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        uniform float exposure;
        varying vec3 vRay;
        void main() {
          vec3 ray = normalize(vRay);
          float azimuth = atan(ray.x, -ray.z);
          float elevation = asin(clamp(ray.y, -1.0, 1.0));
          vec2 uv = vec2(
            azimuth / ${(AZIMUTH * 2).toFixed(6)} + 0.5,
            (elevation - ${ELEVATION[0].toFixed(6)}) / ${(ELEVATION[1] - ELEVATION[0]).toFixed(6)});
          vec3 color = texture2D(map, clamp(uv, 0.002, 0.998)).rgb;
          // Beyond the photo's edges, settle into plain dark tarmac or night sky.
          float edge = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x) * smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.92, uv.y);
          color = mix(vec3(0.0035), color, edge) * exposure;
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    });
  }, [texture]);

  useEffect(() => { invalidate(); return () => material.dispose(); }, [material, invalidate]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame((_, delta) => {
    exposure.current += ((getStage().introDone ? 1 : 0.35) - exposure.current) * Math.min(1, delta * 1.6);
    material.uniforms.exposure.value = exposure.current;
  });

  return <mesh geometry={geometry} material={material} renderOrder={-1} frustumCulled={false} />;
}
