import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { AdditiveBlending, MathUtils, RepeatWrapping, ShaderMaterial, TextureLoader, Vector4, type Mesh } from 'three';
import { garage } from './store';

const HEIGHT = 14;

/** The wall behind the karts. Each lamp lights it according to its real distance, which gives the room its depth. */
export function GarageWall() {
  const grain = useLoader(TextureLoader, '/images/road-grain.webp');
  const wide = useThree((s) => s.size.width / s.size.height > 1.05);
  const mesh = useRef<Mesh>(null);
  const material = useMemo(() => {
    grain.wrapS = grain.wrapT = RepeatWrapping;
    return new ShaderMaterial({
      uniforms: { grain: { value: grain }, power: { value: 0 }, lamps: { value: [new Vector4(), new Vector4(), new Vector4()] } },
      vertexShader: /* glsl */ `
        varying vec3 vPlace;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vPlace = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D grain;
        uniform float power;
        uniform vec4 lamps[3]; // position, brightness
        varying vec3 vPlace;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          float light = 0.0;
          for (int i = 0; i < 3; i++) {
            vec4 lamp = lamps[i];
            vec3 to = lamp.xyz - vPlace;
            // A lamp is a line, not a point: measure from its nearest end.
            to.x = sign(to.x) * max(0.0, abs(to.x) - 0.75);
            float reach = dot(to, to) + 0.6;
            light += lamp.w * to.z / (reach * sqrt(reach));
          }
          float stone = 0.72 + 0.4 * texture2D(grain, vPlace.xy / vec2(5.2, 4.1)).r + 0.16 * texture2D(grain, vPlace.xy / 1.3).r;
          // Cast concrete panels, 2.4 m wide, with fine joints.
          float joint = abs(fract(vPlace.x / 2.4 + 0.5) - 0.5) * 2.4;
          float seam = 1.0 - 0.45 * (1.0 - smoothstep(0.004, 0.004 + fwidth(joint) * 1.5, joint));
          // The karts and floor swallow the light near the ground, so wall and floor meet in the dark.
          float foot = smoothstep(-0.2, 3.4, vPlace.y);
          vec3 wall = vec3(0.0030) + vec3(0.25, 0.26, 0.285) * light * stone * seam * foot * foot * power;
          gl_FragColor = vec4(wall, 1.0);
          #include <colorspace_fragment>
          // Dark gradients show steps on most screens. A trace of noise hides them.
          gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
        }`,
    });
  }, [grain]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    material.uniforms.power.value = garage.power;
    // Always behind the farthest kart. It comes forward for the one that is opened.
    const behind = (kart: { z: number; scale: number }) => kart.z - 2 * kart.scale;
    const opened = garage.karts.reduce((a, b) => (Math.abs(a.x) < Math.abs(b.x) ? a : b));
    const all = Math.min(wide ? -5.4 : -17, ...garage.karts.map(behind));
    if (mesh.current) mesh.current.position.z = MathUtils.lerp(all, Math.min(-5.4, behind(opened)), garage.close);
    garage.karts.forEach(({ x, z, scale, tube, light }, i) => {
      material.uniforms.lamps.value[i].set(x, (tube || 1.66) * scale, z - 0.35 * scale, light);
    });
  });
  return (
    <mesh ref={mesh} position={[0, HEIGHT / 2, -5.4]} material={material} renderOrder={-2} frustumCulled={false}>
      <planeGeometry args={[70, HEIGHT]} />
    </mesh>
  );
}

const lampSize = { width: 4.4, height: 2.4 };

/** A slim hanging lamp with the soft bloom a camera would see around it. */
export function useLampMaterial() {
  const material = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { power: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vPlace;
      void main() { vPlace = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float power;
      varying vec2 vPlace;
      void main() {
        float along = max(0.0, abs(vPlace.x) - 0.74);
        float away = length(vec2(along, vPlace.y));
        float soft = fwidth(away);
        float tube = 1.0 - smoothstep(0.0105 - soft, 0.0105 + soft, away);
        float bloom = 0.20 * exp(-away * 16.0) + 0.055 * exp(-away * 4.2);
        // Fades to nothing before the edge of the plane, so no rectangle is ever visible.
        vec2 edge = 1.0 - smoothstep(vec2(0.55), vec2(1.0), abs(vPlace) / vec2(${(lampSize.width / 2).toFixed(2)}, ${(lampSize.height / 2).toFixed(2)}));
        float wire = abs(abs(vPlace.x) - 0.58);
        float cable = (1.0 - smoothstep(0.0016, 0.0016 + fwidth(wire) * 1.4, wire)) * step(0.0, vPlace.y) * 0.05 * exp(-vPlace.y * 1.6);
        vec3 color = vec3(0.95, 0.97, 1.0) * (tube * 1.2 + bloom * edge.x * edge.y) + vec3(cable * edge.y);
        gl_FragColor = vec4(color * power, 1.0);
        #include <colorspace_fragment>
      }`,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}
export const LAMP = [lampSize.width, lampSize.height] as const;
