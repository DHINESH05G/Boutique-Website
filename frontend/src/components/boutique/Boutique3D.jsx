import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';

const LazyScene = lazy(() => import('./BoutiqueScene.jsx'));

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

const SpinIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 3v6h-6" />
  </svg>
);

export default function Boutique3D({
  className = '',
  poster = '/images/editorial/storefront.jpg',
}) {
  const rootRef = useRef(null);
  const dragRef = useRef({ target: 0, current: 0, dragging: false, lastX: 0, pointerId: null });
  const progressRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });

  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [inView, setInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [shadows, setShadows] = useState(true);

  useEffect(() => {
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const sync = () => {
      setReducedMotion(mqMotion.matches);
      const mobile = mqMobile.matches;
      setIsMobile(mobile);
      setShadows(!mobile);
    };
    sync();
    mqMotion.addEventListener?.('change', sync);
    mqMobile.addEventListener?.('change', sync);
    if (!supportsWebGL()) setFailed(true);
    return () => {
      mqMotion.removeEventListener?.('change', sync);
      mqMobile.removeEventListener?.('change', sync);
    };
  }, []);

  // Scroll story: 0 at rest, 1 once the hero has scrolled ~85% out of view.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || failed) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const p = -rect.top / Math.max(rect.height * 0.85, 1);
      progressRef.current = Math.min(1, Math.max(0, p));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [failed]);

  // Pause the render loop while the hero is off-screen.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || failed || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '140px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [failed]);

  const onPointerDown = (e) => {
    if (failed) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const drag = dragRef.current;
    drag.dragging = true;
    drag.lastX = e.clientX;
    drag.pointerId = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    rootRef.current?.classList.add('is-dragging');
  };

  const onPointerMove = (e) => {
    if (failed) return;
    const el = rootRef.current;
    const drag = dragRef.current;
    if (drag.dragging && e.pointerId === drag.pointerId) {
      const dx = e.clientX - drag.lastX;
      drag.lastX = e.clientX;
      drag.target = Math.max(-0.85, Math.min(0.85, drag.target + dx * 0.0065));
    }
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerRef.current = {
          x: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1)),
          y: Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1)),
        };
      }
    }
  };

  const endDrag = (e) => {
    const drag = dragRef.current;
    if (!drag.dragging) return;
    drag.dragging = false;
    if (e?.pointerId != null) {
      try {
        rootRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    drag.pointerId = null;
    rootRef.current?.classList.remove('is-dragging');
  };

  const onPointerLeave = () => {
    if (!dragRef.current.dragging) pointerRef.current = { x: 0, y: 0 };
  };

  const loading = !ready && !failed;
  const showCanvas = !failed;

  return (
    <div
      ref={rootRef}
      role="img"
      aria-label="Interactive 3D model of the LAURAA boutique storefront — drag to spin, scroll to zoom in"
      className={`group/boutique relative isolate touch-pan-y select-none overflow-hidden rounded-[28px] border border-line bg-[radial-gradient(125%_105%_at_78%_0%,#fbf2e4_0%,#f3e9db_42%,#e7dac8_100%)] shadow-[0_36px_70px_-38px_rgba(48,36,20,0.38)] ${
        failed ? '' : 'cursor-grab [&.is-dragging]:cursor-grabbing'
      } ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onPointerLeave={onPointerLeave}
    >
      {/* soft decorative arch behind the diorama */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[9%] h-[78%] w-[64%] -translate-x-1/2 rounded-t-full border border-b-0 border-white/55 [mask-image:linear-gradient(to_bottom,#000_55%,transparent_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-[#d6c5ae]/55 to-transparent" />
      </div>

      {/* poster shown while the 3D chunk loads, or if WebGL is unavailable */}
      <img
        src={poster}
        alt=""
        aria-hidden="true"
        draggable="false"
        decoding="async"
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
          ready && !failed ? 'opacity-0' : failed ? 'opacity-100' : 'opacity-70'
        }`}
      />
      {failed && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/60 via-ink/10 to-transparent"
        />
      )}

      {showCanvas && (
        <SceneErrorBoundary onError={() => setFailed(true)}>
          <Suspense fallback={null}>
            <div
              className={`absolute inset-0 transition-opacity duration-700 ${
                ready ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <LazyScene
                dragRef={dragRef}
                progressRef={progressRef}
                pointerRef={pointerRef}
                reducedMotion={reducedMotion}
                shadows={shadows}
                isMobile={isMobile}
                active={inView}
                onReady={() => setReady(true)}
              />
            </div>
          </Suspense>
        </SceneErrorBoundary>
      )}

      {/* top-left badge */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 inline-flex items-center gap-2 rounded-full border border-white/60 bg-white/80 px-3.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/80 shadow-sm backdrop-blur-md sm:left-5 sm:top-5">
        <span className="relative flex h-1.5 w-1.5">
          {!reducedMotion && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-clay opacity-70" />
          )}
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-clay" />
        </span>
        LAURAA flagship · 3D
      </div>

      {/* bottom interaction hint */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4 sm:bottom-5">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/60 bg-white/82 px-4 py-2 text-[11.5px] font-medium text-ink-soft shadow-sm backdrop-blur-md">
          {loading ? (
            <>
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-clay" />
              Styling the boutique…
            </>
          ) : failed ? (
            'LAURAA — flagship store'
          ) : (
            <>
              <SpinIcon />
              <span>Drag to spin ·</span>
              <span>Scroll to peek inside</span>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
