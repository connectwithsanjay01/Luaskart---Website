import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { RepeatWrapping, ShaderMaterial, TextureLoader, Vector4 } from 'three';
import { garage } from './store';

/** Dark sealed concrete. Light falls where the karts stand and painted lines mark their bays. */
export function GarageFloor({ solid }: { solid: boolean }) {
  const grain = useLoader(TextureLoader, '/images/road-grain.webp');
  const material = useMemo(() => {
    grain.wrapS = grain.wrapT = RepeatWrapping;
    grain.anisotropy = 8;
    return new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { grain: { value: grain }, power: { value: 0 }, close: { value: 0 }, cover: { value: solid ? 1 : 0.93 }, karts: { value: [new Vector4(), new Vector4(), new Vector4()] } },
      vertexShader: /* glsl */ `
        varying vec2 vGround;
        varying float vAway;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vGround = world.xz;
          vec4 seen = viewMatrix * world;
          vAway = -seen.z;
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D grain;
        uniform float power, cover, close;
        uniform vec4 karts[3]; // x, z, scale, brightness
        varying vec2 vGround;
        varying float vAway;
        const vec2 BAY = vec2(1.08, 1.14);
        const float CORNER = 0.2;
        float line(float distance, float halfWidth) {
          float soft = fwidth(distance) * 0.75 + 0.0001;
          return 1.0 - smoothstep(max(0.0, halfWidth - soft), halfWidth + soft, abs(distance));
        }
        void main() {
          float stone = texture2D(grain, vGround / 2.4).r * 0.6 + texture2D(grain, vGround / 7.3).r * 0.4;
          float lit = 0.0, sheen = 0.0, paint = 0.0;
          for (int i = 0; i < 3; i++) {
            vec4 k = karts[i];
            if (k.w <= 0.0) continue;
            vec2 from = (vGround - k.xy) / max(k.z, 0.01);
            lit += k.w * exp(-dot(from * vec2(0.62, 0.72), from * vec2(0.62, 0.72)));
            // The tube overhead smears across the sealed floor towards the viewer.
            sheen += k.w * exp(-from.x * from.x * 1.7) * smoothstep(0.2, 1.1, from.y) * exp(-max(0.0, from.y - 1.0) * 0.9);
            // Bay lines either side of the kart, from its nose back into the dark.
            vec2 box = abs(from - vec2(0.0, BAY.y - 4.0)) - vec2(BAY.x, 4.0) + CORNER;
            float outline = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0) - CORNER;
            paint = max(paint, line(outline, 0.014) * smoothstep(-2.4, 0.5, from.y) * k.w);
          }
          paint *= 1.0 - close;
          vec3 floorColor = vec3(0.0036) + vec3(0.034, 0.036, 0.041) * lit * (0.55 + 0.9 * stone) + vec3(0.02, 0.021, 0.024) * sheen * (0.4 + 1.2 * stone);
          floorColor = mix(floorColor, vec3(0.5, 0.48, 0.42) * (0.12 + 0.5 * lit), paint * 0.85 * smoothstep(0.2, 0.5, stone + 0.1));
          float distant = 1.0 - smoothstep(12.0, 26.0, vAway);
          gl_FragColor = vec4(mix(vec3(0.003), floorColor, distant * power), mix(1.0, cover, distant));
          #include <colorspace_fragment>
        }`,
    });
  }, [grain, solid]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    material.uniforms.power.value = garage.power;
    material.uniforms.close.value = garage.close;
    garage.karts.forEach((kart, i) => material.uniforms.karts.value[i].set(kart.x, kart.z, kart.scale, kart.light));
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, -20]} material={material} renderOrder={-1} frustumCulled={false}>
      <planeGeometry args={[120, 80]} />
    </mesh>
  );
}
