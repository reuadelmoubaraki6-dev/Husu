export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type PixelPreset = 'ultra' | 'retro' | 'crisp';

export interface GameSettings {
  pixelPreset: PixelPreset;
  sensitivity: number;
  brightness: number; // 0.85 to 1.45, defaults to 1.08 (dark!)
  muted: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  ammo: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  flashlightOn: boolean;
  aiming: boolean;
  wave: number;
  waveBanner: string | null;
  kills: number;
  headshots: number;
  score: number;
  bestScore: number;
  bestWave: number;
  zombiesRemaining: number;
  pointerLocked: boolean;
  hitMarker: 'none' | 'body' | 'head';
  damageFlash: number;
  pickupNotice: string | null;
}

export const PIXEL_PRESET_WIDTHS: Record<PixelPreset, number> = {
  ultra: 320,
  retro: 480,
  crisp: 640,
};

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY?: number;
}

export interface SpawnPoint {
  x: number;
  z: number;
}
