import type { Tier } from './store';

/**
 * Picks a starting quality from what the device can do, not from its screen size.
 * Frame rate is then measured while running and quality is lowered if needed.
 * Add ?quality=static, light or detail to the address to test a tier.
 */
export function detectTier(): Tier {
  const forced = new URLSearchParams(location.search).get('quality');
  if (forced === 'static' || forced === 'light' || forced === 'detail') return forced;

  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return 'static';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) return 'static';

  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  const slowNetwork = device.connection?.saveData || /(^|-)[23]g$/.test(device.connection?.effectiveType ?? '');
  const limited = (device.deviceMemory ?? 8) < 8 || (navigator.hardwareConcurrency ?? 8) < 6 || maxTexture < 8192;
  const touch = matchMedia('(pointer: coarse)').matches;
  return slowNetwork || limited || touch ? 'light' : 'detail';
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
