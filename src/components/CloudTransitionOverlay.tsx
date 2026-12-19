import { useEffect, useRef } from 'react';
import bank1 from '../assets/clouds/bank-1.webp?inline';
import bank2 from '../assets/clouds/bank-2.webp?inline';
import bank3 from '../assets/clouds/bank-3.webp?inline';

interface CloudTransitionOverlayProps {
  active: boolean;
  transitionKey: number;
  showCenterLogo?: boolean;
  onFullyCovered: () => Promise<void>;
  onComplete: () => void;
}

// Positions are cloud centres in viewport units. The smaller foreground
// clouds arrive last and pass the viewer first on the way out.
const clouds = [
  { src: bank2, x: 20, y: 25, dx: -66, dy: -36, size: 92, delay: 0 },
  { src: bank1, x: 81, y: 74, dx: 66, dy: 39, size: 95, delay: 30 },
  { src: bank3, x: 76, y: 20, dx: 65, dy: -42, size: 94, delay: 12 },
  { src: bank1, x: 23, y: 83, dx: -65, dy: 39, size: 91, delay: 50 },
  { src: bank3, x: 46, y: 21, dx: -9, dy: -78, size: 75, delay: 82 },
  { src: bank2, x: 57, y: 83, dx: 13, dy: 76, size: 80, delay: 105 },
  { src: bank1, x: 19, y: 57, dx: -68, dy: 6, size: 72, delay: 130 },
  { src: bank3, x: 85, y: 46, dx: 65, dy: -8, size: 74, delay: 155 },
];

export function CloudTransitionOverlay({
  active, transitionKey, showCenterLogo = true, onFullyCovered, onComplete,
}: CloudTransitionOverlayProps) {
  const layer = useRef<HTMLDivElement>(null);
  const mist = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onFullyCovered, onComplete });
  callbacks.current = { onFullyCovered, onComplete };

  useEffect(() => {
    if (!active || !layer.current || !mist.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const banks = Array.from(layer.current.querySelectorAll<HTMLImageElement>('[data-bank]'));
    const veil = mist.current;
    const animations: Animation[] = [];
    let cancelled = false;
    let holdTimer = 0;
    let timeout = 0;

    function animate(node: HTMLElement, frames: Keyframe[], duration: number, delay = 0) {
      const animation = node.animate(frames, { duration, delay, fill: 'both', easing: 'ease-in-out' });
      animations.push(animation);
      return animation.finished;
    }

    async function sweep(open: boolean) {
      const duration = reduced ? 160 : open ? 880 : 690;
      const pending = [animate(veil, open
        ? [{ opacity: 1 }, { opacity: .25, offset: .45 }, { opacity: 0 }]
        : [{ opacity: 0 }, { opacity: .2, offset: .5 }, { opacity: 1 }], duration)];
      if (!reduced) banks.forEach((node, i) => {
        const { dx, dy, delay } = clouds[i];
        const transform = (x: number, y: number, scale: number) =>
          `translate3d(${x}vw, ${y}vh, 0) scale(${scale})`;
        const centre = { transform: transform(0, 0, 1), opacity: 1 };
        const edge = { transform: transform(dx, dy, open ? 1.18 : .83), opacity: 0 };
        const passing = {
          transform: transform(dx * .48, dy * .48, open ? 1.1 : .96),
          opacity: 1, offset: .5,
        };
        pending.push(animate(node, open ? [centre, passing, edge] : [edge, passing, centre],
          duration, open ? 155 - delay : delay));
      });
      if (logo.current) {
        const visible = { opacity: 1, transform: 'scale(1)' };
        const hidden = { opacity: 0, transform: reduced ? 'none' : `scale(${open ? 1.06 : .92})` };
        pending.push(animate(logo.current, open ? [visible, hidden] : [hidden, visible],
          reduced ? 150 : 270, open || reduced ? 0 : 540));
      }
      await Promise.all(pending);
    }

    async function run() {
      await sweep(false);
      if (cancelled) return;
      const hold = new Promise<void>(resolve => { holdTimer = window.setTimeout(resolve, reduced ? 100 : 360); });
      // Leave the cover up through scene construction, but never trap the user after a WebGL failure.
      const fallback = new Promise<void>(resolve => { timeout = window.setTimeout(resolve, 8000); });
      await Promise.all([hold, Promise.race([callbacks.current.onFullyCovered(), fallback])]);
      window.clearTimeout(timeout);
      if (cancelled) return;
      await sweep(true);
      if (!cancelled) callbacks.current.onComplete();
    }

    run().catch(error => {
      if (!cancelled) {
        console.error('Cloud transition failed', error);
        callbacks.current.onComplete();
      }
    });
    return () => {
      cancelled = true;
      window.clearTimeout(holdTimer);
      window.clearTimeout(timeout);
      animations.forEach(animation => animation.cancel());
    };
  }, [active, transitionKey]);

  if (!active) return null;
  return (
    <div ref={layer} className="fixed inset-0 z-[2000] touch-none overflow-hidden select-none" aria-hidden="true">
      <div ref={mist} className="absolute inset-0 opacity-0"
        style={{ background: 'radial-gradient(ellipse at center, #fff 5%, #dfedfa 60%, #adc9e8)' }} />
      {clouds.map(({src, x, y, size}, i) => (
        <img key={i} src={src} data-bank="" alt="" draggable={false}
          className="absolute max-w-none opacity-0 motion-reduce:hidden"
          style={{
            left: `${x}%`, top: `${y}%`, translate: "-50% -50%",
            width: `max(${size}vw, ${size * .94}vh)`,
            height: `max(${size * .67}vw, ${size * 1.08}vh)`,
          }} />
      ))}
      {showCenterLogo && (
        <div className="absolute inset-0 z-10 grid place-items-center">
          <div ref={logo} className="relative w-[min(38vw,280px)] opacity-0">
            <div className="absolute -inset-x-[8%] -inset-y-[22%] rounded-[35%] bg-white"
              style={{ boxShadow: '0 0 28px 20px white' }} />
            <img src="/assets/aistudio/Logo_Bulog_29a69ae8.png"
              className="relative block h-auto w-full" draggable={false} alt="" />
          </div>
        </div>
      )}
    </div>
  );
}
