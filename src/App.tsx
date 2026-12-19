/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Flashlight, Crosshair, RotateCcw, Pause, Play } from 'lucide-react';
import { MobileControls } from './components/MobileControls';
import { HorrorGameEngine } from './game/engine';
import { GameSettings, HudSnapshot, PixelPreset } from './game/types';

type TouchMode = 'auto' | 'on' | 'off';

const INITIAL_SETTINGS: GameSettings = {
  pixelPreset: 'retro',
  sensitivity: 1.0,
  brightness: 1.08,
  muted: false,
};

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  health: 100,
  maxHealth: 100,
  ammo: 12,
  magSize: 12,
  reserve: 48,
  reloading: false,
  flashlightOn: true,
  aiming: false,
  wave: 1,
  waveBanner: null,
  kills: 0,
  headshots: 0,
  score: 0,
  bestScore: 0,
  bestWave: 1,
  zombiesRemaining: 0,
  pointerLocked: false,
  hitMarker: 'none',
  damageFlash: 0,
  pickupNotice: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<GameSettings>(INITIAL_SETTINGS);
  const [touchMode, setTouchMode] = useState<TouchMode>('auto');
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    const checkTouch = () => {
      const hasTouch =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia?.('(pointer: coarse)').matches;
      setIsTouchDevice(Boolean(hasTouch));
    };
    checkTouch();
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', checkTouch);
    return () => mq?.removeEventListener?.('change', checkTouch);
  }, []);

  const showTouchControls = touchMode === 'on' || (touchMode === 'auto' && isTouchDevice);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new HorrorGameEngine(el, INITIAL_SETTINGS, setHud);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const updateSetting = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      engineRef.current?.updateSettings(next);
      return next;
    });
  };

  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const lowHealth = hud.health <= 30;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black text-zinc-100 select-none">
      {/* Isolated WebGL canvas mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Subtle pixelated CRT vignette & faint scanlines (no backdrop-filter over WebGL!) */}
      <div className="pointer-events-none absolute inset-0 crt-scanlines opacity-55" />
      <div className="pointer-events-none absolute inset-0 crt-vignette" />

      {/* Red damage vignette flash */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(ellipse at center, rgba(160,0,0,0) 35%, rgba(165,8,8,${hud.damageFlash * 0.65}) 100%)`,
          }}
        />
      )}

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && (
        <div className="absolute inset-0 flex flex-col justify-between p-8 md:p-12 pointer-events-none">
          <div className="flex items-start justify-between">
            <div className="text-[11px] tracking-[0.32em] uppercase text-zinc-400/80">
              VHS-98 // INTERNAL CAM
            </div>
            <button
              type="button"
              onClick={() => updateSetting('muted', !settings.muted)}
              className="pointer-events-auto p-2 text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
              aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {settings.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
          </div>

          <div className="flex flex-col items-start max-w-xl mb-6">
            {/* Bespoke SVG Title Lockup */}
            <svg
              viewBox="0 0 560 156"
              className="w-[340px] sm:w-[460px] md:w-[540px] h-auto mb-5"
              aria-label="Red Eye House"
            >
              {/* Eerie pair of glowing eyes tucked above the title */}
              <circle cx="44" cy="22" r="5.5" fill="#ff1a1a" />
              <circle cx="44" cy="22" r="13" fill="#ff1a1a" opacity="0.22" />
              <circle cx="78" cy="22" r="5.5" fill="#ff1a1a" />
              <circle cx="78" cy="22" r="13" fill="#ff1a1a" opacity="0.22" />

              <text
                x="0"
                y="94"
                fill="#ebe5d8"
                fontFamily="Oswald, sans-serif"
                fontWeight="700"
                fontSize="82"
                letterSpacing="5"
              >
                RED EYE
              </text>
              <line x1="2" y1="106" x2="318" y2="106" stroke="#b91c1c" strokeWidth="3" />
              <text
                x="2"
                y="148"
                fill="#dc2626"
                fontFamily="Oswald, sans-serif"
                fontWeight="600"
                fontSize="44"
                letterSpacing="16"
              >
                HOUSE
              </text>
            </svg>

            <div className="flex items-center gap-4 pointer-events-auto">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="px-8 py-3 bg-red-700 hover:bg-red-600 active:bg-red-800 text-zinc-50 font-display text-xl tracking-[0.22em] uppercase transition-colors border border-red-400/35 cursor-pointer"
              >
                ENTER HOUSE
              </button>

              {hud.bestScore > 0 && (
                <div className="text-xs tracking-[0.18em] uppercase text-zinc-400 tabular-nums">
                  BEST NIGHT {hud.bestWave} · {hud.bestScore}
                </div>
              )}
            </div>

            <div className="mt-6 text-[11px] tracking-[0.18em] uppercase text-zinc-400/90">
              {showTouchControls
                ? 'Left Stick Move · Right Side Look · Tap Fire / Aim / Reload / Light'
                : 'WASD Move · Shift Sprint · Click Shoot · RMB Aim · R Reload · F Flashlight · Esc Pause'}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (low-occlusion, perimeter-pinned) */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-5 md:p-7">
          {/* Top Perimeter */}
          <div className="relative z-30 flex items-start justify-between">
            <div className="flex flex-col gap-1">
              <div className="font-display text-lg tracking-[0.24em] uppercase text-zinc-200 tabular-nums">
                NIGHT {hud.wave}
              </div>
              <div className="text-[11px] tracking-[0.18em] uppercase text-red-400/90 tabular-nums">
                HOSTILES {hud.zombiesRemaining}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-[11px] tracking-[0.2em] uppercase text-zinc-400">SCORE</div>
                <div className="font-display text-xl tracking-[0.14em] text-zinc-100 tabular-nums leading-none">
                  {hud.score}
                </div>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.pauseGame()}
                className="pointer-events-auto p-2 text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer touch-manipulation"
                aria-label="Pause game"
              >
                <Pause className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Crosshair & Transient Banners */}
          <div className="absolute inset-0 flex items-center justify-center">
            {/* Minimal crisp crosshair */}
            <div className="relative flex items-center justify-center">
              <div
                className={`w-1 h-1 rounded-full transition-colors ${
                  hud.hitMarker === 'head'
                    ? 'bg-red-500'
                    : hud.hitMarker === 'body'
                      ? 'bg-amber-300'
                      : 'bg-zinc-200/80'
                }`}
              />
              {!hud.aiming && (
                <>
                  <div className="absolute w-[1px] h-2 bg-zinc-200/55 -top-3.5" />
                  <div className="absolute w-[1px] h-2 bg-zinc-200/55 -bottom-3.5" />
                  <div className="absolute h-[1px] w-2 bg-zinc-200/55 -left-3.5" />
                  <div className="absolute h-[1px] w-2 bg-zinc-200/55 -right-3.5" />
                </>
              )}
              {hud.hitMarker !== 'none' && (
                <Crosshair
                  className={`absolute w-7 h-7 ${
                    hud.hitMarker === 'head' ? 'text-red-500' : 'text-amber-300'
                  }`}
                  strokeWidth={2.2}
                />
              )}
            </div>

            {hud.waveBanner && (
              <div className="absolute top-[22%] font-display text-4xl md:text-5xl tracking-[0.28em] uppercase text-red-500/90">
                {hud.waveBanner}
              </div>
            )}

            {hud.pickupNotice && (
              <div className="absolute bottom-[26%] text-xs tracking-[0.22em] uppercase text-amber-300">
                {hud.pickupNotice}
              </div>
            )}

            {!hud.pointerLocked && !showTouchControls && (
              <div className="absolute bottom-[18%] text-[11px] tracking-[0.2em] uppercase text-zinc-300/80 bg-black/55 px-3 py-1 border border-zinc-700/60">
                Click or drag to look · Arrow keys also turn
              </div>
            )}
          </div>

          {showTouchControls && (
            <MobileControls
              engineRef={engineRef}
              flashlightOn={hud.flashlightOn}
              aiming={hud.aiming}
              reloading={hud.reloading}
            />
          )}

          {/* Bottom Perimeter */}
          <div className="flex items-end justify-between">
            {/* Health */}
            <div className="flex flex-col gap-1.5 w-44">
              <div className="flex items-baseline justify-between text-[11px] tracking-[0.2em] uppercase">
                <span className={lowHealth ? 'text-red-400' : 'text-zinc-400'}>VITAL</span>
                <span className={`font-display text-xl tabular-nums leading-none ${lowHealth ? 'text-red-500' : 'text-zinc-100'}`}>
                  {hud.health}
                </span>
              </div>
              <div className="h-1.5 w-full bg-zinc-900/90 border border-zinc-700/70">
                <div
                  className={`h-full transition-all duration-150 ${lowHealth ? 'bg-red-600' : 'bg-zinc-200'}`}
                  style={{ width: `${healthPct}%` }}
                />
              </div>
            </div>

            {/* Flashlight & Ammo */}
            <div className="flex items-end gap-6">
              <div
                className={`flex items-center gap-1.5 text-[11px] tracking-[0.18em] uppercase mb-1 ${
                  hud.flashlightOn ? 'text-amber-200' : 'text-zinc-600'
                }`}
              >
                <Flashlight className="w-4 h-4" />
                <span>{hud.flashlightOn ? 'ON' : 'OFF'}</span>
              </div>

              <div className="text-right">
                <div className="text-[11px] tracking-[0.2em] uppercase text-zinc-400">
                  {hud.reloading ? 'RELOADING' : '9MM'}
                </div>
                <div className="font-display text-3xl tracking-[0.06em] leading-none tabular-nums">
                  <span className={hud.ammo === 0 ? 'text-red-500' : 'text-zinc-100'}>
                    {hud.ammo}
                  </span>
                  <span className="text-zinc-500 text-lg mx-1">/</span>
                  <span className="text-zinc-400 text-lg">{hud.reserve}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 bg-black/78 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto bg-zinc-950/95 border border-zinc-800 p-6 sm:p-7 flex flex-col gap-4 sm:gap-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="font-display text-2xl tracking-[0.24em] uppercase text-zinc-100">
                PAUSED
              </h2>
              <button
                type="button"
                onClick={() => updateSetting('muted', !settings.muted)}
                className="text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                aria-label="Toggle mute"
              >
                {settings.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
            </div>

            {/* Pixelation Preset */}
            <div className="flex flex-col gap-2">
              <span className="text-[11px] tracking-[0.2em] uppercase text-zinc-400">
                Pixel Vision
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['ultra', 'retro', 'crisp'] as PixelPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateSetting('pixelPreset', preset)}
                    className={`py-1.5 text-xs uppercase tracking-[0.14em] border transition-colors cursor-pointer ${
                      settings.pixelPreset === preset
                        ? 'bg-red-800 border-red-500 text-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Touch Controls Visibility */}
            <div className="flex flex-col gap-2">
              <span className="text-[11px] tracking-[0.2em] uppercase text-zinc-400">
                Touch Controls
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['auto', 'on', 'off'] as TouchMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTouchMode(mode)}
                    className={`py-1.5 text-xs uppercase tracking-[0.14em] border transition-colors cursor-pointer ${
                      touchMode === mode
                        ? 'bg-red-800 border-red-500 text-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Brightness / Darkness Tune */}
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-[11px] tracking-[0.18em] uppercase text-zinc-400 tabular-nums">
                <span>Exposure</span>
                <span>{Math.round(settings.brightness * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.55}
                step={0.05}
                value={settings.brightness}
                onChange={(e) => updateSetting('brightness', Number(e.target.value))}
                className="w-full accent-red-600 cursor-pointer"
              />
            </div>

            {/* Mouse Sensitivity */}
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-[11px] tracking-[0.18em] uppercase text-zinc-400 tabular-nums">
                <span>Sensitivity</span>
                <span>{settings.sensitivity.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={settings.sensitivity}
                onChange={(e) => updateSetting('sensitivity', Number(e.target.value))}
                className="w-full accent-red-600 cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="w-full py-2.5 bg-red-700 hover:bg-red-600 text-white font-display tracking-[0.2em] uppercase flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                RESUME
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs tracking-[0.18em] uppercase flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                RESTART
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full py-1.5 text-zinc-500 hover:text-zinc-300 text-[11px] tracking-[0.18em] uppercase cursor-pointer"
              >
                QUIT TO TITLE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 bg-black/84 flex items-center justify-center p-6">
          <div className="w-full max-w-sm bg-zinc-950/95 border border-red-900/60 p-8 flex flex-col items-center text-center gap-6">
            <div>
              <div className="text-[11px] tracking-[0.28em] uppercase text-red-500 mb-1">
                CONSUMED IN THE DARK
              </div>
              <h2 className="font-display text-5xl tracking-[0.18em] uppercase text-zinc-100">
                DEAD
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-4 w-full border-y border-zinc-800 py-4 tabular-nums">
              <div>
                <div className="text-[10px] tracking-[0.18em] uppercase text-zinc-500">NIGHT</div>
                <div className="font-display text-2xl text-zinc-100">{hud.wave}</div>
              </div>
              <div>
                <div className="text-[10px] tracking-[0.18em] uppercase text-zinc-500">KILLS</div>
                <div className="font-display text-2xl text-zinc-100">{hud.kills}</div>
              </div>
              <div>
                <div className="text-[10px] tracking-[0.18em] uppercase text-zinc-500">HEADS</div>
                <div className="font-display text-2xl text-red-400">{hud.headshots}</div>
              </div>
            </div>

            <div className="text-xs tracking-[0.2em] uppercase text-zinc-400 tabular-nums">
              SCORE {hud.score} · BEST {hud.bestScore}
            </div>

            <div className="flex flex-col gap-2 w-full">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="w-full py-3 bg-red-700 hover:bg-red-600 text-white font-display text-lg tracking-[0.24em] uppercase cursor-pointer"
              >
                TRY AGAIN
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full py-1.5 text-zinc-500 hover:text-zinc-300 text-[11px] tracking-[0.2em] uppercase cursor-pointer"
              >
                TITLE SCREEN
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
