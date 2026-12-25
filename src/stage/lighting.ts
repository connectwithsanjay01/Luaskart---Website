import { BackSide, BoxGeometry, Color, EquirectangularReflectionMapping, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, type Texture, type WebGLRenderer } from 'three';

/**
 * Two surroundings for the karts to reflect, made once at start-up at the same size.
 * Matching sizes let the scenes swap without rebuilding any material.
 */
export function makeSurroundings(gl: WebGLRenderer, sunset: Texture, size: number) {
  const generator = new PMREMGenerator(gl);

  sunset.mapping = EquirectangularReflectionMapping;
  const outdoors = new Scene();
  outdoors.background = sunset;
  const hero = generator.fromScene(outdoors, 0, 0.1, 50, { size }).texture;

  // A dark garage with strip lights overhead. The long tubes draw the clean highlights along the bodywork.
  const garage = new Scene();
  const panel = (width: number, height: number, power: number, tint: string, place: [number, number, number]) => {
    const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power), side: 2 }));
    mesh.position.set(...place);
    mesh.lookAt(0, 0, 0);
    garage.add(mesh);
  };
  garage.add(new Mesh(new BoxGeometry(24, 12, 24), new MeshBasicMaterial({ color: '#0c0d10', side: BackSide })));
  for (const z of [-4.5, -0.6, 3.4]) panel(11, 0.5, 17, '#f4f7ff', [0, 5.2, z]);
  panel(2.2, 5, 2.6, '#dfe8ff', [-9, 2.2, 1.5]);
  panel(2.2, 5, 1.5, '#ffe9cf', [9, 1.8, 2.5]);
  panel(14, 2.2, 1.1, '#ffffff', [0, 1.2, 10]);
  const karts = generator.fromScene(garage, 0.015, 0.1, 50, { size }).texture;

  garage.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    (node.material as MeshBasicMaterial).dispose();
  });
  generator.dispose();
  return { hero, karts };
}
