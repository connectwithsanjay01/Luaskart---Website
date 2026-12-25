import { useMemo } from 'react';
import { CanvasTexture } from 'three';

/** Soft dark patch under a kart. Cheap, and it turns with the model. */
export function ContactShadow({ opacity = 0.9 }: { opacity?: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 192;
    const context = canvas.getContext('2d')!;
    context.filter = 'blur(14px)';
    context.fillStyle = '#000';
    context.fillRect(32, 34, 64, 124);
    return new CanvasTexture(canvas);
  }, []);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.004} renderOrder={0}>
      <planeGeometry args={[1.9, 2.75]} />
      <meshBasicMaterial map={texture} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
