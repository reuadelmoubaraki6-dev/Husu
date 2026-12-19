import { useEffect, useRef } from 'react';
import { Crosshair, Flashlight, RotateCw, Target } from 'lucide-react';
import { HorrorGameEngine } from '../game/engine';

interface MobileControlsProps {
  engineRef: React.MutableRefObject<HorrorGameEngine | null>;
  flashlightOn: boolean;
  aiming: boolean;
  reloading: boolean;
}

const STICK_RADIUS = 46;
const DEAD_ZONE = 0.1;

export function MobileControls({
  engineRef,
  flashlightOn,
  aiming,
  reloading,
}: MobileControlsProps) {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const lookZoneRef = useRef<HTMLDivElement | null>(null);

  // Track active touches & mouse fallback purely in refs (zero React re-renders during drag!)
  const stickTouchId = useRef<number | null>(null);
  const lookTouchId = useRef<number | null>(null);
  const lastLook = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const mouseStickActive = useRef(false);
  const mouseLookActive = useRef(false);

  useEffect(() => {
    const stickEl = stickBaseRef.current;
    const lookEl = lookZoneRef.current;
    if (!stickEl || !lookEl) return;

    const applyKnob = (clientX: number, clientY: number) => {
      const rect = stickEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const rawDist = Math.hypot(dx, dy);

      if (rawDist > STICK_RADIUS) {
        const s = STICK_RADIUS / rawDist;
        dx *= s;
        dy *= s;
      }

      const normDist = Math.min(1, rawDist / STICK_RADIUS);
      const knob = knobRef.current;
      if (knob) {
        knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        const sprinting = -dy / STICK_RADIUS > 0.82 && normDist > 0.88;
        knob.style.borderColor = sprinting
          ? 'rgba(248, 113, 113, 0.92)'
          : 'rgba(244, 244, 245, 0.8)';
        knob.style.backgroundColor = sprinting
          ? 'rgba(127, 29, 29, 0.82)'
          : 'rgba(63, 63, 70, 0.78)';
      }

      // Smooth dead-zone + gentle curve for precision aiming & full-speed running
      if (normDist < DEAD_ZONE) {
        engineRef.current?.setTouchMove(0, 0);
      } else {
        const scaled = (normDist - DEAD_ZONE) / (1 - DEAD_ZONE);
        const curved = Math.pow(scaled, 1.25);
        const angle = Math.atan2(-dy, dx); // forward = +Y
        engineRef.current?.setTouchMove(
          Math.cos(angle) * curved,
          Math.sin(angle) * curved,
        );
      }
    };

    const resetStick = () => {
      stickTouchId.current = null;
      mouseStickActive.current = false;
      const knob = knobRef.current;
      if (knob) {
        knob.style.transform = 'translate3d(0px, 0px, 0)';
        knob.style.borderColor = 'rgba(228, 228, 231, 0.55)';
        knob.style.backgroundColor = 'rgba(39, 39, 42, 0.72)';
      }
      engineRef.current?.setTouchMove(0, 0);
    };

    const resetAll = () => {
      resetStick();
      lookTouchId.current = null;
      mouseLookActive.current = false;
    };

    // --- NATIVE MULTI-TOUCH EVENTS (passive: false guarantees zero scroll/gesture cancellation!) ---
    const onStickTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      engineRef.current?.markTouchInput();
      if (stickTouchId.current !== null) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      stickTouchId.current = touch.identifier;
      applyKnob(touch.clientX, touch.clientY);
    };

    const onLookTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      engineRef.current?.markTouchInput();
      if (lookTouchId.current !== null) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      lookTouchId.current = touch.identifier;
      lastLook.current = { x: touch.clientX, y: touch.clientY };
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      let handled = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === stickTouchId.current) {
          applyKnob(t.clientX, t.clientY);
          handled = true;
        } else if (t.identifier === lookTouchId.current) {
          const dx = t.clientX - lastLook.current.x;
          const dy = t.clientY - lastLook.current.y;
          lastLook.current = { x: t.clientX, y: t.clientY };
          // Ignore extreme teleport jumps if browser coalesces a stale touch
          if (Math.abs(dx) < 180 && Math.abs(dy) < 180) {
            engineRef.current?.addTouchLook(dx, dy);
          }
          handled = true;
        }
      }
      if (handled) {
        e.preventDefault();
      }
    };

    const onWindowTouchEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === stickTouchId.current) {
          resetStick();
        } else if (t.identifier === lookTouchId.current) {
          lookTouchId.current = null;
        }
      }
    };

    // --- MOUSE FALLBACK (so testing Touch Controls: ON with a desktop mouse also works!) ---
    const onStickMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || stickTouchId.current !== null) return;
      e.preventDefault();
      e.stopPropagation();
      mouseStickActive.current = true;
      applyKnob(e.clientX, e.clientY);
    };

    const onLookMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || lookTouchId.current !== null) return;
      e.preventDefault();
      e.stopPropagation();
      mouseLookActive.current = true;
      lastLook.current = { x: e.clientX, y: e.clientY };
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (mouseStickActive.current) {
        applyKnob(e.clientX, e.clientY);
      } else if (mouseLookActive.current) {
        const dx = e.clientX - lastLook.current.x;
        const dy = e.clientY - lastLook.current.y;
        lastLook.current = { x: e.clientX, y: e.clientY };
        engineRef.current?.addTouchLook(dx, dy);
      }
    };

    const onWindowMouseUp = () => {
      if (mouseStickActive.current) resetStick();
      mouseLookActive.current = false;
    };

    stickEl.addEventListener('touchstart', onStickTouchStart, { passive: false });
    lookEl.addEventListener('touchstart', onLookTouchStart, { passive: false });
    window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
    window.addEventListener('touchend', onWindowTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onWindowTouchEnd, { passive: false });

    stickEl.addEventListener('mousedown', onStickMouseDown);
    lookEl.addEventListener('mousedown', onLookMouseDown);
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('blur', resetAll);

    return () => {
      stickEl.removeEventListener('touchstart', onStickTouchStart);
      lookEl.removeEventListener('touchstart', onLookTouchStart);
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', onWindowTouchEnd);

      stickEl.removeEventListener('mousedown', onStickMouseDown);
      lookEl.removeEventListener('mousedown', onLookMouseDown);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('blur', resetAll);
      resetAll();
    };
  }, [engineRef]);

  const fireTouchAction = (action: () => void) => ({
    onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      engineRef.current?.markTouchInput();
      action();
    },
    onMouseDown: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      action();
    },
  });

  return (
    <div
      data-touch-control="root"
      className="pointer-events-none absolute inset-0 touch-none select-none z-10"
    >
      {/* Full-screen swipe-to-look layer (sits below joystick/buttons/pause so every free area turns the camera!) */}
      <div
        ref={lookZoneRef}
        data-touch-control="look"
        className="pointer-events-auto absolute inset-0 touch-none"
      />

      {/* Left Virtual Analog Movement Joystick */}
      <div
        data-touch-control="stick"
        ref={stickBaseRef}
        className="pointer-events-auto absolute left-5 bottom-16 z-20 w-[124px] h-[124px] rounded-full border border-zinc-300/35 bg-black/42 flex items-center justify-center touch-none"
        aria-label="Movement joystick"
      >
        {/* Inner deadzone ring & cardinal ticks */}
        <div className="absolute w-14 h-14 rounded-full border border-zinc-500/20 pointer-events-none" />
        <div className="w-1 h-2 bg-zinc-300/45 absolute top-2 pointer-events-none" />
        <div className="w-1 h-2 bg-zinc-300/45 absolute bottom-2 pointer-events-none" />
        <div className="h-1 w-2 bg-zinc-300/45 absolute left-2 pointer-events-none" />
        <div className="h-1 w-2 bg-zinc-300/45 absolute right-2 pointer-events-none" />

        {/* Zero-rerender smooth thumb puck */}
        <div
          ref={knobRef}
          className="w-12 h-12 rounded-full border-2 border-zinc-200/55 bg-zinc-800/72 pointer-events-none will-change-transform"
          style={{ transform: 'translate3d(0px, 0px, 0)' }}
        />
      </div>

      {/* Right Action Cluster */}
      <div
        data-touch-control="actions"
        className="pointer-events-none absolute right-5 bottom-16 z-20 flex flex-col items-end gap-3"
      >
        {/* Utility buttons row */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-touch-control="flashlight"
            {...fireTouchAction(() => engineRef.current?.toggleFlashlight())}
            aria-label="Toggle flashlight"
            className={`pointer-events-auto w-12 h-12 rounded-full border flex items-center justify-center touch-none active:scale-95 transition-transform ${
              flashlightOn
                ? 'border-amber-300/75 bg-amber-950/65 text-amber-200'
                : 'border-zinc-500/50 bg-black/55 text-zinc-400'
            }`}
          >
            <Flashlight className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-touch-control="reload"
            {...fireTouchAction(() => engineRef.current?.triggerTouchReload())}
            aria-label="Reload"
            className={`pointer-events-auto w-12 h-12 rounded-full border flex items-center justify-center touch-none active:scale-95 transition-transform ${
              reloading
                ? 'border-amber-400/75 bg-amber-950/60 text-amber-300'
                : 'border-zinc-500/55 bg-black/55 text-zinc-200'
            }`}
          >
            <RotateCw className={`w-5 h-5 ${reloading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Aim + Fire primary combat row */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-touch-control="aim"
            {...fireTouchAction(() => engineRef.current?.toggleTouchAim())}
            aria-label="Aim down sights"
            className={`pointer-events-auto w-12 h-12 rounded-full border flex items-center justify-center touch-none active:scale-95 transition-transform ${
              aiming
                ? 'border-zinc-100 bg-zinc-200/30 text-white'
                : 'border-zinc-500/55 bg-black/55 text-zinc-200'
            }`}
          >
            <Target className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-touch-control="fire"
            {...fireTouchAction(() => engineRef.current?.triggerTouchShoot())}
            aria-label="Shoot"
            className="pointer-events-auto w-[74px] h-[74px] rounded-full border-2 border-red-400/85 bg-red-900/70 active:bg-red-700/90 active:scale-95 transition-transform flex flex-col items-center justify-center text-zinc-50 touch-none"
          >
            <Crosshair className="w-7 h-7" strokeWidth={2.2} />
            <span className="font-display text-[10px] tracking-[0.18em] leading-none mt-0.5">
              FIRE
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
