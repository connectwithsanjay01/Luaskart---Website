import { useEffect, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { MirroredRepeatWrapping, RepeatWrapping, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector4 } from 'three';
import { road } from './drive';

// Measured in scripts/optimize-images.mjs: the strip is 9 m by 8.33 m and its kerb starts 7.94 m across.
const STRIP = { across: 9, along: 8.33, kerb: 7.94 };
const GRAIN = 0.82;

/** The track seen from above: real tarmac and kerb, with starting boxes painted to match the page layout. */
export function Road({ active }: { active: boolean }) {
  const [strip, grain] = useLoader(TextureLoader, ['/images/road.webp', '/images/road-grain.webp']);
  const material = useMemo(() => {
    strip.colorSpace = SRGBColorSpace;
    strip.wrapS = MirroredRepeatWrapping;
    strip.wrapT = grain.wrapS = grain.wrapT = RepeatWrapping;
    strip.anisotropy = grain.anisotropy = 8;
    return new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        strip: { value: strip }, grain: { value: grain }, opacity: { value: 0 },
        centre: { value: new Vector2() }, page: { value: new Vector2() }, scale: { value: 1 }, kerb: { value: 0 },
        boxes: { value: [new Vector4(), new Vector4()] }, view: { value: new Vector2(1, 1) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vGround;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vGround = world.xz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D strip, grain;
        uniform float opacity, scale, kerb;
        uniform vec2 centre, page;
        uniform vec4 boxes[2];
        uniform vec2 view;
        varying vec2 vGround;

        float line(float distance, float halfWidth) {
          float soft = fwidth(distance);
          return 1.0 - smoothstep(halfWidth - soft, halfWidth + soft, abs(distance));
        }
        // A starting box: a line at the nose and a side line either way, open behind the kart.
        float startingBox(vec2 point, vec4 box) {
          vec2 from = (point - box.xy) / scale;
          vec2 size = box.zw / scale;
          float inside = step(abs(from.x), size.x + 0.04);
          float front = line(from.y - size.y, 0.04) * inside;
          float sides = line(abs(from.x) - size.x, 0.04) * step(size.y * 0.1, from.y) * step(from.y, size.y);
          return max(front, sides) * step(0.5, box.z);
        }
        void main() {
          vec2 point = page + (vGround - centre) * scale;
          vec2 metres = point / scale;
          float across = metres.x - kerb / scale;
          vec3 surface = texture2D(strip, vec2((across + ${STRIP.kerb.toFixed(2)}) / ${STRIP.across.toFixed(1)}, -metres.y / ${STRIP.along.toFixed(2)})).rgb;
          float stone = texture2D(grain, metres / ${GRAIN.toFixed(2)}).r;
          float painted = step(0.0, across);
          surface = mix(surface * 0.3, surface * 0.62, painted);
          surface *= mix(0.35 + 1.3 * stone, 0.7 + 0.6 * stone, painted);
          float paint = max(startingBox(point, boxes[0]), startingBox(point, boxes[1]));
          // Rubber and weather have worn the paint off the high stones.
          float worn = smoothstep(0.1, 0.34, stone + 0.5 * texture2D(grain, metres / 3.1).r - 0.14);
          surface = mix(surface, vec3(0.6, 0.57, 0.5) * (0.6 + 0.8 * stone), paint * worn * 0.92);

          // Last light comes from the top of the picture. The far side falls into dusk.
          vec2 screen = gl_FragCoord.xy / view;
          vec3 light = mix(vec3(0.34, 0.37, 0.46), vec3(1.0, 0.72, 0.46), smoothstep(0.1, 1.15, screen.y));
          float edge = 1.0 - 0.45 * smoothstep(0.35, 0.95, distance(screen, vec2(0.5, 0.62)));
          gl_FragColor = vec4(surface * light * edge * 0.82, opacity);
          #include <colorspace_fragment>
        }`,
    });
  }, [strip, grain]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ size, gl }) => {
    const { plan, centre, opacity, scroll } = road;
    const { uniforms } = material;
    uniforms.opacity.value = plan && active ? opacity : 0;
    if (!plan) return;
    const ratio = gl.getPixelRatio();
    uniforms.centre.value.set(centre.x, centre.z);
    uniforms.page.value.set(size.width / 2, scroll + size.height / 2);
    uniforms.scale.value = plan.scale;
    uniforms.kerb.value = plan.kerb;
    uniforms.view.value.set(size.width * ratio, size.height * ratio);
    [plan.first, plan.second].forEach((box, i) => {
      if (box) uniforms.boxes.value[i].set(box.x, box.y, plan.scale * 0.78, plan.scale * 1.09);
      else uniforms.boxes.value[i].set(0, 0, 0, 0);
    });
  });

  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, -4.7]} material={material} renderOrder={-0.5} frustumCulled={false}>
      <planeGeometry args={[60, 60]} />
    </mesh>
  );
}
