import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { detectTier } from './capabilities';
import { setStage, useStage } from './store';

const StageCanvas = lazy(() => import('./StageCanvas'));
const show = (value: 'live' | 'static') => {
  document.documentElement.dataset.stage = value;
  // Without 3D there is nothing to drive, so the road becomes a still picture.
  if (value === 'static') document.documentElement.classList.remove('drive');
};

/** Any 3D failure leaves the page on its still images. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) {
    console.warn('The 3D scene could not start. Still images are shown instead.', error);
    setStage({ tier: 'static', ready: {} });
    show('static');
  }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function Stage() {
  const tier = useStage((s) => s.tier);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    const detected = detectTier();
    setStage({ tier: detected });
    if (detected === 'static') show('static');
  }, []);
  useEffect(() => { if (lost) show('static'); }, [lost]);
  const onLive = useCallback(() => show('live'), []);
  const onLost = useCallback((value: boolean) => { setLost(value); if (!value) show('live'); }, []);

  if (!tier || tier === 'static') return null;
  return (
    <Boundary>
      <Suspense fallback={null}><StageCanvas onLive={onLive} onLost={onLost} /></Suspense>
    </Boundary>
  );
}
